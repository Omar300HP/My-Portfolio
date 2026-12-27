import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Battlefield, { HORIZON } from "./Battlefield";
import { Dust, Figures } from "./figures";
import { buildArrow } from "./scenery";
import { formatClock } from "./ui-data";

const SIM_STEP = 1 / 30;
const ARROW_CAP = 260;
const ARMIES = ["A", "B"];

// Phones and small machines get lighter models, a smaller shadow map and fewer pixels.
function pickQuality() {
  const small =
    window.matchMedia("(pointer: coarse)").matches ||
    Math.min(window.innerWidth, window.innerHeight) < 600 ||
    (navigator.hardwareConcurrency || 8) <= 4;
  return small ? { detail: 0.62, shadow: 2048, dpr: 1.5 } : { detail: 1, shadow: 4096, dpr: 1.8 };
}

// Asked before mounting the Canvas, so a browser without WebGL gets words, not a crash
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

class CanvasBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// The live 3D battle: instanced toy soldiers on a painted battlefield, a camera
// director keyed to the simulation's phases, and direct-DOM HUD updates.
// Everything mutable rides on `game`; React re-renders play no part per frame.
// onStatus hears "ready" once the first frame is drawn, or "failed" if none will be.
export default function BattleCanvas({ game, bridge, onStatus }) {
  // Decided after mount: the server knows nothing about the device
  const [quality, setQuality] = useState(null);
  useEffect(() => {
    if (hasWebGL()) setQuality(pickQuality());
    else onStatus("failed");
  }, [onStatus]);
  if (!quality) return null;
  return (
    <CanvasBoundary onError={() => onStatus("failed")}>
      <Canvas
        shadows="percentage"
        camera={{ fov: 42, near: 0.5, far: 900, position: [-66, 34, 0] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        dpr={[1, quality.dpr]}
        style={{ position: "absolute", inset: 0 }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={[HORIZON]} />
        <Battlefield quality={quality} />
        <Units game={game} bridge={bridge} quality={quality} onDrawn={() => onStatus("ready")} />
      </Canvas>
    </CanvasBoundary>
  );
}

function Units({ game, bridge, quality, onDrawn }) {
  // One InstancedMesh per army × Unit Type (8 draw calls), one for arrows, one for dust.
  const figures = useMemo(() => new Figures({ detail: quality.detail, armies: ARMIES }), [quality]);
  const dust = useMemo(() => new Dust(), []);
  const arrowGeometry = useMemo(() => buildArrow(), []);
  useEffect(
    () => () => {
      figures.dispose();
      dust.dispose();
      arrowGeometry.dispose();
    },
    [figures, dust, arrowGeometry],
  );
  const arrowRef = useRef(null);

  const dummy = useMemo(() => {
    const object = new THREE.Object3D();
    object.rotation.order = "YXZ";
    return object;
  }, []);
  const camPos = useMemo(() => new THREE.Vector3(-66, 34, 0), []);
  const camTgt = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const action = useMemo(() => ({ x: 0, z: 0, sim: null }), []); // the melee being filmed
  const fps = useRef({ frames: 0, time: 0 });
  const firstFrame = useRef("waiting"); // then "drawing", then "reported"

  useFrame((state, rawDt) => {
    const dt = Math.min(0.05, rawDt || 0.016);
    const sim = game.sim;

    // The frame that first held the armies was rendered after the last call, so it has been drawn
    if (firstFrame.current === "drawing") {
      firstFrame.current = "reported";
      onDrawn();
    }

    // --- advance the simulation on a fixed timestep -----------------------
    if (sim && game.running) {
      game.acc += dt * game.timeScale;
      let ticks = 0;
      while (game.acc >= SIM_STEP && ticks < 5) {
        figures.remember(sim);
        sim.tick();
        game.acc -= SIM_STEP;
        ticks++;
      }

      // Slow-motion climax: one-shot, skipped under reduced motion.
      if (sim.climax && !game.climaxHandled) {
        game.climaxHandled = true;
        if (!game.reduced && phaseOf(sim) !== "ROUT") {
          game.timeScale = 0.28;
          game.uiPhase = "CLIMAX";
          game.climaxEndAt = performance.now() + 2400;
        }
      }
      if (game.uiPhase === "CLIMAX" && performance.now() > game.climaxEndAt) {
        game.timeScale = 1;
        game.uiPhase = null;
      }
      if (phaseOf(sim) === "ROUT" && game.timeScale !== 1) {
        game.timeScale = 1;
        game.uiPhase = null;
      }

      // The Battle is decided — let the rout play out, then show results.
      if (sim.isOver() && !game.endScheduled) {
        game.endScheduled = true;
        setTimeout(() => {
          if (game.mode === "battle" && game.onDecided) game.onDecided(sim.getResult());
        }, 1400);
      }

      updateHud(bridge, sim, game);
    }

    // --- draw units -------------------------------------------------------
    const t = state.clock.elapsedTime;
    const battleDt = dt * game.timeScale;
    const blend = game.running ? Math.min(1, game.acc / SIM_STEP) : 1;
    figures.update(sim, game.deathClock, battleDt, t, blend, game.reduced ? noDust : dust.emit);
    if (sim && firstFrame.current === "waiting") firstFrame.current = "drawing";
    dust.update(battleDt);

    // --- arrows -----------------------------------------------------------
    const arrowMesh = arrowRef.current;
    if (arrowMesh) {
      let count = 0;
      if (sim) {
        for (let i = 0; i < sim.arrows.length && count < ARROW_CAP; i++) {
          const a = sim.arrows[i];
          const k = Math.min(1, a.t / a.dur);
          const dist = Math.hypot(a.tx - a.sx, a.tz - a.sz);
          dummy.position.set(
            a.sx + (a.tx - a.sx) * k,
            1.2 + dist * 0.64 * k * (1 - k),
            a.sz + (a.tz - a.sz) * k,
          );
          dummy.rotation.set(0, Math.atan2(a.tx - a.sx, a.tz - a.sz), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          arrowMesh.setMatrixAt(count++, dummy.matrix);
        }
      }
      arrowMesh.count = count;
      arrowMesh.instanceMatrix.needsUpdate = true;
    }

    // --- fps chip ---------------------------------------------------------
    fps.current.frames++;
    fps.current.time += dt;
    if (fps.current.time >= 0.5) {
      if (bridge.fps) {
        bridge.fps.textContent = `${Math.round(fps.current.frames / fps.current.time)} FPS`;
      }
      fps.current.frames = 0;
      fps.current.time = 0;
    }

    // --- camera director ----------------------------------------------------
    if (sim && game.running) {
      if (action.sim !== sim) {
        action.sim = sim;
        action.x = 0;
        action.z = 0;
      }
      figures.followMelee(sim, action, dt);
    }
    updateCamera(state.camera, game, action, camPos, camTgt, dt, t);
  });

  return (
    <>
      <primitive object={figures.group} />
      <primitive object={dust.mesh} />
      <instancedMesh
        ref={(m) => {
          arrowRef.current = m;
          if (m) m.count = 0;
        }}
        args={[arrowGeometry, undefined, ARROW_CAP]}
        frustumCulled={false}
        castShadow
      >
        <meshStandardMaterial vertexColors roughness={0.6} />
      </instancedMesh>
    </>
  );
}

const noDust = () => {};

// The last blows of a decided battle set sim.phase back to CLASH; for the camera
// and the HUD a decided battle stays a rout.
const phaseOf = (sim) => (sim.isOver() ? "ROUT" : sim.phase);

function updateHud(bridge, sim, game) {
  const { world } = sim;
  let aliveA = 0;
  let aliveB = 0;
  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i]) continue;
    if (world.team[i] === 0) aliveA++;
    else aliveB++;
  }
  if (bridge.aliveA) bridge.aliveA.textContent = String(aliveA);
  if (bridge.aliveB) bridge.aliveB.textContent = String(aliveB);
  if (bridge.moraleA) bridge.moraleA.style.width = `${(sim.morale[0] * 100).toFixed(1)}%`;
  if (bridge.moraleB) bridge.moraleB.style.width = `${(sim.morale[1] * 100).toFixed(1)}%`;
  if (bridge.phase) {
    const routed = sim.getResult()?.routed;
    bridge.phase.textContent =
      game.uiPhase ?? (routed ? `ROUT — ARMY ${routed}` : sim.phase);
  }
  if (bridge.clock) bridge.clock.textContent = formatClock(sim.simTime);
  if (bridge.speed) bridge.speed.textContent = game.timeScale < 1 ? "0.3× SLOW-MO" : "1.0×";
}

function updateCamera(camera, game, action, camPos, camTgt, dt, t) {
  // A tall, narrow screen needs a wider lens to keep both sides in the picture
  const fov = camera.aspect < 1 ? 56 : 42;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  const sim = game.sim;
  let tx = 0;
  let ty = 0;
  let tz = 0;
  let px;
  let py;
  let pz;

  if (game.manual) {
    const cx = game.mode !== "setup" && sim ? action.x : 0;
    const cz = game.mode !== "setup" && sim ? action.z : 0;
    const o = game.orbit;
    tx = cx;
    ty = 1.5;
    tz = cz;
    px = cx + Math.sin(o.theta) * Math.cos(o.phi) * o.r;
    py = Math.sin(o.phi) * o.r;
    pz = cz + Math.cos(o.theta) * Math.cos(o.phi) * o.r;
  } else if (game.mode === "setup" || !game.running || !sim) {
    // Side on, armies left and right, drifting slowly; on a tall screen from one
    // end instead, so both still fit. Aimed low to keep them above the panels.
    const tall = camera.aspect < 1;
    const th = (tall ? -0.3 : -Math.PI / 2) + Math.sin(t * (game.reduced ? 0.03 : 0.09)) * (tall ? 0.25 : 0.5);
    const r = tall ? 66 : 82;
    const low = tall ? 14 : 28;
    px = Math.sin(th) * r;
    py = 45;
    pz = Math.cos(th) * r;
    tx = Math.sin(th) * low;
    tz = Math.cos(th) * low;
  } else {
    const f = action;
    const phase = game.uiPhase ?? phaseOf(sim);
    const th = t * (game.reduced ? 0.03 : 0.09);
    if (phase === "DEPLOY") {
      px = 44;
      py = 26;
      pz = 0;
    } else if (phase === "ADVANCE") {
      const a = sim.centroids[0];
      const b = sim.centroids[1];
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      tx = mx;
      ty = 1.5;
      tz = mz;
      px = mx + Math.sin(th) * 34;
      py = 11;
      pz = mz + Math.cos(th) * 34;
    } else if (phase === "CLIMAX") {
      tx = f.x;
      ty = 1.2;
      tz = f.z;
      px = f.x + Math.sin(th * 2.2) * 15;
      py = 7;
      pz = f.z + Math.cos(th * 2.2) * 15;
    } else if (phase === "ROUT") {
      tx = f.x;
      ty = 1.5;
      tz = f.z;
      px = f.x + Math.sin(th) * 30;
      py = 15;
      pz = f.z + Math.cos(th) * 30;
    } else {
      tx = f.x;
      ty = 1.2;
      tz = f.z;
      px = f.x + Math.sin(th) * 26;
      py = 13;
      pz = f.z + Math.cos(th) * 26;
    }
  }

  const k = 1 - Math.exp(-(game.manual ? 8 : 2.6) * dt);
  camPos.x += (px - camPos.x) * k;
  camPos.y += (py - camPos.y) * k;
  camPos.z += (pz - camPos.z) * k;
  camTgt.x += (tx - camTgt.x) * k;
  camTgt.y += (ty - camTgt.y) * k;
  camTgt.z += (tz - camTgt.z) * k;
  camera.position.copy(camPos);
  camera.lookAt(camTgt);
}
