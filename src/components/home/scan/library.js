// Builds each model once, off the main thread, and keeps the result for as long as the page lives,
// so a chapter that lets go of its canvas can come back without rebuilding anything.
const made = new Map();
let worker = null;
let inline = null;
let waiting = null;
let queue = Promise.resolve();

const FULL = 52000;
let fine = false;

// Pictures made in advance want the full models, however small the window is that makes them.
export const wantFull = () => {
  fine = true;
};
export const isPhone = () => !fine && Math.min(window.innerWidth, window.innerHeight) < 600;
export const pointCount = () => (isPhone() ? 18000 : FULL);

// How many of a stage's `have` points to draw at a quality level. A model's points are dealt out in random
// order (see finish() in shapes.js), so the first few thousand are an even sample of the whole.
export const pointsAt = (level, have) => Math.min(have, Math.round(FULL * [1, 0.6, 0.4, 0.25][level]));

function build(id) {
  const options = { id, count: pointCount(), small: isPhone() };
  const here = async () => {
    const { builders } = await import("./shapes");
    inline ||= builders(options);
    await new Promise((r) => setTimeout(r, 30));
    return inline[id]();
  };
  if (inline || typeof Worker === "undefined") return here();
  return new Promise((resolve, reject) => {
    const fall = () => {
      worker?.terminate();
      worker = null;
      waiting = null;
      here().then(resolve, reject);
    };
    try {
      worker ||= new Worker(new URL("./shapes.worker.js", import.meta.url));
      waiting = resolve;
      worker.onmessage = ({ data }) => {
        const done = waiting;
        waiting = null;
        done?.(data);
      };
      worker.onerror = fall;
      worker.postMessage(options);
    } catch {
      fall();
    }
  });
}

export function loadShape(id) {
  if (!made.has(id)) {
    const job = queue.then(() => build(id));
    queue = job.catch(() => {});
    made.set(id, job);
    job.catch(() => made.delete(id));
  }
  return made.get(id);
}
