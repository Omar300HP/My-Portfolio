// Photographs the machine for the picture sheets that phones get instead of WebGL. Used by a dev-only page.
import * as THREE from "three";
import { LAYERS } from "./content";
import { FIRST_LAYER, OPEN } from "./layout";
import { DEPTH, WIDTH } from "./machine";
import { LAYER_IDS, createStage } from "./stage";

const MARGIN = 0.04; // clear space around the parts
const FADE = 0.07; // the ground shadow is gone by the edge of the square
const RECT = [MARGIN, MARGIN, 1 - MARGIN, 1 - MARGIN];
const NAMES = ["machine", ...LAYER_IDS.map((id) => `layer-${id}`)];

export async function openCapture({ size, font }) {
  const family = font || getComputedStyle(document.body).fontFamily;
  await document.fonts.load(`900 100px ${family}`).catch(() => {});
  const none = () => {};
  const stage = await createStage({
    canvas: document.createElement("canvas"),
    font: family,
    names: LAYERS.map((l) => l.name),
    reduced: true,
    capture: true,
    isGone: () => false,
    onStation: none,
    onFrame: none,
    onDrawn: none,
    onLost: none,
  });
  stage.resize(size, size);
  const { renderer, scene, camera, floor, model } = stage.parts;
  const gl = renderer.getContext();

  // The stage fits a rough box round the parts. Measure the real ones and give the square that holds them.
  function crop() {
    camera.clearViewOffset();
    scene.updateMatrixWorld();
    const box = new THREE.Box2();
    const at = new THREE.Vector2();
    const v = new THREE.Vector3();
    const world = new THREE.Matrix4();
    const add = () => {
      v.project(camera);
      box.expandByPoint(at.set(((v.x + 1) * size) / 2, ((1 - v.y) * size) / 2));
    };
    model.traverseVisible((o) => {
      if (!o.isMesh) return;
      const position = o.geometry.attributes.position;
      for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
        if (o.isInstancedMesh) {
          o.getMatrixAt(n, world);
          world.premultiply(o.matrixWorld);
        } else world.copy(o.matrixWorld);
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i).applyMatrix4(world);
          add();
        }
      }
    });
    // Room for the shadow on the ground below
    for (const x of [-WIDTH / 2, WIDTH / 2])
      for (const z of [-DEPTH / 2, DEPTH / 2]) {
        v.set(x, floor.position.y, z);
        add();
      }
    const side = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / (1 - MARGIN * 2);
    box.getCenter(at);
    return [at.x - side / 2, at.y - side / 2, side, side];
  }

  // Premultiplied pixels of one render, bottom row first
  function grab() {
    renderer.render(scene, camera);
    const pixels = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }

  // The ground and the machine are drawn apart, so only the ground fades out at the edges.
  function photograph() {
    // With everything in place, as the shadow map also holds the ground
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    model.visible = false;
    const under = grab();
    model.visible = true;
    floor.visible = false;
    const over = grab();
    floor.visible = true;

    const out = document.createElement("canvas");
    out.width = out.height = size;
    const context = out.getContext("2d");
    const picture = context.createImageData(size, size);
    const data = picture.data;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const from = ((size - 1 - y) * size + x) * 4;
        const to = (y * size + x) * 4;
        const edge = Math.min(1, Math.min(x, y, size - 1 - x, size - 1 - y) / (size * FADE));
        const through = edge * edge * (3 - 2 * edge) * (1 - over[from + 3] / 255);
        const r = over[from] + under[from] * through;
        const g = over[from + 1] + under[from + 1] * through;
        const b = over[from + 2] + under[from + 2] * through;
        // The glass dome adds light without covering anything: give it enough alpha to carry that light
        const alpha = Math.min(255, Math.max(over[from + 3] + under[from + 3] * through, r, g, b));
        if (!alpha) continue;
        data[to] = (r * 255) / alpha;
        data[to + 1] = (g * 255) / alpha;
        data[to + 2] = (b * 255) / alpha;
        data[to + 3] = alpha;
      }
    context.putImageData(picture, 0, 0);
    return out;
  }

  return {
    names: [...NAMES],
    async shoot(name, i, count) {
      const index = NAMES.indexOf(name);
      if (index < 0) throw new Error(`Unknown shot: ${name}`);
      if (gl.isContextLost()) throw new Error("WebGL context lost");
      let view;
      if (name === "machine") {
        // Framed on the fully opened machine every time, so the sequence never zooms
        stage.pose({ at: OPEN, apart: 1, rect: RECT });
        view = crop();
        stage.pose({ at: OPEN, apart: count > 1 ? i / (count - 1) : 1, fit: 1, rect: RECT });
      } else {
        stage.pose({ at: FIRST_LAYER + index - 1, rect: RECT });
        view = crop();
      }
      camera.setViewOffset(size, size, ...view);
      return photograph();
    },
    close: () => stage.dispose(),
  };
}
