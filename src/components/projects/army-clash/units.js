// The four painted toy soldiers of Army Clash. Self-contained: imports three and nothing else.
//
//   buildUnitGeometries({ detail, palette })  four merged BufferGeometries, keyed by domain type name
//   ARMY_PALETTES                             the paints of army A (cobalt) and army B (tomato)
//   createUnitMaterial(type, palette)         painted finish + limb animation, for an InstancedMesh
//   createUnitDepthMaterial(type)             the same animation, for the shadow pass
//   Sculptor                                  the small modelling kit, reused by the scenery
//
// Every figure stands with its feet at y = 0 and faces +z, so its right hand is at -x.
//
// Attributes per vertex:
//   position, normal   the rest pose
//   color              finished linear paint, already in `palette` (army A by default), so a plain
//                      MeshStandardMaterial({ vertexColors: true }) shows a complete figure
//   aMat  x            roughness
//         y            metalness
//         z            paint slot: 0 keeps `color`; 1..5 is the army paint PAINT_SLOTS[z - 1],
//                      which createUnitMaterial swaps for the other army without a second geometry
//         w            part id (see PART), telling the vertex shader which joint moves this vertex
//
// Attributes per instance, only needed by the animated materials (see UNIT_INSTANCE_ATTRIBUTES):
//   iMove  x  gait phase in radians, advanced by distance covered so that feet do not slide
//          y  gait amount, 0 standing .. 1 full speed
//          z  engaged, 0 at rest .. 1 fighting
//          w  attack cycle, 0 the blow has just landed .. 1 the next one lands
//   iState x  health 0..1    y  random seed 0..1    z  routed 0..1    w  unused
//
// geometry.userData.joints holds the pivots of the moving parts, in JOINT order.
import * as THREE from "three";

export const PAINT_SLOTS = ["main", "deep", "light", "coat", "mane"];

export const ARMY_PALETTES = {
  A: { main: "#1c47dc", deep: "#142b8a", light: "#fff0d6", coat: "#f4e4c8", mane: "#1b2150" },
  B: { main: "#e53318", deep: "#971b10", light: "#fff0d6", coat: "#9a5a2e", mane: "#33201c" },
};

export const UNIT_INSTANCE_ATTRIBUTES = { iMove: 4, iState: 4 };

export const PART = {
  BASE: 0,
  BODY: 1,
  HEAD: 2,
  ARM_R: 3,
  WEAPON: 4,
  ARM_L: 5,
  LEG_L: 6,
  LEG_R: 7,
  STEED: 8,
  STEED_HEAD: 9,
  TAIL: 10,
  FORE_L: 11,
  FORE_R: 12,
  HIND_L: 13,
  HIND_R: 14,
  SHIN: 4, // added to a horse leg id for the half below the knee: 15..18
  STRING: 19,
};

const JOINT = [
  "neck", "shoulderR", "handR", "shoulderL", "hipL", "hipR", "saddle",
  "withers", "dock", "foreL", "foreR", "hindL", "hindR", "knee",
];

const INK = "#1b2150";
const SKIN = "#f3b783";
const STEEL = "#dfe4ee";
const GOLD = "#f7a413";
const WOOD = "#c98343";
const LEATHER = "#7a4526";

const PAINT = [0.5, 0];
const CLAY = [0.75, 0];
const METAL = [0.32, 0.75];

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

/* ---- modelling kit ------------------------------------------------------ */

