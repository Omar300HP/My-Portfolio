// What the margin line looks like on the tooth: a painted cord and the control points on it.
import * as THREE from "three";
import { MAX_POINTS, SAMPLES, cord, cordArrays, inSight, settle, startPoints, trace } from "./margin";

const RADIUS = 0.0145;

export function createMarginLine({ scene, keep, reduced, invalidate }) {
  const arrays = cordArrays();
  const geo = keep(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(arrays.position, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("normal", new THREE.BufferAttribute(arrays.normal, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(new THREE.BufferAttribute(arrays.index, 1));
  const line = new THREE.Mesh(geo, keep(new THREE.MeshStandardMaterial({ color: "#e2361f", roughness: 0.35, emissive: "#e2361f", emissiveIntensity: 0.32 })));
  const beads = new THREE.InstancedMesh(
    keep(new THREE.SphereGeometry(1, 20, 14)),
    keep(new THREE.MeshStandardMaterial({ roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0 })),
    MAX_POINTS
  );
  for (const o of [line, beads]) {
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    o.visible = false;
    o.renderOrder = 4;
    scene.add(o);
  }
  keep(beads);
  // Given a colour from the start, so the shader that is compiled ahead is the one that gets used.
  for (let i = 0; i < MAX_POINTS; i++) beads.setColorAt(i, new THREE.Color("#1f45c9"));

  const samples = new Float32Array(MAX_POINTS * SAMPLES * 3);
  const colours = { rest: new THREE.Color("#1f45c9"), hover: new THREE.Color("#3f68e6"), active: new THREE.Color("#f7a413") };
  const m = new THREE.Matrix4();
  let points = startPoints();
  let count = 0;
  let glide = null;
  let hover = -1;
  const sizes = Array(MAX_POINTS).fill(1);
  const sizeFor = (i) => (i === api.active ? 1.45 : i === api.hover ? 1.25 : 1);
  // What the beads were last placed for, so they are only placed again when that changes.
  const placed = { stale: true, handles: -1, active: -1, hover: -1 };

  const api = {
    matrix: new THREE.Matrix4(),
    parts: [line, beads],
    samples,
    loupe: { on: false, x: 0, y: 0, size: 150, canvas: null, ground: "#1f45c9" },
    live: false,
    moving: false,
    active: -1,
    // The page only sets this, so a stage that is not drawing has to be told.
    get hover() {
      return hover;
    },
    set hover(i) {
      if (i === hover) return;
      hover = i;
      invalidate();
    },
    seen: [],
    onReport: null,
    get points() {
      return points;
    },
    get count() {
      return count;
    },
    // A bead has been pointed at or let go, and has yet to grow or shrink.
    get restless() {
      return api.live && points.some((_, i) => sizes[i] !== sizeFor(i));
    },
    set(next, animate = false) {
      if (animate && !reduced && next.length === points.length) {
        glide = { from: points.map((p) => [...p]), to: next, t: 0 };
        points = next.map((p) => [...p]);
      } else {
        glide = null;
        points = next.map((p) => [...p]);
        redraw(points);
      }
      invalidate();
    },
    hide() {
      line.visible = beads.visible = false;
      api.live = api.moving = false;
    },
    show(matrix, drawn, handles, live, dt = 1 / 60) {
      api.matrix.copy(matrix);
      if (glide) {
        glide.t = Math.min(1, glide.t + dt * 5.4);
        const k = glide.t * glide.t * (3 - 2 * glide.t);
        const now = glide.from.map((p, i) => settle(p.map((v, j) => v + (glide.to[i][j] - v) * k), 6));
        redraw(now);
        if (glide.t >= 1) {
          glide = null;
          redraw(points);
        }
      }
      line.visible = drawn > 0.001;
      line.matrix.copy(matrix);
      line.matrixWorldNeedsUpdate = true;
      geo.setDrawRange(0, Math.floor(count * drawn) * arrays.perSample);
      beads.visible = handles > 0.01;
      beads.matrix.copy(matrix);
      beads.matrixWorldNeedsUpdate = true;
      api.live = live && handles > 0.9;
      api.moving = Boolean(glide);
      const shown = glide ? glide.now : points;
      beads.count = shown.length;
      let stale = placed.stale || handles !== placed.handles || api.active !== placed.active || api.hover !== placed.hover;
      const grow = reduced ? 1 : 1 - Math.exp(-21.4 * dt);
      for (let i = 0; i < shown.length; i++) {
        const want = sizeFor(i);
        if (sizes[i] === want) continue;
        stale = true;
        sizes[i] += (want - sizes[i]) * grow;
        if (Math.abs(want - sizes[i]) > 0.01) api.moving = true;
        else sizes[i] = want;
      }
      if (!stale) return;
      Object.assign(placed, { stale: false, handles, active: api.active, hover: api.hover });
      for (let i = 0; i < shown.length; i++) {
        const s = 0.036 * sizes[i] * handles;
        m.makeScale(s, s, s).setPosition(shown[i][0], shown[i][1], shown[i][2]);
        beads.setMatrixAt(i, m);
        beads.setColorAt(i, i === api.active ? colours.active : i === api.hover ? colours.hover : colours.rest);
      }
      beads.instanceMatrix.needsUpdate = true;
      if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    },
    // In the close-up the point shrinks so the line under it can be judged.
    shrink(on) {
      const p = points[api.active];
      if (!p || glide) return;
      const s = on ? 0.021 : 0.036 * sizes[api.active];
      beads.setMatrixAt(api.active, m.makeScale(s, s, s).setPosition(p[0], p[1], p[2]));
      beads.instanceMatrix.needsUpdate = true;
    },
    // Tell the page where each point is on screen and whether it can be reached.
    report() {
      api.onReport?.();
    },
    visible(eye) {
      return points.map((p) => inSight(p, eye));
    },
  };

  function redraw(list) {
    if (glide) glide.now = list;
    placed.stale = true;
    count = trace(list, samples);
    cord(samples, count, RADIUS, arrays.position, arrays.normal);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }
  redraw(points);
  return api;
}
