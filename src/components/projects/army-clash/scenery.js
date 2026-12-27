import * as THREE from "three";
import { ARMY_PALETTES, Sculptor } from "./units";
import { FIELD } from "./ui-data";

const MATTE = [0.85, 0];
const LEAF = "#2f8f4e";
const LEAF_DARK = "#1f7343";
const LEAF_WARM = "#7da63a";
const TRUNK = "#9a5c30";
const STONE = "#c9bda3";
const CREAM = "#fff0d6";
const WOOD = "#d08b48";
const GOLD = "#f7a413";
const INK = "#1b2150";

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function pine(k, x, z, h, turn, c) {
  k.at([x, 0, z], [0, turn, 0.02], () => {
    k.turn([[0.32, 0], [0.24, h * 0.3]], { c: TRUNK, f: MATTE, seg: 8 });
    [[0.3, 0.16, 0.42], [0.24, 0.42, 0.4], [0.17, 0.66, 0.34]].forEach(([r, y, tall]) =>
      k.turn([[0, h * y], [h * r * 0.9, h * (y - 0.015)], [h * r, h * (y + 0.03), 0.12], [h * r * 0.42, h * (y + tall * 0.6)], [0, h * (y + tall)]], { c, f: MATTE, seg: 12 }),
    );
  });
}

function roundTree(k, x, z, h, turn, c) {
  k.at([x, 0, z], [0, turn, 0], () => {
    k.turn([[0.36, 0], [0.24, h * 0.18], [0.26, h * 0.5]], { c: TRUNK, f: MATTE, seg: 8 });
    k.ball(h * 0.27, { p: [0, h * 0.64, 0], s: [1.08, 1, 1.08], c, f: MATTE, seg: 15 });
    k.ball(h * 0.18, { p: [h * 0.19, h * 0.5, h * 0.05], c, f: MATTE, seg: 12 });
    k.ball(h * 0.16, { p: [-h * 0.17, h * 0.78, -h * 0.04], c, f: MATTE, seg: 12 });
  });
}

function rock(k, x, z, r, turn) {
  k.at([x, r * 0.2, z], [0.2, turn, 0.15], () => {
    k.box(r * 1.9, r * 1.15, r * 1.4, { c: STONE, f: MATTE, b: r * 0.38 });
    k.box(r * 0.9, r * 0.7, r * 0.9, { p: [r * 1.15, -r * 0.05, r * 0.3], r: [0, 0.7, 0], c: "#b5a88f", f: MATTE, b: r * 0.24 });
  });
}

// A round pavilion: striped wall, conical roof with a scalloped edge, gilded ball
function tent(k, x, z, size, turn, paint) {
  k.at([x, 0, z], [0, turn, 0], () => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const door = i === 0;
      k.box(size * 0.54, size * 0.92, size * 0.09, {
        p: [Math.sin(a) * size, size * 0.46, Math.cos(a) * size], r: [0, a, 0],
        c: door ? INK : i % 2 ? paint.main : CREAM, f: MATTE,
      });
      k.ball(size * 0.15, { p: [Math.sin(a) * size * 1.17, size * 0.88, Math.cos(a) * size * 1.17], s: [1.7, 1.15, 0.5], r: [0, a, 0], c: i % 2 ? CREAM : paint.main, f: MATTE, seg: 8 });
    }
    k.turn([[size * 1.1, size * 0.86], [size * 1.22, size * 0.94, 0.08], [size * 0.62, size * 1.42], [size * 0.2, size * 1.9], [0, size * 2.08]], { c: paint.main, f: MATTE, seg: 24 });
    k.ball(size * 0.11, { p: [0, size * 2.1, 0], c: GOLD, f: MATTE, seg: 10 });
  });
}

