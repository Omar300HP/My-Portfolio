// Everything about the room that would otherwise hold up the page. First a WebGL context, which starts the
// graphics driver: that has to come before any import, because the page is about to need the driver too.
let webgl = false;
try {
  const probe = new OffscreenCanvas(1, 1).getContext("webgl2");
  webgl = Boolean(probe);
  probe?.getExtension("WEBGL_lose_context")?.loseContext();
} catch {
  // Older browsers have no WebGL in workers; the page then finds out for itself
}
self.postMessage({ webgl });

Promise.all([import("./world"), import("./pack")]).then(([{ getWorld }, { pack }]) => {
  // Tens of megabytes, so it goes over in pieces: taking it all in at once would be felt on the page
  Object.entries(getWorld()).forEach(([name, value]) => {
    const buffers = new Set();
    const part = pack(value, buffers);
    self.postMessage({ name, part }, [...buffers]);
  });
  self.postMessage({ done: true });
  // The page has to wait while a worker is taken apart, so that happens well after the room is up
  setTimeout(() => self.close(), 12000);
}, () => self.postMessage({ failed: true }));