function indexed(positions, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A box with rounded edges and welded corners, so it can be bent and still shade smoothly.
// `hidden` names a face nobody can see, such as "-z", to leave out.
function softBox(w, h, d, r, steps, cuts, hidden) {
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const line = (axis) => {
    const out = [];
    for (let i = 0; i <= steps; i++) out.push([-half[axis], -1 + i / steps]);
    for (let i = 1; i < cuts[axis]; i++) out.push([lerp(-half[axis], half[axis], i / cuts[axis]), 0]);
    for (let i = 0; i <= steps; i++) out.push([half[axis], i / steps]);
    return out;
  };
  const lines = [line(0), line(1), line(2)];
  const positions = [];
  const index = [];
  const seen = new Map();
  const v = new THREE.Vector3();
  const put = (a, b, c, i, j, side) => {
    const id = [0, 0, 0];
    id[a] = i;
    id[b] = j;
    id[c] = side > 0 ? lines[c].length - 1 : 0;
    const key = id.join();
    if (!seen.has(key)) {
      const at = id.map((k, axis) => lines[axis][k]);
      v.set(at[0][1], at[1][1], at[2][1]).normalize();
      seen.set(key, positions.length / 3);
      positions.push(at[0][0] + v.x * r, at[1][0] + v.y * r, at[2][0] + v.z * r);
    }
    return seen.get(key);
  };
  [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(([a, b, c]) =>
    [-1, 1].forEach((side) => {
      if (hidden === (side < 0 ? "-" : "+") + "xyz"[c]) return;
      for (let i = 0; i < lines[a].length - 1; i++)
        for (let j = 0; j < lines[b].length - 1; j++) {
          const q = [put(a, b, c, i, j, side), put(a, b, c, i + 1, j, side), put(a, b, c, i + 1, j + 1, side), put(a, b, c, i, j + 1, side)];
          if (side > 0) index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
    }),
  );
  return indexed(positions, index);
}

// Revolve [radius, y] points around y. A third value above 0 bevels that corner by that much;
// smooth normals across the bevel make it read as a rounded edge.
function turned(points, seg) {
  const profile = [];
  points.forEach(([x, y, round], i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    if (!round || !a || !b) {
      profile.push([x, y]);
      return;
    }
    const la = Math.hypot(a[0] - x, a[1] - y);
    const lb = Math.hypot(b[0] - x, b[1] - y);
    const ka = Math.min(round / la, 0.49);
    const kb = Math.min(round / lb, 0.49);
    const p = [x + (a[0] - x) * ka, y + (a[1] - y) * ka];
    const q = [x + (b[0] - x) * kb, y + (b[1] - y) * kb];
    profile.push(p, q);
  });
  const positions = [];
  const index = [];
  const rows = profile.length;
  profile.forEach(([x, y]) => {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU;
      positions.push(Math.sin(a) * x, y, Math.cos(a) * x);
    }
  });
  for (let r = 0; r < rows - 1; r++)
    for (let s = 0; s < seg; s++) {
      const a = r * seg + s;
      const b = r * seg + ((s + 1) % seg);
      if (profile[r][0] > 1e-5) index.push(a, b, a + seg);
      if (profile[r + 1][0] > 1e-5) index.push(b, b + seg, a + seg);
    }
  const g = indexed(positions, index);
  // The points on the axis are not shared between the triangles that meet there
  const n = g.attributes.normal;
  [0, rows - 1].forEach((r) => {
    if (profile[r][0] > 1e-5) return;
    for (let s = 0; s < seg; s++) n.setXYZ(r * seg + s, 0, r ? 1 : -1, 0);
  });
  return g;
}

const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _pt = new THREE.Vector3();

// An organic limb: an elliptical section carried along a smooth curve, with rounded ends.
// Radii are numbers or [across, along the bend]; `side` is the direction `across` points to.
function swept(points, radii, { seg, rings, side = [1, 0, 0], cap = 1 }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const last = radii.length - 1;
  const radius = (t) => {
    const k = Math.min(t * last, last - 1e-6);
    const i = Math.floor(k);
    const f = k - i;
    const s = f * f * (3 - 2 * f);
    const a = [].concat(radii[i]);
    const b = [].concat(radii[i + 1]);
    return [lerp(a[0], b[0], s), lerp(a[a.length - 1], b[b.length - 1], s)];
  };
  const list = [];
  const push = (t, shrink, offset) => {
    curve.getPoint(t, _pt);
    curve.getTangent(t, _tan);
    _side.set(...side);
    _up.crossVectors(_tan, _side).normalize();
    _side.crossVectors(_up, _tan).normalize();
    const [rx, ry] = radius(t);
    _pt.addScaledVector(_tan, offset * Math.min(rx, ry) * cap);
    list.push([_pt.clone(), _side.clone(), _up.clone(), rx * shrink, ry * shrink]);
  };
  const domed = cap > 0.5;
  push(0, 0, -1);
  if (domed) push(0, 0.72, -0.7);
  for (let i = 0; i <= rings; i++) push(i / rings, 1, 0);
  if (domed) push(1, 0.72, 0.7);
  push(1, 0, 1);
  const positions = [];
  const index = [];
  list.forEach(([p, s, u, rx, ry]) => {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      positions.push(p.x + s.x * x + u.x * y, p.y + s.y * x + u.y * y, p.z + s.z * x + u.z * y);
    }
  });
  for (let r = 0; r < list.length - 1; r++)
    for (let k = 0; k < seg; k++) {
      const a = r * seg + k;
      const b = r * seg + ((k + 1) % seg);
      if (r) index.push(a, a + seg, b);
      if (r < list.length - 2) index.push(b, a + seg, b + seg);
    }
  const g = indexed(positions, index);
  const n = g.attributes.normal;
  [[0, -1], [1, 1]].forEach(([t, way]) => {
    curve.getTangent(t, _tan).multiplyScalar(way);
    const start = t ? (list.length - 1) * seg : 0;
    for (let k = 0; k < seg; k++) n.setXYZ(start + k, _tan.x, _tan.y, _tan.z);
  });
  // The section runs around the curve in either sense depending on `side`; make it face outwards
  const row = domed ? 3 : 2;
  const probe = row * seg;
  _pt.fromBufferAttribute(g.attributes.position, probe).sub(list[row][0]);
  _up.fromBufferAttribute(n, probe);
  if (_pt.dot(_up) < 0) {
    const flip = g.index.array;
    for (let i = 0; i < flip.length; i += 3) [flip[i + 1], flip[i + 2]] = [flip[i + 2], flip[i + 1]];
    for (let i = seg; i < n.count - seg; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  return g;
}

/** Collects parts and merges them into one indexed geometry. */
export class Sculptor {
  constructor({ detail = 1, palette = ARMY_PALETTES.A } = {}) {
    this.detail = detail;
    this.palette = palette;
    this.part = 0;
    this.frames = [new THREE.Matrix4()];
    this.out = { position: [], normal: [], color: [], aMat: [], index: [] };
  }

  segments(n, min = 5) {
    return Math.max(min, Math.round(n * this.detail * 0.94));
  }

  /** Everything added inside fn belongs to this animated part. */
  as(part, fn) {
    const before = this.part;
    this.part = part;
    fn();
    this.part = before;
    return this;
  }

  /** Everything added inside fn is placed relative to a position and rotation. */
  at(p, r, fn) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(...p);
    this.frames.push(this.frames[this.frames.length - 1].clone().multiply(m));
    fn();
    this.frames.pop();
    return this;
  }

  // c: a hex colour or the name of a paint slot. warp: bends the part before it is placed.
  add(g, { p = [0, 0, 0], r = [0, 0, 0], s = 1, c = "main", f = PAINT, warp } = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s),
    );
    if (warp) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        _pt.fromBufferAttribute(pos, i);
        warp(_pt);
        pos.setXYZ(i, _pt.x, _pt.y, _pt.z);
      }
      g.computeVertexNormals();
    }
    g.applyMatrix4(m.premultiply(this.frames[this.frames.length - 1]));
    const { position, normal, color, aMat, index } = this.out;
    const start = position.length / 3;
    const slot = PAINT_SLOTS.indexOf(c) + 1;
    const paint = new THREE.Color(slot ? this.palette[c] : c);
    const count = g.attributes.position.count;
    for (let i = 0; i < count * 3; i++) {
      position.push(g.attributes.position.array[i]);
      normal.push(g.attributes.normal.array[i]);
    }
    for (let i = 0; i < count; i++) {
      color.push(paint.r, paint.g, paint.b);
      aMat.push(f[0], f[1], slot, this.part);
    }
    for (let i = 0; i < g.index.count; i++) index.push(start + g.index.array[i]);
    g.dispose();
    return this;
  }

  box(w, h, d, o = {}) {
    const small = Math.min(w, h, d);
    return this.add(softBox(w, h, d, Math.min(o.b ?? small * 0.3, small * 0.49), 1, o.cuts ?? [1, 1, 1], o.hidden), o);
  }

  turn(points, o = {}) {
    return this.add(turned(points, this.segments(o.seg ?? 17)), o);
  }

  ball(radius, o = {}) {
    const n = this.segments(o.seg ?? (radius < 0.06 ? 7 : 14));
    const rows = Math.max(4, Math.round(n * 0.55));
    const points = [];
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows) * Math.PI;
      points.push([i % rows ? Math.sin(a) * radius : 0, -Math.cos(a) * radius]);
    }
    return this.add(turned(points, n), o);
  }

  limb(points, radii, o = {}) {
    return this.add(
      swept(points, radii, {
        seg: this.segments(o.seg ?? 8),
        rings: this.segments(o.rings ?? 4, 2),
        side: o.side,
        cap: o.cap,
      }),
      o,
    );
  }

  build(joints) {
    const g = new THREE.BufferGeometry();
    const size = { position: 3, normal: 3, color: 3, aMat: 4 };
    Object.entries(size).forEach(([key, n]) => g.setAttribute(key, new THREE.Float32BufferAttribute(this.out[key], n)));
    g.setIndex(this.out.index);
    g.computeBoundingSphere();
    if (joints) g.userData.joints = JOINT.map((name) => new THREE.Vector3(...(joints[name] ?? [0, 0, 0])));
    return g;
  }
}

/* ---- the figures -------------------------------------------------------- */

const FOOT = {
  neck: [0, 1.04, 0],
  shoulderR: [-0.27, 0.95, 0],
  shoulderL: [0.27, 0.95, 0],
  hipL: [0.13, 0.5, 0],
  hipR: [-0.13, 0.5, 0],
};

function stand(k, r) {
  k.as(PART.BASE, () => {
    k.turn([[r, 0], [r, 0.07, 0.025], [r - 0.06, 0.1, 0.02], [0, 0.1]], { c: "deep", seg: 24 });
  });
}

