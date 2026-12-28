import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { projects } from "@/content/portfolio";
import Frames from "@/components/home/phone/Frames";
import { useMedia } from "@/hooks/useMedia";
import { PHONE } from "@/lib/quality";
import Loader from "../loading/Loader";
import { useStage } from "../scan/useStage";
import s from "./projects.module.css";

const ON_DARK = { dot: "#fff1d8", wire: "#ffeccb" };
const ON_LIGHT = { dot: "#1b2150", wire: "#1b2150", light: true };

// Points become figures in the first half of the scroll; in the second the two sides advance.
const muster = (run) => {
  const front = Math.min(1, run * 2) * 1.26;
  return [front, front - 0.22];
};

export const SCENES = {
  "army-clash": {
    shape: "army", ...ON_LIGHT, body: "#7fa9ee", shade: "#4f79c4", rot: [0.46, -0.3, 0], sway: 0.05, turn: 0.2,
    n: [-0.35, 1, 0.25], loose: 0.1, scan: muster, advance: 0.7, floor: { y: -0.5, r: 5, flat: 0.8 }, fill: 0.84, fillNarrow: 1.06,
  },
  hudur: {
    shape: "mosque", ...ON_DARK, body: "#2b40b8", shade: "#0d1a66", rot: [0.16, -0.55, 0], sway: 0.08, turn: 0.5,
    n: [0.12, 1, 0.1], band: 0.22, loose: 0.1, floor: { y: -1.08, r: 1.5 },
  },
  "receipt-digitizer": {
    shape: "receipt", ...ON_LIGHT, body: "#ffc65c", shade: "#c26a00", rot: [0.02, 0.42, -0.05], sway: 0.12, turn: -0.3,
    n: [0.1, -1, 0], band: 0.24, loose: 0.1, fill: 0.8,
  },
  "case-cloud": {
    shape: "servers", ...ON_DARK, line: "#ffc23d", body: "#9c2413", shade: "#8a1b0a", rot: [0.22, -0.55, 0], sway: 0.08, turn: 0.35,
    n: [-0.1, 1, 0.05], band: 0.22, loose: 0.1, floor: { y: -1.05, r: 1.15, flat: 0.8 },
  },
  wodooh: {
    shape: "network", ...ON_LIGHT, body: "#ffdf9f", shade: "#d9b87c", rot: [0.72, 0.2, 0], sway: 0.06, turn: 0.6,
    n: [-0.8, 0.2, 0.5], band: 0.22, loose: 0.1, streams: true, floor: { y: -0.07, r: 1.9 },
  },
  "quran-competition": {
    shape: "book", ...ON_DARK, body: "#1c7a50", shade: "#0a4229", rot: [0.46, -0.5, 0], sway: 0.08, turn: 0.4,
    n: [-0.8, 0.35, 0.45], band: 0.22, loose: 0.1, fill: 0.86, floor: { y: -0.72, r: 1.05 },
  },
  "toybox-smash": {
    shape: "toybox", ...ON_LIGHT, body: "#f58fb6", shade: "#c2487a", rot: [0.46, -0.3, 0], sway: 0.08, turn: 0.35,
    n: [0.15, 1, 0.1], band: 0.22, loose: 0.1, floor: { y: -0.2, r: 1.35, flat: 0.6 },
  },
};

const SHOWN = projects.filter((p) => SCENES[p.id]);

const list = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

function Action({ project: { href, cta } }) {
  if (!href || !cta) return null;
  if (href.startsWith("/"))
    return (
      <Link href={href} className={`${s.action} ${s.play}`}>
        {cta}
      </Link>
    );
  return (
    <a href={href} className={s.action} target="_blank" rel="noreferrer">
      {cta}
      <span className={s.hidden}> (opens in a new tab)</span>
    </a>
  );
}

export default function ProjectScenes() {
  const root = useRef(null);
  const holder = useRef(null);
  const deck = useRef(null);
  const phone = useMedia(PHONE);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState({});
  // Phones show pictures in a swipe deck, so they never need the canvas
  const { gl, waiting } = useStage({ root, holder, configs: SCENES, options: {}, off: phone });

  // Which card is in the middle of the deck: only a thin strip down its centre counts
  useEffect(() => {
    if (!phone) return undefined;
    const cards = [...deck.current.children];
    const middle = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setAt(cards.indexOf(e.target))),
      { root: deck.current, rootMargin: "0px -49.5%" }
    );
    cards.forEach((card) => middle.observe(card));
    return () => middle.disconnect();
  }, [phone]);

  return (
    <section ref={root} id="projects" className={s.root} data-gl={gl ? "on" : "off"} data-chapter aria-labelledby="h-projects">
      <div className={s.head}>
        <h2 id="h-projects" className={s.hidden}>
          Projects
        </h2>
        <p className={s.count}>
          {at + 1} of {SHOWN.length}
        </p>
      </div>
      <div ref={holder} className={s.stage} aria-hidden="true" />
      <div ref={deck} className={s.deck} tabIndex={phone ? 0 : undefined} role={phone ? "group" : undefined} aria-label={phone ? "Project cards" : undefined}>
        {SHOWN.map((p, i) => {
          // The case platform points to the dental chapter in place of its longer text
          const across = p.id === "case-cloud";
          const more = !across && Boolean(p.detail);
          return (
            <article
              key={p.id}
              id={p.id}
              className={s.scene}
              data-scene={p.id}
              data-side={i % 2 ? "right" : "left"}
              data-brief={p.detail ? undefined : ""}
              data-fold={phone && more ? (open[p.id] ? "open" : "shut") : undefined}
              aria-labelledby={`h-${p.id}`}
            >
              <div className={s.frame}>
                <div className={s.shot}>
                  <Frames name={p.id} />
                </div>
                <div className={s.copy} data-text>
                  <h3 id={`h-${p.id}`}>{p.name}</h3>
                  <p className={s.kind}>{p.kind}</p>
                  <p className={s.line}>{p.line}</p>
                  {across ? (
                    <p className={`${s.detail} ${s.across}`}>
                      <a href="#dental">See the dental work in detail</a>
                    </p>
                  ) : null}
                  {more ? (
                    <>
                      <button
                        type="button"
                        className={s.toggle}
                        aria-expanded={Boolean(open[p.id])}
                        aria-controls={`more-${p.id}`}
                        onClick={() => setOpen((now) => ({ ...now, [p.id]: !now[p.id] }))}
                      >
                        {open[p.id] ? "Hide details" : "Show details"}
                      </button>
                      <p id={`more-${p.id}`} className={s.detail}>
                        {p.detail}
                      </p>
                    </>
                  ) : null}
                  <p className={s.stack}>Built with {list(p.stack)}.</p>
                  <Action project={p} />
                </div>
                <div className={s.slot} data-slot>
                  <Loader on={waiting(p.id)} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div className={s.dots} aria-hidden="true">
        {SHOWN.map((p, i) => (
          <span key={p.id} data-on={i === at ? "" : undefined} />
        ))}
      </div>
    </section>
  );
}
