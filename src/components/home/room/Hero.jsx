import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { person } from "@/content/portfolio";
import Panel from "./Panel";
import PhoneDeck from "./PhoneDeck";
import Still from "./Still";
import Loader from "../loading/Loader";
import { startRoom } from "./load";
import { STATIONS, hashOf, stationBeside, stationById } from "./stations";
import still from "./still.module.css";
import css from "../home.module.css";

// All of three.js arrives with the room, after the words are on screen
const Room = dynamic(() => import("./Room"), { ssr: false });

const TURN = 0.62; // how far the room turns either way, in radians

function hasWebGL() {
  try {
    const probe = document.createElement("canvas").getContext("webgl2");
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(probe);
  } catch {
    return false;
  }
}

const SIDES = [[-1, "Previous", "M19 5 8 16l11 11"], [1, "Next", "m13 5 11 11-11 11"]];
// Things that have their own use for the arrow keys
const USES_ARROWS = "input, textarea, select, [contenteditable], [role=slider], [role=toolbar], [role=menu], [role=listbox], [role=tablist]";

// All there is room for on a phone
const FIRST_SENTENCE = person.intro.slice(0, person.intro.indexOf(". ") + 1) || person.intro;

const urlOf = (id) => `${window.location.pathname}${window.location.search}${id ? `#${hashOf(id)}` : ""}`;
const readHash = () => STATIONS.find((s) => `#${hashOf(s.id)}` === window.location.hash)?.id ?? null;