function legs(k, { cloth = "light", boot = LEATHER } = {}) {
  [[1, PART.LEG_L], [-1, PART.LEG_R]].forEach(([side, part]) =>
    k.as(part, () => {
      k.limb([[side * 0.12, 0.56, 0], [side * 0.13, 0.36, 0.01], [side * 0.135, 0.2, 0]], [0.125, 0.115, 0.1], { c: cloth, f: CLAY, rings: 2, cap: 0.2 });
      k.limb([[side * 0.133, 0.31, 0.004], [side * 0.135, 0.19, 0]], [0.13, 0.112], { c: boot, rings: 1, cap: 0.4 });
      k.ball(0.1, { p: [side * 0.14, 0.17, 0.055], s: [1.02, 0.72, 1.6], c: boot, seg: 10 });
    }),
  );
}

// A coat with a flared skirt: [radius, height] from the hem up
function coat(k, { hem = 0.36, y = 0.4, c = "main", trim = "light" } = {}) {
  const flat = { s: [1, 1, 0.84], seg: 18 };
  k.as(PART.BODY, () => {
    k.turn([[0.05, y + 0.06], [hem - 0.03, y + 0.02], [hem - 0.012, y + 0.05], [0.235, 0.66], [0.262, 0.8], [0.27, 0.92], [0.21, 1.03], [0.1, 1.09]], { ...flat, c });
    k.turn([[hem - 0.012, y - 0.012, 0.01], [hem + 0.012, y - 0.004, 0.012], [hem + 0.002, y + 0.055, 0.012], [hem - 0.03, y + 0.05]], { ...flat, c: trim });
    k.turn([[0.235, 0.61], [0.273, 0.62], [0.27, 0.685], [0.235, 0.695]], { ...flat, c: LEATHER });
    k.box(0.11, 0.1, 0.045, { p: [0, 0.652, 0.222], c: GOLD, f: METAL });
  });
}

function face(k, y, z = 0, r = 0.25) {
  k.ball(r, { p: [0, y, z], s: [1, 0.98, 0.96], c: SKIN, f: CLAY, seg: 16 });
  k.ball(0.044, { p: [0, y - 0.085, z + r * 0.96], c: "#eb9d6b", f: CLAY });
  [-1, 1].forEach((side) => k.ball(0.031, { p: [side * 0.092, y - 0.035, z + r * 0.88], s: [1.05, 1.5, 0.6], c: INK, f: [0.25, 0] }));
}

function arm(k, side, points, { sleeve = "main", cuff = "light", glove = LEATHER, r = 0.095 } = {}) {
  const mirrored = points.map(([x, y, z]) => [x * side, y, z]);
  const hand = mirrored[mirrored.length - 1];
  const elbow = mirrored[mirrored.length - 2];
  const wrist = hand.map((v, i) => lerp(v, elbow[i], 0.28));
  const before = hand.map((v, i) => lerp(v, elbow[i], 0.52));
  k.ball(r * 1.32, { p: [mirrored[0][0], mirrored[0][1] - 0.01, mirrored[0][2]], c: sleeve, seg: 9 });
  k.limb([...mirrored.slice(0, -1), before], [r, r * 0.95, r * 0.86], { c: sleeve, side: [0, 0, 1], rings: 4, cap: 0.2 });
  k.limb([before, wrist], [r * 1.04, r * 0.98], { c: cuff, side: [0, 0, 1], rings: 1, cap: 0.3 });
  k.ball(r * 1.02, { p: hand, c: glove, seg: 9 });
}

function swordsman(k) {
  const hand = [-0.41, 0.72, 0.24];
  stand(k, 0.45);
  legs(k, { cloth: INK });
  coat(k);
  k.as(PART.HEAD, () => {
    face(k, 1.26, 0.015);
    // A round painted helmet with a steel brim, comb and nose guard
    k.turn([[0.285, 1.3], [0.29, 1.36], [0.268, 1.46], [0.2, 1.555], [0.1, 1.605], [0, 1.615]], { seg: 20 });
    k.turn([[0.262, 1.292], [0.318, 1.29, 0.02], [0.32, 1.35, 0.02], [0.28, 1.36]], { c: STEEL, f: METAL, seg: 20 });
    k.limb([[0, 1.36, 0.285], [0, 1.53, 0.215], [0, 1.622, 0], [0, 1.53, -0.215], [0, 1.36, -0.285]], [0.034, 0.04, 0.045, 0.04, 0.034], { c: STEEL, f: METAL, rings: 8, seg: 5, cap: 0.2 });
    k.box(0.055, 0.15, 0.05, { p: [0, 1.255, 0.288], r: [-0.06, 0, 0], c: STEEL, f: METAL });
    k.ball(0.055, { p: [0, 1.66, 0], c: GOLD, f: METAL, seg: 8 });
    k.turn([[0.262, 1.05], [0.245, 1.12], [0.25, 1.17], [0.262, 1.32]], { p: [0, 0, -0.035], c: "#aeb6c8", f: METAL, seg: 16, s: [1, 1, 0.86] });
  });
  k.as(PART.ARM_R, () => arm(k, -1, [[0.27, 0.95, 0], [0.4, 0.78, 0.03], [0.41, 0.72, 0.24]]));
  k.as(PART.WEAPON, () =>
    k.at(hand, [0.3, 0.25, 0.12], () => {
      k.limb([[0, -0.12, 0], [0, 0.1, 0]], [0.036, 0.036], { c: LEATHER, rings: 1, seg: 7 });
      k.ball(0.058, { p: [0, -0.16, 0], c: GOLD, f: METAL, seg: 9 });
      k.box(0.36, 0.075, 0.085, { p: [0, 0.12, 0], c: GOLD, f: METAL });
      // Diamond section, broad and blunt, the way a toy sword is
      k.box(0.175, 0.94, 0.062, {
        p: [0, 0.61, 0], c: "#eef1f7", f: METAL, b: 0.014, cuts: [2, 4, 1],
        warp: (v) => {
          const t = THREE.MathUtils.clamp((v.y - 0.2) / 0.27, 0, 1);
          v.z *= 1.25 - Math.min(Math.abs(v.x) / 0.0875, 1) * 0.85;
          v.x *= 1 - t * t * 0.9;
        },
      });
    }),
  );
  k.as(PART.ARM_L, () => {
    arm(k, 1, [[0.27, 0.95, 0], [0.4, 0.78, 0.06], [0.33, 0.74, 0.27]]);
    k.at([0.31, 0.75, 0.36], [Math.PI / 2, 0, -0.42], () => {
      k.turn([[0, -0.03], [0.32, -0.05], [0.318, 0], [0.2, 0.052], [0, 0.082]], { seg: 22 });
      k.turn([[0.305, -0.07], [0.366, -0.06, 0.02], [0.362, -0.005, 0.02], [0.3, 0.022]], { c: STEEL, f: METAL, seg: 22 });
      const strip = [[-0.3, 0.012, 0], [-0.16, 0.066, 0], [0, 0.086, 0], [0.16, 0.066, 0], [0.3, 0.012, 0]];
      k.limb(strip, [[0.055, 0.014], [0.05, 0.014], [0.055, 0.014]], { c: "light", side: [0, 0, 1], rings: 5, seg: 4, cap: 0.1 });
      k.limb(strip, [[0.055, 0.014], [0.05, 0.014], [0.055, 0.014]], { c: "light", r: [0, Math.PI / 2, 0], side: [0, 0, 1], rings: 5, seg: 4, cap: 0.1 });
      k.turn([[0.108, 0.05], [0.1, 0.095], [0.06, 0.135], [0, 0.15]], { c: GOLD, f: METAL, seg: 14 });
    });
  });
  return k.build({ ...FOOT, handR: hand });
}

