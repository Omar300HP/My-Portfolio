import { useCallback, useEffect, useRef, useState } from "react";
import { useMedia } from "@/hooks/useMedia";
import { PHONE } from "@/lib/quality";
import { LAYERS } from "./content";
import { CLOSED, EXPLODED, FIRST_LAYER, framesFor } from "./layout";
import PhoneMachine, { INTRO, Marked, TITLE } from "./PhoneMachine";
import Loader from "../loading/Loader";
import css from "./machine.module.css";

const NAMES = LAYERS.map((l) => l.name);

// Every label that points at a part: the five names, then three per layer.
const LABELS = [
  ...LAYERS.map((l) => ({ key: l.id, station: EXPLODED, text: l.name, slot: "side" })),
  ...LAYERS.flatMap((l, i) =>
    l.callouts.map(([text, slot]) => ({ key: `${l.id}:${text}`, station: FIRST_LAYER + i, text, slot }))
  ),
];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => t * t * (3 - 2 * t);
const fade = (d, from = 0.38, to = 0.5) => 1 - ease(clamp01((Math.abs(d) - from) / (to - from)));

// The opening text stays while the machine comes apart, so its panel covers two stations.
const PANELS = [
  { from: 0, to: EXPLODED },
  ...LAYERS.map((_, i) => ({ from: FIRST_LAYER + i, to: FIRST_LAYER + i })),
  { from: CLOSED, to: CLOSED },
];

// Without JavaScript nothing can move, so every text is laid out as a plain page.
const NO_SCRIPT = `<style>
.${css.root}{height:auto!important}
.${css.pin}{position:static!important;height:auto!important;overflow:visible!important;padding:64px 0}
.${css.panel}{position:static!important;width:auto!important;max-width:720px;padding:0 24px!important;margin:0 auto 72px;opacity:1!important;background:none!important;box-shadow:none!important}
.${css.controls},.${css.overlay}{display:none!important}
</style>`;

