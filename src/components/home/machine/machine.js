// The machine: five layers that share one outline and stack into one body.
// Index 0 is the top layer (interface), index 4 is the base (data).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry";
import {
  circlePath,
  cornerPost,
  extrude,
  flutedShape,
  gearShape,
  lathe,
  meshAngle,
  molarGeometry,
  molarRadius,
  roundedRect,
} from "./geometry";
import { PAINT } from "./palette";
import { boardTextures, brushedTexture, createScreen, lidTexture, random } from "./textures";

export const WIDTH = 3.3;
export const DEPTH = 2.3;
const RADIUS = 0.42;
const SOFT = 0.045; // bevel of the painted shells
const LENS = { x: 0.72, z: -0.12 };
const WELLS = [
  [-1.19, -0.38],
  [-0.5, -0.38],
  [-1.19, 0.38],
  [-0.5, 0.38],
];

// Height of the margin line on the tooth, in the tooth's own units
const MARGIN = { y: 0.0, wave: 0.055 };

// Bottom of each layer when assembled, and its body height. Layer 0 is the top.
const FOOT = 0.1;
const HEIGHTS = [0.2, 0.42, 0.32, 0.48, 0.58];
export const BASE = HEIGHTS.map((_, i) => FOOT + HEIGHTS.slice(i + 1).reduce((a, b) => a + b, 0));
export const DOME = 0.32; // how far the glass dome rises above the top panel
export const ASSEMBLED = BASE[0] + HEIGHTS[0] + DOME;
export { HEIGHTS };

// The parts are built once and reused; each step gives the page a chance to scroll in between.
const breathe = () => new Promise((done) => setTimeout(done, 0));

let shared = null;
export function loadMachine(options) {
  if (!shared) shared = buildMachine(options);
  return shared;
}