function spearman(k) {
  const hand = [-0.43, 0.86, 0.17];
  stand(k, 0.45);
  legs(k, { cloth: "light" });
  coat(k, { hem: 0.33, y: 0.44 });
  k.as(PART.BODY, () => {
    // Steel breastplate over the coat, so the front rank catches the light
    k.turn([[0.262, 0.7], [0.29, 0.73], [0.298, 0.86], [0.27, 0.985], [0.15, 1.07]], { s: [1, 1, 0.86], c: "#ccd3e0", f: METAL });
  });
  k.as(PART.HEAD, () => {
    face(k, 1.26, 0.015);
    // Tall helmet with cheek guards and a fore-and-aft brush crest
    k.turn([[0.284, 1.3], [0.29, 1.36], [0.27, 1.47], [0.205, 1.575], [0.1, 1.63], [0, 1.642]], { c: "deep", seg: 18 });
    k.turn([[0.268, 1.297], [0.307, 1.305], [0.307, 1.355], [0.28, 1.365]], { c: GOLD, f: METAL, seg: 18 });
    [-1, 1].forEach((side) =>
      k.box(0.055, 0.3, 0.2, { p: [side * 0.243, 1.19, 0.08], r: [0, side * 0.35, side * 0.06], c: "deep", warp: (v) => { v.z *= 0.8 + v.y * 1.1; } }),
    );
    k.turn([[0.275, 1.04], [0.252, 1.15], [0.268, 1.32]], { p: [0, 0, -0.04], c: "deep", seg: 16, s: [1, 1, 0.86] });
    k.limb([[0, 1.5, 0.3], [0, 1.71, 0.2], [0, 1.8, -0.02], [0, 1.68, -0.27], [0, 1.4, -0.38]], [[0.05, 0.07], [0.062, 0.125], [0.066, 0.145], [0.06, 0.125], [0.045, 0.07]], { rings: 10, seg: 8 });
  });
  k.as(PART.ARM_R, () => arm(k, -1, [[0.27, 0.95, 0], [0.42, 0.8, -0.04], [0.43, 0.86, 0.17]]));
  k.as(PART.WEAPON, () =>
    k.at(hand, [0, 0, 0], () => {
      k.limb([[0, -0.74, 0], [0, 0.6, 0], [0, 1.68, 0]], [0.046, 0.044, 0.038], { c: WOOD, f: CLAY, rings: 2, seg: 7, cap: 0.4 });
      k.turn([[0.055, 1.56], [0.064, 1.6], [0.058, 1.7], [0.03, 1.72]], { c: GOLD, f: METAL, seg: 8 });
      k.turn([[0.03, 1.7], [0.1, 1.8, 0.02], [0, 2.1]], { c: "#eef1f7", f: METAL, seg: 8, s: [1, 1, 0.6] });
      // Ribbon under the point: army colour above the crowd
      k.box(0.022, 0.19, 0.34, {
        p: [0, 1.44, -0.19], c: "main", b: 0.009, cuts: [1, 1, 3],
        warp: (v) => { const t = 0.5 - v.z / 0.34; v.y *= 1 - t * 0.75; v.x += Math.sin(t * 5) * 0.03; },
      });
    }),
  );
  k.as(PART.ARM_L, () => {
    arm(k, 1, [[0.27, 0.95, 0], [0.38, 0.78, 0.06], [0.28, 0.76, 0.28]]);
    // Tall curved shield, wider at the shoulder
    const bend = (v) => { v.x *= 1 + v.y * 0.26 - Math.max(0, -v.y - 0.2) * 0.9; v.z -= v.x * v.x * 0.75; };
    k.at([0.2, 0.7, 0.4], [-0.04, 0.3, 0], () => {
      k.box(0.56, 0.96, 0.05, { c: "light", b: 0.02, cuts: [4, 4, 1], warp: bend });
      k.box(0.475, 0.87, 0.05, { p: [0, 0, 0.018], b: 0.02, hidden: "-z", cuts: [4, 4, 1], warp: bend });
      k.box(0.085, 0.84, 0.05, { p: [0, 0, 0.033], c: "light", b: 0.015, hidden: "-z", cuts: [1, 4, 1], warp: bend });
      k.ball(0.09, { p: [0, 0.05, 0.05], s: [1, 1, 0.7], c: GOLD, f: METAL, seg: 12 });
    });
  });
  return k.build({ ...FOOT, handR: hand });
}

