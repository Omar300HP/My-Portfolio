// The stage behind a chapter: one transparent canvas pinned over flat colour grounds. Each scene names a
// model and a slot in the page; the model stands exactly where its slot is, so it can never cover text.
// Models gather out of points, a scan plane turns points into mesh and mesh into a painted solid.
import * as THREE from "three";
import {
  bodyFragment, bodyVertex, contourFragment, floorFragment, patchDepth, patchSolid,
  pointsFragment, pointsVertex, sheetFragment, sheetVertex, wireFragment, wireVertex,
} from "./shaders";
import { isPhone, loadShape, pointCount } from "./library";
import { receiptRows, scribble } from "./receiptLayout";
import { createArmy } from "./army";
import { createMarginLine } from "./marginObjects";

const DIST = 9.5;
const FOV = 28;
const FAR = -99;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x) => x * x * (3 - 2 * x);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const pop = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 1.9 * (x - 1) ** 3 + 0.9 * (x - 1) ** 2);

// How far the wire front and the solid front have travelled, as shares of the model.
const scanWithBand = (band) => (run) => {
  const front = run * (1.04 + band);
  return [front, front - band];
};

// Compile without blocking, then wait until the driver is done. three's own compileAsync keeps polling
// after the renderer is disposed and throws, so this one can be told to stop.
function prepare(renderer, object, camera, scene, stopped) {
  const list = [...renderer.compile(object, camera, scene)];
  return new Promise((resolve) => {
    const look = () => {
      if (stopped() || list.every((m) => renderer.properties.get(m).currentProgram?.isReady() ?? true)) resolve();
      else setTimeout(look, 12);
    };
    look();
  });
}

async function lightBox(renderer, stopped) {
  // A bright, neutral studio: big soft boxes for the paint, one tall window for the highlight.
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.5, 0.48, 0.46);
  const box = new THREE.PlaneGeometry(1, 1);
  // No normals, like the plane the filter draws with: otherwise three.js compiles a second shader on the spot.
  const bare = new THREE.PlaneGeometry(1, 1).deleteAttribute("normal");
  const made = [box, bare];
  const panel = (x, y, z, w, h, r, g, b) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
    const m = new THREE.Mesh(box, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    m.lookAt(0, 0, 0);
    room.add(m);
    made.push(mat);
  };
  panel(0.5, 6, 1.5, 5, 4, 6, 5.8, 5.4);
  panel(6, 2.2, 3, 1.5, 5, 9, 8.6, 8);
  panel(-6, 1.5, 3.5, 2, 5, 3.6, 3.6, 3.9);
  panel(4, 1, -5, 2, 5, 3, 2.8, 2.6);
  panel(0, -5, 1, 9, 6, 0.8, 0.66, 0.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  // The filter shader takes most of a second to compile. Let the driver do that in the background
  // where this version of three allows it; otherwise fromScene compiles it on the spot.
  if (pmrem._setSize && pmrem._allocateTargets) {
    pmrem._setSize(256);
    const spare = pmrem._allocateTargets();
    if (pmrem._ggxMaterial) {
      renderer.setRenderTarget(spare);
      const ready = prepare(renderer, new THREE.Mesh(bare, pmrem._ggxMaterial), new THREE.OrthographicCamera(), null, stopped);
      renderer.setRenderTarget(null);
      await ready;
    }
    if (stopped()) return null;
    spare.dispose();
  }
  const target = pmrem.fromScene(room, 0);
  pmrem.dispose();
  made.forEach((d) => d.dispose());
  return target;
}

function receiptTextures() {
  const W = 640, H = 1880;
  const paint = (draw) => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, W, H);
    draw(x);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  };
  const rows = receiptRows();
  const clean = paint((x) => {
    rows.forEach((r, k) =>
      r.words.forEach(([u, w], i) => {
        // Three of the amounts stand out: those are the prices that crept up.
        x.fillStyle = i === r.words.length - 1 && [4, 8, 11].includes(k) ? "#e2361f" : "#1b2150";
        x.beginPath();
        x.roundRect(u * W, (r.v - r.h / 2) * H, w * W, r.h * H, r.rule ? 1 : 7);
        x.fill();
      })
    );
  });
  clean.colorSpace = THREE.SRGBColorSpace;
  const hand = paint((x) => {
    x.strokeStyle = "#000";
    x.lineWidth = 3.6;
    x.lineCap = "round";
    rows.forEach((r, k) =>
      r.words.forEach(([u, w]) => {
        x.beginPath();
        for (let i = 0; i <= 90; i++) {
          const [a, b] = r.rule ? [u + (w * i) / 90, r.v] : scribble(u, w, r.v, r.h, i / 90, k + u * 7);
          if (i) x.lineTo(a * W, b * H);
          else x.moveTo(a * W, b * H);
        }
        x.stroke();
      })
    );
  });
  return { clean, hand };
}

export function supportsWebGL() {
  try {
    const probe = document.createElement("canvas").getContext("webgl2");
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(probe);
  } catch {
    return false;
  }
}

/**
 * scenes: [{ section, slot, texts, cfg }]; `again` means the reader has seen this chapter, so it returns fully formed
 * cfg: { shape, rot, sway, turn, n, band | scan(run), still, loose, fill, fillNarrow, box, centre, dot, light, line, wire, body,
 *        shade, floor, extras: [{ shape, rot, at, scale, rigid }], margin, advance }
 * onModel(i): scene i has its model, or never will
 */