export default function MachineStory() {
  const section = useRef(null);
  const canvas = useRef(null);
  const pin = useRef(null);
  const apart = useRef(null);
  const panels = useRef([]);
  const labels = useRef([]);
  const lines = useRef([]);
  const stage = useRef(null);
  const manual = useRef(0);
  const [station, setStation] = useState(0);
  const [live, setLive] = useState(false);
  const [flat, setFlat] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [away, setAway] = useState(false); // too far to be loading
  const [canvasId, setCanvasId] = useState(0);
  // Phones get PhoneMachine instead: no stage, no pinned height, nothing following the scroll
  const phone = useMedia(PHONE);

  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);

  // Hold a WebGL context only while the chapter is near the viewport.
  useEffect(() => {
    if (flat) return undefined;
    // The hook is still false on the first render, so ask the browser itself
    if (window.matchMedia(PHONE).matches) {
      setLive(false);
      return undefined;
    }
    const near = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setLive(true);
      setAway(!e.isIntersecting);
    }, { rootMargin: "100% 0px" });
    const far = new IntersectionObserver(([e]) => !e.isIntersecting && setLive(false), { rootMargin: "160% 0px" });
    const seen = new IntersectionObserver(([e]) => stage.current && stage.current.setRunning(e.isIntersecting));
    [near, far, seen].forEach((o) => o.observe(section.current));
    return () => [near, far, seen].forEach((o) => o.disconnect());
  }, [flat, phone]);

  useEffect(() => {
    if (flat || window.matchMedia(PHONE).matches) return undefined;
    const root = section.current;
    let gone = false;
    let built = null;
    let patience = 0;
    let vh = 1;
    const widths = LABELS.map(() => 0);
    const shown = LABELS.map(() => -1);

    const place = (s, points, w, h) => {
      if (!pin.current) return; // leaving the page: refs are already gone
      for (let i = 0; i < PANELS.length; i++) {
        const el = panels.current[i];
        const { from, to } = PANELS[i];
        const d = s < from ? s - from : s > to ? s - to : 0;
        el.style.opacity = fade(d).toFixed(3);
        el.style.transform = `translate3d(0, ${(-d * 90).toFixed(1)}px, 0)`;
        // A link that cannot be seen must not take focus
        if (el.dataset.hides) el.style.visibility = el.style.opacity > 0 ? "visible" : "hidden";
      }
      apart.current.style.opacity = fade(s, 0.16, 0.4).toFixed(3);
      apart.current.style.visibility = s > 0.4 ? "hidden" : "visible";
      if (!points) return;

      const frames = framesFor(w, h);
      for (let i = 0; i < LABELS.length; i++) {
        const { key, station: at, slot } = LABELS[i];
        // The five names also show when the machine is taken apart by hand
        const byHand = at === EXPLODED && s < 0.3 ? clamp01((manual.current - 0.7) / 0.2) : 0;
        const a = Math.max(clamp01((0.28 - Math.abs(s - at)) / 0.12), byHand);
        const el = labels.current[i];
        const [line, dot] = lines.current[i].children;
        if (a !== shown[i]) {
          shown[i] = a;
          el.style.opacity = a;
          lines.current[i].style.opacity = a;
        }
        if (a === 0) continue;
        const p = points[key];
        const f = frames[at];
        const width = widths[i];
        let x;
        let y;
        let from;
        let bend;
        if (slot === "side") {
          // The hand-opened machine sits further right
          x = byHand ? Math.min((f[2] + 0.06) * w, w - widths[0] - 12) : f[2] * w + 28;
          y = p.y - 44;
          from = x - 8;
          bend = from - 26;
        } else {
          const left = slot[1] === "l";
          x = left ? f[0] * w : f[2] * w - width;
          y = slot[0] === "t" ? f[1] * h - 20 : f[3] * h + 22;
          from = left ? x + width + 8 : x - 8;
          bend = left ? from + 28 : from - 28;
        }
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateY(-50%)`;
        line.setAttribute(
          "points",
          `${from.toFixed(1)},${y.toFixed(1)} ${bend.toFixed(1)},${y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`
        );
        dot.setAttribute("cx", p.x.toFixed(1));
        dot.setAttribute("cy", p.y.toFixed(1));
      }
    };

    const onScroll = () => {
      if (!section.current) return;
      const step = section.current.dataset.step || 1;
      const s = Math.min(CLOSED, Math.max(0, -section.current.getBoundingClientRect().top / step));
      if (built) built.scroll(s);
      else {
        const at = reduced ? Math.round(s) : s;
        place(at, null);
        setStation(Math.round(at));
      }
    };
    const measure = () => {
      // No width: the phone layout has just hidden the pin, and this effect is about to be cleaned up
      if (!pin.current?.clientWidth) return;
      const w = pin.current.clientWidth;
      vh = pin.current.clientHeight;
      const step = vh * 0.52;
      section.current.dataset.step = step;
      section.current.style.height = `${step * (CLOSED + 0.35) + vh}px`;
      labels.current.forEach((el, i) => (widths[i] = el.offsetWidth));
      if (built) built.resize(w, vh);
      onScroll();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(pin.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    measure();

    if (live) {
      const font = getComputedStyle(section.current).fontFamily;
      // three.js is only fetched here, when the chapter comes near
      Promise.all([import("./stage"), document.fonts.load(`900 100px ${font}`).catch(() => {})])
        .then(([{ createStage }]) =>
          gone
            ? null
            : createStage({
                canvas: canvas.current,
                font,
                names: NAMES,
                reduced,
                isGone: () => gone,
                onStation: setStation,
                onFrame: place,
                onDrawn() {
                  canvas.current?.setAttribute("data-ready", "");
                  setDrawn(true);
                },
                // The browser usually gives a lost context back at once; if not, the words take over
                onLost() {
                  setDrawn(false);
                  patience = setTimeout(() => setFlat(true), 4000);
                  canvas.current?.addEventListener("webglcontextrestored", () => setCanvasId((n) => n + 1), { once: true });
                },
              })
        )
        .then((result) => {
          if (!result) return;
          built = stage.current = result;
          built.setManual(manual.current);
          measure();
          const step = section.current.dataset.step;
          built.jump(Math.min(CLOSED, Math.max(0, -section.current.getBoundingClientRect().top / step)));
          const r = section.current.getBoundingClientRect();
          built.setRunning(r.top < window.innerHeight && r.bottom > 0);
        })
        .catch(() => !gone && setFlat(true));
    }

    return () => {
      gone = true;
      clearTimeout(patience);
      setDrawn(false);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      stage.current = null;
      if (built) built.dispose();
      // A turn to the phone layout must not be left with the pinned height
      root.style.height = "";
      delete root.dataset.step;
    };
  }, [live, flat, reduced, canvasId, phone]);

  const goTo = useCallback(
    (index) => {
      const top = section.current.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + index * section.current.dataset.step, behavior: reduced ? "auto" : "smooth" });
    },
    [reduced]
  );

  const panel = (i) => (el) => {
    if (el) panels.current[i] = el;
  };

  return (
    <section ref={section} id="machine" className={`${css.root} ${flat ? css.flat : ""}`} aria-label={TITLE}>
      <noscript dangerouslySetInnerHTML={{ __html: NO_SCRIPT }} />
      <div ref={pin} className={css.pin}>
        {/* A released context cannot be used again, so each visit gets a new canvas. */}
        {live && !flat && <canvas key={`${reduced} ${canvasId}`} ref={canvas} className={css.canvas} aria-hidden="true" />}
        <div className={css.place}>
          <Loader on={!flat && !drawn && !away} />
        </div>

        <div ref={panel(0)} className={`${css.panel} ${css.opening}`}>
          <h2>{TITLE}</h2>
          <p>{INTRO}</p>
        </div>

        {LAYERS.map((layer, i) => (
          <article key={layer.id} ref={panel(1 + i)} className={`${css.panel} ${css.layer}`}>
            <h3 data-size={layer.name.length}>{layer.name}</h3>
            <p className={css.line}>
              <Marked text={layer.line} mark={layer.mark} />
            </p>
            <ul className={css.proof}>
              {layer.proof.map(([name, text]) => (
                <li key={text}>
                  <strong>{name}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <p className={css.srOnly}>Parts and tools: {layer.callouts.map(([t]) => t).join(", ")}</p>
          </article>
        ))}

        <div ref={panel(1 + LAYERS.length)} className={`${css.panel} ${css.closing}`} data-hides="true">
          <h3>And back in one piece.</h3>
          <a href="#projects">See the projects</a>
        </div>

        <div className={css.controls}>
          <div ref={apart} className={css.apart}>
            <label htmlFor="machine-apart">Take it apart</label>
            <input
              id="machine-apart"
              type="range"
              min="0"
              max="100"
              defaultValue="0"
              onInput={(e) => {
                manual.current = e.currentTarget.value / 100;
                if (stage.current) stage.current.setManual(manual.current);
              }}
            />
          </div>
          <nav className={css.parts} aria-label="Layers of the machine">
            {LAYERS.map((layer, i) => (
              <button
                key={layer.id}
                type="button"
                aria-current={station === FIRST_LAYER + i ? "step" : undefined}
                onClick={() => goTo(FIRST_LAYER + i)}
              >
                {layer.name}
              </button>
            ))}
          </nav>
        </div>

        <div className={css.overlay} aria-hidden="true">
          <svg width="100%" height="100%">
            {LABELS.map((l, i) => (
              <g key={l.key} ref={(el) => el && (lines.current[i] = el)} style={{ opacity: 0 }}>
                <polyline fill="none" />
                <circle r="5" />
              </g>
            ))}
          </svg>
          {LABELS.map((l, i) => (
            <span
              key={l.key}
              ref={(el) => el && (labels.current[i] = el)}
              className={l.slot === "side" ? css.labelBig : css.label}
              style={{ opacity: 0 }}
            >
              {l.text}
            </span>
          ))}
        </div>
      </div>
      <PhoneMachine />
    </section>
  );
}