function archer(k) {
  const grip = [0.16, 0.86, 0.56];
  stand(k, 0.42);
  legs(k, { cloth: "light", boot: LEATHER });
  coat(k, { hem: 0.32, y: 0.43 });
  k.as(PART.BODY, () => {
    // Leather strap, and a quiver over the right shoulder
    k.limb([[-0.2, 1.02, 0.1], [-0.05, 0.88, 0.236], [0.17, 0.7, 0.205]], [[0.036, 0.018], [0.036, 0.018]], { c: LEATHER, side: [0.6, 0.7, 0], rings: 4, seg: 4, cap: 0.1 });
    k.at([-0.09, 0.9, -0.3], [-0.16, 0, 0.42], () => {
      k.turn([[0, -0.3], [0.085, -0.3, 0.03], [0.1, 0.18], [0.08, 0.18], [0.03, 0.1]], { c: LEATHER, seg: 11 });
      k.turn([[0.1, 0.1], [0.117, 0.12], [0.117, 0.165], [0.1, 0.18]], { c: GOLD, seg: 11 });
      [[-0.035, 0.02], [0.035, 0.03], [0, -0.04]].forEach(([x, z], i) => {
        k.limb([[x, 0.1, z], [x * 1.3, 0.3, z * 1.3]], [0.013, 0.013], { c: WOOD, rings: 1, seg: 4, cap: 0.1 });
        k.box(0.075, 0.15, 0.028, { p: [x * 1.4, 0.32 + i * 0.02, z * 1.4], r: [0, i * 1.1, 0], c: "light", f: CLAY });
      });
    });
  });
  k.as(PART.HEAD, () => {
    face(k, 1.25, 0.03, 0.235);
    // Hood: an egg with the face cut out of its front, drawn back to a long point
    k.limb([[0, 1.2, -0.03], [0, 1.4, -0.045], [0, 1.57, -0.1], [0, 1.66, -0.26], [0, 1.6, -0.44]], [[0.27, 0.235], [0.262, 0.245], [0.17, 0.17], [0.085, 0.085], [0.03, 0.03]], { rings: 9, seg: 14, cap: 0.5 });
    // Rolled edge around the face
    const rim = [];
    for (let i = 0; i <= 12; i++) {
      const a = -0.75 * Math.PI + (i / 12) * 1.5 * Math.PI;
      rim.push([Math.sin(a) * 0.225, 1.27 + Math.cos(a) * 0.225, 0.15 - Math.abs(Math.sin(a)) * 0.03]);
    }
    k.limb(rim, [0.052, 0.058, 0.052], { side: [0, 0, 1], rings: 14, seg: 6 });
    k.turn([[0.33, 0.9], [0.39, 0.92], [0.375, 0.98], [0.33, 1.06], [0.2, 1.14]], { c: "main", s: [1, 1, 0.9], seg: 18 });
    k.turn([[0.36, 0.892], [0.402, 0.9], [0.396, 0.945], [0.36, 0.955]], { c: "light", s: [1, 1, 0.9], seg: 18 });
  });
  // Modelled in the aiming pose; the shader lowers both arms while nothing is in range
  k.as(PART.ARM_L, () => {
    arm(k, 1, [[0.27, 0.95, 0], [0.27, 0.88, 0.26], grip], { glove: SKIN, r: 0.082 });
    const bow = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 5 - 1;
      bow.push([0, t * 0.68, 0.06 - t * t * 0.3 + Math.pow(Math.abs(t), 6) * 0.09]);
    }
    k.at(grip, [0, 0, 0], () => {
      k.limb(bow, [0.026, 0.042, 0.054, 0.058, 0.054, 0.042, 0.026], { c: WOOD, f: PAINT, rings: 13, seg: 6 });
      k.limb([[0, -0.1, 0.055], [0, 0.1, 0.055]], [0.066, 0.066], { c: "light", rings: 1, seg: 8, cap: 0.3 });
    });
  });
  k.as(PART.STRING, () => {
    k.at(grip, [0, 0, 0], () => {
      k.limb([[0, -0.64, -0.15], [0, -0.2, -0.15], [0, 0.2, -0.15], [0, 0.64, -0.15]], [0.011, 0.011], { c: "#fff8ea", rings: 6, seg: 3, cap: 0.1 });
    });
  });
  k.as(PART.WEAPON, () => {
    k.at([grip[0], grip[1] + 0.03, 0], [0, 0, 0], () => {
      k.limb([[0, 0, 0.42], [0, 0, 1.0]], [0.016, 0.016], { c: "#f0c58c", rings: 1, seg: 6 });
      k.turn([[0.012, 0], [0.042, 0.02, 0.006], [0, 0.14]], { p: [0, 0, 0.98], r: [Math.PI / 2, 0, 0], c: STEEL, f: METAL, seg: 7 });
    });
  });
  k.as(PART.ARM_R, () => arm(k, -1, [[0.27, 0.95, 0], [0.4, 0.88, 0.16], [-0.12, 0.88, 0.39]], { glove: SKIN, r: 0.082 }));
  return k.build({ ...FOOT, handR: grip });
}

