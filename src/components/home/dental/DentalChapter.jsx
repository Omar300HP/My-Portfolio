import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Router from "next/router";
import { jobs } from "@/content/portfolio";
import { useMedia } from "@/hooks/useMedia";
import { PHONE } from "@/lib/quality";
import Frames from "@/components/home/phone/Frames";
import Loader from "../loading/Loader";
import { useStage } from "../scan/useStage";
import MarginEditor from "./MarginEditor";
import s from "./dental.module.css";

// Only phones ask for it, and only on demand
const EditorSheet = dynamic(() => import("./EditorSheet"), { ssr: false });

const COBALT = { dot: "#fff1d8", wire: "#ffeccb", body: "#2c53da", line: "#ff5238", shade: "#1433a0" };
const TOOTH = { shape: "tooth", ...COBALT };

export const SCENES = {
  opening: {
    ...TOOTH, hero: true, rest: 0.55, rot: [0.36, -0.42, 0.04], sway: 0.1, n: [0.93, 0.16, 0.34], band: 0.2, loose: 0.2, fill: 0.98,
  },
  "3sixty": {
    ...TOOTH, rot: [0.24, -0.35, 0], sway: 0.16, turn: 0.5, n: [0.05, -1, 0.05], loose: 0.12, box: [2.75, 2.6], centre: [0, -0.16, 0],
    scan: (run) => [0.04 + run * 1.1, -0.1], still: [0.7, -0.1],
    extras: [{ shape: "viewer", rot: [0.04, -0.16, 0], at: [0.02, 0, -0.95], scale: 1 }],
  },
  atomica: {
    ...TOOTH, rot: [0.42, -0.42, 0], sway: 0.1, turn: 0.35, n: [-0.3, 1, 0.1], box: [4.55, 2.9], centre: [-0.3, -0.28, -0.1],
    scan: () => [1.4, 1.2], still: [2, 2], marginDraw: true, extras: [{ shape: "jaw", rigid: true }],
  },
  editor: {
    ...TOOTH, rot: [0.2, -0.35, 0], n: [-0.3, 1, 0.1], scan: () => [1.4, 1.2], still: [2, 2], margin: true, fill: 0.93,
  },
};

// Next rewrites history.state as it starts, so a reload on the sheet's entry is told by a note of our own.
const NOTE = "dental-editor";
function note(open) {
  try {
    if (open) window.sessionStorage.setItem(NOTE, String(window.history.length));
    else window.sessionStorage.removeItem(NOTE);
  } catch {
    // Storage can be blocked; then a reload only costs one Back that does nothing.
  }
}
function reloadedOpen() {
  try {
    const length = window.sessionStorage.getItem(NOTE);
    const [load] = window.performance.getEntriesByType("navigation");
    return load?.type === "reload" && length === String(window.history.length);
  } catch {
    return false;
  }
}

const list = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

// The metrics already say these numbers in large type, so the points keep only what was done.
function pointsWithout(points, metrics) {
  const said = metrics.map((m) => m.value.replace("K", ",000").replace(/ .*/, ""));
  return points.map((p) => (said.some((n) => p.includes(n)) ? `${p.split(/[,:] /)[0]}.` : p));
}

