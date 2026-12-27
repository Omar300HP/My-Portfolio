import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { SHEETS, STILL } from "./sheets";
import css from "./frames.module.css";

const FRAME_MS = 55; // about 20 frames a second once eased
const PATIENCE = 1200; // a sheet later than this would interrupt the visitor, so the still stays
const BLENDS = 16; // steps between two frames when scrubbing
const SEEN = 0.55;

/** The sheet, decoded away from the main thread where the browser can. */
async function loadSheet(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const blob = await response.blob();
  if (window.createImageBitmap) {
    try {
      const bitmap = await window.createImageBitmap(blob);
      return { image: bitmap, close: () => bitmap.close() };
    } catch {
      // some browsers refuse WebP here; an image element can still read it
    }
  }
  const image = new Image();
  image.src = url;
  await image.decode();
  return { image, close: () => {} };
}

/**
 * A rendered model for phones. It shows a crisp still; in play mode the sequence runs once when well in view,
 * in scrub mode ref.set(0..1) picks the moment. Nothing is fetched until it is near the screen.
 */
const Frames = forwardRef(function Frames({ name, scrub = false, className = "" }, ref) {
  const box = useRef(null);
  const canvas = useRef(null);
  const value = useRef(null); // last scrub position asked for, kept while the sheet is away
  const wake = useRef(null);
  const played = useRef(null); // name of the sequence that has had its one run

  useImperativeHandle(
    ref,
    () => ({
      set(v) {
        value.current = Math.min(1, Math.max(0, v));
        wake.current?.();
      },
    }),
    []
  );

  useEffect(() => {
    const node = box.current;
    const screen = canvas.current;
    const sheetInfo = SHEETS[name];
    if (!sheetInfo || sheetInfo.count < 2 || !window.IntersectionObserver) return undefined;
    const { count, cols, cell } = sheetInfo;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A visitor saving data gets the still; a scrubbed sheet is still fetched, as they drive it
    const saving = navigator.connection?.saveData;
    if (!scrub && (reduced || saving || played.current === name)) return undefined;

    let sheet = null;
    let job = null;
    let raf = 0;
    let patience = 0;
    let fade = 0;
    let drawn = -1;
    let seen = false; // well in view
    let ratio = 0;
    let playing = false;

    const show = (what) => {
      if (node.dataset.show !== what) node.dataset.show = what;
    };

    const draw = (position) => {
      if (screen.width !== cell) {
        screen.width = cell;
        screen.height = cell;
        drawn = -1;
      }
      const step = Math.round(position * BLENDS);
      if (step === drawn) return;
      const context = screen.getContext("2d");
      if (!context) return;
      drawn = step;
      const first = Math.floor(step / BLENDS);
      const mix = step / BLENDS - first;
      const put = (i, alpha) => {
        context.globalAlpha = alpha;
        context.drawImage(sheet.image, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell, 0, 0, cell, cell);
      };
      context.clearRect(0, 0, cell, cell);
      // Added, not stacked, so a half-way blend is as solid as either frame
      context.globalCompositeOperation = "lighter";
      put(first, 1 - mix);
      if (mix) put(first + 1, mix);
    };

    const drop = () => {
      job?.abort();
      job = null;
      sheet?.close();
      sheet = null;
    };

    // Back to the plain still, holding no memory
    const release = () => {
      drop();
      cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(patience);
      patience = 0;
      clearTimeout(fade);
      if (playing) played.current = name;
      playing = false;
      screen.width = 0;
      screen.height = 0;
      delete node.dataset.show;
    };

    const finish = () => {
      playing = false;
      played.current = name;
      show("still");
      fade = setTimeout(release, 350);
    };

    const play = () => {
      if (playing || played.current === name) return;
      clearTimeout(patience);
      playing = true;
      draw(0);
      show("frames");
      let start = null;
      const tick = (now) => {
        if (start === null) start = now;
        const t = Math.min(1, (now - start) / (count * FRAME_MS));
        draw(Math.round((1 - (1 - t) ** 1.6) * (count - 1)));
        if (t < 1) raf = requestAnimationFrame(tick);
        else finish();
      };
      raf = requestAnimationFrame(tick);
    };

    const paint = () => {
      raf = 0;
      const v = value.current;
      if (!sheet || v === null) return;
      if (v >= 0.995) return show("still");
      draw(v * (count - 1));
      show("frames");
    };

    const ready = () => {
      if (scrub) return paint();
      if (seen) return play();
      // Still out of sight (a sliver at most): wait on the first frame, so the still does not flash before the run
      if (ratio < 0.15) {
        draw(0);
        show("frames");
      }
    };

    const load = () => {
      if (sheet || job || (!scrub && played.current === name)) return;
      const request = new AbortController();
      job = request;
      loadSheet(`/assets/frames/${name}.webp`, request.signal)
        .then((loaded) => {
          if (job !== request) return loaded.close();
          job = null;
          sheet = loaded;
          ready();
        })
        .catch(() => {
          // no sheet: the still is the picture
          if (job === request) job = null;
        });
    };

    wake.current = () => {
      if (scrub && sheet && !raf) raf = requestAnimationFrame(paint);
    };

    const watch = (callback, options) => {
      const observer = new IntersectionObserver((entries) => callback(entries[entries.length - 1]), options);
      observer.observe(node);
      return observer;
    };

    const height = window.innerHeight;
    const observers = [
      watch((entry) => entry.isIntersecting && load(), { rootMargin: `${height}px 0px` }),
      watch((entry) => !entry.isIntersecting && release(), { rootMargin: `${height * 2}px 0px` }),
    ];

    if (!scrub) {
      observers.push(
        watch(
          (entry) => {
            ratio = entry.intersectionRatio;
            // The second test is for short landscape screens, where the box can never be that much in view
            seen =
              entry.isIntersecting &&
              (ratio >= SEEN || entry.intersectionRect.height >= (entry.rootBounds?.height ?? Infinity) * SEEN);
            if (!seen) {
              clearTimeout(patience);
              patience = 0;
            } else if (sheet) {
              play();
            } else if (!patience && played.current !== name) {
              patience = setTimeout(() => {
                played.current = name;
                release();
              }, PATIENCE);
            }
          },
          { threshold: [0, 0.15, 0.25, 0.35, 0.45, SEEN] }
        )
      );
    }

    return () => {
      wake.current = null;
      observers.forEach((observer) => observer.disconnect());
      playing = false; // an unmount is not a run
      release();
    };
  }, [name, scrub]);

  return (
    <div ref={box} className={`${css.box} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={css.still}
        src={`/assets/frames/${name}-still.webp`}
        alt=""
        width={STILL}
        height={STILL}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
      <canvas ref={canvas} className={css.canvas} width={0} height={0} aria-hidden="true" />
    </div>
  );
});

export default Frames;