function cavalry(k) {
  const hand = [-0.46, 1.42, 0.14];
  const HIPS = { foreL: [0.17, 0.82, 0.44], foreR: [-0.17, 0.82, 0.44], hindL: [0.18, 0.86, -0.5], hindR: [-0.18, 0.86, -0.5] };
  k.as(PART.BASE, () =>
    k.turn([[0.5, 0], [0.5, 0.07, 0.025], [0.44, 0.1, 0.02], [0, 0.1]], { c: "deep", seg: 28, warp: (v) => { v.z += Math.sign(v.z) * 0.44 * Math.min(1, Math.abs(v.z) * 1000); } }),
  );

  // Horse: one sweep from rump to chest, a neck that grows out of it, and a wedge head
  k.as(PART.STEED, () => {
    k.limb([[0, 0.98, -0.62], [0, 1.02, -0.38], [0, 0.97, -0.02], [0, 0.99, 0.32], [0, 1.02, 0.5]], [[0.2, 0.22], [0.31, 0.32], [0.285, 0.285], [0.3, 0.31], [0.22, 0.26]], { c: "coat", rings: 9, seg: 15 });
  });
  k.as(PART.STEED_HEAD, () => {
    k.limb([[0, 1.0, 0.38], [0, 1.28, 0.6], [0, 1.56, 0.74], [0, 1.72, 0.83]], [[0.21, 0.27], [0.165, 0.22], [0.13, 0.17], [0.12, 0.14]], { c: "coat", rings: 6, seg: 12, cap: 0.3 });
    k.limb([[0, 1.71, 0.76], [0, 1.68, 0.95], [0, 1.53, 1.13], [0, 1.44, 1.23]], [[0.13, 0.135], [0.142, 0.15], [0.1, 0.105], [0.105, 0.1]], { c: "coat", rings: 6, seg: 12 });
    k.ball(0.11, { p: [0, 1.445, 1.24], s: [0.98, 0.86, 0.8], c: "#fbe3c2", f: CLAY, seg: 10 });
    [-1, 1].forEach((side) => {
      k.limb([[side * 0.075, 1.78, 0.77], [side * 0.095, 1.9, 0.79], [side * 0.09, 1.98, 0.83]], [[0.045, 0.032], [0.042, 0.026], [0.012, 0.01]], { c: "coat", rings: 2, seg: 6, cap: 0.4 });
      k.ball(0.032, { p: [side * 0.128, 1.69, 0.98], s: [0.6, 1.35, 1], c: INK, f: [0.25, 0] });
      k.ball(0.02, { p: [side * 0.05, 1.46, 1.318], c: LEATHER });
      // Bridle and reins
      k.limb([[side * 0.128, 1.8, 0.82], [side * 0.142, 1.6, 0.95], [side * 0.108, 1.5, 1.1]], [0.02, 0.02], { c: "main", side: [0, 0, 1], rings: 4, seg: 4, cap: 0.1 });
      k.limb([[side * 0.115, 1.5, 1.1], [side * 0.2, 1.4, 0.68], [side * 0.14, 1.42, 0.24]], [0.017, 0.017], { c: "main", side: [0, 1, 0], rings: 5, seg: 4, cap: 0.1 });
    });
    k.turn([[0.1, -0.026], [0.127, -0.012], [0.127, 0.012], [0.1, 0.026]], { p: [0, 1.51, 1.13], r: [2.25, 0, 0], c: "main", seg: 14 });
    // Mane: overlapping locks down the crest, and a forelock
    [[1.8, 0.72, 0.1], [1.68, 0.6, 0.125], [1.52, 0.5, 0.135], [1.36, 0.38, 0.13], [1.24, 0.24, 0.11]].forEach(([y, z, r], i) =>
      k.ball(r, { p: [(i % 2 ? 1 : -1) * 0.018, y, z], r: [0.75, 0, 0], s: [0.6, 1.25, 0.85], c: "mane", f: CLAY, seg: 9 }),
    );
    k.limb([[0, 1.85, 0.76], [0, 1.85, 0.9], [0, 1.72, 1.0]], [[0.05, 0.05], [0.055, 0.04], [0.02, 0.014]], { c: "mane", f: CLAY, rings: 4, seg: 8 });
  });
  k.as(PART.TAIL, () =>
    k.limb([[0, 1.12, -0.72], [0, 1.14, -0.88], [0, 0.88, -1.0], [0, 0.56, -0.96], [0, 0.42, -1.02]], [[0.06, 0.06], [0.09, 0.09], [0.125, 0.12], [0.09, 0.085], [0.02, 0.02]], { c: "mane", f: CLAY, rings: 9, seg: 10 }),
  );
  [["foreL", PART.FORE_L, 1, 0.44], ["foreR", PART.FORE_R, -1, 0.44], ["hindL", PART.HIND_L, 1, -0.5], ["hindR", PART.HIND_R, -1, -0.5]].forEach(([, part, side, z]) => {
    const x = side * 0.17;
    const back = z < 0;
    k.as(part, () =>
      k.limb([[x, 0.92, z], [x, 0.7, z + (back ? -0.03 : 0.01)], [x, 0.47, z + (back ? -0.05 : 0)]], [[0.115, back ? 0.185 : 0.14], [0.1, back ? 0.135 : 0.11], [0.075, 0.078]], { c: "coat", rings: 3, seg: 9, cap: 0.4 }),
    );
    k.as(part + PART.SHIN, () => {
      const f = z + (back ? -0.05 : 0);
      k.limb([[x, 0.5, f], [x, 0.33, f + 0.005], [x, 0.2, f + 0.01]], [0.076, 0.062, 0.076], { c: "light", rings: 2, seg: 8, cap: 0.3 });
      k.turn([[0, 0], [0.104, 0.004], [0.084, 0.11], [0, 0.12]], { p: [x, 0.1, f + 0.02], c: "mane", seg: 10 });
    });
  });

  // Long saddle cloth with a cream hem, girth, and saddle: this is where the army colour lives
  k.as(PART.STEED, () => {
    const drape = (wide, reach) => (v) => {
      const a = (v.x / wide) * 1.95;
      const r = 0.315 + v.y;
      const drop = Math.max(0, Math.abs(a) - 1.45);
      v.set(Math.sin(Math.min(Math.abs(a), 1.45)) * r * Math.sign(a) * (1 + drop * 0.16), 0.995 + Math.cos(Math.min(Math.abs(a), 1.45)) * r - drop * 0.42, -0.1 + v.z * reach);
    };
    k.box(1.0, 0.045, 0.86, { c: "light", b: 0.018, cuts: [12, 1, 1], warp: drape(0.5, 1) });
    k.box(0.915, 0.05, 0.775, { c: "main", b: 0.018, hidden: "-y", cuts: [12, 1, 1], warp: (v) => { v.y += 0.02; drape(0.5, 1)(v); } });
    [-1, 1].forEach((side) => k.ball(0.095, { p: [side * 0.355, 0.95, -0.34], s: [0.35, 1, 1], c: GOLD, f: METAL, seg: 10 }));
    k.limb([[0.27, 1.16, 0.42], [0.2, 1.0, 0.72], [0, 0.94, 0.8], [-0.2, 1.0, 0.72], [-0.27, 1.16, 0.42]], [[0.045, 0.022], [0.045, 0.022]], { c: "main", side: [0, 1, 0], rings: 8, seg: 5, cap: 0.1 });
    k.ball(0.06, { p: [0, 0.94, 0.815], s: [1, 1, 0.55], c: GOLD, f: METAL, seg: 10 });
    k.limb([[0, 1.45, 0.14], [0, 1.345, 0.02], [0, 1.345, -0.16], [0, 1.47, -0.32]], [[0.09, 0.05], [0.19, 0.05], [0.2, 0.05], [0.14, 0.05]], { c: LEATHER, rings: 5, seg: 8 });
    // Rider's legs grip the horse, so they travel with it
    [-1, 1].forEach((side) => {
      k.limb([[side * 0.14, 1.42, -0.08], [side * 0.35, 1.3, 0.1], [side * 0.4, 1.02, 0.12]], [0.115, 0.115, 0.09], { c: "light", f: CLAY, side: [0, 0, 1], rings: 4, cap: 0.4 });
      k.limb([[side * 0.4, 1.06, 0.12], [side * 0.405, 0.86, 0.08]], [0.108, 0.092], { c: LEATHER, side: [0, 0, 1], rings: 1, cap: 0.3 });
      k.ball(0.085, { p: [side * 0.41, 0.8, 0.13], s: [0.95, 0.75, 1.6], c: LEATHER, seg: 8 });
    });
  });

  k.as(PART.BODY, () => {
    const flat = { s: [1, 1, 0.84] };
    k.turn([[0.27, 1.35], [0.225, 1.47], [0.25, 1.6], [0.255, 1.7], [0.2, 1.79], [0.1, 1.85]], { ...flat, p: [0, 0, -0.07] });
    k.turn([[0.225, 1.43], [0.258, 1.445], [0.256, 1.49], [0.225, 1.505]], { ...flat, p: [0, 0, -0.07], c: GOLD });
    // Short cape
    k.box(0.5, 0.6, 0.04, {
      p: [0, 1.52, -0.32], r: [0.1, 0, 0], c: "deep", b: 0.016, cuts: [6, 3, 1],
      warp: (v) => { const t = 0.5 - v.y / 0.6; v.x *= 0.62 + t * 0.85; v.z += v.x * v.x * (2.6 - t * 1.2) - t * t * 0.16 + Math.cos(v.x * 22) * 0.02 * t; },
    });
  });
  k.as(PART.HEAD, () => {
    face(k, 1.99, -0.055, 0.225);
    k.turn([[0.25, 2.02], [0.257, 2.08], [0.236, 2.17], [0.17, 2.25], [0.08, 2.29], [0, 2.298]], { p: [0, 0, -0.065], c: STEEL, f: METAL, seg: 17 });
    k.turn([[0.235, 2.02], [0.277, 2.027], [0.277, 2.073], [0.245, 2.085]], { p: [0, 0, -0.065], c: "main", seg: 17 });
    k.turn([[0.25, 1.82], [0.228, 1.91], [0.24, 2.05]], { p: [0, 0, -0.1], c: STEEL, f: METAL, seg: 14, s: [1, 1, 0.86] });
    // Plume that streams backwards
    k.limb([[0, 2.27, -0.04], [0, 2.44, -0.1], [0, 2.46, -0.3], [0, 2.28, -0.48]], [[0.035, 0.035], [0.08, 0.09], [0.085, 0.1], [0.025, 0.025]], { rings: 9, seg: 8 });
  });
  k.as(PART.ARM_R, () => arm(k, -1, [[0.26, 1.7, -0.07], [0.43, 1.52, -0.12], [0.46, 1.42, 0.14]], { r: 0.086 }));
  k.as(PART.ARM_L, () => arm(k, 1, [[0.26, 1.7, -0.07], [0.38, 1.5, 0], [0.15, 1.44, 0.24]], { r: 0.086 }));
  k.as(PART.WEAPON, () =>
    k.at(hand, [0, 0, 0], () => {
      k.limb([[0, -0.62, 0], [0, 0.4, 0], [0, 1.4, 0]], [0.044, 0.04, 0.026], { c: "light", rings: 4, seg: 8, cap: 0.5 });
      k.turn([[0.03, 0.12], [0.1, 0.13], [0.04, 0.3]], { c: GOLD, f: METAL, seg: 10 });
      k.turn([[0.03, 1.38], [0.066, 1.45, 0.015], [0, 1.68]], { c: "#eef1f7", f: METAL, seg: 8 });
      // Swallow-tailed pennant
      k.box(0.024, 0.27, 0.5, {
        p: [0, 1.2, -0.27], b: 0.01, cuts: [1, 2, 5],
        warp: (v) => {
          const t = 0.5 - v.z / 0.5;
          v.z += (1 - Math.min(1, Math.abs(v.y) / 0.13)) * 0.17 * t;
          v.y *= 1 - t * 0.25;
          v.x += Math.sin(t * 6) * 0.04 * t;
        },
      });
    }),
  );
  return k.build({
    neck: [0, 1.82, -0.06], shoulderR: [-0.26, 1.7, -0.07], handR: hand, shoulderL: [0.26, 1.7, -0.07],
    saddle: [0, 1.36, -0.07], withers: [0, 1.05, 0.44], dock: [0, 1.12, -0.7], ...HIPS, knee: [0, 0.47, 0],
  });
}