function banner(k, x, z, h, turn, paint) {
  k.at([x, 0, z], [0, turn, 0], () => {
    k.turn([[0.34, 0], [0.34, 0.16, 0.05], [0.12, 0.28]], { c: paint.deep, f: MATTE, seg: 14 });
    k.turn([[0.1, 0], [0.075, h]], { c: WOOD, f: MATTE, seg: 8 });
    k.ball(0.2, { p: [0, h + 0.1, 0], c: GOLD, f: MATTE, seg: 10 });
    const wave = (v) => {
      const t = v.x / 3.4 + 0.5;
      v.z += Math.sin(t * 6.5) * 0.3 * t;
      v.x -= (1 - Math.min(1, Math.abs(v.y) / 0.95)) * 0.8 * t;
      v.y -= t * 0.18;
    };
    k.box(3.4, 1.9, 0.07, { p: [1.8, h - 1.15, 0], c: paint.main, f: MATTE, b: 0.03, cuts: [9, 4, 1], warp: wave });
    k.box(3.3, 0.4, 0.1, { p: [1.78, h - 1.15, 0], c: CREAM, f: MATTE, b: 0.03, cuts: [9, 2, 1], warp: wave });
  });
}

function tower(k, x, z, turn, paint) {
  k.at([x, 0, z], [0, turn, 0], () => {
    k.turn([[3.1, 0], [2.95, 0.7, 0.1], [2.5, 0.9], [2.3, 6.6], [2.85, 7.3, 0.1], [2.85, 8, 0.1], [0, 8]], { c: CREAM, f: MATTE, seg: 24 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      k.box(1.05, 1, 0.55, { p: [Math.sin(a) * 2.5, 8.4, Math.cos(a) * 2.5], r: [0, a, 0], c: CREAM, f: MATTE, b: 0.12 });
    }
    k.turn([[2.4, 5.2], [2.52, 5.25, 0.05], [2.48, 5.9, 0.05], [2.3, 5.95]], { c: paint.main, f: MATTE, seg: 24 });
    k.box(1.3, 2.3, 0.5, { p: [0, 1.3, 2.4], c: INK, f: MATTE, b: 0.2 });
    [-0.9, 0.9].forEach((a) => k.box(0.5, 1.2, 0.4, { p: [Math.sin(a) * 2.3, 4, Math.cos(a) * 2.3], r: [0, a, 0], c: INK, f: MATTE, b: 0.16 }));
    k.turn([[2.05, 8.1], [2.15, 8.7, 0.1], [0, 12]], { c: paint.main, f: MATTE, seg: 22 });
    k.ball(0.28, { p: [0, 12.1, 0], c: GOLD, f: MATTE, seg: 10 });
  });
}

// Fence of split logs, along x
function fence(k, x, z, turn, bays) {
  k.at([x, 0, z], [0, turn, 0], () => {
    for (let i = 0; i <= bays; i++) k.box(0.28, 1.3, 0.28, { p: [i * 2.4, 0.62, 0], c: WOOD, f: MATTE });
    [0.5, 0.98].forEach((y) => k.box(bays * 2.4 + 0.5, 0.17, 0.13, { p: [bays * 1.2, y, 0.12], c: "#e0a763", f: MATTE }));
  });
}

/** Everything that stands around the fighting area, as one mesh. Nothing tall comes inside it. */
export function buildScenery(detail) {
  const k = new Sculptor({ detail });
  const rand = seeded(11);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  // Rounded hills in two ranges
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.16;
    const far = i % 2;
    const d = far ? 176 + rand() * 22 : 134 + rand() * 14;
    const w = far ? 34 + rand() * 16 : 20 + rand() * 12;
    k.ball(1, {
      p: [Math.sin(a) * d, -1.5, Math.cos(a) * d], r: [0, a, 0], s: [w, (far ? 15 : 7) + rand() * 6, w * 0.62],
      c: far ? pick(["#5f9d47", "#6fa648"]) : pick(["#7bb04a", "#8dba50", "#6da747"]), f: MATTE, seg: 26,
    });
  }

  // Camps: tomato and cobalt, each behind its own line
  [[-1, ARMY_PALETTES.A], [1, ARMY_PALETTES.B]].forEach(([side, paint]) => {
    const face = side < 0 ? 0 : Math.PI;
    [[-30, 78, 3.3], [-17, 84, 3.9], [18, 83, 3.8], [32, 77, 3.2], [3, 91, 4.4]].forEach(([x, z, s]) => tent(k, x, side * z, s, face + x * 0.012 * -side, paint));
    [[-44, 73], [-9, 74], [10, 74], [45, 73]].forEach(([x, z]) => banner(k, x, side * z, 6.4, side < 0 ? 0.25 : 0.1, paint));
    tower(k, -57, side * 82, face, paint);
    tower(k, 58, side * 84, face, paint);
    fence(k, -40, side * 69.5, 0, 9);
    fence(k, 19, side * 69.5, 0, 9);
  });

  // Woods to the left and right, thinning towards the camps
  for (let i = 0; i < 120; i++) {
    const right = i % 2 ? 1 : -1;
    const x = right * (71 + rand() * 48);
    const z = (rand() - 0.5) * 190;
    if (Math.abs(z) < 7 || (Math.abs(z) > 70 && Math.abs(x) < 68)) continue;
    const big = 3.6 + rand() * 3.4 + (Math.abs(x) - 71) * 0.05;
    (rand() > 0.45 ? pine : roundTree)(k, x, z, big, rand() * 6, pick([LEAF, LEAF, LEAF_DARK, LEAF_WARM]));
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const d = 66 + rand() * 12;
    rock(k, Math.sin(a) * d, Math.cos(a) * d, 0.5 + rand() * 0.9, rand() * 6);
  }

  // Low tufts and pebbles on the field itself, for scale. Nothing here reaches a soldier's knee.
  for (let i = 0; i < 210; i++) {
    const x = (rand() - 0.5) * 2 * (FIELD + 8);
    const z = (rand() - 0.5) * 2 * (FIELD + 8);
    if (Math.abs(z) < 5) continue;
    if (i % 4 === 0) {
      k.ball(0.09 + rand() * 0.09, { p: [x, 0.03, z], s: [1.3, 0.7, 1], r: [0, rand() * 6, 0], c: STONE, f: MATTE, seg: 7 });
    } else {
      const c = pick(["#5c9a3f", "#6ea63f", "#4d8f45"]);
      for (let b = 0; b < 3; b++) {
        const a = b * 2.1 + rand();
        k.turn([[0.075, 0], [0, 0.3 + rand() * 0.14]], { p: [x + Math.sin(a) * 0.09, 0, z + Math.cos(a) * 0.09], r: [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45], c, f: MATTE, seg: 5 });
      }
    }
  }
  return k.build();
}

