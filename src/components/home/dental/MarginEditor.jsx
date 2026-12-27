import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_POINTS, MIN_POINTS, SAMPLES, castRay, inSight, startPoints } from "../scan/margin";
import Loader from "../loading/Loader";
import s from "./dental.module.css";

const copyOf = (points) => points.map((p) => [...p]);
const same = (a, b) => a.length === b.length && a.every((p, i) => p.every((v, k) => Math.abs(v - b[i][k]) < 1e-6));
const heightOf = (p) => Math.round(((p[1] + 1.15) / 1.98) * 100);
const angleOf = (p) => Math.round((Math.atan2(p[0], p[2]) * 180) / Math.PI + 360) % 360;

/**
 * The margin line editor. `connect` receives a setter that the stage calls with its margin API once the
 * molar is on screen; until then the buttons wait. `full` means it has the screen to itself.
 */
export default function MarginEditor({ connect, slotClass, waiting, full = false }) {
  const area = useRef(null);
  const ghost = useRef(null);
  const loupe = useRef(null);
  const loupeCanvas = useRef(null);
  const handles = useRef([]);
  const api = useRef(null);
  const points = useRef([]);
  const history = useRef({ past: [], future: [] });
  const drag = useRef(null);
  const lastKey = useRef({ i: -1, at: 0 });
  const [view, setView] = useState({ live: false, count: 0, undo: false, redo: false });
  const [selected, setSelected] = useState(-1);
  const [said, setSaid] = useState("");
  const selectedRef = useRef(-1);

  const sync = useCallback(() => {
    setView({
      live: Boolean(api.current),
      count: points.current.length,
      undo: history.current.past.length > 0,
      redo: history.current.future.length > 0,
    });
  }, []);

  const select = useCallback((i) => {
    selectedRef.current = i;
    setSelected(i);
    if (api.current) {
      api.current.line.active = i;
      api.current.schedule();
    }
  }, []);

  const push = useCallback((animate = false) => {
    api.current?.line.set(points.current, animate);
  }, []);

  const remember = useCallback((before) => {
    history.current.past.push(before);
    if (history.current.past.length > 100) history.current.past.shift();
    history.current.future = [];
    sync();
  }, [sync]);

  // Called by the stage after every frame it draws: put the buttons where the points are.
  const place = useCallback(() => {
    const a = api.current;
    if (!a || !area.current) return;
    const box = area.current.getBoundingClientRect();
    const eye = a.eye();
    points.current.forEach((p, i) => {
      const el = handles.current[i];
      if (!el) return;
      const [x, y] = a.screen(p);
      const open = drag.current?.i === i || inSight(p, eye);
      el.style.transform = `translate(${(x - box.left).toFixed(1)}px, ${(y - box.top).toFixed(1)}px)`;
      el.style.pointerEvents = open ? "" : "none";
      if (el.dataset.back !== String(!open)) el.dataset.back = String(!open);
    });
  }, []);

  useEffect(() => {
    connect((next) => {
      api.current = next;
      if (next) {
        if (!points.current.length) points.current = startPoints();
        next.line.set(points.current);
        next.line.active = selectedRef.current;
        next.line.onReport = place;
        next.line.loupe.canvas = loupeCanvas.current;
      }
      sync();
    });
    return () => connect(null);
  }, [connect, place, sync]);

  /* ---- finding things under the pointer ---- */

  const onLine = (x, y, reach) => {
    const a = api.current;
    const { samples, count } = a.line;
    const found = [];
    let before = a.screen([samples[(count - 1) * 3], samples[(count - 1) * 3 + 1], samples[(count - 1) * 3 + 2]]);
    for (let i = 0; i < count; i++) {
      const q = [samples[i * 3], samples[i * 3 + 1], samples[i * 3 + 2]];
      const now = a.screen(q);
      const dx = now[0] - before[0], dy = now[1] - before[1];
      const t = Math.min(1, Math.max(0, ((x - before[0]) * dx + (y - before[1]) * dy) / (dx * dx + dy * dy || 1)));
      const cx = before[0] + dx * t, cy = before[1] + dy * t;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= reach) found.push({ d, x: cx, y: cy, q, segment: Math.floor(((i + count - 1) % count) / SAMPLES) });
      before = now;
    }
    found.sort((m, n) => m.d - n.d);
    const eye = a.eye();
    return found.slice(0, 12).find((f) => inSight(f.q, eye)) || null;
  };

  const surface = (x, y, strict) => castRay(...api.current.ray(x, y), strict);

  const showGhost = (hit) => {
    const g = ghost.current;
    if (!hit) {
      g.style.opacity = 0;
      return;
    }
    const box = area.current.getBoundingClientRect();
    g.style.opacity = 1;
    g.style.transform = `translate(${hit.x - box.left}px, ${hit.y - box.top}px)`;
  };

  /* ---- editing ---- */

  const begin = (i, event, target, before, offset) => {
    target.setPointerCapture(event.pointerId);
    drag.current = { i, id: event.pointerId, before, offset, moved: false, target };
    showGhost(null);
    select(i);
  };

  const lens = (x, y) => {
    const l = api.current.line.loupe;
    const canvasBox = area.current.closest("[data-chapter]").querySelector("[data-stage]").getBoundingClientRect();
    const box = area.current.getBoundingClientRect();
    l.on = true;
    l.x = x - canvasBox.left;
    l.y = y - canvasBox.top;
    const half = l.size / 2;
    let lx = x - box.left, ly = y - box.top - half - 62;
    if (ly < half - 40) {
      ly = y - box.top;
      lx += lx > box.width / 2 ? -half - 74 : half + 74;
    }
    lx = Math.min(box.width - half - 4, Math.max(half + 4, lx));
    loupe.current.style.transform = `translate(${lx - half}px, ${ly - half}px)`;
    loupe.current.dataset.on = "true";
  };
  const closeLens = () => {
    if (api.current) api.current.line.loupe.on = false;
    if (loupe.current) loupe.current.dataset.on = "false";
  };

  const dragTo = (event) => {
    const d = drag.current;
    const x = event.clientX - d.offset[0], y = event.clientY - d.offset[1];
    const next = surface(x, y);
    if (!next) return;
    d.moved = true;
    points.current[d.i] = next;
    push();
    lens(...api.current.screen(next));
  };

  const finish = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    closeLens();
    if (!same(d.before, points.current)) {
      remember(d.before);
      setSaid(d.before.length === points.current.length ? `Point ${d.i + 1} moved.` : `Point added. ${points.current.length} points.`);
    }
    api.current?.schedule();
  };

  const insert = (hit) => {
    if (points.current.length >= MAX_POINTS) {
      setSaid(`The line holds ${MAX_POINTS} points at most.`);
      return null;
    }
    const before = copyOf(points.current);
    const p = surface(hit.x, hit.y) || hit.q;
    const i = hit.segment + 1;
    points.current.splice(i, 0, p);
    push();
    setView((v) => ({ ...v, count: points.current.length }));
    return { before, i };
  };

  const remove = (i) => {
    if (i < 0 || i >= points.current.length) return;
    if (points.current.length <= MIN_POINTS) {
      setSaid(`The line needs at least ${MIN_POINTS} points.`);
      return;
    }
    const before = copyOf(points.current);
    points.current.splice(i, 1);
    push();
    remember(before);
    const next = Math.min(i, points.current.length - 1);
    select(next);
    setSaid(`Point removed. ${points.current.length} points.`);
    if (document.activeElement?.dataset?.point) requestAnimationFrame(() => handles.current[next]?.focus({ preventScroll: true }));
  };

  const travel = (from, to, word) => {
    const h = history.current;
    if (!h[from].length || drag.current) return;
    h[to].push(copyOf(points.current));
    points.current = h[from].pop();
    if (selectedRef.current >= points.current.length) select(points.current.length - 1);
    push(true);
    sync();
    lastKey.current.i = -1;
    setSaid(`${word}. ${points.current.length} points.`);
  };
  const undo = () => travel("past", "future", "Undone");
  const redo = () => travel("future", "past", "Redone");
  const reset = () => {
    const start = startPoints();
    api.current?.home();
    if (!same(start, points.current)) {
      const before = copyOf(points.current);
      points.current = start;
      push(true);
      remember(before);
    }
    select(-1);
    setSaid("Line reset.");
  };

  /* ---- the open area: turn the tooth, or press the line to add a point ---- */

  const areaDown = (event) => {
    if (!api.current?.line.live || event.button > 0) return;
    const touch = event.pointerType === "touch";
    if (!touch) {
      const hit = onLine(event.clientX, event.clientY, 10);
      const made = hit && insert(hit);
      if (made) {
        event.preventDefault();
        begin(made.i, event, area.current, made.before, [event.clientX - hit.x, event.clientY - hit.y]);
        return;
      }
    }
    area.current.setPointerCapture(event.pointerId);
    drag.current = null;
    area.current.turning = { x: event.clientX, y: event.clientY, touch, far: 0 };
    area.current.dataset.turning = "true";
  };
  const areaMove = (event) => {
    if (!api.current?.line.live) return;
    if (drag.current) {
      dragTo(event);
      return;
    }
    const t = area.current.turning;
    if (!t) {
      if (event.pointerType === "mouse") showGhost(event.target === area.current ? onLine(event.clientX, event.clientY, 10) : null);
      return;
    }
    const dx = event.clientX - t.x, dy = event.clientY - t.y;
    t.far += Math.hypot(dx, dy);
    t.x = event.clientX;
    t.y = event.clientY;
    // In the page a vertical swipe scrolls; full screen it can tilt the tooth.
    api.current.turn(dx, t.touch && !full ? 0 : dy);
  };
  const areaUp = (event) => {
    const t = area.current.turning;
    area.current.turning = null;
    delete area.current.dataset.turning;
    if (drag.current) {
      finish();
      return;
    }
    if (event.type === "pointerup" && t?.touch && t.far < 9) {
      const hit = onLine(event.clientX, event.clientY, 24);
      const made = hit && insert(hit);
      if (made) {
        remember(made.before);
        select(made.i);
        setSaid(`Point added. ${points.current.length} points.`);
      }
    }
  };

  /* ---- a control point ---- */

  const handleDown = (i) => (event) => {
    if (!api.current?.line.live || event.button > 0) return;
    event.stopPropagation();
    const [x, y] = api.current.screen(points.current[i]);
    begin(i, event, event.currentTarget, copyOf(points.current), [event.clientX - x, event.clientY - y]);
    event.currentTarget.focus({ preventScroll: true });
    if (event.pointerType === "touch") lens(x, y);
    api.current.schedule();
  };
  const handleMove = (event) => {
    if (drag.current?.id !== event.pointerId || drag.current.target !== event.currentTarget) return;
    event.stopPropagation();
    dragTo(event);
  };
  const handleUp = (event) => {
    if (drag.current?.target !== event.currentTarget) return;
    event.stopPropagation();
    finish();
  };
  const handleFocus = (i) => () => {
    select(i);
    if (api.current && !drag.current && !inSight(points.current[i], api.current.eye())) api.current.face(points.current[i]);
  };
  const handleKey = (i) => (event) => {
    const step = event.shiftKey ? 1 : 6;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      remove(i);
      return;
    }
    if (!by || !api.current) return;
    event.preventDefault();
    event.stopPropagation();
    const p = points.current[i];
    const [x, y] = api.current.screen(p);
    const next = surface(x + by[0], y + by[1]);
    if (!next) return;
    // A run of presses on one point counts as one step for undo.
    const now = performance.now();
    if (lastKey.current.i !== i || now - lastKey.current.at > 900) remember(copyOf(points.current));
    lastKey.current = { i, at: now };
    points.current[i] = next;
    push();
    event.currentTarget.setAttribute("aria-valuenow", angleOf(next));
    event.currentTarget.setAttribute("aria-valuetext", describe(next));
    if (!inSight(next, api.current.eye())) api.current.face(next);
  };
  const describe = (p) => `${angleOf(p)} degrees around the tooth, ${heightOf(p)} percent of the way up`;

  const shortcuts = (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const k = event.key.toLowerCase();
    if (k !== "z" && k !== "y") return;
    event.preventDefault();
    if (k === "y" || event.shiftKey) redo();
    else undo();
  };

  return (
    <div className={s.editor} data-script onKeyDown={shortcuts} role="group" aria-label="Margin line editor">
      <div
        ref={area}
        className={`${slotClass} ${s.area}`}
        data-slot
        onPointerDown={areaDown}
        onPointerMove={areaMove}
        onPointerUp={areaUp}
        onPointerCancel={areaUp}
        onPointerLeave={() => showGhost(null)}
      >
        <Loader on={waiting} />
        <span ref={ghost} className={s.ghost} aria-hidden="true" />
        {Array.from({ length: view.count }, (_, i) => (
          <button
            key={i}
            ref={(el) => (handles.current[i] = el)}
            type="button"
            role="slider"
            data-point={i + 1}
            className={s.handle}
            tabIndex={view.live ? 0 : -1}
            aria-label={`Point ${i + 1} of ${view.count}`}
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={angleOf(points.current[i])}
            aria-valuetext={describe(points.current[i])}
            onPointerDown={handleDown(i)}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={handleUp}
            onPointerEnter={() => {
              if (api.current && !drag.current) {
                api.current.line.hover = i;
                showGhost(null);
              }
            }}
            onPointerLeave={() => api.current && (api.current.line.hover = -1)}
            onFocus={handleFocus(i)}
            onKeyDown={handleKey(i)}
          />
        ))}
        <div ref={loupe} className={s.loupe} data-on="false" aria-hidden="true">
          <canvas ref={loupeCanvas} width="150" height="150" />
        </div>
      </div>
      <div className={s.tools} role="toolbar" aria-label="Margin line">
        <button type="button" onClick={undo} aria-disabled={!view.undo}>
          Undo
        </button>
        <button type="button" onClick={redo} aria-disabled={!view.redo}>
          Redo
        </button>
        <button type="button" onClick={() => remove(selected)} aria-disabled={selected < 0 || view.count <= MIN_POINTS}>
          Remove point
        </button>
        <button type="button" onClick={reset} aria-disabled={!view.live}>
          Reset
        </button>
      </div>
      <p className={s.said} role="status">
        {said}
      </p>
    </div>
  );
}
