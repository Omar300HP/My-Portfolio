// Everything about the room that would otherwise hold up the page. First a WebGL context, which starts the
// graphics driver: that has to come before any import, because the page is about to need the driver too.
// The page says which room to build. Only the first answer counts, and it is in long before the imports are.
const choice = new Promise((resolve) => { self.onmessage = ({ data }) => resolve(data.lite); });

let webgl = false;
let renderer = "";
try {
  // Asked for the way the room asks, so a laptop with two graphics cards names the one that will do the work
  const probe = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "high-performance" });
  webgl = Boolean(probe);
  if (probe) {
    const names = probe.getExtension("WEBGL_debug_renderer_info");
    renderer = String(probe.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : probe.RENDERER) || "");
  }
  probe?.getExtension("WEBGL_lose_context")?.loseContext();
} catch {
  // Older browsers have no WebGL in workers; the page then finds out for itself
}
self.postMessage({ webgl, renderer });

Promise.all([import("./world"), import("./pack"), choice]).then(([{ getWorld }, { pack }, lite]) => {
  // Megabytes, so it goes over in pieces: taking it all in at once would be felt on the page
  Object.entries(getWorld(lite)).forEach(([name, value]) => {
    const buffers = new Set();
    const part = pack(value, buffers);
    self.postMessage({ name, part }, [...buffers]);
  });
  self.postMessage({ done: true });
  // The page has to wait while a worker is taken apart, so that happens well after the room is up
  setTimeout(() => self.close(), 12000);
}, () => self.postMessage({ failed: true }));
