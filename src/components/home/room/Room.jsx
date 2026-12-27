import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createBeamMaterial, createGlassMaterial, createHaloMaterial, createShared, createSkyMaterial, createToothMaterials, createToyMaterial } from "./materials";
import { createBlotTexture, createBlueprintTexture, createScanTexture, createPhoneTexture } from "./textures";
import { ARM, BENCH, BLOTS, BOARD, LAB, LAYERS, LECTERN, MACHINE, MAP, PHONE, PINS, POSTBOX, PRINTER, SUN, TOOTH, WINDOW } from "./world";
import { startRoom, wantsLite } from "./load";
import { unpack } from "./pack";
import { drained, warmMeshes, warmPrograms } from "./warm";
import { createArmy } from "./army";
import { roundedRect } from "./kit";
import { OVERVIEW, STATIONS, stationById } from "./stations";
import { createPacer, getLevel, onLevel, pixelRatio } from "@/lib/quality";

const FOV = 20;
const TAN = Math.tan((FOV * Math.PI) / 360);
const STILL_TIME = 22.6; // the moment shown when motion is reduced

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (a, b, t) => {
  const k = clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

// Robot arm path in bench space: time, x, y, z of the finger tips
const LOOP = 9.8;
const PATH = [
  [0, -1.6, 2.75, 0.3], [0.5, -1.6, 2.2, 0.3], [0.8, -1.6, 2.2, 0.3], [1.4, -1.6, 2.8, 0.3],
  [2.4, 0, 2.75, 0.42], [2.9, 0, 1.82, 0.42], [3.1, 0, 1.82, 0.42], [3.6, 0, 2.72, 0.2],
  [5.3, 0, 2.72, 0.2], [5.8, 0, 1.68, 0.42], [6.0, 0, 1.68, 0.42], [6.5, 0, 2.6, 0.42],
  [7.4, 1.28, 2.6, 0.32], [7.9, 1.28, 1.73, 0.32], [8.1, 1.28, 1.73, 0.32], [8.6, 1.28, 2.6, 0.32], [LOOP, -1.6, 2.75, 0.3],
];

function pathAt(t, out) {
  let i = 0;
  while (i < PATH.length - 2 && PATH[i + 1][0] <= t) i++;
  const a = PATH[i];
  const b = PATH[i + 1];
  const k = smooth(a[0], b[0], t);
  return out.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
}

const dayKey = new THREE.Color("#fff0d6");
const nightKey = new THREE.Color("#6d86ff");
const daySun = new THREE.Color("#ffc46b");
const nightSun = new THREE.Color("#86a4ff");
const daySky = new THREE.Color("#ffffff");
const nightSky = new THREE.Color("#5668ff");
const dayGround = new THREE.Color("#ffb469");
const nightGround = new THREE.Color("#ff8a4a");

const dropAll = (v) => {
  if (!v || typeof v !== "object") return;
  if (v.isBufferGeometry || v.isTexture) v.dispose();
  else if (v.isMaterial) { if (v.map) v.map.dispose(); v.dispose(); }
  else if (v.isObject3D) { v.geometry.dispose(); v.material.map?.dispose(); v.material.dispose(); v.dispose?.(); }
  else if (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) Object.values(v).forEach(dropAll);
};

/**
 * Built once and kept, so leaving the room and coming back does not rebuild it. Only a machine that has turned
 * out too slow in the meantime gets a second, lighter one when it comes back.
 */
let kept = null;
let keptLite = false;
const loadWorld = () => {
  const again = kept !== null && !keptLite && wantsLite();
  if (!kept || again) {
    keptLite = wantsLite();
    kept = startRoom(again).world.then(unpack);
  }
  return kept;
};

// In the lite room the parts that cast no shadow worth seeing come last, and the shadow pass stops before them
const trim = (gl, object, camera, shadowCamera, geometry) => geometry.setDrawRange(0, geometry.userData.cast ?? Infinity);
const whole = (gl, object, camera, shadowCamera, geometry) => geometry.setDrawRange(0, Infinity);

/** Half the size and without the smaller copies, which are what makes sending a new picture slow. */
function lighten({ texture }) {
  const { image } = texture;
  image.width /= 2;
  image.height /= 2;
  image.getContext("2d").scale(0.5, 0.5);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
}

// Seconds between redraws of the main shadow, and of the lab screen, at each quality level.
// Level 0 redraws the shadow every second frame instead; level 3 only when something has moved, and never the screen.
const SHADOW_EVERY = [0, 0.078, 0.158, Infinity];
const SCREEN_EVERY = [0.09, 0.19, 0.19, Infinity];

function Scene({ active, shown, onReady, onFail, open, night, hover, job, reduced, font, frames, labelRef, onOpen, onHover, control }) {
  const { gl, scene, camera, size, invalidate } = useThree();
  // Lights and shader variants are compiled in, so they are settled once, when the room is made
  const [lite] = useState(wantsLite);
  const r = useRef({}).current;
  const set = (name) => (node) => { r[name] = node; };

  const [world, setWorld] = useState(null);
  const kit = useMemo(() => {
    const shared = createShared();
    const mats = { room: createToyMaterial(shared, { lite }), print: createToyMaterial(shared, { clip: true, lite }) };
    STATIONS.forEach((s) => { mats[s.id] = createToyMaterial(shared, { lite }); });
    // Instanced figures need their own program, but light up with the rest of the station
    mats.army = createToyMaterial(shared, { lite });
    mats.army.userData.own.uHi = mats.projects.userData.own.uHi;
    const scanPoints = [];
    const scanner = createScanTexture(scanPoints);
    const phone = createPhoneTexture(font);
    if (lite) [scanner, phone].forEach(lighten);
    const phoneGeo = new THREE.ShapeGeometry(roundedRect(PHONE.w, PHONE.h, 0.24), 10);
    const pu = phoneGeo.attributes.uv;
    for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) / PHONE.w + 0.5, pu.getY(i) / PHONE.h + 0.5);

    const blots = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: createBlotTexture(0.3), color: "#2a1204", transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      BLOTS.length
    );
    const m = new THREE.Matrix4();
    BLOTS.forEach(([x, z, w, d, ry], i) => {
      const onRug = x === LAB[0];
      m.compose(
        new THREE.Vector3(x, onRug ? 0.066 : 0.012, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
        new THREE.Vector3(w, 1, d)
      );
      blots.setMatrixAt(i, m);
    });
    blots.renderOrder = 1;

    return {
      shared, mats, scanner, scanPoints, phone, blots,
      tooth: createToothMaterials(shared),
      glass: createGlassMaterial(),
      screenGeo: new THREE.PlaneGeometry(LECTERN.w, LECTERN.h),
      phoneGeo,
      scannerMat: new THREE.MeshBasicMaterial({ map: scanner.texture, toneMapped: false }),
      phoneMat: new THREE.MeshBasicMaterial({ map: phone.texture, toneMapped: false }),
      paperGeo: new THREE.PlaneGeometry(2.2, 1.375),
      paperMat: new THREE.MeshStandardMaterial({ map: createBlueprintTexture(), roughness: 0.95 }),
      skyGeo: new THREE.PlaneGeometry(3.2, 3.4),
      skyMat: createSkyMaterial(shared),
      beamMat: createBeamMaterial(shared),
      haloMat: createHaloMaterial(shared),
      underGeo: new THREE.PlaneGeometry(1, 1),
      scanMat: new THREE.MeshBasicMaterial({ color: "#ffb84d", transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
      underMat: new THREE.MeshBasicMaterial({ map: createBlotTexture(0.42), transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }),
      box: new THREE.BoxGeometry(1, 1, 1),
    };
  }, [font, lite]);

  // The parts that need the geometry from the worker
  const parts = useMemo(() => {
    if (!world) return null;
    const halo = new THREE.BufferGeometry();
    halo.setAttribute("position", new THREE.Float32BufferAttribute(world.halos.flatMap((h) => h.slice(0, 3)), 3));
    halo.setAttribute("aSize", new THREE.Float32BufferAttribute(world.halos.map((h) => h[3]), 1));
    halo.setAttribute("color", new THREE.Float32BufferAttribute(world.halos.flatMap((h) => new THREE.Color(h[4]).toArray()), 3));
    kit.scanPoints.push(...world.scan);
    return { haloGeo: halo, army: createArmy(world.army, kit.mats.army) };
  }, [world, kit]);

  // Shaders and geometry get ready side by side, then the meshes go to the graphics card in small steps
  const warm = useRef(null);
  useEffect(() => {
    let dead = false;
    const stopped = () => dead;
    warm.current = warmPrograms({ gl, scene, camera, kit, stopped });
    loadWorld().then((w) => { if (!dead) setWorld(w); }).catch(() => { if (!dead) onFail(); });
    return () => {
      dead = true;
      warm.current.then(({ lightBox, release }) => {
        lightBox?.dispose();
        release();
      });
      scene.environment = null;
    };
  }, [gl, scene, camera, kit, onFail]);

  useEffect(() => {
    if (!world) return undefined;
    let dead = false;
    const stopped = () => dead;
    (async () => {
      const { release } = await warm.current;
      if (dead) return;
      applyNight(live.night);
      animate(live.time);
      kit.scanner.draw(live.time);
      kit.phone.draw(live.time, live.night);
      frame(OVERVIEW.az, OVERVIEW.el, OVERVIEW.at[0], OVERVIEW.at[1], OVERVIEW.at[2], 60);
      r.halos.visible = true; // sent along with the rest, even if it is day
      await warmMeshes({ gl, scene, camera, lights: [r.key, r.sun, r.arc].filter((l) => l.castShadow), stopped });
      if (dead) return;
      release();
      await drained(gl, stopped);
      if (!dead) onReady();
    })().catch(() => { if (!dead) onFail(); });
    return () => { dead = true; };
    // Runs once, when the geometry arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world]);

  useEffect(() => () => {
    dropAll(world);
    parts?.army.dispose();
    parts?.haloGeo.dispose();
  }, [world, parts]);
  useEffect(() => () => dropAll(kit), [kit]);

  // Working state for the frame loop: no allocations once running
  const live = useMemo(() => ({
    time: reduced ? STILL_TIME : 6.4, night: night ? 1 : 0, ready: false, drawn: -1, phoneDrawn: -1, keyDrawn: -1, frames: 0, dt: 1 / 60,
    busy: false, held: false, last: false,
    cur: { x: 0, y: 0, z: 0, az: 0, el: 0, d: 40, cx: 0, cy: 0 },
    from: {}, to: {}, k: 1, dur: 1.35, lift: 0,
    az: 0, el: 0, px: 0, py: 0,
    apart: 0,
    hop: Object.fromEntries(STATIONS.map((s) => [s.id, 0])),
    pin: PINS.map(() => 0),
    tip: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // Work out the shot for the open station from the free area the CSS leaves for it
  useEffect(() => {
    const station = stationById(open);
    const view = station ? station.view : OVERVIEW;
    const box = (station ? frames.station : frames.overview).current;
    if (!box || !size.width) return;
    const w = Math.max(box.offsetWidth, 60);
    const h = Math.max(box.offsetHeight, 60);
    const to = {
      x: view.at[0], y: view.at[1], z: view.at[2], az: view.az, el: view.el,
      d: Math.max((view.half[0] * size.height) / (TAN * w), (view.half[1] * size.height) / (TAN * h)),
      cx: box.offsetLeft + w / 2, cy: box.offsetTop + h / 2,
    };
    const resized = live.ready && live.w !== undefined && (live.w !== size.width || live.h !== size.height);
    if (!live.ready) {
      // Start exactly where the still picture is, then fly if a station is already open
      const b = frames.overview.current;
      Object.assign(live.cur, to, open && b ? {
        x: OVERVIEW.at[0], y: OVERVIEW.at[1], z: OVERVIEW.at[2], az: OVERVIEW.az, el: OVERVIEW.el,
        d: Math.max((OVERVIEW.half[0] * size.height) / (TAN * Math.max(b.offsetWidth, 60)), (OVERVIEW.half[1] * size.height) / (TAN * Math.max(b.offsetHeight, 60))),
        cx: b.offsetLeft + b.offsetWidth / 2, cy: b.offsetTop + b.offsetHeight / 2,
      } : null);
    } else {
      live.dur = resized ? 0.25 : 1.35;
      control.current.dragAz = 0;
      control.current.dragEl = 0;
      control.current.onDragReset?.();
    }
    live.w = size.width;
    live.h = size.height;
    Object.assign(live.from, live.cur);
    Object.assign(live.to, to);
    live.lift = live.ready && !resized && live.name !== undefined && live.name !== open ? 1 : 0;
    live.name = open;
    live.k = reduced ? 1 : 0;
    if (reduced) Object.assign(live.cur, to);
    live.ready = true;
    invalidate();
  }, [open, size.width, size.height, reduced, frames, live, control, invalidate]);

  // With reduced motion nothing runs by itself, so whatever changes asks for a frame. Otherwise the ticker sees it.
  useEffect(() => { control.current.invalidate = reduced ? invalidate : undefined; }, [control, invalidate, reduced]);
  useEffect(() => { if (reduced) invalidate(); }, [night, hover, job, shown, reduced, invalidate]);

  const want = useRef({}).current;
  Object.assign(want, { open, night, hover, job });
  useEffect(() => {
    if (!active || !shown || reduced) return undefined;
    const far = (a, b, by) => Math.abs(a - b) > by;
    // Something the visitor did is still on its way: a flight, a drag, the pointer, the lamps, a station or a pin
    const isBusy = () => {
      const c = control.current;
      const parallax = want.open ? 0.35 : 1;
      return live.k < 1 || live.night !== (want.night ? 1 : 0)
        || far(c.dragAz, live.az, 0.001) || far(c.dragEl, live.el, 0.001)
        || far(c.x * parallax, live.px, 0.01) || far(c.y * parallax, live.py, 0.01)
        || far(want.open === "full-stack" || want.hover === "full-stack" ? 1 : 0, live.apart, 0.005)
        || STATIONS.some((s) => far(want.hover === s.id && want.open !== s.id ? 1 : 0, live.hop[s.id], 0.004))
        || PINS.some((pin, i) => far(want.job === pin.job ? 1 : 0, live.pin[i], 0.01));
    };
    const pacer = createPacer();
    let raf = 0;
    const tick = (now) => {
      live.busy = isBusy();
      if (pacer.due(now, live.busy)) {
        live.last = !live.busy && getLevel() === 3;
        invalidate();
      } else live.held = true;
      // After invalidate, so that r3f draws before the next tick. The other way round every second draw is lost.
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, shown, reduced, control, live, want, invalidate]);

  const frame = (az, el, x, y, z, d) => {
    camera.position.set(x + Math.sin(az) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(x, y, z);
  };

  const applyNight = (n) => {
    kit.shared.uNight.value = n;
    r.key.intensity = 2.05 + (0.36 - 2.05) * n;
    r.key.color.lerpColors(dayKey, nightKey, n);
    r.sun.intensity = 4600 + (1500 - 4600) * n;
    r.sun.color.lerpColors(daySun, nightSun, n);
    r.fill.intensity = 0.75 + (0.42 - 0.75) * n;
    r.fill.color.lerpColors(daySky, nightSky, n);
    r.fill.groundColor.lerpColors(dayGround, nightGround, n);
    r.arc.intensity = 60 + (150 - 60) * n;
    // The lite room has only two of the lamps, a little brighter to make up for the others
    r.bench.intensity = (lite ? 19 : 15) * n;
    r.string.intensity = (lite ? 46 : 34) * n;
    if (!lite) {
      r.desk.intensity = 7 * n;
      r.ringLight.intensity = 2 + 9 * n;
      r.string2.intensity = 20 * n;
    }
    if (r.halos) r.halos.visible = n > 0; // black by day, and black still costs every pixel it covers
    scene.environmentIntensity = 0.4 + (0.12 - 0.4) * n;
    kit.underMat.color.set("#a03c00").lerp(live.c.set("#060b33"), n);
    kit.blots.material.opacity = 0.42 + 0.1 * n;
    const s = 1 - 0.12 * n;
    kit.scannerMat.color.setScalar(s);
    kit.phoneMat.color.setScalar(s);
  };

  const animate = (t) => {
    // Robot arm
    const a = t % LOOP;
    const tip = pathAt(a, live.tip);
    const dx = tip.x;
    const dz = tip.z + 0.55;
    const reach = Math.hypot(dx, dz);
    const rise = tip.y + ARM.hand - (1.5 + ARM.base);
    const L1 = ARM.upper;
    const L2 = ARM.fore;
    const d = clamp(Math.hypot(reach, rise), 0.3, L1 + L2 - 0.02);
    const shoulder = Math.atan2(rise, reach) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const elbow = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) - Math.PI;
    const yaw = -Math.atan2(dz, dx);
    r.turret.rotation.y = yaw;
    r.upper.rotation.z = shoulder;
    r.fore.rotation.z = elbow;
    r.hand.rotation.set(0, -yaw, 0);
    r.wrist.rotation.z = -(shoulder + elbow);
    const holdsBall = a > 0.65 && a < 3.0;
    const holdsSheet = a > 5.9 && a < 8.0;
    const grip = holdsBall ? 0.17 : holdsSheet ? 0.05 : 0.2;
    live.grip = live.grip === undefined ? grip : live.grip + (grip - live.grip) * (1 - Math.pow(0.75, live.dt * 60));
    r.f1.position.x = -live.grip;
    r.f2.position.x = live.grip;
    // Scanner bar sweeps while the arm waits, and goes home later
    r.bar.position.x = -0.62 + 1.24 * (smooth(3.7, 5.1, a) - smooth(8, 9.6, a));
    const lit = smooth(3.6, 3.75, a) * (1 - smooth(5.1, 5.25, a));
    r.scan.visible = lit > 0.01;
    r.scan.material.opacity = lit * 0.55;
    // The paper itself: crumpled in, flat out
    const flat = smooth(4.05, 4.4, a);
    r.ball.visible = a > 0.65 && a < 4.4;
    if (holdsBall) r.ball.position.set(tip.x, tip.y - 0.04, tip.z);
    else r.ball.position.set(0, 1.79 - flat * 0.12, 0.42);
    r.ball.scale.set(1 + flat * 0.5, 1 - flat * 0.85, 1 + flat * 0.9);
    r.ball.rotation.y = a * 0.35;
    r.sheet.visible = a >= 4.4;
    const grow = smooth(4.4, 4.75, a);
    r.sheet.scale.set(0.55 + 0.45 * grow, 1, 0.7 + 0.3 * grow);
    if (holdsSheet) r.sheet.position.set(tip.x, tip.y - 0.03, tip.z);
    else if (a < 6) r.sheet.position.set(0, 1.65, 0.42);
    else r.sheet.position.set(1.28, 1.69, 0.32);

    // 3D printer
    const p = Math.min((t / 58 + 0.5) % 1.1, 1);
    const height = 0.02 + p * 1.62;
    const busy = p < 1 ? 1 : 0;
    r.bed.position.z = -0.12 + Math.sin(t * 2.3) * 0.26 * busy;
    r.gantry.position.y = 0.58 + height + 0.24;
    r.head.position.x = busy ? Math.sin(t * 3.7) * 0.42 : -0.6;
    kit.mats.print.userData.own.uClip.value = PRINTER[1] + 0.58 + height + r["3d"].position.y;

    // Dental lab: the ring climbs, leaving ceramic below it and the scan mesh above
    const s = (t / 16) % 1;
    const climb = smooth(0.0, 0.46, s) - smooth(0.54, 1.0, s);
    const scan = 0.12 + climb * 0.46;
    kit.tooth.scan.uScan.value = scan;
    const ringY = TOOTH.y + (scan + TOOTH.foot) * TOOTH.scale;
    r.ring.position.y = ringY;
    if (r.ringLight) r.ringLight.position.y = ringY;
    // It swings across the broad side, so both roots always show
    r.turntable.rotation.y = 0.58 + 0.55 * Math.sin(t * 0.28);

    parts.army.update(t);

    // The machine breathes, and opens up when you visit it
    const spread = 0.24 + Math.sin(t * 0.6) * 0.03 + live.apart * 0.2;
    let y = 0;
    for (let i = LAYERS.length - 1; i >= 0; i--) {
      r[`layer${i}`].position.y = y;
      y += LAYERS[i] + spread;
    }

    // Small things
    r.gearA.rotation.y = t * 0.32;
    r.gearB.rotation.y = GEAR_ANGLE + Math.PI + Math.PI / 10 - (t * 0.32 - GEAR_ANGLE) * 1.6;
    const breath = Math.sin(t * 1.5);
    r.catBody.scale.set(1 + breath * 0.012, 1 + breath * 0.035, 1 + breath * 0.012);
    r.catHead.rotation.z = Math.sin(t * 0.31) * 0.06;
    r.catTail.rotation.y = Math.max(0, Math.sin(t * 0.9)) * 0.16;
    const post = t % 6;
    const going = smooth(3.6, 4.5, post);
    r.envelope.position.z = 0.74 - going * 0.42;
    r.envelope.scale.setScalar(post < 0.4 ? smooth(0, 0.4, post) : 1);
    r.envelope.visible = going < 0.99;
  };

  useFrame((state, delta) => {
    if (!live.ready || !shown) return;
    // After a rest, the time since the last draw says nothing about how far to move
    const passed = live.held && delta > 0.1 ? 1 / 60 : delta;
    const dt = Math.min(passed, 0.08);
    live.held = false;
    live.dt = dt;
    const level = getLevel();
    if (!reduced) live.time += dt;
    const t = live.time;
    kit.shared.uTime.value = t;

    // Day and night
    const goal = night ? 1 : 0;
    live.night = reduced ? goal : Math.abs(goal - live.night) < 0.002 ? goal : live.night + (goal - live.night) * (1 - Math.exp(-dt * 3.4));
    applyNight(live.night);

    // Window and lamp shadows fall on things that hardly move, so they are redrawn only when something does.
    // The main light follows the robot arm at half rate, or slower on slower machines. The last frame before
    // a rest stays on screen, so there everything has to match.
    const moving = live.frames < 6 || live.frames % 40 === 0 || live.stirred > 0 || live.last;
    live.stirred = 0;
    live.last = false;
    const follows = level === 0 ? live.frames % 2 === 0 : t - live.keyDrawn >= SHADOW_EVERY[level];
    r.sun.shadow.needsUpdate = moving;
    if (r.arc.castShadow) r.arc.shadow.needsUpdate = moving;
    r.key.shadow.needsUpdate = moving || follows;
    if (moving || follows) live.keyDrawn = t;

    // Highlight and hop
    STATIONS.forEach((s) => {
      const on = hover === s.id && open !== s.id ? 1 : 0;
      const k = reduced ? on : live.hop[s.id] + (on - live.hop[s.id]) * (1 - Math.exp(-dt * 13));
      if (Math.abs(k - live.hop[s.id]) > 0.001 || (reduced && k !== live.hop[s.id])) live.stirred++;
      live.hop[s.id] = k;
      kit.mats[s.id].userData.own.uHi.value = k;
      r[s.id].position.y = k * 0.14;
    });
    PINS.forEach((pin, i) => {
      const on = job === pin.job ? 1 : 0;
      live.pin[i] += (on - live.pin[i]) * (reduced ? 1 : 1 - Math.exp(-dt * 10));
      r[`pin${i}`].scale.setScalar(1 + live.pin[i] * 0.75);
    });
    const wide = open === "full-stack" || hover === "full-stack" ? 1 : 0;
    live.apart += (wide - live.apart) * (reduced ? 1 : 1 - Math.exp(-dt * 4));
    kit.tooth.scan.uHi.value = live.hop.lab;
    animate(t);

    // Screens redraw a few times a second, not every frame. Sending a new picture to the graphics card takes longer
    // than drawing the lite room, so slower machines leave them be while the visitor is busy.
    const waits = level >= 2 && live.busy;
    if (live.drawn < 0 || (t - live.drawn > SCREEN_EVERY[level] && !waits)) {
      kit.scanner.draw(t);
      live.drawn = t;
    }
    if (live.phoneDrawn < 0 || (t - live.phoneDrawn > 1 && !waits) || Math.abs(live.phoneNight - live.night) > (level >= 2 ? 0.35 : 0.04) || (live.phoneNight !== live.night && live.night === goal)) {
      kit.phone.draw(t, live.night);
      live.phoneDrawn = t;
      live.phoneNight = live.night;
    }

    // Camera
    const { cur, from, to } = live;
    if (live.k < 1) {
      live.k = Math.min(live.k + Math.min(passed, 0.1) / live.dur, 1);
      const e = live.lift || live.dur < 1 ? ease(live.k) : 1 - Math.pow(1 - live.k, 4);
      for (const key in to) cur[key] = from[key] + (to[key] - from[key]) * e;
      if (live.lift) cur.d += Math.sin(live.k * Math.PI) * Math.min(from.d, to.d) * 0.16;
    }
    const c = control.current;
    const follow = reduced ? 1 : 1 - Math.exp(-dt * 9);
    const parallax = !reduced && !open ? 1 : reduced ? 0 : 0.35;
    live.az += (c.dragAz - live.az) * follow;
    live.el += (c.dragEl - live.el) * follow;
    live.px += (c.x * parallax - live.px) * (1 - Math.exp(-dt * 4));
    live.py += (c.y * parallax - live.py) * (1 - Math.exp(-dt * 4));
    const az = clamp(cur.az + live.az - live.px * 0.07, -0.25, 1.62);
    const el = clamp(cur.el + live.el + live.py * 0.04, 0.12, 0.95);
    frame(az, el, cur.x, cur.y, cur.z, cur.d);
    camera.setViewOffset(size.width, size.height, size.width / 2 - cur.cx, size.height / 2 - cur.cy, size.width, size.height);
    camera.updateMatrixWorld();
    kit.haloMat.uniforms.uScale.value = gl.domElement.height / (2 * TAN);
    kit.tooth.dots.uniforms.uPx.value = gl.domElement.height / (2 * TAN);

    // Label over the hovered station
    const label = labelRef.current;
    if (label && hover) {
      const s = stationById(hover);
      live.v.set(s.anchor[0], s.anchor[1] + 0.1, s.anchor[2]).project(camera);
      const x = clamp((live.v.x * 0.5 + 0.5) * size.width, 90, size.width - 90);
      const y = clamp((0.5 - live.v.y * 0.5) * size.height, 120, size.height - 60);
      label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    live.frames++;
    if (reduced && live.frames < 8) invalidate();
  });

  const pick = (id) => ({
    onPointerOver: (e) => { e.stopPropagation(); if (e.pointerType !== "touch") onHover(id); },
    onPointerOut: () => onHover(null, id),
    onClick: (e) => { e.stopPropagation(); if (e.delta < 8) onOpen(id); },
  });
  const M = kit.mats;
  const solid = { castShadow: true, receiveShadow: true, onBeforeShadow: trim, onAfterShadow: whole };

  return (
    <>
      <hemisphereLight ref={set("fill")} />
      <directionalLight
        ref={set("key")} position={[4.5, 14, 11]} castShadow
        shadow-mapSize={lite ? [1024, 1024] : [2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.035} shadow-radius={lite ? 2 : 3.5}
        shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={11} shadow-camera-bottom={-11}
        shadow-camera-near={2} shadow-camera-far={40} shadow-autoUpdate={false}
      />
      {/* The patch on the floor is this light coming through the hole in the wall, so it always needs its shadow */}
      <spotLight
        ref={set("sun")} castShadow angle={0.158} penumbra={0.25} decay={2}
        position={[-6 + SUN.dir[0] * 14, 3.35 + SUN.dir[1] * 14, WINDOW.z + SUN.dir[2] * 14]}
        shadow-mapSize={lite ? [512, 512] : [1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-radius={lite ? 1 : 2}
        shadow-camera-near={6} shadow-camera-far={30} shadow-autoUpdate={false}
        target-position={[-6, 3.35, WINDOW.z]}
        onUpdate={(l) => l.target.updateMatrixWorld()}
      />
      <spotLight
        ref={set("arc")} color="#ffd9a6" angle={0.62} penumbra={0.8} decay={2} position={[0.4, 7.2, 2.6]} castShadow={!lite}
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} shadow-normalBias={0.03} shadow-radius={4}
        shadow-camera-near={2} shadow-camera-far={16} shadow-autoUpdate={false}
        target-position={[-1.75, 1.9, 0.3]} onUpdate={(l) => l.target.updateMatrixWorld()}
      />
      <pointLight ref={set("bench")} color="#ffb05c" position={[2.4, 2.8, 2.6]} decay={2} distance={9} />
      <pointLight ref={set("string")} color="#ff9b45" position={[0.6, 5.3, -2.9]} decay={2} distance={10} />
      {lite ? null : (
        <>
          <pointLight ref={set("desk")} color="#8fa6ff" position={[2.6, 3.4, -2.4]} decay={2} distance={6} />
          <pointLight ref={set("ringLight")} color="#ff5a2e" position={[-1.65, 3, 0.35]} decay={2} distance={5} />
          <pointLight ref={set("string2")} color="#ff9b45" position={[-4.3, 5.2, -2.2]} decay={2} distance={9} />
        </>
      )}

      {parts ? (
      <>
      <mesh geometry={kit.underGeo} material={kit.underMat} position={[0.6, -2.3, 0.6]} rotation={[-Math.PI / 2, 0, 0]} scale={[17, 15, 1]} />

      <group>
        <mesh geometry={world.room} material={M.room} {...solid} />
        <primitive object={kit.blots} />
        <mesh geometry={world.beam} material={kit.beamMat} renderOrder={3} />
        <points ref={set("halos")} geometry={parts.haloGeo} material={kit.haloMat} renderOrder={4} />
      </group>

      <group ref={set("lab")}>
        <mesh geometry={world.lab} material={M.lab} {...solid} />
        <group position={LAB}>
          <group ref={set("turntable")}>
            <mesh geometry={world.labParts.plate} material={M.lab} {...solid} />
            <group position={[0, TOOTH.y + TOOTH.foot * TOOTH.scale, 0]} scale={[TOOTH.wide, TOOTH.scale, TOOTH.wide]}>
              <mesh geometry={world.tooth} material={kit.tooth.body} {...solid} />
              <lineSegments geometry={world.cage.wire} material={kit.tooth.wire} />
              <points geometry={world.cage.dots} material={kit.tooth.dots} />
              <mesh geometry={world.labParts.margin} material={M.lab} castShadow />
            </group>
          </group>
          <mesh ref={set("ring")} geometry={world.labParts.ring} material={M.lab} {...solid} />
        </group>
        <group position={LECTERN.p} rotation={[0, LECTERN.ry, 0]}>
          <group position={[0, LECTERN.y, 0]} rotation={[LECTERN.tilt, 0, 0]}>
            <mesh geometry={kit.screenGeo} material={kit.scannerMat} position={[0, 0, 0.002]} />
          </group>
        </group>
      </group>

      <group ref={set("ai")}>
        <mesh geometry={world.ai} material={M.ai} {...solid} />
        <group position={BENCH}>
          <group ref={set("turret")} position={[0, 1.5, -0.55]}>
            <mesh geometry={world.arm.turret} material={M.ai} {...solid} />
            <group ref={set("upper")} position={[0, ARM.base, 0]}>
              <mesh geometry={world.arm.upper} material={M.ai} {...solid} />
              <group ref={set("fore")} position={[ARM.upper, 0, 0]}>
                <mesh geometry={world.arm.fore} material={M.ai} {...solid} />
                <group ref={set("wrist")} position={[ARM.fore, 0, 0]}>
                  <group ref={set("hand")}>
                    <mesh geometry={world.arm.hand} material={M.ai} castShadow />
                    <mesh ref={set("f1")} geometry={world.arm.finger} material={M.ai} />
                    <mesh ref={set("f2")} geometry={world.arm.finger} material={M.ai} />
                  </group>
                </group>
              </group>
            </group>
          </group>
          <group ref={set("bar")} position={[0, 1.5, 0.42]}>
            <mesh geometry={world.arm.bar} material={M.ai} {...solid} />
            <mesh ref={set("scan")} position={[0, 0.3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1.1, 0.33, 1]} geometry={kit.underGeo} material={kit.scanMat} />
          </group>
          <mesh ref={set("ball")} geometry={world.arm.ball} material={M.ai} castShadow receiveShadow />
          <mesh ref={set("sheet")} geometry={world.arm.sheet} material={M.ai} castShadow receiveShadow />
        </group>
      </group>

      <group ref={set("3d")}>
        <mesh geometry={world.threeD} material={M["3d"]} {...solid} />
        <group position={PRINTER}>
          <group ref={set("bed")} position={[0, 0.48, 0]}>
            <mesh geometry={world.printer.bed} material={M["3d"]} {...solid} />
            <mesh geometry={world.print} material={M.print} position={[0, 0.09, 0]} receiveShadow />
          </group>
          <group ref={set("gantry")} position={[0, 1, -0.3]}>
            <mesh geometry={world.printer.gantry} material={M["3d"]} castShadow />
            <mesh ref={set("head")} geometry={world.printer.head} material={M["3d"]} castShadow />
          </group>
        </group>
      </group>

      <group ref={set("full-stack")}>
        <mesh geometry={world.fullstack} material={M["full-stack"]} {...solid} />
        <group position={MACHINE.p} rotation={[0, MACHINE.ry, 0]} scale={MACHINE.scale}>
          {world.machine.layers.map((g, i) => (
            <group key={i} ref={set(`layer${i}`)}>
              <mesh geometry={g} material={M["full-stack"]} {...solid} />
              {i === 0 ? <mesh geometry={world.machine.dome} material={kit.glass} position={[0.75, 0, -0.14]} renderOrder={3} /> : null}
            </group>
          ))}
        </group>
        <group position={[5.16, 4.3, -4.05]} rotation={[0, 0.55, 0]}>
          <mesh ref={set("catBody")} geometry={world.cat.body} material={M["full-stack"]} {...solid} />
          <group position={[-0.42, 0.26, 0.36]} rotation={[0.12, -0.35, 0.12]}>
            <mesh ref={set("catHead")} geometry={world.cat.head} material={M["full-stack"]} castShadow receiveShadow />
          </group>
          <mesh ref={set("catTail")} geometry={world.cat.tail} material={M["full-stack"]} receiveShadow />
        </group>
      </group>

      <group ref={set("projects")}>
        <mesh geometry={world.mobile} material={M.projects} {...solid} />
        <mesh geometry={world.army.table} material={M.projects} {...solid} />
        <primitive object={parts.army.group} />
        <mesh ref={set("sky")} geometry={kit.skyGeo} material={kit.skyMat} position={[-6.44, (WINDOW.bottom + WINDOW.spring + WINDOW.radius) / 2, WINDOW.z]} rotation={[0, Math.PI / 2, 0]} />
        <group position={PHONE.p} rotation={[0, PHONE.ry, 0]}>
          <group position={[0, PHONE.y, 0]} rotation={[PHONE.tilt, 0, 0]}>
            <mesh geometry={kit.phoneGeo} material={kit.phoneMat} position={[0, 0, 0.045]} />
          </group>
        </group>
      </group>

      <group ref={set("history")}>
        <mesh geometry={world.history.board} material={M.history} {...solid} />
        <group position={BOARD.p} rotation={[BOARD.tilt, 0, 0]}>
          <mesh geometry={kit.paperGeo} material={kit.paperMat} position={[0, 0.006, 0.02]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
          <mesh ref={set("gearA")} geometry={world.historyParts.gearA} material={M.history} position={[0.4, 0.02, 0.1]} {...solid} />
          <mesh ref={set("gearB")} geometry={world.historyParts.gearB} material={M.history} position={[0.4 + 0.66, 0.02, 0.1 - 0.39]} {...solid} />
        </group>
        <mesh geometry={world.history.map} material={M.history} {...solid} />
        <group position={MAP.p}>
          {PINS.map((pin, i) => (
            <group key={pin.job} position={[pin.at[0], pin.at[1], 0.06]} rotation={[-0.12, 0, 0]}>
              <mesh ref={set(`pin${i}`)} geometry={world.historyParts.pins[i]} material={M.history} castShadow />
            </group>
          ))}
        </group>
      </group>

      <group ref={set("contact")}>
        <group position={POSTBOX.p} rotation={[0, POSTBOX.ry, 0]} scale={POSTBOX.scale}>
          <mesh geometry={world.contact} material={M.contact} {...solid} />
          <mesh ref={set("envelope")} geometry={world.envelope} material={M.contact} position={[0, 1.64, 0.7]} castShadow />
        </group>
      </group>

      {STATIONS.flatMap((s) =>
        [s.hit, s.also].filter(Boolean).map((hit, i) => (
          <mesh key={`${s.id}${i}`} visible={false} geometry={kit.box} position={hit.p} scale={hit.s} {...pick(s.id)} />
        ))
      )}
      </>
      ) : null}
    </>
  );
}

const GEAR_ANGLE = Math.atan2(0.39, 0.66);

export default function Room({ active = true, reduced, onLost, onRestored, onReady, ...rest }) {
  const [shown, setShown] = useState(false);
  const ready = useCallback(() => {
    setShown(true);
    onReady();
  }, [onReady]);
  // Kept here because r3f puts back whatever the dpr prop says every time this renders
  const [dpr, setDpr] = useState(pixelRatio);
  useEffect(() => {
    const update = () => setDpr(pixelRatio());
    const off = onLevel(update);
    window.addEventListener("resize", update); // zooming the page changes it too
    update();
    return () => {
      off();
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <Canvas
      frameloop={!active || !shown ? "never" : "demand"}
      dpr={dpr}
      shadows="percentage"
      camera={{ fov: FOV, near: 2, far: 260 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y" }}
      onCreated={({ gl }) => {
        gl.debug.checkShaderErrors = false;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.12;
        gl.domElement.addEventListener("webglcontextlost", (e) => e.target.isConnected && onLost(), { once: true });
        gl.domElement.addEventListener("webglcontextrestored", (e) => {
          if (!e.target.isConnected) return;
          // This canvas makes way for a new one, and its old objects belong to the context that was lost
          gl.forceContextLoss();
          gl.forceContextLoss = () => {};
          onRestored();
        }, { once: true });
      }}
    >
      <Scene active={active} reduced={reduced} shown={shown} onReady={ready} {...rest} />
    </Canvas>
  );
}
