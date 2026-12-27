// Starts the worker as soon as the page is alive, so the room's geometry is on its way while three.js downloads.
// No three.js in here: this file is part of the first load.
let started = null;

/** probe: true once a WebGL context has been made off the page, false if that could not be done. world: the packed geometry. */
export function startRoom() {
  if (started) return started;
  let answer;
  const probe = new Promise((resolve) => { answer = resolve; });
  const world = new Promise((resolve, reject) => {
    const here = () => {
      answer(false);
      import("./world").then((m) => resolve(m.getWorld()), reject);
    };
    if (typeof Worker === "undefined") {
      here();
      return;
    }
    try {
      const worker = new Worker(new URL("./world.worker.js", import.meta.url));
      const parts = {};
      worker.onmessage = ({ data }) => {
        if (data.name) parts[data.name] = data.part;
        else if (data.done) resolve(parts);
        else if (data.failed) worker.onerror();
        else answer(data.webgl);
      };
      worker.onerror = () => {
        worker.terminate();
        here();
      };
    } catch {
      here();
    }
  });
  started = { probe, world };
  return started;
}

// Not a moment later than this file arrives: other chapters open their own canvases soon after
if (typeof window !== "undefined") startRoom();