async function buildMachine({ font, names, segments = 96 }) {
  const root = new THREE.Group();
  const layers = names.map((name) => {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    return g;
  });
  const anchors = {};
  const anchor = (key, layer, x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    layers[layer].add(o);
    anchors[key] = o;
  };

  // Real metal only where metal belongs; everything else is painted.
  const brushed = brushedTexture();
  brushed.repeat.set(0.45, 0.45);
  const uniforms = { uTime: { value: 0 } };
  const alu = new THREE.MeshStandardMaterial({
    color: "#dcdee4",
    metalness: 1,
    roughness: 0.42,
    roughnessMap: brushed,
    bumpMap: brushed,
    bumpScale: 0.25,
  });
  const paint = (color, roughness = 0.44) => new THREE.MeshStandardMaterial({ color, roughness });
  const marigold = paint(PAINT.marigold);
  const cobalt = paint(PAINT.cobalt);
  const tomato = paint(PAINT.tomato);
  const cream = paint(PAINT.cream);
  const leaf = paint(PAINT.leaf);
  const navy = paint(PAINT.ink, 0.5);
  const deep = paint(PAINT.night, 0.6);
  const steel = new THREE.MeshStandardMaterial({ color: "#d3d6da", metalness: 1, roughness: 0.2 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: "#5b6066", metalness: 1, roughness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: "#d9a55a", metalness: 1, roughness: 0.28 });
  const glassPanel = new THREE.MeshPhysicalMaterial({ color: "#0d1238", roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.36 });
  // Clear glass: only its reflections are drawn, and page alpha is left alone.
  const clear = new THREE.MeshPhysicalMaterial({
    color: "#000000",
    roughness: 0.14,
    ior: 1.4,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    envMapIntensity: 0.3,
  });
  const ceramic = new THREE.MeshPhysicalMaterial({ color: "#ece4d3", roughness: 0.24, envMapIntensity: 0.8, clearcoat: 1, clearcoatRoughness: 0.08 });
  // The margin line a dentist draws around the tooth
  ceramic.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float margin = abs(vAt.y - (${MARGIN.y.toFixed(3)} + ${MARGIN.wave.toFixed(3)} * cos(2.0 * atan(vAt.z, vAt.x))));
         float edge = max(fwidth(margin), 0.002);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.035, 0.012), 1.0 - smoothstep(0.016, 0.016 + edge, margin));`
      );
  };

  const textures = [brushed];
  const geometries = [];
  const mesh = (parent, geometry, material, x = 0, y = 0, z = 0, cast = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    geometries.push(geometry);
    return m;
  };
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const tmp = new THREE.Vector3();
  const instances = (parent, geometry, material, list, cast = true) => {
    const m = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, ry = 0], i) => {
      quat.setFromAxisAngle(up, ry);
      m.setMatrixAt(i, matrix.compose(tmp.set(x, y, z), quat, one));
    });
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    parent.add(m);
    geometries.push(geometry);
    return m;
  };

  const outline = (inset = 0) => roundedRect(WIDTH - inset * 2, DEPTH - inset * 2, RADIUS - inset);
  const ring = (h, wall, bevel = SOFT) => {
    const s = outline();
    s.holes.push(outline(wall));
    return extrude(s, h, { bevel });
  };
  // Body with an open window: a lower rail, an upper rail and four corners.
  const windowBody = (parent, material, height, low, high, floor) => {
    mesh(parent, extrude(outline(), low, { bevel: Math.min(SOFT, low * 0.45) }), material);
    mesh(parent, ring(high, 0.13, 0.034), material, 0, height - high, 0);
    const mid = height - low - high;
    for (const sx of [1, -1])
      for (const sy of [1, -1]) {
        const s = cornerPost(WIDTH - 0.02, DEPTH - 0.02, RADIUS - 0.01, 0.1, 0.05);
        const pts = s.getPoints(12).map((p) => new THREE.Vector2(p.x * sx, p.y * sy));
        mesh(parent, extrude(new THREE.Shape(pts), mid + 0.02, { bevel: 0.004 }), material, 0, low - 0.01, 0);
      }
    // Back wall
    mesh(parent, new THREE.BoxGeometry(WIDTH - RADIUS * 2 - 0.08, mid + 0.02, 0.06), floor, 0, low + mid / 2, -DEPTH / 2 + 0.06);
  };

  // Clear glass in the front and side windows
  const panes = (parent, low, high) => {
    const y = (low + high) / 2;
    const wide = new THREE.PlaneGeometry(WIDTH - RADIUS * 2 - 0.1, high - low);
    const side = new THREE.PlaneGeometry(DEPTH - RADIUS * 2 - 0.1, high - low);
    for (const [g, x, z, ry] of [
      [wide, 0, DEPTH / 2 - 0.05, 0],
      [side, WIDTH / 2 - 0.05, 0, Math.PI / 2],
      [side, -WIDTH / 2 + 0.05, 0, -Math.PI / 2],
    ]) {
      const pane = mesh(parent, g, clear, x, y, z, false);
      pane.rotation.y = ry;
      pane.receiveShadow = false;
      pane.renderOrder = 4;
    }
  };

  const screwHead = (() => {
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.062, 0, Math.PI * 2, false);
    const hex = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = -(i / 6) * Math.PI * 2;
      if (i) hex.lineTo(Math.cos(a) * 0.031, Math.sin(a) * 0.031);
      else hex.moveTo(0.031, 0);
    }
    hex.closePath();
    s.holes.push(hex);
    return s;
  })();
  const corners = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  // ---------------------------------------------------------------- 0 Interface
  const ui = layers[0];
  {
    const h = HEIGHTS[0];
    mesh(ui, ring(h, 0.1, SOFT), marigold);
    const slab = outline(0.102);
    slab.holes.push(circlePath(LENS.x, -LENS.z, 0.69));
    mesh(ui, extrude(slab, h - 0.022, { bevel: 0.012, curve: 32 }), glassPanel, 0, 0.012, 0);
    // Ring around the lens opening
    mesh(
      ui,
      lathe([[0.655, 0], [0.655, h + 0.008], [0.668, h + 0.018], [0.7, h + 0.018], [0.712, h + 0.004], [0.712, 0.02]], segments),
      cream,
      LENS.x,
      0,
      LENS.z
    );
    // Live screen, behind the same glass
    const sw = 1.36;
    const sd = 1.94;
    const s = roundedRect(sw, sd, 0.12);
    const g = new THREE.ShapeGeometry(s, 10);
    const uv = g.attributes.uv;
    const p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / sw + 0.5, p.getY(i) / sd + 0.5);
    g.rotateX(-Math.PI / 2);
    ui.userData.screen = createScreen(font, names);
    textures.push(ui.userData.screen.texture);
    const display = new THREE.MeshPhysicalMaterial({
      color: "#000000",
      emissive: "#ffffff",
      emissiveMap: ui.userData.screen.texture,
      emissiveIntensity: 1.3,
      roughness: 0.16,
      envMapIntensity: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    });
    mesh(ui, g, display, -0.79, h - 0.007, 0, false);
    // Dial and two keys
    const dial = mesh(
      ui,
      extrude(flutedShape(0.185, 0.007, 30), 0.17, { bevel: 0.014, crease: 0.7 }),
      tomato,
      1.12,
      h - 0.01,
      0.74
    );
    mesh(dial, new THREE.BoxGeometry(0.022, 0.012, 0.11), cream, 0, 0.17, -0.09, false);
    ui.userData.dial = dial;
    const key = roundedRect(0.24, 0.2, 0.06);
    mesh(ui, extrude(key, 0.05, { bevel: 0.02 }), cream, 0.2, h - 0.012, 0.82);
    mesh(ui, extrude(key, 0.05, { bevel: 0.02 }), cobalt, 0.52, h - 0.012, 0.82);
    // Screws
    const head = extrude(screwHead, 0.03, { bevel: 0.006, curve: 8 });
    instances(ui, head, steel, corners.map(([x, z]) => [x * (WIDTH / 2 - 0.245), h - 0.012, z * (DEPTH / 2 - 0.245), x * 0.4]));
    anchor("interface", 0, 1.0, h, 0.62);
    anchor("interface:React", 0, -1.2, h, -0.62);
    anchor("interface:Next.js", 0, -0.5, h, 0.72);
    anchor("interface:TypeScript", 0, 1.16, h + 0.16, 0.74);
  }

  await breathe();
  // ---------------------------------------------------------------- 1 3D
  const optic = layers[1];
  let turntable;
  {
    const h = HEIGHTS[1];
    const shell = outline();
    shell.holes.push(circlePath(LENS.x, -LENS.z, 0.84));
    for (const [x, z] of WELLS) shell.holes.push(circlePath(x, -z, 0.27));
    mesh(optic, extrude(shell, h, { bevel: SOFT, curve: 36 }), cobalt);
    mesh(optic, new THREE.CylinderGeometry(0.85, 0.85, 0.05, 48), deep, LENS.x, 0.03, LENS.z, false);
    // Knurled focus ring
    const knurl = gearShape(90, 0.0178, { bore: 0.7 });
    mesh(optic, extrude(knurl, 0.1, { bevel: 0.008, curve: 32 }), cream, LENS.x, h - 0.05, LENS.z);
    // Stepped barrel
    mesh(
      optic,
      lathe(
        [[0.79, 0.05], [0.79, h - 0.03], [0.715, h - 0.02], [0.715, h + 0.075], [0.7, h + 0.09], [0.65, h + 0.09], [0.64, h + 0.075], [0.64, 0.3], [0.6, 0.27], [0.6, 0.2], [0.56, 0.17], [0.56, 0.08]],
        segments
      ),
      darkSteel,
      LENS.x,
      0,
      LENS.z
    ).material.side = THREE.DoubleSide;
    mesh(
      optic,
      lathe([[0.716, h + 0.045], [0.722, h + 0.05], [0.722, h + 0.066], [0.716, h + 0.071]], segments),
      tomato,
      LENS.x,
      0,
      LENS.z,
      false
    );
    // Turntable
    turntable = new THREE.Group();
    turntable.position.set(LENS.x, 0.1, LENS.z);
    optic.add(turntable);
    mesh(turntable, lathe([[0.0001, 0.05], [0.12, 0.05], [0.13, 0.03], [0.5, 0.03], [0.52, 0.012], [0.52, 0]], segments), steel);
    const ticks = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ticks.push([Math.cos(a) * 0.45, 0.031, Math.sin(a) * 0.45, -a]);
    }
    instances(turntable, new THREE.BoxGeometry(0.05, 0.006, 0.01), navy, ticks, false);
    const solid = mesh(turntable, molarGeometry(), ceramic, 0, 0.45, 0);
    solid.scale.setScalar(0.58);
    // Control points on the margin line
    const points = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const y = MARGIN.y + MARGIN.wave * Math.cos(2 * a);
      const rad = molarRadius(a, y);
      points.push([Math.cos(a) * rad, y, Math.sin(a) * rad]);
    }
    instances(solid, new THREE.SphereGeometry(0.042, 16, 12), marigold, points, false);
    // Dome
    const dome = [];
    const top = h + HEIGHTS[0] + DOME;
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * (Math.PI / 2);
      dome.push([Math.max(0.0001, 0.632 * Math.sin(a) ** 0.72), h + 0.09 + (top - h - 0.09) * Math.cos(a) ** 0.8]);
    }
    const glass = mesh(optic, lathe(dome, segments, 1.4), clear, LENS.x, 0, LENS.z, false);
    glass.receiveShadow = false;
    glass.renderOrder = 5;
    // Tray of basic solids beside the lens
    const y = 0.14;
    const [w1, w2, w3, w4] = WELLS;
    const at = (w, geometry, material, lift) => mesh(optic, geometry, material, w[0], y + lift, w[1]);
    for (const w of WELLS) {
      mesh(optic, new THREE.CylinderGeometry(0.28, 0.28, 0.02, 40), navy, w[0], y - 0.01, w[1], false);
      mesh(optic, lathe([[0.32, h - 0.03], [0.32, h + 0.002], [0.305, h + 0.012], [0.272, h + 0.012], [0.258, h - 0.002], [0.258, h - 0.06]], 64), cream, w[0], 0, w[1]);
    }
    at(w1, new THREE.SphereGeometry(0.165, 40, 24), tomato, 0.165);
    at(w2, new RoundedBoxGeometry(0.27, 0.27, 0.27, 4, 0.035), marigold, 0.135).rotation.y = 0.5;
    at(w3, new THREE.TorusGeometry(0.135, 0.058, 20, 56).rotateX(-Math.PI / 2 + 0.35), cream, 0.11);
    at(w4, lathe([[0.0001, 0.3], [0.012, 0.294], [0.17, 0.014], [0.16, 0], [0.0001, 0]], 56), leaf, 0);
    instances(
      optic,
      extrude(screwHead, 0.03, { bevel: 0.006, curve: 8 }),
      steel,
      [[1.39, h - 0.014, 0.89], [1.39, h - 0.014, -0.89], [0.02, h - 0.014, 0.89]]
    );
    anchor("3d", 1, LENS.x + 0.55, h + 0.16, LENS.z + 0.35);
    anchor("3d:Margin line", 1, LENS.x - 0.17, 0.55, LENS.z + 0.12);
    anchor("3d:React Three Fiber", 1, LENS.x - 0.62, h + 0.05, LENS.z + 0.52);
    anchor("3d:Three.js", 1, LENS.x + 0.45, h + 0.2, LENS.z - 0.2);
  }

  await breathe();
  // ---------------------------------------------------------------- 2 AI
  const chip = layers[2];
  {
    const h = HEIGHTS[2];
    // Heat sink frame: a plate with fins all the way round
    const inner = roundedRect(WIDTH - 0.12, DEPTH - 0.12, RADIUS - 0.06);
    inner.holes.push(roundedRect(WIDTH - 0.3, DEPTH - 0.3, RADIUS - 0.14));
    mesh(chip, extrude(inner, h - 0.01, { bevel: 0.01 }), cream);
    mesh(chip, extrude(outline(0.07), 0.045, { bevel: 0.012 }), cream);
    mesh(chip, ring(0.07, 0.13, 0.034), cream, 0, h - 0.07, 0);
    const fins = [];
    const pitch = 0.082;
    const nx = Math.floor((WIDTH - RADIUS * 2) / pitch);
    for (let i = 0; i <= nx; i++) {
      const x = -((nx * pitch) / 2) + i * pitch;
      fins.push([x, h / 2, DEPTH / 2 - 0.045], [x, h / 2, -DEPTH / 2 + 0.045]);
    }
    const nz = Math.floor((DEPTH - RADIUS * 2) / pitch);
    for (let i = 0; i <= nz; i++) {
      const z = -((nz * pitch) / 2) + i * pitch;
      fins.push([WIDTH / 2 - 0.045, h / 2, z, Math.PI / 2], [-WIDTH / 2 + 0.045, h / 2, z, Math.PI / 2]);
    }
    for (const [sx, sz] of corners)
      for (let i = 1; i < 7; i++) {
        const a = (i / 7) * (Math.PI / 2);
        const r = RADIUS - 0.045;
        fins.push([sx * (WIDTH / 2 - RADIUS + Math.cos(a) * r), h / 2, sz * (DEPTH / 2 - RADIUS + Math.sin(a) * r), Math.PI / 2 - Math.atan2(sz * Math.sin(a), sx * Math.cos(a))]);
      }
    instances(chip, new THREE.BoxGeometry(0.034, h - 0.06, 0.08), cream, fins);

    // Board
    const bw = WIDTH - 0.32;
    const bd = DEPTH - 0.32;
    const board = boardTextures(bw, bd, 0.56);
    textures.push(board.map, board.mask);
    const pcb = new THREE.MeshStandardMaterial({ map: board.map, roughness: 0.5, metalness: 0 });
    pcb.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uTrace = { value: board.mask };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform sampler2D uTrace;")
        .replace(
          "#include <metalnessmap_fragment>",
          "vec4 traceData = texture2D(uTrace, vMapUv);\ntraceData.rg /= max(traceData.b, 0.02); // undo the blend with black at trace edges\nfloat metalnessFactor = traceData.b * 0.85;"
        )
        .replace(
          "#include <emissivemap_fragment>",
          `float head = fract(uTime * 0.32 + traceData.g * 3.0 - traceData.r * 0.7);
           float pulse = smoothstep(0.72, 0.985, head) * (1.0 - smoothstep(0.985, 1.0, head));
           totalEmissiveRadiance += vec3(1.0, 0.13, 0.015) * pulse * traceData.b * 5.0;`
        );
    };
    const boardTop = 0.13;
    const bs = roundedRect(bw, bd, RADIUS - 0.15);
    mesh(chip, extrude(bs, 0.05, { bevel: 0.006 }), navy, 0, boardTop - 0.051, 0);
    const bg = new THREE.ShapeGeometry(bs, 8);
    const uv = bg.attributes.uv;
    const p = bg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / bw + 0.5, p.getY(i) / bd + 0.5);
    bg.rotateX(-Math.PI / 2);
    mesh(chip, bg, pcb, 0, boardTop, 0, false);

    // Processor package
    mesh(chip, extrude(roundedRect(1.12, 1.12, 0.04), 0.05, { bevel: 0.006 }), deep, 0, boardTop, 0);
    mesh(chip, extrude(roundedRect(0.98, 0.98, 0.07), 0.05, { bevel: 0.012 }), steel, 0, boardTop + 0.05, 0);
    mesh(chip, extrude(roundedRect(0.84, 0.84, 0.06), 0.06, { bevel: 0.018 }), steel, 0, boardTop + 0.1, 0);
    const lid = new THREE.MeshStandardMaterial({ map: lidTexture(font), metalness: 0.85, roughness: 0.34 });
    textures.push(lid.map);
    const lg = new THREE.PlaneGeometry(0.76, 0.76);
    lg.rotateX(-Math.PI / 2);
    mesh(chip, lg, lid, 0, boardTop + 0.1615, 0, false);

    // Memory, passives and gold contacts
    const memory = [];
    for (let i = 0; i < 4; i++) memory.push([1.12, boardTop, -0.66 + i * 0.44], [-1.12, boardTop, -0.66 + i * 0.44]);
    instances(chip, extrude(roundedRect(0.34, 0.3, 0.02), 0.07, { bevel: 0.01 }), deep, memory);
    const caps = [];
    for (let i = 0; i < 13; i++) {
      const u = -0.48 + i * 0.08;
      caps.push([u, boardTop + 0.022, 0.65], [u, boardTop + 0.022, -0.65], [0.65, boardTop + 0.022, u, Math.PI / 2], [-0.65, boardTop + 0.022, u, Math.PI / 2]);
    }
    instances(chip, new THREE.BoxGeometry(0.036, 0.044, 0.07), gold, caps);
    instances(chip, new THREE.BoxGeometry(0.038, 0.047, 0.036), deep, caps, false);
    const rnd = random(5);
    const cans = [];
    for (let i = 0; i < 5; i++) cans.push([-0.98 + i * 0.16, boardTop, -0.86 + rnd() * 0.001]);
    instances(chip, lathe([[0.0001, 0.13], [0.05, 0.13], [0.058, 0.122], [0.058, 0]], 28), alu, cans);
    anchor("ai", 2, 0.3, h, 0.3);
    anchor("ai:OCR pipelines", 2, 1.12, boardTop + 0.07, -0.66);
    anchor("ai:LLM normalisation", 2, -0.3, boardTop + 0.165, -0.3);
    anchor("ai:Human review flows", 2, 0.62, boardTop, 0.86);
  }

  await breathe();
  // ---------------------------------------------------------------- 3 API
  const drive = layers[3];
  const gears = [];
  {
    const h = HEIGHTS[3];
    windowBody(drive, tomato, h, 0.09, 0.08, tomato);
    const bay = outline(0.12);
    mesh(drive, extrude(bay, 0.012, { bevel: 0.003 }), navy, 0, 0.082, 0);
    panes(drive, 0.09, h - 0.08);
    const m = 0.075;
    const lay = [
      { z: 24, x: -0.52, y: 0.0, mat: steel, opts: { bore: 0.1, holes: 6, holeRadius: 0.17, holeAt: 0.53 }, t: 0.17 },
      { z: 12, mat: marigold, from: 0, phi: 0.3, opts: { bore: 0.07 }, t: 0.21 },
      { z: 11, mat: steel, from: 1, phi: -1.32, opts: { bore: 0.07 }, t: 0.17 },
    ];
    lay.forEach((g, i) => {
      if (g.from !== undefined) {
        const a = lay[g.from];
        const dist = ((a.z + g.z) * m) / 2;
        g.x = a.x + Math.cos(g.phi) * dist;
        g.y = a.y + Math.sin(g.phi) * dist;
      }
      const y = 0.145;
      const node = mesh(drive, extrude(gearShape(g.z, m, g.opts), g.t, { bevel: 0.012, curve: 20, crease: 0.4 }), g.mat, g.x, y, -g.y);
      gears.push({ node, z: g.z, from: g.from, phi: g.phi });
      const hub = i === 0 ? 0.2 : 0.13;
      mesh(node, lathe([[0.03, g.t + 0.035], [hub - 0.02, g.t + 0.035], [hub, g.t + 0.02], [hub, -0.02]], 40), i === 0 ? navy : cream);
      mesh(drive, lathe([[0.0001, 0.39], [0.045, 0.39], [0.055, 0.38], [0.055, 0.06]], 28), steel, g.x, 0, -g.y);
      mesh(drive, lathe([[hub + 0.06, 0.07], [hub + 0.05, 0.11], [0.05, 0.11]], 40), alu, g.x, 0, -g.y);
    });
    // Connector block with contacts, behind the gears on the right
    mesh(drive, extrude(roundedRect(0.62, 0.2, 0.03), 0.17, { bevel: 0.012 }), cream, 1.0, 0.09, -0.88);
    const pins = [];
    for (let i = 0; i < 7; i++) pins.push([0.77 + i * 0.077, 0.3, -0.92], [0.77 + i * 0.077, 0.3, -0.84]);
    instances(drive, new THREE.BoxGeometry(0.024, 0.11, 0.024), gold, pins);
    anchor("api", 3, gears[1].node.position.x + 0.32, 0.34, gears[1].node.position.z + 0.2);
    anchor("api:Node.js", 3, -0.95, 0.3, -0.45);
    anchor("api:Fastify", 3, gears[1].node.position.x + 0.3, 0.34, gears[1].node.position.z - 0.1);
    anchor("api:AWS", 3, 1.0, 0.35, -0.88);
  }

  await breathe();
  // ---------------------------------------------------------------- 4 Data
  const data = layers[4];
  const platters = new THREE.Group();
  {
    const h = HEIGHTS[4];
    windowBody(data, navy, h, 0.14, 0.08, navy);
    mesh(data, extrude(outline(0.12), 0.012, { bevel: 0.003 }), cobalt, 0, 0.132, 0);
    panes(data, 0.14, h - 0.08);
    const cx = -0.42;
    platters.position.set(cx, 0.144, 0);
    data.add(platters);
    const disc = new THREE.MeshPhysicalMaterial({ color: "#e6e8ea", metalness: 1, roughness: 0.2, anisotropy: 0.85 });
    const profile = [[0.26, 0.022], [0.965, 0.022], [0.975, 0.014], [0.975, 0.004], [0.965, 0], [0.26, 0]];
    const dg = lathe(profile, 128);
    for (let i = 0; i < 4; i++) mesh(platters, dg, disc, 0, 0.055 + i * 0.09, 0);
    mesh(platters, lathe([[0.0001, 0.4], [0.2, 0.4], [0.215, 0.388], [0.215, 0.36], [0.27, 0.355], [0.27, 0]], 72), alu);
    const bolts = [];
    for (let i = 0; i < 6; i++) bolts.push([Math.cos((i / 6) * Math.PI * 2) * 0.14, 0.385, Math.sin((i / 6) * Math.PI * 2) * 0.14]);
    instances(platters, extrude(screwHead, 0.03, { bevel: 0.006, curve: 8 }).scale(0.62, 1, 0.62), darkSteel, bolts, false);
    // Read arm
    const arm = new THREE.Group();
    arm.position.set(1.02, 0.144, 0.62);
    data.add(arm);
    const s = new THREE.Shape();
    s.moveTo(0.13, 0.12);
    s.lineTo(0.13, -0.12);
    s.lineTo(-0.2, -0.1);
    s.lineTo(-1.16, -0.022);
    s.lineTo(-1.16, 0.022);
    s.lineTo(-0.2, 0.1);
    s.closePath();
    const ag = extrude(s, 0.022, { bevel: 0.004 });
    for (let i = 0; i < 4; i++) mesh(arm, ag, i === 3 ? tomato : alu, 0, 0.095 + i * 0.09, 0);
    mesh(arm, lathe([[0.0001, 0.42], [0.1, 0.42], [0.12, 0.4], [0.12, 0]], 40), alu);
    arm.rotation.y = -0.42;
    data.userData.arm = arm;
    // Magnet housing and drive electronics
    mesh(data, extrude(roundedRect(0.5, 0.42, 0.08), 0.3, { bevel: 0.04 }), cream, 1.18, 0.14, -0.66);
    mesh(data, extrude(roundedRect(0.34, 0.05, 0.02), 0.012, { bevel: 0.003 }), marigold, 1.18, 0.44, -0.58, false);
    // Feet
    instances(data, lathe([[0.0001, 0], [0.15, 0], [0.16, -0.012], [0.15, -FOOT], [0.0001, -FOOT]].reverse(), 32), deep, corners.map(([x, z]) => [x * 1.3, 0.004, z * 0.8]));
    anchor("data", 4, 0.42, 0.44, 0.45);
    anchor("data:PostgreSQL", 4, cx - 0.62, 0.42, -0.35);
    anchor("data:PostGIS", 4, cx + 0.16, 0.5, 0.02);
    anchor("data:MongoDB", 4, 1.02, 0.55, 0.62);
  }

  const n = gears.length;
  function update(time, spin, spread) {
    uniforms.uTime.value = time;
    turntable.rotation.y = 0.5 + time * 0.45;
    platters.rotation.y = time * 2.2;
    data.userData.arm.rotation.y = -0.42 + Math.sin(time * 0.8) * 0.1;
    ui.userData.dial.rotation.y = -spread * 4;
    gears[0].node.rotation.y = spin;
    for (let i = 1; i < n; i++) {
      const g = gears[i];
      const a = gears[g.from];
      g.node.rotation.y = meshAngle(a.node.rotation.y, a.z, g.z, g.phi);
    }
  }

  // Give back GPU memory only: the parts stay in memory and can be drawn by a new context.
  function release() {
    root.removeFromParent();
    geometries.forEach((g) => g.dispose());
    textures.forEach((t) => t.dispose());
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.material) o.material.dispose();
    });
  }

  // Clearcoat and anisotropy each add work to every pixel, so weak machines go without. The values are
  // remembered because these materials outlive a visit, and captures always want them back.
  const physical = new Map();
  root.traverse(({ material }) => {
    if (material?.isMeshPhysicalMaterial) physical.set(material, [material.clearcoat, material.anisotropy]);
  });
  function setDetail(full) {
    physical.forEach(([clearcoat, anisotropy], material) => {
      material.clearcoat = full ? clearcoat : 0;
      material.anisotropy = full ? anisotropy : 0;
    });
  }

  update(0, 0, 0);
  return { root, layers, anchors, update, release, setDetail, screen: ui.userData.screen };
}
