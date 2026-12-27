// How much this visitor's machine can take: 0 is everything, 3 the least. One level for the whole visit,
// shared by every canvas, and it only ever goes up, so nothing flips back and forth.
// No three.js in here: this file is part of the first load.
export const PHONE = "(max-width: 767px)"; // the one phone breakpoint, for JS and CSS alike

const COARSE = "(pointer: coarse)";
const KEY = "quality";
const LOWEST = 3;

const matches = (query) => typeof window !== "undefined" && window.matchMedia(query).matches;

let level = null;
const listeners = new Set();

function firstLevel() {
  let known = 0;
  try {
    known = Math.min(Number(window.sessionStorage.getItem(KEY)) || 0, LOWEST);
  } catch {
    // Storage can be switched off; then every page finds out for itself
  }
  if (matches(COARSE) || matches(PHONE)) return Math.max(known, 2);
  const few = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  return Math.max(known, few ? 1 : 0);
}

export function getLevel() {
  if (typeof window === "undefined") return 0;
  if (level === null) level = firstLevel();
  return level;
}

/** Calls fn(level) whenever the level changes. Returns the way to stop that. */
export function onLevel(fn) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function raise(to) {
  if (typeof window === "undefined" || to <= getLevel()) return;
  level = to;
  try {
    window.sessionStorage.setItem(KEY, String(to));
  } catch {
    // See above
  }
  listeners.forEach((fn) => fn(level));
}

function levelFor(name) {
  if (/swiftshader|llvmpipe|basic render/i.test(name)) return 3;
  if (/mali|adreno|powervr/i.test(name)) return 2;
  if (/intel/i.test(name)) {
    if (/\bu?hd graphics/i.test(name)) return 2;
    return /\barc\b/i.test(name) ? 0 : 1;
  }
  // Vega with a small number is built into the processor, 56 and 64 are cards
  return /radeon(\s*\(tm\))? graphics|vega ([3-9]|1[01])\b/i.test(name) ? 1 : 0;
}

/** The name of the graphics card, as soon as anyone knows it. */
export function noteRenderer(name) {
  if (name) raise(levelFor(name));
}

const CAPS = [1.75, 1.25, 1, 0.8];
const HAND_CAPS = [1.5, 1.5, 1.5, 1.1]; // small screens held close show every missing pixel

export function pixelRatio() {
  if (typeof window === "undefined") return 1;
  const caps = matches(COARSE) || matches(PHONE) ? HAND_CAPS : CAPS;
  return Math.min(window.devicePixelRatio || 1, caps[getLevel()]);
}

const SECOND = 1000;
const AMBIENT = [SECOND / 60, SECOND / 30, SECOND / 24, Infinity]; // ms between draws when nobody is doing anything
const SLACK = 4; // ms a tick may come early, so 60 a second does not turn into 30 on a 60 Hz screen
const SKIP = 20; // ticks after a start that say more about loading than about drawing
const WINDOW = 800; // ms judged at a time, and never fewer than FEWEST ticks
const FEWEST = 20;
const SHARE = 0.6; // how much of it has to be slow
const SETTLE = 600; // ms for a new level to take effect before it is judged

/**
 * Decides when to draw. Call due() once per animation frame. The first call after a start or a reset, and the
 * first one after busy changes, always say yes, so the picture is never left half way.
 */
export function createPacer() {
  const coarse = matches(COARSE);
  let last, next, was, known, seen, span, count, slow, crawl, before, hold;

  const fresh = () => { span = count = slow = crawl = before = 0; };

  const reset = () => {
    last = -1;
    next = 0;
    was = null;
    known = getLevel();
    seen = hold = 0;
    fresh();
  };

  // Slow frames show up as a slow tick, whoever draws them. A chapter being built also makes a few very slow
  // ones, and there is no way back up, so it takes most of the ticks, twice in a row.
  const watch = (now, gap) => {
    if (known !== getLevel()) {
      // Someone else stepped down, and what was measured before that no longer counts
      known = getLevel();
      fresh();
      hold = now + SETTLE;
      return;
    }
    if (gap > 250 || now < hold) return;
    if (seen < SKIP) {
      seen++;
      return;
    }
    span += gap;
    count++;
    if (gap > 22) slow++;
    if (gap > 38) crawl++;
    if (span < WINDOW || count < FEWEST) return;
    // Chrome's energy saver ticks at 30 a second, which must not count as the slowest kind
    const most = crawl >= count * SHARE ? 3 : slow >= count * SHARE ? 2 : 0;
    const agreed = Math.min(most, before);
    span = count = slow = crawl = 0;
    before = most;
    if (known >= agreed) return;
    raise(known + 1);
    fresh();
    known = getLevel();
    hold = now + SETTLE;
  };

  const due = (now, busy) => {
    const gap = last < 0 ? 0 : now - last;
    if (last >= 0) watch(now, gap);
    last = now;
    const every = busy ? (coarse ? SECOND / 60 : 0) : AMBIENT[getLevel()];
    if (busy !== was) next = now;
    else if (every === Infinity || (gap < every - SLACK && now < next - SLACK)) return false;
    was = busy;
    // Counted from when this draw was meant to be, so the average is right whatever the screen's own rate
    const from = Math.min(next, now + SLACK);
    next = every === Infinity ? now : from + every > now ? from + every : now + every;
    return true;
  };

  reset();
  return { due, reset };
}