const FIGURES = { swordsman, spearman, archer, cavalry };

/** detail 1 is the full model; about 0.6 suits phones and weak GPUs. */
export function buildUnitGeometries(options) {
  return Object.fromEntries(Object.entries(FIGURES).map(([type, sculpt]) => [type, sculpt(new Sculptor(options))]));
}

/* ---- movement ----------------------------------------------------------- */

// One pose function per figure, shared by the lit and the shadow material.
const POSE = `
attribute vec4 aMat;
attribute vec4 iMove;
attribute vec4 iState;
uniform float uTime;
uniform vec3 uJoint[${JOINT.length}];

void turnX(inout vec3 p, inout vec3 n, vec3 c, float a) {
  float s = sin(a), k = cos(a);
  p -= c;
  p.yz = vec2(p.y * k - p.z * s, p.y * s + p.z * k);
  p += c;
  n.yz = vec2(n.y * k - n.z * s, n.y * s + n.z * k);
}
void turnY(inout vec3 p, inout vec3 n, vec3 c, float a) {
  float s = sin(a), k = cos(a);
  p -= c;
  p.xz = vec2(p.x * k + p.z * s, p.z * k - p.x * s);
  p += c;
  n.xz = vec2(n.x * k + n.z * s, n.z * k - n.x * s);
}
void turnZ(inout vec3 p, inout vec3 n, vec3 c, float a) {
  float s = sin(a), k = cos(a);
  p -= c;
  p.xy = vec2(p.x * k - p.y * s, p.x * s + p.y * k);
  p += c;
  n.xy = vec2(n.x * k - n.y * s, n.x * s + n.y * k);
}
// Through one attack cycle: from the landed blow to guard, wind up, strike.
float cycle(float u, float landed, float guard, float wound) {
  float a = mix(landed, guard, smoothstep(0.08, 0.42, u));
  a = mix(a, wound, smoothstep(0.42, 0.8, u));
  return mix(a, landed, smoothstep(0.86, 1.0, u));
}

void toyPose(inout vec3 p, inout vec3 n) {
  int part = int(aMat.w + 0.5);
  if (part == 0) return;
  float gait = iMove.x, move = iMove.y, fight = iMove.z, u = iMove.w;
  float rout = iState.z;
  float own = iState.y * 6.2831853;
  float calm = 1.0 - move;
  float breath = sin(uTime * 1.9 + own);
  bool armR = part == 3 || part == 4;
  fight *= 1.0 - rout;

#if TOY_KIND == 3
  // Four legs of a gallop: the hind pair answers the front pair
  if (part >= 11) {
    int leg = part >= 15 ? part - 15 : part - 11;
    float beat = gait + (leg == 0 ? 0.0 : leg == 1 ? 0.7 : leg == 2 ? 3.5 : 4.2);
    vec3 hip = uJoint[9 + leg];
    float paw = leg == 0 ? fight * calm * max(0.0, sin(uTime * 3.0 + own)) : 0.0;
    if (part >= 15) turnX(p, n, vec3(hip.x, uJoint[13].y, hip.z - (leg > 1 ? 0.05 : 0.0)), max(0.0, sin(beat + 1.7)) * 1.35 * move + paw * 0.9);
    turnX(p, n, hip, -sin(beat) * 0.72 * move - paw * 0.6);
  } else if (part == 9) {
    turnX(p, n, uJoint[7], sin(gait + 2.4) * 0.12 * move + 0.14 * move + breath * 0.025 * calm + 0.1 * sin(uTime * 0.6 + own * 3.0) * calm);
    if (p.z > 0.75) turnY(p, n, vec3(0.0, 1.6, 0.8), 0.12 * sin(uTime * 0.7 + own) * calm);
  } else if (part == 10) {
    float reach = smoothstep(-0.7, -1.05, p.z) + smoothstep(1.1, 0.5, p.y);
    turnX(p, n, uJoint[8], (0.75 + 0.18 * sin(gait + 1.0)) * move);
    p.x += sin(uTime * 2.2 + own - p.y * 2.5) * 0.06 * reach;
  } else if (part <= 5) {
    if (part == 2) turnY(p, n, uJoint[0], 0.3 * sin(uTime * 0.5 + own * 5.0) * calm * (1.0 - fight));
    if (armR) {
      float couch = max(fight, smoothstep(0.55, 0.95, move)) * (1.0 - rout);
      float reach = fight * cycle(u, -0.42, 0.05, 0.4) - rout * (0.8 + 0.25 * sin(gait));
      if (part == 4) {
        turnX(p, n, uJoint[2], mix(0.12 + breath * 0.02, 1.46 - reach - 0.24 * move, couch) + rout * 0.5);
        turnZ(p, n, uJoint[2], mix(0.08, 0.0, couch));
      }
      turnX(p, n, uJoint[1], reach);
      p.z += fight * cycle(u, 0.42, 0.05, -0.22);
    }
    if (part == 1) p.y += breath * 0.012 * smoothstep(1.4, 1.8, p.y);
    turnX(p, n, uJoint[6], 0.2 * move + 0.14 * rout + fight * cycle(u, 0.24, 0.02, -0.1) + sin(gait + 1.2) * 0.06 * move);
  }
  turnX(p, n, vec3(0.0, 0.75, -0.45), sin(gait + 0.5) * 0.1 * move - fight * cycle(u, -0.05, 0.0, 0.17));
  p.y += (0.5 + 0.5 * sin(gait + 1.9)) * 0.17 * move;
#else
  float step1 = sin(gait);
  if (part == 6 || part == 7) {
    float a = (part == 6 ? step1 : -step1) * 0.75 * move;
    // Fighting stance: left foot forward
    a += (part == 6 ? -0.28 : 0.3) * fight * calm;
    turnX(p, n, uJoint[part - 2], a);
    p.y += max(0.0, (part == 6 ? -cos(gait) : cos(gait))) * 0.09 * move;
    p.y -= abs(a) * 0.03;
  } else {
    if (part == 2) {
      turnY(p, n, uJoint[0], 0.35 * sin(uTime * 0.45 + own * 5.0) * calm * (1.0 - fight));
      turnX(p, n, uJoint[0], -0.1 * move + breath * 0.02 * calm - 0.25 * rout);
    }
  #if TOY_KIND == 2
    // Archer: the figure is modelled aiming, so lowering the bow is the exception
    float down = (1.0 - fight) * (1.0 - rout);
    float draw = fight * smoothstep(0.3, 0.85, u) * (1.0 - smoothstep(0.985, 1.0, u));
    vec3 grip = uJoint[2];
    float pull = draw * 0.3;
    if (part == 19) {
      float mid = 1.0 - min(1.0, abs(p.y - grip.y) / 0.62);
      p.z -= pull * mid + fight * (1.0 - smoothstep(0.0, 0.14, u)) * 0.04 * sin(u * 260.0) * mid;
    }
    if (part == 4) {
      p.z -= pull;
      // No arrow on the string right after the shot, nor when the bow is down
      float nocked = smoothstep(0.16, 0.3, u) * smoothstep(0.35, 0.6, fight);
      p = mix(grip + vec3(0.0, 0.0, -0.1), p, nocked);
    }
    if (part == 5 || part == 19 || part == 4) {
      turnY(p, n, vec3(grip.x, 0.0, grip.z), down * 1.05);
      turnX(p, n, uJoint[3], down * (0.62 + 0.2 * step1 * move) - rout * (2.2 + 0.35 * step1));
    }
    if (part == 3) {
      float w = smoothstep(0.1, 0.4, p.z);
      p.z -= pull * w;
      p.x -= pull * 0.35 * w * (1.0 - w) * 2.0 + down * 0.38 * smoothstep(0.1, 0.4, p.z);
      p.y += pull * 0.12 * w;
      turnX(p, n, uJoint[1], down * (0.95 - 0.5 * step1 * move) - rout * (2.3 - 0.35 * step1));
    }
  #else
    if (armR) {
    #if TOY_KIND == 1
      // Spear: upright at rest, leaning on the march, level and thrusting in the fight
      float reach = fight * cycle(u, -0.35, 0.05, 0.42) - rout * (1.0 - 0.3 * step1);
      if (part == 4) {
        turnX(p, n, uJoint[2], mix(0.03 + 0.2 * move + breath * 0.012 * calm, 1.4 - reach, fight) + rout * 0.5);
        p.z += fight * 0.1;
      }
      turnX(p, n, uJoint[1], reach);
      p.z += fight * cycle(u, 0.4, 0.0, -0.22);
    #else
      // Sword: raised overhead, then brought down in front
      if (part == 4) turnX(p, n, uJoint[2], fight * cycle(u, 1.25, 0.25, -0.5) + 0.25 * move);
      turnX(p, n, uJoint[1], fight * cycle(u, 0.0, -0.5, -2.05) + 0.5 * step1 * move * (1.0 - fight) - rout * (2.3 - 0.35 * step1));
      p.x += fight * cycle(u, 0.16, 0.0, 0.0);
    #endif
    }
    if (part == 5) {
      turnX(p, n, uJoint[3], -0.25 * step1 * move * (1.0 - fight) - fight * cycle(u, -0.15, 0.2, 0.1) - rout * 0.5);
      p.z += fight * 0.06;
    }
  #endif
    if (part == 1) {
      float chest = smoothstep(0.65, 1.0, p.y);
      p.xz *= 1.0 + 0.012 * breath * chest;
    }
    // The whole upper body leans, turns into the blow and breathes
    p.y += breath * 0.008 * calm;
    turnY(p, n, vec3(0.0), (fight * cycle(u, 0.24, -0.05, -0.3)) * float(TOY_KIND != 2) + 0.1 * step1 * move);
    turnX(p, n, vec3(0.0, 0.5, 0.0), 0.13 * move + 0.2 * rout + fight * cycle(u, 0.16, 0.05, -0.08) * float(TOY_KIND != 2));
  }
  // The waddle of a wound-up toy
  p.y += abs(cos(gait)) * 0.055 * move;
  turnZ(p, n, vec3(0.0, 0.1, 0.0), step1 * 0.07 * move + sin(uTime * 0.8 + own * 2.0) * 0.012 * calm);
#endif
}
`;

