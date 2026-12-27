import { useEffect, useRef, useState } from "react";
import { startRoom } from "../room/load";

// Gives a chapter its canvas while the reader is near it, pauses it out of sight, and hands the
// graphics context back once the chapter is far away. `waiting(id)` is true while that scene's model is on its way.
// With `off` there is no canvas and three.js is never asked for; turning it on later gives back what was there.
export function useStage({ root, holder, configs, options, off = false }) {
  const stage = useRef(null);
  const latest = useRef(options);
  latest.current = options;
  const [gl, setGl] = useState(true);
  // The scenes whose model is there; null while the chapter is too far away to be loading at all
  const [there, setThere] = useState([]);

  useEffect(() => {
    const el = root.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) el.dataset.still = "";
    if (off) return undefined;
    let dead = false, asked = false, near = false, seen = false, again = false, patience = 0;
    let turn = 0; // counts openings, so one that was closed while it still loaded never makes a stage

    const run = () => stage.current?.setRunning(seen && !document.hidden);
    const open = async () => {
      if (asked || dead) return;
      asked = true;
      const mine = ++turn;
      const over = () => {
        if (mine !== turn) return true;
        if (!dead && near) return false;
        asked = false;
        return true;
      };
      // `off` may only be known a moment after the page comes alive, so give it the chance before loading anything.
      await new Promise((resolve) => setTimeout(resolve));
      if (over()) return;
      setThere([]);
      try {
        // The room's worker makes the first WebGL context, so starting the driver never blocks the page.
        const [{ createStage, supportsWebGL }] = await Promise.all([import("./stage"), startRoom().probe]);
        if (over()) return;
        if (!supportsWebGL()) {
          setGl(false);
          return;
        }
        const scenes = [...el.querySelectorAll("[data-scene]")].map((section) => ({
          section,
          slot: section.querySelector("[data-slot]"),
          texts: [...section.querySelectorAll("[data-text]")],
          cfg: configs[section.dataset.scene],
        }));
        stage.current = createStage({
          holder: holder.current,
          scenes,
          reduced,
          again,
          hero: (...v) => latest.current.hero?.(...v),
          onTrack: (a, b) => latest.current.onTrack?.(a, b),
          onMargin: (api) => latest.current.onMargin?.(api),
          onModel: (i) => setThere((now) => [...(now || []), scenes[i].section.dataset.scene]),
          // The browser usually gives a lost context back at once; if not, the words take over
          onLost() {
            setThere([]);
            patience = setTimeout(() => setGl(false), 4000);
          },
          onRestored() {
            close();
            setGl(true);
            if (near) open();
          },
        });
        if (!stage.current) setGl(false);
        again = true;
        run();
      } catch {
        if (!dead && mine === turn) setGl(false);
      }
    };
    const close = () => {
      turn++;
      clearTimeout(patience);
      setThere(null);
      stage.current?.dispose();
      stage.current = null;
      asked = false;
    };

    const approach = new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      if (near) open();
      else if (!asked) setThere(null);
    }, { rootMargin: "100% 0px" });
    const leave = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) close();
    }, { rootMargin: "120% 0px" });
    // Two sections that meet at the edge of the screen both count as intersecting there, so the chapter has to
    // really be inside it. The second threshold reports the step from touching to overlapping.
    const sight = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      seen = e.isIntersecting && e.intersectionRect.height > 0;
      run();
    }, { rootMargin: "-1px 0px", threshold: [0, 0.0001] });
    approach.observe(el);
    leave.observe(el);
    sight.observe(el);
    document.addEventListener("visibilitychange", run);
    return () => {
      dead = true;
      approach.disconnect();
      leave.disconnect();
      sight.disconnect();
      document.removeEventListener("visibilitychange", run);
      close();
    };
    // The configs are module constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off]);

  const waiting = (id) => !off && gl && there !== null && !there.includes(id);
  return { stage, gl, waiting };
}
