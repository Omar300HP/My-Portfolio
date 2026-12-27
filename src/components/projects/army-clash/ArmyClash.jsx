import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSimulation, nextRoundArmies } from "@/lib/army-clash";
import Loader, { NoLoaders } from "@/components/home/loading/Loader";
import { PHONE } from "@/lib/quality";
import { usePrefersReducedMotion } from "./hooks";
import {
  BALANCED,
  EMPTY,
  PAINT,
  UNIT_CAP,
  cfgToUnits,
  formatClock,
  newSeed,
  totalUnits,
  unitsToCfg,
  vetCore,
} from "./ui-data";
import { rounded } from "./font";
import BattleCanvas from "./BattleCanvas";
import TopBar from "./TopBar";
import SetupOverlay from "./SetupOverlay";
import BattleHud from "./BattleHud";
import ResultsOverlay from "./ResultsOverlay";

// Phones, held either way. globals.css uses the same query for the layout.
const COMPACT = `${PHONE}, (pointer: coarse) and (max-height: 500px)`;
const zoomTo = (r) => Math.max(14, Math.min(150, r));

// The Army Clash game. React state drives which screen shows (setup → battle
// → results); everything per-frame (sim stepping, camera, HUD counters) lives
// on a mutable `game` object shared with the canvas so the render loop never
// causes React re-renders.
export default function ArmyClash() {
  const reduced = usePrefersReducedMotion();

  const [mode, setMode] = useState("setup");
  const [cfgA, setCfgA] = useState(BALANCED);
  const [cfgB, setCfgB] = useState(BALANCED);
  const [seed, setSeed] = useState(42137);
  const [roundNum, setRoundNum] = useState(1);
  const [vetSide, setVetSide] = useState(null);
  const [toast, setToast] = useState("");
  const [isManual, setIsManual] = useState(false);
  const [result, setResult] = useState(null);
  // The battlefield: "loading" until its first frame is drawn, then "ready", or "failed"
  const [field, setField] = useState("loading");

  // Mutable per-frame state, owned here, driven inside the canvas frame loop.
  const game = useRef({
    sim: null,
    running: false,
    acc: 0,
    timeScale: 1,
    climaxHandled: false,
    climaxEndAt: 0,
    uiPhase: null,
    endScheduled: false,
    manual: false,
    orbit: { theta: 0.6, phi: 0.42, r: 62 },
    deathClock: null,
    reduced: false,
    mode: "setup",
    onDecided: null,
    // What the canvas needs to know to decide whether to draw
    dirty: true,
    dragging: false,
    flying: false,
    zoomedAt: -Infinity,
    shadowStale: false,
    compact: false,
  }).current;
  game.reduced = reduced;
  game.mode = mode;

  const bridge = useRef({}).current; // DOM refs the frame loop writes into

  const rebuildPreview = useCallback(
    (a, b, s) => {
      const sim = createSimulation({
        armies: [
          { id: "A", units: cfgToUnits(a) },
          { id: "B", units: cfgToUnits(b) },
        ],
        seed: s,
      });
      game.sim = sim;
      game.deathClock = new Float32Array(sim.world.n).fill(-1);
      game.running = false;
      game.dirty = true;
    },
    [game],
  );

  useEffect(() => {
    const query = window.matchMedia(COMPACT);
    const update = () => {
      game.compact = query.matches;
      game.dirty = true;
    };
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, [game]);

  // Deploy preview: in setup mode the composed armies stand on the field.
  useEffect(() => {
    if (mode === "setup") rebuildPreview(cfgA, cfgB, seed);
  }, [mode, cfgA, cfgB, seed, rebuildPreview]);

  const adjust = (army, type, delta) => {
    const [cfg, setCfg] = army === "A" ? [cfgA, setCfgA] : [cfgB, setCfgB];
    const next = { ...cfg, [type]: Math.max(0, cfg[type] + delta) };
    const total = totalUnits(next);
    if (total > UNIT_CAP) {
      next[type] -= total - UNIT_CAP;
      setToast(`CAP ${UNIT_CAP}/SIDE — KEEPS THE SIM AT 60FPS`);
    } else {
      setToast("");
    }
    setCfg(next);
  };

  const applyPreset = (army, presetCfg) => {
    (army === "A" ? setCfgA : setCfgB)({ ...presetCfg });
    setToast("");
  };

  const lastSetup = useRef(null);

  const launch = useCallback(
    (setup) => {
      const sim = createSimulation({
        armies: [
          { id: "A", units: cfgToUnits(setup.cfgA) },
          { id: "B", units: cfgToUnits(setup.cfgB) },
        ],
        seed: setup.seed,
      });
      game.sim = sim;
      game.deathClock = new Float32Array(sim.world.n).fill(-1);
      game.running = true;
      game.acc = 0;
      game.timeScale = 1;
      game.climaxHandled = false;
      game.uiPhase = null;
      game.endScheduled = false;
      game.manual = false;
      setIsManual(false);
      setResult(null);
      setToast("");
      setMode("battle");
    },
    [game],
  );

  const startBattle = () => {
    if (!totalUnits(cfgA) || !totalUnits(cfgB)) {
      setToast("BOTH ARMIES NEED AT LEAST ONE UNIT");
      return;
    }
    lastSetup.current = { cfgA: { ...cfgA }, cfgB: { ...cfgB }, seed };
    launch(lastSetup.current);
  };

  // Called by the frame loop (via timeout) once the Battle is decided.
  game.onDecided = useCallback(
    (simResult) => {
      const sum = (byType) => Object.values(byType).reduce((a, c) => a + c, 0);
      const vetCounts = unitsToCfg(nextRoundArmies(simResult)[simResult.winner]);
      setResult({
        winner: simResult.winner,
        loser: simResult.loser,
        seed: lastSetup.current?.seed ?? seed,
        clock: formatClock(simResult.routedAt),
        survivors: sum(simResult.survivors[simResult.winner]),
        fielded: sum(simResult.fielded[simResult.winner]),
        vetCounts,
        rows: [
          {
            label: "FIELDED",
            a: String(sum(simResult.fielded.A)),
            b: String(sum(simResult.fielded.B)),
          },
          {
            label: "SURVIVORS",
            a: String(sum(simResult.standing.A)),
            b: String(sum(simResult.standing.B)),
          },
          {
            label: "VETERAN CORE",
            a: simResult.winner === "A" ? vetCore(vetCounts) : "—",
            b: simResult.winner === "B" ? vetCore(vetCounts) : "—",
          },
        ],
      });
      setMode("results");
    },
    [seed],
  );

  const replayBattle = () => {
    if (lastSetup.current) launch(lastSetup.current);
  };

  const restartAll = () => {
    setCfgA(BALANCED);
    setCfgB(BALANCED);
    setSeed(newSeed());
    setRoundNum(1);
    setVetSide(null);
    setResult(null);
    setIsManual(false);
    game.manual = false;
    setMode("setup");
  };

  const nextRound = () => {
    if (!result) return;
    if (result.winner === "A") {
      setCfgA({ ...result.vetCounts });
      setCfgB({ ...EMPTY });
    } else {
      setCfgB({ ...result.vetCounts });
      setCfgA({ ...EMPTY });
    }
    setVetSide(result.winner);
    setRoundNum((r) => r + 1);
    setSeed(newSeed());
    setResult(null);
    setIsManual(false);
    game.manual = false;
    setMode("setup");
  };

  const resumeDirector = () => {
    game.manual = false;
    setIsManual(false);
  };

  // Pointer / wheel camera control: dragging, pinching or scrolling takes the camera.
  const hostRef = useRef(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const pointers = new Map(); // id → last position; one orbits, two pinch
    let moved = 0;
    let span = 0; // distance between two fingers

    const takeCamera = () => {
      if (!game.manual) {
        game.manual = true;
        if (modeRef.current === "battle") setIsManual(true);
      }
    };
    const fingerSpan = () => {
      const [a, b] = pointers.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e) => {
      if (e.target.closest && e.target.closest("button,a")) return;
      // A first finger means no other is down, whatever a lost "up" left behind
      if (e.isPrimary) pointers.clear();
      if (pointers.size >= 2) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      game.dragging = true;
      if (pointers.size === 1) moved = 0;
      else span = fingerSpan();
    };
    const move = (e) => {
      const at = pointers.get(e.pointerId);
      if (!at) return;
      const dx = e.clientX - at.x;
      const dy = e.clientY - at.y;
      at.x = e.clientX;
      at.y = e.clientY;
      if (pointers.size === 2) {
        const next = fingerSpan();
        if (span && next) {
          takeCamera();
          game.orbit.r = zoomTo((game.orbit.r * span) / next);
        }
        span = next;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) takeCamera();
      if (game.manual) {
        game.orbit.theta -= dx * 0.0055;
        game.orbit.phi = Math.max(0.12, Math.min(1.25, game.orbit.phi + dy * 0.004));
      }
    };
    const up = (e) => {
      pointers.delete(e.pointerId);
      game.dragging = pointers.size > 0;
    };
    const wheel = (e) => {
      e.preventDefault();
      takeCamera();
      game.zoomedAt = performance.now();
      game.orbit.r = zoomTo(game.orbit.r * (1 + e.deltaY * 0.001));
    };

    host.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    host.addEventListener("wheel", wheel, { passive: false });
    return () => {
      game.dragging = false;
      host.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      host.removeEventListener("wheel", wheel);
    };
  }, [game]);

  return (
    <div
      className={`ac-root ${rounded.className}`}
      data-mode={mode}
      style={{
        position: "fixed",
        inset: 0,
        background: PAINT.marigold,
        color: PAINT.ink,
        overflow: "hidden",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <div ref={hostRef} className="ac-field" style={{ position: "absolute", inset: 0, cursor: "grab", touchAction: "none" }}>
        <BattleCanvas game={game} bridge={bridge} onStatus={setField} />
      </div>

      {/* Over the battlefield, under the bar and the panels */}
      <div
        className="ac-field-note"
        style={{ "--load-ground": PAINT.marigold, "--load-ink": PAINT.ink }}
      >
        <Loader on={field === "loading"} label="Loading the battlefield" />
        {field === "failed" && (
          <p role="status">This battle needs WebGL, which this browser has turned off.</p>
        )}
      </div>
      <NoLoaders />
      {/* The free space is the upper middle; a small screen only has the strip under the bar */}
      <style jsx>{`
        .ac-field-note {
          position: absolute;
          left: 0;
          right: 0;
          top: 80px;
          height: 34vh;
          display: grid;
          place-items: center;
          pointer-events: none;
        }
        p {
          margin: 0 12px;
          padding: 8px 18px;
          border-radius: 18px;
          background: var(--load-ground);
          color: var(--load-ink);
          font-size: 1rem;
          font-weight: 800;
          line-height: 1.25;
          text-align: center;
        }
        @media (max-width: 700px), (max-height: 560px) {
          .ac-field-note {
            top: 56px;
            height: 40px;
          }
          p {
            padding: 3px 12px;
            font-size: 0.8rem;
          }
          .ac-field-note :global([data-on] > div) {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 4px 14px 4px 10px;
          }
          .ac-field-note :global([data-on] > div > div) {
            --w: 12px;
            --h: 14px;
          }
          .ac-field-note :global([data-on] p) {
            font-size: 14px;
          }
        }
      `}</style>

      <TopBar seed={seed} roundNum={roundNum} bridge={bridge} />

      {mode === "setup" && (
        <SetupOverlay
          cfgA={cfgA}
          cfgB={cfgB}
          roundNum={roundNum}
          vetSide={vetSide}
          toast={toast}
          disabled={field === "failed"}
          onAdjust={adjust}
          onPreset={applyPreset}
          onStart={startBattle}
        />
      )}

      {mode === "battle" && (
        <BattleHud bridge={bridge} isManual={isManual} onResumeDirector={resumeDirector} />
      )}

      {mode === "results" && result && (
        <ResultsOverlay
          result={result}
          onNextRound={nextRound}
          onReplay={replayBattle}
          onRestart={restartAll}
        />
      )}
    </div>
  );
}