const KIND = { swordsman: 0, spearman: 1, archer: 2, cavalry: 3 };

function pose(material, type, joints, time) {
  material.defines = { ...material.defines, TOY_KIND: KIND[type] };
  material.customProgramCacheKey = () => `toy-${material.type}-${type}`;
  return { uTime: time, uJoint: { value: joints } };
}

/** `time` is a shared { value } uniform in seconds; `joints` comes from geometry.userData.joints. */
export function createUnitMaterial(type, palette, joints, time) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  const uniforms = {
    ...pose(material, type, joints, time),
    uPaint: { value: PAINT_SLOTS.map((slot) => new THREE.Color(palette[slot])) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        ${POSE}
        uniform vec3 uPaint[${PAINT_SLOTS.length}];
        varying vec3 vFinish;
        varying vec3 vToy;
        varying vec2 vWear;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        int slot = int(aMat.z + 0.5);
        if (slot > 0) vColor.rgb = uPaint[slot - 1];
        vFinish = vec3(aMat.xy, slot > 0 ? 1.0 : 0.0);
        vToy = position;
        vWear = vec2(1.0 - iState.x, iState.y);`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `vec3 objectNormal = normal;
        vec3 posed = position;
        toyPose(posed, objectNormal);`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = posed;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vFinish;
        varying vec3 vToy;
        varying vec2 vWear;
        float toyHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float toyNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(toyHash(i), toyHash(i + vec3(1,0,0)), f.x), mix(toyHash(i + vec3(0,1,0)), toyHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(toyHash(i + vec3(0,0,1)), toyHash(i + vec3(1,0,1)), f.x), mix(toyHash(i + vec3(0,1,1)), toyHash(i + vec3(1,1,1)), f.x), f.y),
            f.z);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // Damage takes the paint off: the coat pales, then chips down to the primer
        float chalk = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) * 0.5 + 0.3;
        diffuseColor.rgb = mix(diffuseColor.rgb, chalk * vec3(1.0, 0.9, 0.74), vWear.x * 0.38);
        float grain = toyNoise(vToy * 10.0 + vWear.y * 9.0) * 0.78 + toyNoise(vToy * 21.0) * 0.22;
        float chip = smoothstep(0.0, 0.05, grain - (0.84 - vWear.x * 0.2)) * step(0.02, vWear.x) * vFinish.z;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.72, 0.52), chip * 0.9);`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(vFinish.x, 0.9, chip);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFinish.y * (1.0 - chip);")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        // Brushed-on edge light, the way miniatures are painted
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += (diffuseColor.rgb * 0.5 + 0.05) * rim * 0.28;`,
      )
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        float ground = 0.55 + 0.45 * smoothstep(0.05, 0.85, vToy.y);
        reflectedLight.indirectDiffuse *= ground;
        reflectedLight.indirectSpecular *= ground;`,
      );
  };
  return material;
}

export function createUnitDepthMaterial(type, joints, time) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const uniforms = pose(material, type, joints, time);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${POSE}`)
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        vec3 unusedNormal = vec3(0.0, 1.0, 0.0);
        toyPose(transformed, unusedNormal);`,
      );
  };
  return material;
}