// Rendered on the server too: anything that depends on the browser waits for the first effect.
export default function Hero({ night, onNight, reduced, phone, font, onChapter }) {
  const [open, setOpen] = useState(null);
  const [hover, setHover] = useState(null);
  const [job, setJob] = useState(null);
  const [webgl, setWebgl] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [canvasId, setCanvasId] = useState(0);
  const [active, setActive] = useState(true);
  const [near, setNear] = useState(true);

  const heroRef = useRef(null);
  const stageRef = useRef(null);
  const labelRef = useRef(null);
  const headingRef = useRef(null);
  const turnRef = useRef(null);
  const overviewFrame = useRef(null);
  const stationFrame = useRef(null);
  const frames = useRef({ overview: overviewFrame, station: stationFrame }).current;
  const buttons = useRef({});
  const control = useRef({ dragAz: 0, dragEl: 0, x: 0, y: 0, limit: TURN });
  const focusNext = useRef(null);
  const openNow = useRef(null); // ahead of the next render, so quick presses count from the right station
  const sides = useRef(null);

  const go = useCallback(
    (id) => {
      const url = urlOf(id);
      // On phones the deck shows the words: a tap in the room only turns to another card, so like a swipe it
      // adds no step for Back and leaves focus where it is
      if (id !== readHash()) window.history[phone ? "replaceState" : "pushState"]({ ...window.history.state, url, as: url }, "", url);
      focusNext.current = phone ? null : id ? "panel" : openNow.current;
      openNow.current = id;
      setOpen(id);
      setHover(null);
      setJob(null);
      if (window.scrollY > 4) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    },
    [reduced, phone]
  );

  // A swipe is not a visit to a new place: Back still leaves the page, and neither focus nor the page moves
  const settle = useCallback((id) => {
    if (id === openNow.current) return;
    openNow.current = id;
    const url = urlOf(id);
    window.history.replaceState({ ...window.history.state, url, as: url }, "", url);
    setOpen(id);
    setHover(null);
    setJob(null);
  }, []);

  const step = useCallback(
    (by) => {
      if (!openNow.current) return;
      const pressed = sides.current?.contains(document.activeElement);
      go(stationBeside(openNow.current, by).id);
      if (pressed) focusNext.current = null; // stay on the arrow, ready for the next press
    },
    [go]
  );

  const leaveFor = useCallback(
    (chapter) => {
      // On phones nothing has to fold away, so the deck keeps its place for the way back
      if (!phone) {
        openNow.current = null;
        setOpen(null);
        setJob(null);
      }
      onChapter(chapter);
    },
    [onChapter, phone]
  );

  useEffect(() => {
    openNow.current = readHash();
    setOpen(openNow.current);
    // The first WebGL context starts the graphics driver, which is slow, so a worker makes it if it can
    let dead = false;
    startRoom().probe.then((ok) => {
      if (dead) return;
      if (ok || hasWebGL()) setMounted(true);
      else setWebgl(false);
    });
    return () => { dead = true; };
  }, []);

  useEffect(() => {
    const sync = () => {
      const { hash } = window.location;
      // On phones a link to a chapter leaves the station open, so the deck keeps its place
      if (phone && hash && !hash.startsWith(`#${hashOf("")}`)) return;
      openNow.current = readHash();
      setOpen(openNow.current);
    };
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, [phone]);

  useEffect(() => {
    control.current.limit = open ? 0.2 : TURN;
    if (!open) return undefined;
    const onKey = (e) => {
      const hero = heroRef.current;
      const seen = hero.getBoundingClientRect().bottom >= window.innerHeight / 2;
      // On phones the station stays open while the chapters are read, where Escape belongs to other things
      if (e.key === "Escape" && (seen || !phone)) go(null);
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!by || e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Only while the room is what the reader is looking at
      if (!seen) return;
      if (e.target !== document.body && (!hero.contains(e.target) || e.target.closest(USES_ARROWS))) return;
      e.preventDefault();
      step(by);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go, step, phone]);

  // Move focus with the camera: into the panel on open, back to its button on close
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (!target) return;
    (target === "panel" ? headingRef.current : buttons.current[target])?.focus({ preventScroll: true });
  }, [open]);

  // Stop drawing when the room is out of sight, and give the GPU back when it is far away
  useEffect(() => {
    let seen = true;
    const update = () => setActive(seen && !document.hidden);
    const inView = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      update();
    });
    const nearby = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "60% 0px" });
    inView.observe(heroRef.current);
    nearby.observe(heroRef.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      inView.disconnect();
      nearby.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // Drag to turn, pointer for a little parallax
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const c = control.current;
    let start = null;
    const syncTurn = () => {
      if (turnRef.current) turnRef.current.value = String(Math.round((-c.dragAz / TURN) * 100));
    };
    c.onDragReset = syncTurn;
    const down = (e) => {
      if (e.button) return;
      start = { x: e.clientX, y: e.clientY, az: c.dragAz, el: c.dragEl, touch: e.pointerType === "touch" };
    };
    const move = (e) => {
      if (e.pointerType !== "touch") {
        c.x = (e.clientX / window.innerWidth) * 2 - 1;
        c.y = (e.clientY / window.innerHeight) * 2 - 1;
      }
      if (!start) return;
      const scale = start.touch ? 0.006 : 0.0034;
      c.dragAz = Math.min(Math.max(start.az - (e.clientX - start.x) * scale, -c.limit), c.limit);
      if (!start.touch) c.dragEl = Math.min(Math.max(start.el + (e.clientY - start.y) * 0.002, -c.limit * 0.4), c.limit * 0.5);
      stage.dataset.dragging = "true";
      syncTurn();
      c.invalidate?.();
    };
    const up = () => {
      start = null;
      delete stage.dataset.dragging;
    };
    stage.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      stage.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [webgl]);

  const onHover = useCallback((id, leaving) => {
    setHover((now) => (id === null && leaving && now !== leaving ? now : id));
  }, []);
  const onFail = useCallback(() => setWebgl(false), []);
  // The browser usually gives a lost context back at once; if not, the words take over
  const patience = useRef(0);
  const onLost = useCallback(() => {
    setShown(false);
    patience.current = setTimeout(onFail, 4000);
  }, [onFail]);
  const onRestored = useCallback(() => {
    clearTimeout(patience.current);
    setCanvasId((n) => n + 1);
  }, []);

  const wanted = mounted && near;
  const onReady = useCallback(() => setShown(true), []);
  useEffect(() => {
    if (!wanted) {
      setShown(false);
      return undefined;
    }
    let dead = false;
    import("./Room").catch(() => !dead && onFail());
    return () => {
      dead = true;
      clearTimeout(patience.current);
    };
  }, [wanted, onFail]);

  const tip = hover && hover !== open ? stationById(hover) : null;
  const station = stationById(open);

  return (
    <div
      ref={heroRef}
      id="room"
      className={css.hero}
      data-open={open ? "true" : "false"}
      data-flat={!webgl}
      data-hot={Boolean(hover)}
    >
      {webgl ? (
        <div ref={stageRef} className={css.stage} aria-hidden="true">
          <Still night={night} hidden={shown} />
          {wanted ? (
            <div className={still.room} data-shown={shown}>
              <Room
                key={canvasId}
                active={active}
                onReady={onReady}
                reduced={reduced}
                phone={phone}
                onLost={onLost}
                onRestored={onRestored}
                onFail={onFail}
                open={open}
                night={night}
                hover={hover}
                job={job}
                font={font}
                frames={frames}
                labelRef={labelRef}
                control={control}
                onOpen={go}
                onHover={onHover}
              />
            </div>
          ) : null}
          <div className={css.loaderFrame}>
            <Loader on={near && !shown} label="Loading 3D room" />
          </div>
        </div>
      ) : null}
      <div ref={overviewFrame} className={css.overviewFrame} aria-hidden="true" />
      <div ref={stationFrame} className={css.stationFrame} aria-hidden="true" />

      <header className={css.top}>
        <div className={css.who}>
          <h1>{person.name}</h1>
          <p>{person.role}</p>
        </div>
        <nav className={css.nav} aria-label="Workshop stations">
          {STATIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              ref={(node) => { buttons.current[s.id] = node; }}
              data-station={s.id}
              data-primary={s.primary || undefined}
              aria-pressed={open === s.id}
              onClick={() => go(open === s.id ? null : s.id)}
              onPointerEnter={(e) => e.pointerType !== "touch" && onHover(s.id)}
              onPointerLeave={() => onHover(null, s.id)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(s.id)}
              onBlur={() => onHover(null, s.id)}
            >
              {s.label}
            </button>
          ))}
        </nav>
        {webgl ? (
          <button
            type="button"
            role="switch"
            aria-checked={night}
            aria-label="Night lighting"
            className={css.light}
            onClick={onNight}
          >
            <span className={css.lightText}>{night ? "Night" : "Day"}</span>
            <span className={css.track}><span className={css.knob} /></span>
          </button>
        ) : null}
      </header>

      <div className={css.intro} aria-hidden={Boolean(open) && !(phone && !webgl)}>
        <p className={css.headline}>
          {person.headline.split(/(full-stack)/i).map((part) =>
            /^full-stack$/i.test(part) ? <span key={part}>{part}</span> : part
          )}
        </p>
        <p className={`${css.about} ${css.whole}`}>{person.intro}</p>
        <p className={`${css.about} ${css.first}`}>{FIRST_SENTENCE}</p>
      </div>
      <PhoneDeck phone={phone} reduced={reduced} open={open} onSettle={settle} onChapter={leaveFor} />
      {station ? (
        <Panel station={station} headingRef={headingRef} onClose={() => go(null)} onJob={setJob} onChapter={leaveFor} />
      ) : null}
      {station && webgl ? (
        <div ref={sides} className={css.sides} role="group" aria-label="Walk round the room">
          {SIDES.map(([by, word, arrow]) => (
            <button key={word} type="button" data-side={word} onClick={() => step(by)}>
              <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d={arrow} /></svg>
              <span>{word}: {stationBeside(open, by).label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {webgl ? (
        <label className={css.turn}>
          <span>Turn the room</span>
          <input
            ref={turnRef}
            type="range"
            min="-100"
            max="100"
            defaultValue="0"
            disabled={Boolean(open)}
            onChange={(e) => {
              control.current.dragAz = (-Number(e.target.value) / 100) * TURN;
              control.current.invalidate?.();
            }}
          />
        </label>
      ) : null}
      <div ref={labelRef} className={css.tip} data-show={Boolean(tip)} aria-hidden="true">
        {tip?.tip}
      </div>
    </div>
  );
}
