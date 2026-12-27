// Renderer, light, camera and scroll choreography. Plain three.js, no React in here.
import * as THREE from "three";
import { CLOSED, EXPLODED, FIRST_LAYER, LAST_LAYER, OPEN, framesFor } from "./layout";
import { ASSEMBLED, BASE, DEPTH, HEIGHTS, WIDTH, loadMachine } from "./machine";

const FOV = 24;
const SPREAD = 0.98; // gap between layers in the exploded view
const FOCUS_GAP = 5.6; // gap while one layer is in view, so its neighbours leave the frame
const DOME_LIFT = 0.48;

export const LAYER_IDS = ["interface", "3d", "ai", "api", "data"];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

// Camera angle per station, plus the vertical span [bottom, top] the camera must fit.
const layerSpan = (i, lift = 0) => {
  const y = BASE[i] + FOCUS_GAP * (4 - i);
  return [y - (i === 4 ? 0.1 : 0), y + HEIGHTS[i] + lift];
};
const POSES = [
  { yaw: 0.56, pitch: 0.42, span: null },
  { yaw: 0.62, pitch: 0.4, span: null },
  { yaw: 0.3, pitch: 0.82, span: layerSpan(0, 0.12) },
  { yaw: -0.42, pitch: 0.5, span: layerSpan(1, DOME_LIFT) },
  { yaw: 0.5, pitch: 0.78, span: layerSpan(2) },
  { yaw: -0.36, pitch: 0.74, span: layerSpan(3) },
  { yaw: 0.46, pitch: 0.62, span: layerSpan(4) },
  { yaw: -0.5, pitch: 0.42, span: null },
];

function studio() {
  // A light box: big soft sources over a floor that bounces a little warm light into the metal.
  const scene = new THREE.Scene();
  const things = [];
  const add = (geometry, color, strength, x, y, z, look) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(strength);
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    if (look) m.lookAt(0, 0, 0);
    scene.add(m);
    things.push(geometry, material);
  };
  add(new THREE.SphereGeometry(20, 32, 16), "#d2cdc4", 0.55, 0, 0, 0);
  add(new THREE.CircleGeometry(19, 32).rotateX(-Math.PI / 2), "#f0dcb8", 0.6, 0, -5, 0);
  add(new THREE.PlaneGeometry(13, 9), "#ffffff", 5.2, -3, 11, 2, true);
  add(new THREE.PlaneGeometry(4, 12), "#ffffff", 6.5, -13, 4, 6, true);
  add(new THREE.PlaneGeometry(2.2, 12), "#ffffff", 7, 13, 5, 3, true);
  add(new THREE.PlaneGeometry(14, 2), "#ffffff", 3.4, 0, 5, -14, true);
  // Low cards: upright metal seen from above reflects what is near the floor
  add(new THREE.PlaneGeometry(4.5, 2.4), "#ffffff", 3.2, -7, -3.4, 9, true);
  add(new THREE.PlaneGeometry(3, 2.4), "#ffffff", 2.6, 10, -3.6, 4, true);
  add(new THREE.PlaneGeometry(7, 4), "#26292c", 1, 6, 8, 11, true);
  // A graded card above and behind: flat metal tops pick up its sweep instead of one even grey.
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 4;
  const g = c.getContext("2d");
  const sweep = g.createLinearGradient(0, 0, 512, 0);
  [0.12, 0.3, 1, 0.5, 0.16, 0.42, 1, 0.75, 0.25, 0.1].forEach((v, i, all) => {
    const x = Math.round(255 * v);
    sweep.addColorStop(i / (all.length - 1), `rgb(${x},${x},${x})`);
  });
  g.fillStyle = sweep;
  g.fillRect(0, 0, 512, 4);
  const map = new THREE.CanvasTexture(c);
  things.push(map);
  add(new THREE.PlaneGeometry(26, 13), "#ffffff", 1.25, 0, 10.5, -10, true);
  things[things.length - 1].map = map;
  return { scene, dispose: () => things.forEach((t) => t.dispose()) };
}

// Compile without blocking and wait until the driver is done. three's own compileAsync keeps polling
// after the renderer is disposed, and throws; this one can be told to stop.
function prepare(renderer, scene, camera, stopped) {
  const materials = [...renderer.compile(scene, camera)];
  return new Promise((resolve) => {
    const look = () => {
      if (stopped() || materials.every((m) => renderer.properties.get(m).currentProgram?.isReady() ?? true)) resolve();
      else setTimeout(look, 12);
    };
    look();
  });
}

// Compile the environment shaders in the background. Without this the first use blocks scrolling
// for a second or more on some drivers. If three changes its internals, this quietly does nothing.
async function warm(renderer, pmrem, camera, stopped) {
  if (!pmrem._setSize || !pmrem._allocateTargets) return;
  pmrem._setSize(256);
  pmrem._allocateTargets().dispose();
  const mesh = pmrem._lodMeshes && pmrem._lodMeshes[1];
  if (!mesh || !pmrem._ggxMaterial) return;
  const scene = new THREE.Scene();
  const before = mesh.material;
  mesh.material = pmrem._ggxMaterial;
  scene.add(mesh);
  renderer.setRenderTarget(pmrem._pingPongRenderTarget);
  const compiled = prepare(renderer, scene, camera, stopped);
  renderer.setRenderTarget(null);
  await compiled;
  scene.remove(mesh);
  mesh.material = before;
}