/** An arrow that reads as one from across the field: long shaft, steel head, cream flights. */
export function buildArrow() {
  const k = new Sculptor();
  k.limb([[0, 0, -0.62], [0, 0, 0.5]], [0.026, 0.026], { c: "#a4622f", rings: 1, seg: 6, cap: 0.2 });
  k.turn([[0.02, 0], [0.078, 0.04, 0.01], [0, 0.27]], { p: [0, 0, 0.47], r: [Math.PI / 2, 0, 0], c: INK, seg: 8 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.box(0.02, 0.12, 0.32, {
      p: [-Math.sin(a) * 0.07, Math.cos(a) * 0.07, -0.47], r: [0, 0, a], c: CREAM, b: 0.01,
      warp: (v) => { v.z -= v.y * 0.7; },
    });
  }
  return k.build();
}

const NOISE = `
float hash2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}`;

/** Painted tabletop: soft patches of green, a sandy track, and each army's line brushed on in its colour. */
export function createGroundMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const uniforms = {
    uA: { value: new THREE.Color(ARMY_PALETTES.A.main) },
    uB: { value: new THREE.Color(ARMY_PALETTES.B.main) },
    uGrass: { value: new THREE.Color("#7cab44") },
    uDark: { value: new THREE.Color("#5f963f") },
    uLight: { value: new THREE.Color("#a3bd52") },
    uSand: { value: new THREE.Color("#e6c078") },
    uCream: { value: new THREE.Color("#fff0d6") },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vField;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvField = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vField;\nuniform vec3 uA, uB, uGrass, uDark, uLight, uSand, uCream;\n${NOISE}`)
      .replace(
        "#include <color_fragment>",
        `vec2 q = vField;
        float broad = noise2(q * 0.045 + 3.0) * 0.65 + noise2(q * 0.11) * 0.35;
        float fine = noise2(q * 0.55) * 0.6 + noise2(q * 1.7) * 0.4;
        vec3 paint = mix(uGrass, uDark, smoothstep(0.5, 0.56, broad + fine * 0.06) * 0.8);
        paint = mix(paint, uLight, smoothstep(0.43, 0.37, broad + fine * 0.06) * 0.75);
        // Track across the middle, where the armies meet
        float bend = sin(q.x * 0.045) * 2.4 + sin(q.x * 0.11 + 1.0) * 0.8;
        float track = abs(q.y - bend) + (fine - 0.5) * 1.6;
        paint = mix(paint, mix(uSand, uGrass, 0.45), smoothstep(5.2, 4.7, track));
        paint = mix(paint, uSand * (0.95 + 0.1 * fine), smoothstep(4.3, 3.9, track));
        // Army lines: a coloured stripe with a thin cream one behind it, dry-brushed at the edges
        float side = abs(q.y);
        float brush = (noise2(q * vec2(0.9, 7.0)) - 0.5) * 0.22;
        float ends = smoothstep(47.5, 46.5, abs(q.x) + brush * 6.0);
        float gaps = smoothstep(0.02, 0.06, abs(fract(q.x / 6.0 + 0.5) - 0.5) - 0.03);
        float stripe = smoothstep(0.5, 0.42, abs(side - 30.2) + brush) * ends * gaps;
        float thin = smoothstep(0.14, 0.08, abs(side - 31.15) + brush * 0.5) * ends;
        float worn = 0.78 + 0.22 * smoothstep(0.25, 0.5, noise2(q * vec2(1.4, 5.0)));
        paint = mix(paint, q.y < 0.0 ? uA : uB, stripe * worn);
        paint = mix(paint, uCream, thin * worn * 0.9);
        paint *= 0.97 + 0.06 * fine;
        diffuseColor.rgb = paint;`,
      );
  };
  return material;
}

/** Warm backdrop, the site's marigold, that meets the fog at the horizon. */
export function createSkyMaterial(horizon) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(horizon) },
      uTop: { value: new THREE.Color("#f7a413") },
      uCloud: { value: new THREE.Color("#fff0d6") },
    },
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uHorizon, uTop, uCloud;
      float puff(vec2 p, vec2 c, float r) { return smoothstep(r, r * 0.95, length((p - c) * vec2(1.0, 1.25))); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uHorizon, uTop, smoothstep(0.02, 0.4, d.y));
        // Flat painted clouds, repeated around the horizon
        float turn = atan(d.x, d.z) / 6.2831853 * 7.0;
        float id = floor(turn);
        vec2 p = vec2((fract(turn) - 0.5) * 0.9, d.y - 0.17 - 0.05 * sin(id * 2.4));
        float s = 0.75 + 0.25 * sin(id * 5.1);
        float c = max(max(puff(p, vec2(0.0, 0.02) * s, 0.06 * s), puff(p, vec2(0.075, 0.0) * s, 0.042 * s)), max(puff(p, vec2(-0.07, 0.0) * s, 0.045 * s), puff(p, vec2(0.13, -0.012) * s, 0.026 * s)));
        c *= smoothstep(-0.03 * s, -0.022 * s, p.y);
        gl_FragColor = vec4(mix(col, uCloud, c * 0.85), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