export function createStage({ holder, scenes, reduced, again, hero, onTrack, onMargin, onModel, onLost, onRestored }) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  holder.appendChild(canvas);
  renderer.debug.checkShaderErrors = false; // asking for the log forces a wait on every link
  const phone = isPhone();
  const COUNT = pointCount();
  let dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 40);
  camera.position.z = DIST;
  camera.updateMatrixWorld();
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight(0xfff3e2, 2.3);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key, key.target, new THREE.HemisphereLight(0xffffff, 0xffd9b0, 0.35));

  const trash = [];
  const keep = (x) => (trash.push(x), x);
  // Points, wire and lines are drawn in display colours; the solid works in linear light.
  const flat = (hex) => new THREE.Color(hex).convertLinearToSRGB();

  /* points */
  const seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const noisePos = new Float32Array(COUNT * 4), noiseNor = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.45) * 1.75, y = Math.random() * 2 - 1;
    const s = Math.sqrt(1 - y * y);
    noisePos.set([Math.cos(a) * s * r, y * r, Math.sin(a) * s * r, 0], i * 4);
    noiseNor[i * 4 + 3] = 0.4 + Math.random() * 0.6;
  }
  const attrs = { noise: { pos: new THREE.BufferAttribute(noisePos, 4), nor: new THREE.BufferAttribute(noiseNor, 4) } };
  const cloudGeo = keep(new THREE.BufferGeometry());
  cloudGeo.setAttribute("position", attrs.noise.pos);
  cloudGeo.setAttribute("aPosA", attrs.noise.pos);
  cloudGeo.setAttribute("aNorA", attrs.noise.nor);
  cloudGeo.setAttribute("aPosB", attrs.noise.pos);
  cloudGeo.setAttribute("aNorB", attrs.noise.nor);
  cloudGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const vec = (n) => ({ value: n === 2 ? new THREE.Vector2() : n === 3 ? new THREE.Vector3() : new THREE.Vector4(0, 1, 0, FAR) });
  const pu = {
    uMatA: { value: new THREE.Matrix4() }, uMatB: { value: new THREE.Matrix4() }, uPlaneA: vec(4), uPlaneB: vec(4),
    uSpanA: vec(2), uMarch: vec(2), uFromA: { value: 0 }, uMix: { value: 0 }, uTime: { value: 0 }, uSize: { value: 2.4 }, uDist: { value: DIST },
    uAspect: { value: 1 }, uDrift: { value: reduced ? 0 : 0.012 }, uLoose: vec(2), uPointer: vec(3),
    uShield: { value: [0, 1, 2].map(() => new THREE.Vector4(9, 9, 9, 9)) },
    uDotA: { value: new THREE.Color() }, uDotB: { value: new THREE.Color() }, uLight: vec(2), uSplit: { value: -9 },
    uLineA: { value: new THREE.Color() }, uLineB: { value: new THREE.Color() },
  };
  const cloud = new THREE.Points(cloudGeo, keep(new THREE.ShaderMaterial({
    vertexShader: pointsVertex, fragmentShader: pointsFragment, uniforms: pu, transparent: true, depthWrite: false, toneMapped: false,
  })));
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  scene.add(cloud);

  /* plane glow and floor blots */
  const quad = (frag, uniforms) => {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.ShaderMaterial({
      vertexShader: sheetVertex, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    })));
    m.visible = false;
    scene.add(m);
    return m;
  };
  const sheet = quad(sheetFragment, { uAccent: { value: new THREE.Color() }, uFade: { value: 0 } });
  sheet.renderOrder = 7;
  const floor = quad(floorFragment, { uFade: { value: 0 }, uFoot: vec(2), uShade: { value: new THREE.Color() } });
  floor.renderOrder = -5;

  /* models */
  const blank = keep(new THREE.Data3DTexture(new Uint8Array([0]), 1, 1, 1));
  blank.format = THREE.RedFormat;
  blank.unpackAlignment = 1;
  blank.needsUpdate = true;
  const models = {};
  let studio = null, depthTarget = null;

  function solidFor(d, plane, band, accent) {
    const g = keep(new THREE.BufferGeometry());
    const put = (name, arr, size) => arr && g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    put("position", d.mesh.position, 3);
    put("normal", d.mesh.normal, 3);
    put("color", d.mesh.color, 3);
    put("aMat", d.mesh.mat, 2);
    put("aAo", d.mesh.ao, 1);
    put("uv", d.mesh.uv, 2);
    if (d.mesh.uv) g.setAttribute("uv2x", g.attributes.uv);
    g.setIndex(new THREE.BufferAttribute(d.mesh.index, 1));
    const paper = d.id === "receipt" ? receiptTextures() : null;
    if (paper) trash.push(paper.clean, paper.hand);
    const u = {
      uPlane: plane, uBand: band, uAccent: accent, uInverse: { value: new THREE.Matrix4() },
      uVolMin: vec(3), uVolSpan: { value: new THREE.Vector3(1, 1, 1) }, uHasVol: { value: 0 }, uVol: { value: blank },
    };
    if (d.volume) {
      const t = keep(new THREE.Data3DTexture(d.volume.bytes, ...d.volume.size));
      t.format = THREE.RedFormat;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      u.uVol.value = t;
      u.uVolMin.value.set(...d.volume.min);
      u.uVolSpan.value.set(...d.volume.span);
      u.uHasVol.value = 1;
    }
    const ceramic = d.id === "tooth" || d.id === "jaw";
    const mat = keep(patchSolid(new THREE.MeshPhysicalMaterial({
      vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 1, metalness: 1,
      clearcoat: paper ? 0 : ceramic ? 0.8 : 0.22, clearcoatRoughness: ceramic ? 0.13 : 0.3, map: paper ? paper.clean : null,
    }), u, { cap: !paper }));
    const solid = new THREE.Mesh(g, mat);
    solid.castShadow = solid.receiveShadow = true;
    solid.customDepthMaterial = keep(patchDepth(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), { uPlane: plane, uBand: band, uAccent: accent }));
    return { g, solid, u, paper };
  }

  function stand(o, order) {
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    o.renderOrder = order;
    o.visible = false;
    scene.add(o);
    return o;
  }

  function receive(d) {
    if (d.pos) attrs[d.id] = { pos: new THREE.BufferAttribute(d.pos, 4), nor: new THREE.BufferAttribute(d.nor, 4) };
    // Bounds, and a handful of outermost points for measuring the model along any direction.
    const v = new THREE.Vector3();
    const min = new THREE.Vector3(1e9, 1e9, 1e9), max = new THREE.Vector3(-1e9, -1e9, -1e9);
    const hull = Array.from({ length: 42 }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / 42, a = i * 2.39996, r = Math.sqrt(1 - y * y);
      return { k: -1e9, dir: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), p: new THREE.Vector3() };
    });
    const arr = d.mesh.position;
    const top = (d.top || []).flat();
    for (let i = 0; i < arr.length + top.length * 3; i += 9) {
      // Every third vertex is plenty; the heads of an army count too.
      const j = (i - arr.length) / 3;
      if (i < arr.length) v.set(arr[i], arr[i + 1], arr[i + 2]);
      else v.fromArray(top, Math.max(0, Math.floor(j / 3) * 3));
      min.min(v);
      max.max(v);
      for (const h of hull) {
        const k = h.dir.dot(v);
        if (k > h.k) {
          h.k = k;
          h.p.copy(v);
        }
      }
    }
    const model = { id: d.id, min, size: max.clone().sub(min), centre: min.clone().add(max).multiplyScalar(0.5), hull: hull.map((h) => h.p), at: again ? -99 : clock.t };
    models[d.id] = model;
    const plane = vec(4), band = { value: 0 }, accent = { value: new THREE.Color("#e2361f") }, display = { value: flat("#e2361f") };
    const { g, solid, u, paper } = solidFor(d, plane, band, accent);
    model.solid = stand(solid, 1);
    model.parts = [model.solid];
    Object.assign(model, { plane, band, accent, display, u });
    if (d.wire) {
      const look = { uBody: { value: new THREE.Color() }, uWireColor: { value: new THREE.Color() } };
      const raw = { uPlane: plane, uBand: band, uFade: { value: 1 }, uAccent: display, ...look };
      model.look = look;
      model.body = stand(new THREE.Mesh(g, keep(new THREE.ShaderMaterial({
        vertexShader: bodyVertex, fragmentShader: bodyFragment, side: THREE.DoubleSide, toneMapped: false,
        uniforms: { ...raw, uHasMap: { value: paper ? 1 : 0 }, uMap: { value: paper ? paper.hand : null } },
      }))), 0);
      const wireGeo = keep(new THREE.BufferGeometry());
      wireGeo.setAttribute("position", new THREE.BufferAttribute(d.wire, 3));
      model.wire = stand(new THREE.LineSegments(wireGeo, keep(new THREE.ShaderMaterial({
        vertexShader: wireVertex, fragmentShader: wireFragment, transparent: true, depthWrite: false, toneMapped: false,
        uniforms: { ...raw, uWire: { value: paper ? 0.3 : d.id === "tooth" ? 0.95 : 0.75 } },
      }))), 3);
      model.contour = stand(new THREE.Mesh(g, keep(new THREE.ShaderMaterial({
        vertexShader: bodyVertex, fragmentShader: contourFragment, uniforms: raw, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
      }))), 6);
      model.parts.push(model.body, model.wire, model.contour);
      model.dark = [model.body];
      model.ring = [model.contour];
      model.paint = [model.solid];
      if (d.units) {
        model.army = createArmy(d.units, { keep, stand, raw, mat: model.solid.material, depth: model.solid.customDepthMaterial });
        model.dark.push(...model.army.dark);
        model.ring.push(...model.army.ring);
        model.paint.push(...model.army.paint);
        model.parts.push(...model.army.dark, ...model.army.ring, ...model.army.paint);
      }
    }
    if (d.id === "tooth" && scenes.some((s) => s.cfg.margin)) {
      margin = createMarginLine({ scene, keep, reduced, invalidate: schedule });
      onMargin?.(marginApi);
    }
    warm(model);
    track();
    schedule();
  }

  // Compile a model's materials without stalling a frame, then let its scan begin.
  async function warm(model) {
    try {
      await studio;
      if (dead) return;
      const jobs = model.parts.map((o) => {
        const was = o.visible;
        o.visible = true;
        const job = prepare(renderer, o, camera, scene, stopped);
        o.visible = was;
        return job;
      });
      depthTarget ||= keep(new THREE.WebGLRenderTarget(4, 4));
      renderer.setRenderTarget(depthTarget);
      jobs.push(prepare(renderer, new THREE.Mesh(model.solid.geometry, model.solid.customDepthMaterial), camera, scene, stopped));
      renderer.setRenderTarget(null);
      await Promise.all(jobs);
      if (dead) return;
    } catch {
      // Falls back to compiling on first use.
    }
    model.warmAt = again ? -99 : clock.t;
    if (!running) report(-1, 1);
    schedule();
  }

  // A scene in view has its model once it has been drawn there; one further on, once nothing is left to wait for.
  const told = new Set();
  const tell = (i) => {
    if (dead || told.has(i)) return;
    told.add(i);
    onModel?.(i);
  };
  function report(at, born) {
    if (told.size === scenes.length) return;
    scenes.forEach((s, i) => {
      if (models[s.cfg.shape]?.warmAt !== undefined && (i !== at || born >= 0.5)) tell(i);
    });
  }

  /* state */
  const clock = { t: 0, last: 0 };
  const view = { w: 1, h: 1, W: 1, H: 1 };
  const pointer = { x: 9, y: 9, tx: 9, ty: 9, power: 0, target: 0, px: 0, py: 0 };
  const heroScan = { value: again ? scenes[0].cfg.rest || 0 : 0, goal: null, since: 0 };
  const look = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  let margin = null;
  let running = false, ready = false, dead = false, lost = false, raf = 0;
  let linked = true, settled = !again, lastPair = "", frames = 0, slow = 0;
  let home = { left: 0, top: 0 };

  const stopped = () => dead || lost;

  const makePose = () => ({
    m: new THREE.Matrix4(), q: new THREE.Quaternion(), pos: new THREE.Vector3(), centre: new THREE.Vector3(), scale: 1,
    n: new THREE.Vector3(0, 1, 0), front: 0, back: 0, plane: new THREE.Vector4(0, 1, 0, FAR), c0: FAR, ext: 1, band: 0,
  });
  scenes.forEach((s) => Object.assign(s, {
    pose: makePose(), soft: 0, run: 0, cx: 0, cy: 0, w: 1, h: 1, mix: 0,
    dot: flat(s.cfg.dot), line: flat(s.cfg.line || "#e2361f"), lineLinear: new THREE.Color(s.cfg.line || "#e2361f"),
    wire: flat(s.cfg.wire || s.cfg.dot), body: flat(s.cfg.body), shade: flat(s.cfg.shade),
    scan: s.cfg.scan || scanWithBand(s.cfg.band ?? 0.2),
  }));
  const blend = makePose(), noise = makePose();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), sc = new THREE.Vector3(), tmp = new THREE.Matrix4();
  const lay = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight;
    if (!w || !h || (w === view.w && h === view.h)) return;
    view.w = w;
    view.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.H = 2 * DIST * Math.tan((FOV * Math.PI) / 360);
    view.W = view.H * camera.aspect;
    linked = window.matchMedia("(min-width: 820px)").matches && !reduced;
    pu.uAspect.value = camera.aspect;
    pu.uSize.value = (phone ? 2.4 : Math.max(2, (h / 900) * 2.35)) * dpr;
    track();
    schedule();
  }

  function measure() {
    const box = canvas.getBoundingClientRect();
    home = box;
    for (const s of scenes) {
      const r = s.slot.getBoundingClientRect(), t = s.section.getBoundingClientRect();
      s.cx = r.left + r.width / 2 - box.left;
      s.cy = r.top + r.height / 2 - box.top;
      s.w = r.width;
      s.h = r.height;
      s.top = t.top - box.top;
      s.tall = t.height;
    }
  }

  const fits = new Map();
  function fit(model, cfg) {
    if (fits.has(cfg)) return fits.get(cfg);
    q.setFromEuler(e.set(...cfg.rot));
    let w = 0, h = 0;
    for (const p of model.hull) {
      v3.copy(p).sub(model.centre).applyQuaternion(q);
      w = Math.max(w, Math.abs(v3.x));
      h = Math.max(h, Math.abs(v3.y));
    }
    const r = cfg.box || [w * 2, h * 2];
    fits.set(cfg, r);
    return r;
  }

  function pose(k) {
    const s = scenes[k], { cfg, pose: p } = s;
    const model = models[cfg.shape];
    p.pos.set((s.cx / view.w - 0.5) * view.W, (0.5 - s.cy / view.h) * view.H, 0);
    if (!model) return p;
    const [bw, bh] = fit(model, cfg);
    p.scale = Math.min(((s.w / view.w) * view.W) / bw, ((s.h / view.h) * view.H) / bh) * ((view.w < 820 && cfg.fillNarrow) || cfg.fill || 0.94);
    const t = reduced ? 0 : clock.t;
    const edit = cfg.margin ? 1 : 0;
    const still = edit ? 0.0 : 1;
    e.set(
      cfg.rot[0] - pointer.py * 0.04 * still + look.pitch * edit,
      cfg.rot[1] + (Math.sin(t * 0.32 + k) * (cfg.sway || 0) + pointer.px * 0.1) * still + (cfg.turn || 0) * (s.run - 0.5) + look.yaw * edit,
      cfg.rot[2]
    );
    p.q.setFromEuler(e);
    if (cfg.centre) p.centre.set(...cfg.centre);
    else p.centre.copy(model.centre);
    p.n.set(...(cfg.n || [0, 1, 0])).normalize();
    const warmth = model.warmAt === undefined ? 0 : reduced ? 1 : ease(clamp((clock.t - model.warmAt) / 0.7));
    let front, back;
    if (reduced && !cfg.hero) [front, back] = cfg.still || [2, 2];
    else if (cfg.hero) [front, back] = heroFronts(s);
    else [front, back] = s.scan(ease(s.run));
    p.front = front * warmth;
    p.back = back * warmth;
    settlePose(p, model);
    return p;
  }

  // From the plain numbers of a pose to its matrix and plane.
  function settlePose(p, model) {
    p.m.compose(p.pos, p.q, sc.setScalar(p.scale)).multiply(tmp.makeTranslation(-p.centre.x, -p.centre.y, -p.centre.z));
    let lo = Infinity, hi = -Infinity;
    for (const h of model.hull) {
      const k = v3.copy(h).applyMatrix4(p.m).dot(p.n);
      lo = Math.min(lo, k);
      hi = Math.max(hi, k);
    }
    const pad = (hi - lo) * 0.025;
    p.c0 = lo - pad;
    p.ext = hi - lo + pad * 2;
    p.band = Math.max(0, p.front - p.back) * p.ext;
    p.plane.set(p.n.x, p.n.y, p.n.z, p.c0 + p.front * p.ext);
  }

  function mixPose(a, b, t, model) {
    blend.pos.lerpVectors(a.pos, b.pos, t);
    const u = ease(t);
    blend.centre.lerpVectors(a.centre, b.centre, u);
    blend.q.slerpQuaternions(a.q, b.q, u);
    blend.scale = lerp(a.scale, b.scale, u);
    blend.n.lerpVectors(a.n, b.n, u).normalize();
    // The fronts carry on from where they were instead of starting again.
    blend.front = lerp(Math.min(a.front, 1.05), Math.min(b.front, 1.05), u);
    blend.back = lerp(clamp(a.back, -0.05, 1.05), clamp(b.back, -0.05, 1.05), u);
    settlePose(blend, model);
    return blend;
  }

  function loosePose(s) {
    noise.pos.copy(s.pose.pos);
    noise.scale = Math.min((s.h / view.h) * view.H, (s.w / view.w) * view.W) * 0.27;
    noise.m.compose(noise.pos, q.identity(), sc.setScalar(noise.scale));
    noise.plane.set(0, 1, 0, FAR);
    noise.c0 = FAR;
    noise.ext = 1;
    noise.front = noise.back = 0;
    return noise;
  }

  // The page's slider lines up with the tooth's projected width, centered under the resting model.
  function track() {
    const s = scenes[0];
    if (!onTrack || !s.cfg.hero || !models[s.cfg.shape]) return;
    measure();
    const p = pose(0);
    const model = models[s.cfg.shape];
    p.q.setFromEuler(e.set(...s.cfg.rot));
    settlePose(p, model);
    const x = (w) => ((p.pos.x + (w - p.n.x * p.pos.x - p.n.y * p.pos.y) / p.n.x) / view.W + 0.5) * view.w - s.cx + s.w / 2;
    const from = x(p.c0), tall = x(p.c0 + p.ext) - from;
    let minX = Infinity, maxX = -Infinity;
    for (const h of model.hull) {
      v3.copy(h).applyMatrix4(p.m).project(camera);
      const sx = ((v3.x + 1) / 2) * view.w - s.cx + s.w / 2;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
    }
    const [left, right] = onTrack(minX, maxX) || [];
    if (right > left && tall) s.rail = [(left - from) / tall, (right - left) / tall];
  }

  // Where the page has no room for the whole track, the plane goes where the handle is, and makes up
  // the difference at the ends, off the tooth.
  function heroFronts(s) {
    const v = heroScan.value, [front, back] = s.scan(v);
    if (!s.rail) return [front, back];
    let at = s.rail[0] + v * s.rail[1];
    at = lerp(at, front, Math.max(clamp((v - 0.86) / 0.14), clamp(1 - v / 0.08)));
    return [at, at - (front - back)];
  }

  function showModel(s, p) {
    const model = models[s.cfg.shape];
    if (!model || model.warmAt === undefined || p.front < 0.004) return;
    const done = p.back > 1.001;
    for (const o of model.parts) {
      o.visible = true;
      o.matrix.copy(p.m);
      o.matrixWorldNeedsUpdate = true;
    }
    const off = (list) => list.forEach((o) => (o.visible = false));
    if (done) {
      off(model.dark);
      off(model.ring);
      model.wire.visible = false;
    }
    if (p.back <= -0.001) off(model.paint);
    model.plane.value.copy(p.plane);
    model.band.value = p.band;
    model.accent.value.copy(s.lineLinear);
    model.display.value.copy(s.line);
    model.look.uBody.value.copy(s.body);
    model.look.uWireColor.value.copy(s.wire);
    model.u.uInverse.value.copy(p.m).invert();
    if (p.front > 1.001) off(model.ring);
    model.army?.march(s.advance, reduced ? 0 : clock.t);
    if (p.front > 0.02 && p.front < 0.99) {
      sheet.visible = true;
      sheet.position.copy(p.pos).addScaledVector(p.n, p.plane.w - p.pos.dot(p.n));
      sheet.quaternion.setFromUnitVectors(v3.set(0, 0, 1), p.n);
      sheet.scale.setScalar(p.ext * 1.7);
      sheet.material.uniforms.uAccent.value.copy(s.line);
      sheet.material.uniforms.uFade.value = clamp(p.front * 6) * clamp((1 - p.front) * 6);
    }
  }

  function light(s, p) {
    const model = models[s.cfg.shape];
    key.position.copy(p.pos).add(v3.set(3.0, 5.4, 4.6));
    key.target.position.copy(p.pos);
    const wide = s.cfg.extras ? 1.9 : 0.58;
    const r = p.scale * model.size.length() * wide;
    const c = key.shadow.camera;
    if (Math.abs(c.right - r) > 0.02) {
      c.left = c.bottom = -r;
      c.right = c.top = r;
      c.near = 1;
      c.far = 17;
      c.updateProjectionMatrix();
    }
  }

  function ground(s, p, amount) {
    const f = s.cfg.floor;
    if (!f || amount < 0.01) return;
    floor.visible = true;
    floor.position.set(f.x ?? p.centre.x, f.y, f.z ?? p.centre.z).applyMatrix4(p.m);
    floor.quaternion.copy(p.q).multiply(lay);
    floor.scale.setScalar(p.scale * f.r * 4);
    floor.material.uniforms.uFoot.value.set(0.5, 0.5 * (f.flat ?? 1));
    floor.material.uniforms.uShade.value.copy(s.shade);
    floor.material.uniforms.uFade.value = clamp(amount);
  }

  // Things that keep the main model company: the viewer window, the jaw.
  function company(k, presence, p) {
    for (const x of scenes[k].cfg.extras || []) {
      const model = models[x.shape];
      if (!model || model.warmAt === undefined) continue;
      const a = pop(clamp(presence));
      if (a <= 0.002) continue;
      const o = model.solid;
      o.visible = true;
      if (x.rigid) o.matrix.copy(p.m).multiply(tmp.makeScale(a, a, a));
      else {
        q.setFromEuler(e.set(x.rot[0], x.rot[1] + Math.sin((reduced ? 0 : clock.t) * 0.3) * 0.03 + pointer.px * 0.05, x.rot[2]));
        v4.set(...x.at).multiplyScalar(p.scale).add(p.pos);
        o.matrix.compose(v4, q, sc.setScalar(p.scale * x.scale * a));
      }
      o.matrixWorldNeedsUpdate = true;
      model.plane.value.set(0, 1, 0, 99);
      model.band.value = 0;
    }
  }

  function updateHero(dt) {
    const s = scenes[0];
    if (!s.cfg.hero) return;
    const rest = s.cfg.rest ?? 0.62;
    if (heroScan.goal !== null) heroScan.value = reduced ? heroScan.goal : damp(heroScan.value, heroScan.goal, 10, dt);
    else if (reduced) heroScan.value = rest;
    else {
      const model = models[s.cfg.shape];
      const seen = model && model.warmAt !== undefined && s.soft > 0.97;
      heroScan.since = seen ? heroScan.since + dt : 0;
      const t = heroScan.since;
      const goal = !seen ? heroScan.value : rest + Math.sin((t - 2.2) * 0.4) * 0.09 * clamp(t - 2.2) + pointer.px * 0.05;
      heroScan.value = damp(heroScan.value, goal, 2.2, dt);
    }
    hero?.(heroScan.value, linked && scenes[1]?.soft > 0.02);
  }

  function frame(now) {
    raf = 0;
    if (dead || lost || !running) return;
    const dt = Math.min(0.05, clock.last ? (now - clock.last) / 1000 : 0.016);
    if (clock.last && !reduced) pace(now - clock.last);
    clock.last = now;
    clock.t += dt;
    pointer.x = damp(pointer.x, pointer.tx, 10, dt);
    pointer.y = damp(pointer.y, pointer.ty, 10, dt);
    pointer.power = damp(pointer.power, pointer.target, pointer.target ? 6 : 2.2, dt);
    look.yaw = reduced ? look.toYaw : damp(look.yaw, look.toYaw, 14, dt);
    look.pitch = reduced ? look.toPitch : damp(look.pitch, look.toPitch, 14, dt);

    measure();
    const vh = view.h;
    let at = 0;
    scenes.forEach((s, k) => {
      const glide = linked && k > 0 && scenes[k - 1].cfg.shape === s.cfg.shape;
      let want, run;
      if (reduced) {
        want = s.cy < vh * 1.0 ? 1 : 0;
        run = 0.5;
      } else if (linked) {
        // A slot low in its frame counts as if it stood in the middle, or it would never fully arrive.
        const cy = Math.min(s.cy, s.top + vh * 0.5);
        want = glide ? (1.5 * vh - cy) / vh : (1.28 * vh - cy) / (0.76 * vh);
        run = (0.1 * vh - s.top) / Math.max(vh * 0.4, s.tall - vh) / 0.72;
      } else {
        want = (1.15 * vh - s.cy) / (0.4 * vh);
        run = (0.82 * vh - s.cy) / (0.42 * vh);
      }
      s.soft = reduced || !settled ? clamp(want) : damp(s.soft, clamp(want), glide ? 30 : 11, dt);
      if (Math.abs(s.soft - clamp(want)) < 0.003) s.soft = clamp(want);
      s.run = reduced ? run : !settled ? clamp(run) : damp(s.run, clamp(run), 9, dt);
      s.advance = s.cfg.advance && models[s.cfg.shape]?.army ? s.cfg.advance * ease(clamp((s.run - 0.45) / 0.55)) : 0;
      if (s.soft > 0.001) at = k;
    });
    settled = true;
    updateHero(dt);

    const S = scenes[at], prev = scenes[at - 1];
    const glide = linked && prev && prev.cfg.shape === S.cfg.shape;
    const model = models[S.cfg.shape];
    for (const id in models) models[id].parts.forEach((o) => (o.visible = false));
    sheet.visible = floor.visible = false;
    if (margin) margin.hide();

    let A, B, idA, idB, sA = S, sB = S, m, from = 0, current = null;
    // A model that has only just been built gathers from where the loose points are.
    const born = !model ? 0 : reduced ? 1 : clamp((clock.t - model.at) / 1.5);
    const P = pose(at);
    if (glide) {
      const mix = S.soft;
      const Pa = pose(at - 1);
      const now = model ? mixPose(Pa, P, mix, model) : P;
      A = B = now;
      idA = idB = model ? S.cfg.shape : "noise";
      m = 0;
      if (born < 1) {
        A = loosePose(S);
        A.pos.copy(now.pos);
        idA = "noise";
        m = ease(born);
      }
      sA = mix < 0.5 ? prev : S;
      sB = sA;
      if (model && born >= 1) {
        showModel(sA, now);
        light(S, now);
        company(at - 1, 1 - mix * 2.2, now);
        company(at, (mix - 0.55) / 0.45, now);
        ground(sA, now, Math.abs(mix - 0.5) * 2);
        if (margin && (S.cfg.margin || S.cfg.marginDraw || prev.cfg.marginDraw)) {
          const drawn = S.cfg.marginDraw ? (mix >= 0.98 ? ease(clamp(S.run * 1.3)) : 0) : 1;
          margin.show(now.m, drawn, S.cfg.marginDraw ? pop(clamp(S.run * 4 - 2.8)) : 1, Boolean(S.cfg.margin) && mix > 0.97);
        }
      }
      current = now;
    } else {
      const fromNoise = !prev || !linked || !models[prev.cfg.shape];
      m = S.soft;
      idB = model ? S.cfg.shape : "noise";
      if (fromNoise || born < 1) {
        A = loosePose(S);
        idA = "noise";
        m = Math.min(m, ease(born));
        if (prev && linked && m < 0.5) sA = prev;
      } else {
        A = pose(at - 1);
        idA = prev.cfg.shape;
        sA = prev;
        from = A.front / (1 + (A.front - A.back) + 0.04);
        if (m < 0.5 && m < 1) {
          // Run the plane back over what is leaving; it comes apart as it goes.
          const k = 1 - clamp(m / 0.5);
          const width = A.front - A.back;
          A.front *= k;
          A.back = Math.min(A.back, A.front - width * Math.min(1, k * 4));
          if (width > 0 || k < 1) A.back = Math.min(A.back, A.front - 0.16 * clamp(m * 12));
          settlePose(A, models[idA]);
          if (m === 0) A.back = A.front;
          showModel(prev, A);
          light(prev, A);
          ground(prev, A, k);
        }
      }
      B = P;
      if (model && born >= 1 && m > 0.995) {
        showModel(S, P);
        light(S, P);
        ground(S, P, clamp(P.front * 1.4));
        if (margin && (S.cfg.margin || S.cfg.marginDraw)) margin.show(P.m, S.cfg.marginDraw && !reduced ? ease(clamp(S.run * 1.4)) : 1, 1, Boolean(S.cfg.margin));
        company(at, S.cfg.extras ? (reduced ? 1 : clamp(S.run * 3)) : 0, P);
      } else if (m > 0.6) {
        B = P;
        B.front *= clamp((m - 0.9) * 10);
        B.back = Math.min(B.back, B.front);
      }
      current = P;
    }

    const pair = `${idA}>${idB}`;
    if (pair !== lastPair) {
      lastPair = pair;
      cloudGeo.setAttribute("position", attrs[idA].pos);
      cloudGeo.setAttribute("aPosA", attrs[idA].pos);
      cloudGeo.setAttribute("aNorA", attrs[idA].nor);
      cloudGeo.setAttribute("aPosB", attrs[idB].pos);
      cloudGeo.setAttribute("aNorB", attrs[idB].nor);
    }
    pu.uMatA.value.copy(A.m);
    pu.uMatB.value.copy(B === S.pose && !model ? loosePose(S).m : B.m);
    pu.uPlaneA.value.copy(A.plane);
    pu.uPlaneB.value.copy(B.plane);
    pu.uSpanA.value.set(A.c0, A.ext);
    pu.uFromA.value = clamp(from);
    pu.uMix.value = m;
    pu.uTime.value = reduced ? 3 : clock.t;
    pu.uMarch.value.set(sA.advance || 0, sB.advance || 0);
    pu.uLoose.value.set(sA.cfg.loose || 0, sB.cfg.loose || 0);
    pu.uPointer.value.set(pointer.x, pointer.y, pointer.power);
    pu.uDotA.value.copy((prev || S).dot);
    pu.uDotB.value.copy(S.dot);
    pu.uLight.value.set((prev || S).cfg.light ? 1 : 0, S.cfg.light ? 1 : 0);
    pu.uSplit.value = prev ? 1 - (S.top / vh) * 2 : 9;
    pu.uLineA.value.copy(sA.line);
    pu.uLineB.value.copy(sB.line);
    cloud.visible = !(glide && A.back > 1.001 && B.back > 1.001) && !(m > 0.995 && P.back > 1.001 && !S.cfg.streams);

    shield(at);
    const zoom = margin && current && S.cfg.margin ? margin.loupe : null;
    if (zoom?.on) drawLoupe(zoom);
    renderer.render(scene, camera);
    report(at, born);
    if (margin && margin.live) margin.report(view, home);
    if (!reduced || Math.abs(look.yaw - look.toYaw) > 1e-4 || margin?.moving) schedule();
  }

  // A second, closer look at the point being moved, copied into a small canvas beside the finger.
  function drawLoupe(z) {
    const size = z.size, close = 2.3;
    const w = size / close;
    camera.setViewOffset(view.w, view.h, z.x - w / 2, z.y - w / 2, w, w);
    renderer.setViewport(0, view.h - size, size, size);
    renderer.setScissor(0, view.h - size, size, size);
    renderer.setScissorTest(true);
    cloud.visible = false;
    margin.shrink(true);
    renderer.render(scene, camera);
    margin.shrink(false);
    const c = z.canvas, px = Math.round(size * dpr);
    if (c.width !== px) c.width = c.height = px;
    const g = c.getContext("2d");
    g.fillStyle = z.ground;
    g.fillRect(0, 0, px, px);
    g.drawImage(canvas, 0, 0, px, px, 0, 0, px, px);
    camera.clearViewOffset();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, view.w, view.h);
  }

  // Points thin out behind text, wherever the text is at that moment.
  function shield(at) {
    let k = 0;
    for (let j = Math.max(0, at - 1); j <= at && k < 3; j++)
      for (const el of scenes[j].texts) {
        if (k >= 3) break;
        const r = el.getBoundingClientRect();
        const l = r.left - home.left, t = r.top - home.top;
        pu.uShield.value[k++].set((l / view.w) * 2 - 1, 1 - ((t + r.height) / view.h) * 2, ((l + r.width) / view.w) * 2 - 1, 1 - (t / view.h) * 2);
      }
    for (; k < 3; k++) pu.uShield.value[k].set(9, 9, 9, 9);
  }

  // Slow machine: draw fewer pixels, then fewer points.
  function pace(ms) {
    if (ms > 200) return;
    frames++;
    slow += ms;
    if (frames < 90) return;
    const avg = slow / frames;
    frames = slow = 0;
    if (avg < 26 || clock.t < 6) return;
    if (dpr > 1) {
      dpr = Math.max(1, dpr - 0.35);
      renderer.setPixelRatio(dpr);
      view.w = 0;
      resize();
    } else if (cloudGeo.drawRange.count > COUNT * 0.5) cloudGeo.setDrawRange(0, Math.floor(COUNT * 0.5));
  }

  function schedule() {
    if (!raf && ready && running && !dead && !lost) raf = requestAnimationFrame(frame);
  }

  /* what the margin line editor may do */
  const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
  const marginApi = {
    get line() {
      return margin;
    },
    // Client pixels to a ray in the tooth's own space.
    ray(x, y) {
      const box = canvas.getBoundingClientRect();
      const nx = ((x - box.left) / view.w) * 2 - 1, ny = 1 - ((y - box.top) / view.h) * 2;
      tmp.copy(margin.matrix).invert();
      ray.o.copy(camera.position).applyMatrix4(tmp);
      ray.d.set(nx, ny, 0.5).unproject(camera).applyMatrix4(tmp).sub(ray.o).normalize();
      return [ray.o.toArray(), ray.d.toArray()];
    },
    screen(p) {
      const box = canvas.getBoundingClientRect();
      v3.set(p[0], p[1], p[2]).applyMatrix4(margin.matrix).project(camera);
      return [((v3.x + 1) / 2) * view.w + box.left, ((1 - v3.y) / 2) * view.h + box.top];
    },
    eye() {
      return v3.copy(camera.position).applyMatrix4(tmp.copy(margin.matrix).invert()).toArray();
    },
    turn(dx, dy) {
      look.toYaw += dx * 0.0085;
      look.toPitch = clamp(look.toPitch + dy * 0.006, -0.75, 0.75);
      schedule();
    },
    // Bring a surface point round to the front.
    face(p) {
      const s = scenes.find((x) => x.cfg.margin);
      const want = -Math.atan2(p[0], p[2]) - s.cfg.rot[1] - (s.cfg.turn || 0) * (s.run - 0.5);
      look.toYaw += Math.atan2(Math.sin(want - look.toYaw), Math.cos(want - look.toYaw));
      schedule();
    },
    home() {
      look.toYaw = Math.atan2(Math.sin(look.toYaw), Math.cos(look.toYaw));
      look.yaw = Math.atan2(Math.sin(look.yaw), Math.cos(look.yaw));
      look.toYaw = look.toPitch = 0;
      schedule();
    },
    schedule,
  };

  /* events */
  const onScroll = () => schedule();
  const onMove = (ev) => {
    const x = ((ev.clientX - home.left) / view.w) * 2 - 1, y = 1 - ((ev.clientY - home.top) / view.h) * 2;
    if (pointer.x > 5) {
      pointer.x = x;
      pointer.y = y;
    }
    pointer.tx = x;
    pointer.ty = y;
    if (reduced) return;
    pointer.px = clamp(x, -1, 1);
    pointer.py = clamp(y, -1, 1);
    pointer.target = 1;
  };
  const onLeave = () => (pointer.target = 0);
  const onUp = (ev) => ev.pointerType !== "mouse" && onLeave();
  const onContextLost = (ev) => {
    ev.preventDefault();
    if (dead) return;
    lost = true;
    onLost?.();
  };
  const onContextBack = () => {
    lost = false;
    clock.last = 0;
    onRestored?.();
    schedule();
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onLeave, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextBack);
  const observer = new ResizeObserver(() => {
    resize();
    track();
    schedule();
  });
  observer.observe(holder);
  scenes.forEach((s) => observer.observe(s.slot));
  resize();

  studio = lightBox(renderer, stopped).then((target) => {
    if (!target || dead) {
      target?.dispose();
      return;
    }
    trash.push(target);
    scene.environment = target.texture;
  });
  const go = () => {
    ready = true;
    schedule();
  };
  prepare(renderer, scene, camera, null, stopped).then(go, go);

  // Load what the reader is looking at, then what comes next, then the rest.
  (async () => {
    const left = new Set(scenes.flatMap((s) => [s.cfg.shape, ...(s.cfg.extras || []).map((x) => x.shape)]));
    while (left.size && !dead) {
      measure();
      let i = scenes.findIndex((s) => s.top + s.tall > view.h * 0.5);
      if (i < 0) i = scenes.length - 1;
      const order = [...scenes.slice(i), ...scenes.slice(0, i).reverse()].flatMap((s) => [s.cfg.shape, ...(s.cfg.extras || []).map((x) => x.shape)]);
      const id = order.find((x) => left.has(x));
      left.delete(id);
      try {
        const d = await loadShape(id);
        if (!dead) receive(d);
      } catch {
        // Without this model the scene keeps its loose points.
        scenes.forEach((s, i) => s.cfg.shape === id && tell(i));
      }
      await new Promise((r) => setTimeout(r, 16));
    }
  })();

  return {
    setScan(v) {
      heroScan.goal = clamp(v);
      schedule();
    },
    setRunning(on) {
      running = on;
      clock.last = 0;
      schedule();
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      onMargin?.(null);
      // First, because after a lost and restored context the old objects cannot be deleted one by one
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      trash.forEach((d) => d.dispose());
      key.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