export async function createStage({ canvas, font, names, reduced, isGone, onStation, onFrame, onDrawn, onLost }) {
  const machine = await loadMachine({ font, names });
  if (isGone()) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
  const abandon = () => {
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    return null;
  };
  const pmrem = new THREE.PMREMGenerator(renderer);
  const lost = () => renderer.getContext().isContextLost();
  const stopped = () => isGone() || lost();
  await warm(renderer, pmrem, camera, stopped);
  if (isGone()) return abandon();
  if (lost()) throw new Error("WebGL context lost");
  const box = studio();
  const env = pmrem.fromScene(box.scene);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.72;
  box.dispose();
  pmrem.dispose();

  scene.add(machine.root);

  const key = new THREE.DirectionalLight("#fff0da", 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 30 });
  key.shadow.radius = 10;
  key.shadow.blurSamples = 18;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);

  // Ground: a real shadow plus a soft contact shadow, both drawn over the flat page colour.
  const floor = new THREE.Group();
  const cast = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ color: "#8a4a12", opacity: 0.4 })
  );
  cast.receiveShadow = true;
  const blob = shadowBlob();
  floor.add(cast, blob);
  scene.add(floor);

  let width = 1;
  let height = 1;
  let frames = framesFor(1440, 900);
  let station = 0; // damped position along the stations
  let wanted = 0;
  let manual = 0; // hand control, 0..1
  let manualShown = reduced ? 0 : 0.62; // the machine closes itself on arrival
  let active = -1;
  let lastScreen = -1;
  let lastTime = 0;
  let time = 1.6;
  let spin = 0;
  let raf = 0;
  let running = false;
  let dead = false;
  let drawn = false;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const span = [0, 0];
  const v = new THREE.Vector3();
  const points = {};
  const keys = Object.keys(machine.anchors);
  keys.forEach((k) => (points[k] = { x: 0, y: 0 }));

  const layerY = (pose, i) => {
    if (pose === OPEN) return BASE[i] + manualShown * SPREAD * (4 - i);
    if (pose === EXPLODED) return BASE[i] + SPREAD * (4 - i);
    if (pose === CLOSED) return BASE[i];
    return BASE[i] + FOCUS_GAP * (4 - i);
  };
  const poseSpan = (pose, end) => {
    const s = POSES[pose].span;
    if (s) return s[end];
    if (end === 0) return 0;
    return ASSEMBLED - BASE[0] + layerY(pose, 0);
  };

  function frame(now) {
    raf = 0;
    if (dead) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    if (document.hidden) return;

    if (reduced) {
      station = Math.round(wanted);
      manualShown = manual;
    } else {
      time += dt;
      spin += dt * 0.32;
      station += (wanted - station) * (1 - Math.exp(-dt * 8));
      if (Math.abs(wanted - station) < 0.0004) station = wanted;
      manualShown += (manual - manualShown) * (1 - Math.exp(-dt * 5));
      pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 4));
      pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 4));
    }

    const a = Math.min(CLOSED, Math.floor(station));
    const b = Math.min(CLOSED, a + 1);
    const local = station - a;
    const t = smoother(clamp01((local - 0.28) / 0.44));
    const near = Math.round(station);

    // While one layer is held in view the others are out of frame: skip them and their shadows.
    const solo = (t === 0 && a >= FIRST_LAYER && a <= LAST_LAYER) || (t === 1 && b >= FIRST_LAYER && b <= LAST_LAYER);
    for (let i = 0; i < 5; i++) {
      machine.layers[i].position.y = lerp(layerY(a, i), layerY(b, i), t);
      machine.layers[i].visible = !solo || i === near - FIRST_LAYER;
    }

    // Fit the camera so the box around the parts in view stays inside the frame.
    const A = POSES[a];
    const B = POSES[b];
    const yaw = lerp(A.yaw, B.yaw, t) + pointer.sx * 0.1;
    const pitch = lerp(A.pitch, B.pitch, t) + pointer.sy * 0.05;
    span[0] = lerp(poseSpan(a, 0), poseSpan(b, 0), t);
    span[1] = lerp(poseSpan(a, 1), poseSpan(b, 1), t);
    const l = lerp(frames[a][0], frames[b][0], t) * width;
    const top = lerp(frames[a][1], frames[b][1], t) * height;
    const r = lerp(frames[a][2], frames[b][2], t) * width;
    const bottom = lerp(frames[a][3], frames[b][3], t) * height;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const tanH = (tan * (r - l)) / height;
    const tanV = (tan * (bottom - top)) / height;
    const cy = (span[0] + span[1]) / 2;
    const hy = (span[1] - span[0]) / 2;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);
    let dist = 0;
    // Corners are rounded, so the box is taken slightly smaller than the outline.
    for (let i = 0; i < 8; i++) {
      const x = ((i & 1 ? 1 : -1) * WIDTH * 0.972) / 2;
      const y = i & 2 ? hy : -hy;
      const z = ((i & 4 ? 1 : -1) * DEPTH * 0.972) / 2;
      const across = x * cosY - z * sinY;
      const flat = x * sinY + z * cosY;
      const toward = flat * cosP + y * sinP;
      const upward = y * cosP - flat * sinP;
      dist = Math.max(dist, toward + Math.abs(across) / tanH, toward + Math.abs(upward) / tanV);
    }
    camera.position.set(sinY * cosP * dist, cy + sinP * dist, cosY * cosP * dist);
    camera.lookAt(0, cy, 0);
    camera.setViewOffset(width, height, width / 2 - (l + r) / 2, height / 2 - (top + bottom) / 2, width, height);
    camera.updateMatrixWorld();

    key.target.position.set(0, cy, 0);
    key.position.set(-4.4, cy + 9, 5.2);
    const reach = 2.7 + hy * 0.95;
    if (Math.abs(reach - key.shadow.camera.right) > 0.02) {
      const c = key.shadow.camera;
      c.right = c.top = reach;
      c.left = c.bottom = -reach;
      key.shadow.camera.updateProjectionMatrix();
    }

    // The ground follows the layer in view and fades while the camera travels.
    const hold = 1 - smooth(0.12, 0.27, Math.min(local, 1 - local));
    const focusNear = near >= FIRST_LAYER && near < LAST_LAYER;
    floor.position.y = focusNear ? POSES[near].span[0] - 0.62 : 0;
    const grounded = !focusNear && (a <= EXPLODED || a >= CLOSED) ? 1 : hold;
    cast.material.opacity = 0.28 * grounded;
    blob.material.opacity = (focusNear ? 0.34 : 0.72) * grounded;

    const spread = clamp01((machine.layers[0].position.y - BASE[0]) / (SPREAD * 4));
    machine.update(time, spin, spread);
    const shownLayer = near >= FIRST_LAYER && near <= LAST_LAYER ? near - FIRST_LAYER : -1;
    const tick = Math.floor(time * 20) + Math.round(spread * 200) * 1e4 + (shownLayer + 2) * 1e8;
    if (tick !== lastScreen && (station < 2.8 || station > 6.5)) {
      lastScreen = tick;
      machine.screen.draw(shownLayer, spread, time);
    }

    renderer.render(scene, camera);
    if (!drawn) {
      drawn = true;
      onDrawn();
    }

    if (near !== active) {
      active = near;
      onStation(near);
    }
    for (let i = 0; i < keys.length; i++) {
      const p = points[keys[i]];
      machine.anchors[keys[i]].getWorldPosition(v).project(camera);
      p.x = (v.x * 0.5 + 0.5) * width;
      p.y = (0.5 - v.y * 0.5) * height;
    }
    onFrame(station, points, width, height);

    if (!reduced && running) request();
  }

  function request() {
    if (!raf && !dead) raf = requestAnimationFrame(frame);
  }
  function invalidate() {
    request();
  }

  const onVisible = () => {
    lastTime = performance.now();
    if (!document.hidden) invalidate();
  };
  const onPointer = (e) => {
    if (e.pointerType === "touch") return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  const onContextLost = (e) => {
    e.preventDefault();
    if (!dead) onLost();
  };
  document.addEventListener("visibilitychange", onVisible);

  canvas.addEventListener("webglcontextlost", onContextLost);
  if (!reduced && window.matchMedia("(hover: hover)").matches) window.addEventListener("pointermove", onPointer, { passive: true });

  const stage = {
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      frames = framesFor(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      invalidate();
    },
    scroll(value) {
      wanted = value;
      if (running || reduced) invalidate();
    },
    jump(value) {
      wanted = station = value;
    },
    setManual(x) {
      manual = x;
      invalidate();
    },
    setRunning(on) {
      if (on && !running) lastTime = performance.now();
      running = on;
      if (on) invalidate();
    },
    dispose() {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("pointermove", onPointer);
      // First, because after a lost and restored context the old objects cannot be deleted one by one
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      // Another stage may already have taken the parts over
      if (machine.root.parent === scene) machine.release();
      env.dispose();
      cast.geometry.dispose();
      cast.material.dispose();
      blob.geometry.dispose();
      blob.material.map.dispose();
      blob.material.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
  await prepare(renderer, scene, camera, stopped);
  if (isGone()) {
    stage.dispose();
    return null;
  }
  if (lost()) {
    stage.dispose();
    throw new Error("WebGL context lost");
  }
  return stage;
}

function shadowBlob() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const s = 256 / 6;
  g.shadowColor = "#000";
  g.shadowBlur = 30;
  g.shadowOffsetX = 1000;
  const w = WIDTH * s * 0.93;
  const d = DEPTH * s * 0.93;
  g.fillRect(128 - w / 2 - 1000, 128 - d / 2, w, d);
  const map = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, color: "#7a3c0c", transparent: true, depthWrite: false, toneMapped: false })
  );
  m.position.y = 0.004;
  m.renderOrder = -1;
  return m;
}