function Job({ job, picture }) {
  const [open, setOpen] = useState(false);
  const more = `dental-${job.id}-more`;
  const metrics = job.metrics || [];
  const links = job.links || [];
  return (
    <div className={`${s.copy} ${s.card}`} data-text>
      <div className={s.shot}>
        <Frames name={picture} />
      </div>
      <h3 className={s.company} id={`dental-${job.id}`}>
        {job.company}
      </h3>
      <p className={s.when}>
        {job.title}, {job.period}
        {job.formerly && <span>Formerly {job.formerly}</span>}
      </p>
      <p className={s.summary}>{job.summary}</p>
      {metrics.length > 0 && (
        <dl className={s.metrics}>
          {metrics.map((m) => (
            <div key={m.value}>
              <dt>{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" className={s.toggle} data-toggle aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}>
        {open ? "Hide details" : "Show details"}
        <span className={s.said}> about {job.company}</span>
      </button>
      <div id={more} className={s.more} data-fold={open ? "open" : "closed"}>
        <ul className={s.points}>
          {pointsWithout(job.points, metrics).map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        {job.stack.length > 0 && <p className={s.stack}>Built with {list(job.stack)}.</p>}
        {links.length > 0 && (
          <p className={s.links}>
            {links.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
                {l.label}
                <span className={s.said}> (opens in a new tab)</span>
              </a>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

export default function DentalChapter() {
  const root = useRef(null);
  const holder = useRef(null);
  const slider = useRef(null);
  const slide = useRef(null);
  const track = useRef(null);
  const span = useRef([0, 1]);
  const setApi = useRef(null);
  const margin = useRef(null);
  const phone = useMedia(PHONE);
  const frames = useRef(null);
  const picture = useRef(null);
  const grabbed = useRef(null);
  const sweep = useRef(0);
  const moved = useRef(false); // the sweep has had its turn, or the visitor got there first
  const opener = useRef(null);
  const heading = useRef(null);
  const sheetOpen = useRef(false);
  const leaving = useRef(false);
  const [editing, setEditing] = useState(false);

  const connect = useCallback((receive) => {
    setApi.current = receive;
    if (receive && margin.current) receive(margin.current);
  }, []);

  const { stage, gl, waiting } = useStage({
    root,
    holder,
    configs: SCENES,
    // Turned on its side a phone can pass 768px with the sheet open, and one canvas is enough.
    off: phone || editing,
    options: {
      hero(value, leaving) {
        // The tooth travels on without its slider.
        if (slide.current) slide.current.dataset.away = String(leaving);
        const v = String(Math.round(value * 1000) / 10);
        if (slider.current && slider.current.value !== v && document.activeElement !== slider.current) slider.current.value = v;
        slider.current?.style.setProperty("--done", slider.current.value / 100);
      },
      onTrack(from, to) {
        // Keep the slider centered on the tooth's projected width, wide enough for its labels, and
        // inset by half the 30px handle so it never overflows the column on narrow screens.
        const width = track.current?.clientWidth;
        if (!width) return [from, to];
        const pad = 15;
        const maxSpan = Math.max(0, width - pad * 2);
        const mid = (from + to) / 2;
        const spanWidth = Math.min(maxSpan, Math.max(to - from, Math.min(maxSpan, 260)));
        let left = mid - spanWidth / 2;
        let right = mid + spanWidth / 2;
        if (left < pad) {
          right += pad - left;
          left = pad;
        }
        if (right > width - pad) {
          left -= right - (width - pad);
          right = width - pad;
        }
        left = Math.max(pad, left);
        right = Math.min(width - pad, right);
        span.current = [left, right];
        track.current.style.setProperty("--from", `${left}px`);
        track.current.style.setProperty("--span", `${right - left}px`);
        return [left, right];
      },
      onMargin(api) {
        margin.current = api;
        setApi.current?.(api);
      },
    },
  });

  const takeOver = () => {
    moved.current = true;
    cancelAnimationFrame(sweep.current);
  };

  const applyScan = (v) => {
    takeOver();
    slider.current?.style.setProperty("--done", String(v));
    stage.current?.setScan(v);
    frames.current?.set(v);
  };

  // On phones no stage moves the scan, so the first look sweeps it once from raw points to its resting place
  useEffect(() => {
    if (!phone) return undefined;
    const input = slider.current;
    const show = (v) => {
      input.value = String(v * 100);
      input.style.setProperty("--done", String(v));
      frames.current?.set(v);
    };
    if (moved.current) {
      show(input.value / 100);
      return undefined;
    }
    const { rest } = SCENES.opening;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(rest);
      return undefined;
    }
    show(0);
    const sight = new IntersectionObserver(([e]) => {
      if (e.intersectionRatio < 0.55) return;
      sight.disconnect();
      if (moved.current) return;
      moved.current = true;
      let start = null;
      const tick = (now) => {
        if (start === null) start = now;
        const t = Math.min(1, (now - start) / 1400);
        show(rest * (1 - (1 - t) ** 3));
        if (t < 1) sweep.current = requestAnimationFrame(tick);
      };
      sweep.current = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    sight.observe(picture.current);
    return () => {
      sight.disconnect();
      cancelAnimationFrame(sweep.current);
    };
  }, [phone]);

  // A finger that lands on the picture may only be scrolling past, so nothing moves until it goes sideways
  const scrub = (event) => {
    const el = event.currentTarget;
    if (event.type === "pointerdown") {
      el.setPointerCapture(event.pointerId);
      grabbed.current = event.clientX;
      return;
    }
    if (!el.hasPointerCapture(event.pointerId)) return;
    if (grabbed.current !== null && Math.abs(event.clientX - grabbed.current) < 4) return;
    grabbed.current = null;
    const box = el.getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    slider.current.value = String(v * 100);
    applyScan(v);
  };

  // The sheet has its own history entry, so Back closes it and Forward brings it again
  useEffect(() => {
    const samePage = (state) => state.as?.split("#")[0] === Router.asPath.split("#")[0];
    // Next would load this same page again for those entries and jump to the top
    Router.beforePopState((state) => !((state.editorSheet || sheetOpen.current) && samePage(state)));
    const pop = (event) => {
      sheetOpen.current = Boolean(event.state?.editorSheet);
      note(sheetOpen.current);
      leaving.current = false;
      setEditing(sheetOpen.current);
    };
    window.addEventListener("popstate", pop);
    // Reloaded with the sheet open, this entry is a copy of the one below and Back would seem dead: step down now.
    // The note goes first, so this happens once, and only where we pushed an entry ourselves.
    const copy = reloadedOpen();
    note(false);
    if (copy) window.history.back();
    return () => {
      window.removeEventListener("popstate", pop);
      Router.beforePopState(() => true);
    };
  }, []);

  const openEditor = () => {
    if (sheetOpen.current) return;
    sheetOpen.current = true;
    window.history.pushState({ ...window.history.state, editorSheet: true }, "");
    note(true);
    setEditing(true);
  };

  // Closing goes back over that entry, once, so none is left behind
  const closeEditor = useCallback(() => {
    if (leaving.current) return;
    if (window.history.state?.editorSheet) {
      leaving.current = true;
      window.history.back();
      return;
    }
    sheetOpen.current = false;
    note(false);
    setEditing(false);
  }, []);

  const drag = (event) => {
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const [left, right] = span.current;
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const v = right > left ? Math.min(1, Math.max(0, (x - left) / (right - left))) : 0;
    slider.current.value = String(v * 100);
    applyScan(v);
  };

  // The handle moves in tenths of a percent so it can follow the tooth, which is far too fine for the arrow keys
  const press = (event) => {
    const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
    if (!by) return;
    event.preventDefault();
    const v = Math.min(100, Math.max(0, Math.round((Number(event.currentTarget.value) + by) / 5) * 5));
    event.currentTarget.value = String(v);
    applyScan(v / 100);
  };

  const first = jobs.find((j) => j.id === "3sixty");
  const second = jobs.find((j) => j.id === "atomica");

  return (
    <section ref={root} id="dental" className={s.root} data-gl={gl ? "on" : "off"} data-chapter aria-labelledby="h-dental">
      <div ref={holder} className={s.stage} data-stage aria-hidden="true" />
      <noscript>
        <style>
          {"#dental [data-script] { visibility: hidden } #dental [data-fold] { display: block } #dental [data-toggle] { display: none }"}
        </style>
      </noscript>

      <div className={`${s.scene} ${s.opening}`} data-scene="opening">
        <div className={s.frame}>
          <div className={s.copy} data-text>
            <h2 id="h-dental">More than five years building 3D and AI software for dentistry.</h2>
            <p className={s.lead}>
              At <a href="#dental-3sixty">3sixty</a> and <a href="#dental-atomica">Atomica AI</a> I built the case portal, the 3D viewers and
              the margin line editor. You can try a small one below.
            </p>
          </div>
          <div ref={track} className={`${s.slot} ${s.scan}`}>
            <div className={s.grab} data-slot onPointerDown={drag} onPointerMove={drag}>
              <Loader on={waiting("opening")} />
            </div>
            <div ref={picture} className={s.picture} onPointerDown={scrub} onPointerMove={scrub}>
              <Frames name="tooth" ref={frames} scrub />
            </div>
            <div ref={slide} className={s.slide} data-script>
              <input
                ref={slider}
                type="range"
                min="0"
                max="100"
                step="0.1"
                defaultValue="0"
                aria-label="Move the scan through the tooth, from raw points to finished ceramic"
                onChange={(e) => applyScan(Number(e.target.value) / 100)}
                onPointerDown={takeOver}
                onKeyDown={press}
              />
              <p aria-hidden="true">
                <span>Raw scan</span>
                <span>Mesh</span>
                <span>Finished ceramic</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className={s.scene} data-scene="3sixty">
        <div className={s.frame}>
          <Job job={first} picture="viewer" />
          <div className={s.slot} data-slot>
            <Loader on={waiting("3sixty")} />
          </div>
        </div>
      </div>

      <div className={s.scene} data-scene="atomica">
        <div className={s.frame}>
          <Job job={second} picture="jaw" />
          <div className={s.slot} data-slot>
            <Loader on={waiting("atomica")} />
          </div>
        </div>
      </div>

      <div className={`${s.scene} ${s.proof}`} data-scene="editor">
        <div className={s.frame}>
          <div className={s.copy} data-text>
            <h3 ref={heading} className={s.company} tabIndex={-1}>
              Try the margin line
            </h3>
            <p className={`${s.summary} ${s.wide}`}>
              At Atomica AI I built the margin line editor dentists use on 3D jaw models. This is a small version I made for this page.
            </p>
            <p className={`${s.summary} ${s.brief}`}>A small version of the margin line editor I built at Atomica AI.</p>
            <ul className={`${s.points} ${s.how}`}>
              <li>Drag a point and it stays on the tooth.</li>
              <li>Press the line to add a point.</li>
              <li>Drag anywhere else to turn the tooth.</li>
              <li className={s.keys}>On the keyboard, move a point with the arrow keys and remove it with Delete.</li>
            </ul>
            <p className={s.none}>The editor needs WebGL, which this browser has turned off.</p>
          </div>
          <div className={s.try}>
            <div className={s.teaser}>
              <Frames name="margin" />
            </div>
            <button ref={opener} type="button" aria-haspopup="dialog" data-script onClick={openEditor}>
              Open the editor
            </button>
          </div>
          <MarginEditor connect={connect} slotClass={s.slot} waiting={waiting("editor")} />
        </div>
      </div>
      {editing && <EditorSheet scene={SCENES.editor} chapter={root} opener={opener} heading={heading} onClose={closeEditor} />}
    </section>
  );
}
