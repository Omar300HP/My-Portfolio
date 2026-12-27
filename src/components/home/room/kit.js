// Geometry kit for the workshop. Everything static is merged into a handful of meshes that share one
// material; colour, roughness, metalness and glow travel as vertex attributes so detail costs no draw calls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MOLAR_MAX, MOLAR_MIN, molar } from "./molar";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const C = {
  marigold: "#f7a413",
  tomato: "#e2361f",
  cobalt: "#1f45c9",
  wall: "#3f68e6",
  cream: "#ffeccb",
  paper: "#fff8ea",
  ink: "#1b2150",
  wood: "#dc9550",
  woodDark: "#a9622d",
  leaf: "#1f8a57",
  leafDark: "#146b45",
  steel: "#cdd3e2",
};

// Finishes: [roughness, metalness]
export const F = {
  clay: [0.72, 0],
  paint: [0.42, 0],
  gloss: [0.2, 0],
  metal: [0.3, 0.92],
  wood: [0.62, 0],
  paper: [0.95, 0],
};

// Glow above this is always lit; below it the glow only comes up at night.
export const ALWAYS = 10;
// Marks a part as 3D printed, so the material draws layer lines on it.
export const PRINTED = -1;
// Marks a part that takes the colour of its instance, for the two toy armies.
export const TEAM = -2;

export function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Weaker machines get the same room from fewer pieces. On a phone the cost is all in the number of corners, not
 * in the pixels, so round things keep just enough of them for the size they are seen at. Set before building.
 */
export let lite = false;
export function setLite(on) {
  if (on !== lite) cache.clear();
  lite = on;
}

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Turns [x, y, nx, ny] rings round the y axis. The first and last one are a cap's centre. */
function turned(rings, segments) {
  const pos = [];
  const nor = [];
  const index = [];
  rings.forEach(([x, y, nx, ny], i) => {
    const alone = i === 0 || i === rings.length - 1;
    for (let j = 0; j < (alone ? 1 : segments); j++) {
      const a = (j / segments) * Math.PI * 2;
      pos.push(Math.sin(a) * x, y, Math.cos(a) * x);
      nor.push(Math.sin(a) * nx, ny, Math.cos(a) * nx);
    }
  });
  const at = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * segments + (j % segments));
  const last = rings.length - 1;
  for (let i = 0; i < last; i++)
    for (let j = 0; j < segments; j++) {
      if (i > 0) index.push(at(i, j), at(i, j + 1), i + 1 === last ? at(last, 0) : at(i + 1, j));
      if (i + 1 < last) index.push(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  return shell(pos, nor, index);
}

function shell(pos, nor, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

// Rounded edges here are flat strips whose normals turn from one side to the next, so the light still rounds them
function liteCylinder(top, bottom, height, bevel, segments) {
  const b = Math.min(bevel, height / 2.01, Math.max(Math.min(top, bottom), 0.02) * 0.98);
  const slope = Math.hypot(height, bottom - top);
  const nx = height / slope;
  const ny = (bottom - top) / slope;
  const round = b >= 0.05 && Math.max(top, bottom) > 0.4;
  const k = Math.SQRT1_2;
  const rings = [[0, 0, 0, -1], [Math.max(bottom - b, 0), 0, 0, -1]];
  if (round) rings.push([bottom - b + b * k, b - b * k, k, -k]);
  rings.push([bottom, b, nx, ny], [top, height - b, nx, ny]);
  if (round) rings.push([top - b + b * k, height - b + b * k, k, k]);
  rings.push([Math.max(top - b, 0), height, 0, 1], [0, height, 0, 1]);
  return turned(rings, segments);
}

/** A box with one flat strip along each edge: 24 corners, against 152 for the round one. */
function chamferBox(w, h, d, b) {
  const half = [w / 2, h / 2, d / 2];
  const pos = [];
  const nor = [];
  const index = [];
  const id = {};
  for (let axis = 0; axis < 3; axis++)
    for (let bits = 0; bits < 8; bits++) {
      const sign = [bits & 1 ? 1 : -1, bits & 2 ? 1 : -1, bits & 4 ? 1 : -1];
      id[axis * 8 + bits] = pos.length / 3;
      sign.forEach((s, i) => {
        pos.push(s * (half[i] - (i === axis ? 0 : b)));
        nor.push(i === axis ? s : 0);
      });
    }
  const p = (i) => pos.slice(i * 3, i * 3 + 3);
  // Whichever way round faces outwards
  const tri = (a, c, e) => {
    const [A, B, D] = [p(a), p(c), p(e)];
    const u = B.map((v, i) => v - A[i]);
    const v = D.map((x, i) => x - A[i]);
    const out = (u[1] * v[2] - u[2] * v[1]) * (A[0] + B[0] + D[0]) + (u[2] * v[0] - u[0] * v[2]) * (A[1] + B[1] + D[1]) + (u[0] * v[1] - u[1] * v[0]) * (A[2] + B[2] + D[2]);
    if (out > 0) index.push(a, c, e);
    else index.push(a, e, c);
  };
  for (let axis = 0; axis < 3; axis++) {
    const u = 1 << ((axis + 1) % 3);
    const v = 1 << ((axis + 2) % 3);
    const other = ((axis + 1) % 3) * 8;
    [0, 1 << axis].forEach((side) => {
      const q = (bits) => id[axis * 8 + (side | bits)];
      tri(q(0), q(u), q(u | v));
      tri(q(0), q(u | v), q(v));
      // The strip between this side and the next one round
      [0, u].forEach((edge) => {
        const [a, c] = [side | edge, side | edge | v];
        tri(id[axis * 8 + a], id[axis * 8 + c], id[other + c]);
        tri(id[axis * 8 + a], id[other + c], id[other + a]);
      });
    });
  }
  for (let bits = 0; bits < 8; bits++) tri(id[bits], id[8 + bits], id[16 + bits]);
  return shell(pos, nor, index);
}

// How many sides something of this radius needs to look round from the other side of the room
const sides = (r) => (r < 0.05 ? 7 : r < 0.12 ? 10 : r < 0.2 ? 14 : r < 0.5 ? 22 : r < 0.7 ? 28 : r < 1.3 ? 32 : 48);

export function roundedCylinder(top, bottom, height, bevel, segments = 28) {
  const b = Math.min(bevel, height / 2.01, Math.max(Math.min(top, bottom), 0.02) * 0.98);
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(Math.max(bottom - b - 0.004, 0), 0)];
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(bottom - b + Math.sin(a) * b, b - Math.cos(a) * b));
  }
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(top - b + Math.cos(a) * b, height - b + Math.sin(a) * b));
  }
  pts.push(new THREE.Vector2(Math.max(top - b - 0.004, 0), height), new THREE.Vector2(0, height));
  return new THREE.LatheGeometry(pts, segments);
}

export function extruded(shape, depth, bevel = 0.02, curveSegments = 14) {
  if (lite && bevel < 0.02) bevel = 0;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.001),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: lite ? 1 : 3,
    curveSegments: lite ? Math.ceil(curveSegments * 0.6) : curveSegments,
  });
  g.translate(0, 0, bevel);
  return toCreasedNormals(g, 0.7);
}

export function roundedRect(w, h, r, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x = cx - w / 2;
  const y = cy - h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function archPath(Type, cx, bottom, spring, radius) {
  const s = new Type();
  s.moveTo(cx - radius, bottom);
  s.lineTo(cx + radius, bottom);
  s.lineTo(cx + radius, spring);
  s.absarc(cx, spring, radius, 0, Math.PI, false);
  s.lineTo(cx - radius, bottom);
  return s;
}

export function gearShape(radius, teeth, toothHeight, hole) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const root = radius - toothHeight;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const put = (r, t, first) => {
      const x = Math.cos(a + t * step) * r;
      const y = Math.sin(a + t * step) * r;
      if (first) s.moveTo(x, y);
      else s.lineTo(x, y);
    };
    put(root, -0.3, i === 0);
    put(radius, -0.15);
    put(radius, 0.15);
    put(root, 0.3);
    put(root, 0.5);
  }
  s.closePath();
  if (hole) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  return s;
}

function leafGeometry() {
  const g = lite ? new THREE.SphereGeometry(0.5, 8, 5) : new THREE.SphereGeometry(0.5, 12, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5;
    const taper = Math.pow(Math.max(1 - y, 0), 0.35);
    const x = p.getX(i) * (0.62 + 0.5 * taper);
    p.setXYZ(i, x, y, p.getZ(i) * 0.09 + Math.abs(x) * 0.3 - y * y * 0.32);
  }
  g.computeVertexNormals();
  return g;
}

function crumpledGeometry(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const rand = seeded(seed);
  const dirs = Array.from({ length: 22 }, () =>
    new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
  );
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1;
    dirs.forEach((d, j) => {
      const k = v.dot(d);
      r = Math.min(r, (0.74 + (j % 5) * 0.045) / Math.max(k, 0.01));
    });
    r *= 0.95 + 0.1 * Math.sin(v.x * 9 + seed) * Math.sin(v.y * 11) * Math.sin(v.z * 10);
    v.multiplyScalar(r);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Same triangles, in an order that keeps coming back to corners the graphics card has just worked out
 * (Sander, Nehab and Barczak, "Fast triangle reordering for vertex locality"). Saves about a third of them.
 */
function reordered(index, corners, room = 14) {
  const start = new Uint32Array(corners + 1);
  index.forEach((v) => { start[v + 1]++; });
  for (let v = 0; v < corners; v++) start[v + 1] += start[v];
  const uses = new Uint32Array(index.length);
  const fill = start.slice();
  index.forEach((v, i) => { uses[fill[v]++] = Math.floor(i / 3); });
  const left = new Int32Array(corners);
  for (let v = 0; v < corners; v++) left[v] = start[v + 1] - start[v];
  const seen = new Int32Array(corners);
  const done = new Uint8Array(index.length / 3);
  const recent = [];
  const out = [];
  let now = room + 1;
  let next = 0;
  let fan = 0;
  while (fan >= 0) {
    const ring = [];
    for (let u = start[fan]; u < start[fan + 1]; u++) {
      const t = uses[u];
      if (done[t]) continue;
      done[t] = 1;
      for (let j = 0; j < 3; j++) {
        const v = index[t * 3 + j];
        out.push(v);
        recent.push(v);
        ring.push(v);
        left[v]--;
        if (now - seen[v] > room) seen[v] = now++;
      }
    }
    // Go on from the oldest corner that will still be remembered once its own triangles are drawn
    fan = -1;
    let best = -1;
    ring.forEach((v) => {
      if (left[v] <= 0) return;
      const age = now - seen[v];
      const worth = age + 2 * left[v] <= room ? age : 0;
      if (worth > best) {
        best = worth;
        fan = v;
      }
    });
    while (fan < 0 && recent.length) {
      const v = recent.pop();
      if (left[v] > 0) fan = v;
    }
    while (fan < 0 && next < corners) {
      if (left[next] > 0) fan = next;
      next++;
    }
  }
  return out;
}

/**
 * The corners of a shape without the ones that say the same thing twice, and without the triangles that have
 * no area (the tips of everything turned on a lathe). Kept per shape, as most shapes are used many times.
 */
const welds = new WeakMap();
function welded(source) {
  if (welds.has(source)) return welds.get(source);
  const pos = source.attributes.position;
  const nor = source.attributes.normal;
  const n = pos.count;
  const keys = new Int32Array(n * 6);
  for (let i = 0; i < n; i++) {
    keys[i * 6] = Math.round(pos.getX(i) * 1e5);
    keys[i * 6 + 1] = Math.round(pos.getY(i) * 1e5);
    keys[i * 6 + 2] = Math.round(pos.getZ(i) * 1e5);
    keys[i * 6 + 3] = Math.round(nor.getX(i) * 1e4);
    keys[i * 6 + 4] = Math.round(nor.getY(i) * 1e4);
    keys[i * 6 + 5] = Math.round(nor.getZ(i) * 1e4);
  }
  let size = 1;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const to = new Uint32Array(n);
  const from = [];
  for (let i = 0; i < n; i++) {
    let hash = 0;
    for (let j = 0; j < 6; j++) hash = Math.imul(hash ^ keys[i * 6 + j], 0x9e3779b1) ^ (hash >>> 15);
    hash = (hash ^ (hash >>> 13)) & (size - 1);
    for (;;) {
      const other = table[hash];
      if (other < 0) {
        table[hash] = from.length;
        to[i] = from.length;
        from.push(i);
        break;
      }
      let same = true;
      for (let j = 0; j < 6 && same; j++) same = keys[from[other] * 6 + j] === keys[i * 6 + j];
      if (same) {
        to[i] = other;
        break;
      }
      hash = (hash + 1) & (size - 1);
    }
  }
  const index = [];
  const place = (i) => [keys[from[i] * 6], keys[from[i] * 6 + 1], keys[from[i] * 6 + 2]].join();
  const total = source.index ? source.index.count : n;
  for (let i = 0; i < total; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((j) => to[source.index ? source.index.getX(j) : j]);
    if (a === b || b === c || a === c) continue;
    const [A, B, D] = [place(a), place(b), place(c)];
    if (A !== B && B !== D && A !== D) index.push(a, b, c);
  }
  const weld = { from, index: reordered(index, from.length) };
  welds.set(source, weld);
  return weld;
}

/** Normals as 16 bit steps, four to a corner because graphics cards read those in one go. */
const short = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
export function slimNormals(g) {
  const { array, count } = g.attributes.normal;
  const out = new Int16Array(count * 4);
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) out[i * 4 + j] = short(array[i * 3 + j]);
  g.setAttribute("normal", new THREE.BufferAttribute(out, 4, true));
  return g;
}

/** The smallest index that can count this far. */
const indexFor = (list, corners) => new THREE.BufferAttribute(corners > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1);

const DEFAULT = { p: [0, 0, 0], r: [0, 0, 0], s: 1, c: C.cream, f: F.clay, glow: 0, w: 0 };
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Matrix3();
const _c = new THREE.Color();

export class Kit {
  constructor() {
    this.chunks = [];
    this.count = 0;
    this.frames = [new THREE.Matrix4()];
  }

  /** Run fn with every part placed relative to a position and rotation. */
  at(p, r, fn) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))),
      new THREE.Vector3(1, 1, 1)
    );
    this.frames.push(this.frames[this.frames.length - 1].clone().multiply(m));
    fn(this);
    this.frames.pop();
    return this;
  }

  add(source, options, lift = 0) {
    const o = { ...DEFAULT, ...options };
    const { from, index } = welded(source);
    const pos = source.attributes.position;
    const nor = source.attributes.normal;
    const n = from.length;
    const s = Array.isArray(o.s) ? o.s : [o.s, o.s, o.s];
    _m.compose(_p.set(...o.p), _q.setFromEuler(_e.set(...o.r)), _s.set(...s));
    _m.premultiply(this.frames[this.frames.length - 1]);
    _n.getNormalMatrix(_m);
    // One tone for the whole part: colour as written (sRGB, so nothing is lost in 8 bits) and roughness, then
    // metalness and glow in one number. materials.js takes them apart again.
    const hex = _c.set(o.c).getHex();
    const tone = [hex >> 16, (hex >> 8) & 255, hex & 255, Math.round(o.f[0] * 255)];
    const shine = Math.round(o.f[1] * 255) + 256 * Math.round(o.glow * 1000);
    const P = new Float32Array(n * 3);
    const N = new Int16Array(n * 4);
    const K = new Uint8Array(n * 4);
    const M = new Float32Array(n * 2);
    const box = new THREE.Box3();
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(pos, from[i]);
      _v.y += lift;
      box.expandByPoint(_v.applyMatrix4(_m));
      _v.toArray(P, i * 3);
      _v.fromBufferAttribute(nor, from[i]).applyMatrix3(_n).normalize();
      N[i * 4] = short(_v.x);
      N[i * 4 + 1] = short(_v.y);
      N[i * 4 + 2] = short(_v.z);
      K.set(tone, i * 4);
      M[i * 2] = shine;
      M[i * 2 + 1] = o.w;
    }
    // A shadow smaller than this is lost in the soft edge of a small shadow map
    const casts = !lite || (o.cast !== false && box.getSize(_v).length() > 0.16);
    this.chunks.push({ P, N, K, M, index, casts });
    this.count += n;
    return this;
  }

  // Boxes and cylinders stand on their position unless { mid: true }.
  box(w, h, d, o = {}) {
    const b = Math.min(o.b ?? Math.min(w, h, d) * 0.22, Math.min(w, h, d) * 0.49);
    // Anything thin gets a single bevel step; the rest gets a proper round
    const steps = [w, h, d].sort((m, n) => m - n)[1] < 0.2 ? 1 : 2;
    const g = cached(`b${w},${h},${d},${b}`, () =>
      lite && b < 0.1 ? chamferBox(w, h, d, b) : new RoundedBoxGeometry(w, h, d, steps, b)
    );
    return this.add(g, o, o.mid ? 0 : h / 2);
  }

  cyl(top, bottom, h, o = {}) {
    const b = o.b ?? Math.min(0.04, h * 0.3);
    const most = o.seg ?? 28;
    const seg = lite ? Math.min(most, sides(Math.max(top, bottom))) : most;
    const g = cached(`c${top},${bottom},${h},${b},${seg}`, () =>
      (lite ? liteCylinder : roundedCylinder)(top, bottom, h, b, seg)
    );
    return this.add(g, o, o.mid ? -h / 2 : 0);
  }

  ball(r, o = {}) {
    const small = r < 0.05;
    const [across, up] = lite ? (r < 0.04 ? [6, 4] : r < 0.12 ? [10, 7] : r < 0.25 ? [16, 10] : [20, 13]) : small ? [10, 7] : [24, 16];
    const g = cached(`ball${across}`, () => new THREE.SphereGeometry(1, across, up));
    const s = Array.isArray(o.s) ? o.s.map((k) => k * r) : r;
    return this.add(g, { ...o, s });
  }

  lathe(points, o = {}, segments = 32) {
    return this.add(
      new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), lite ? Math.ceil(segments * 0.6) : segments),
      o
    );
  }

  tube(points, radius, o = {}, segments = 28, closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      closed,
      "catmullrom",
      o.tension ?? 0.5
    );
    const [along, round] = lite ? [Math.ceil(segments * 0.5), radius < 0.05 ? 5 : 8] : [segments, 9];
    return this.add(new THREE.TubeGeometry(curve, along, radius, round, closed), o);
  }

  torus(r, tube, o = {}, arc = Math.PI * 2) {
    const [round, along] = lite ? [tube < 0.05 ? 5 : 8, Math.ceil(((r < 0.2 ? 14 : r < 1 ? 24 : 40) * arc) / (Math.PI * 2))] : [12, 36];
    return this.add(new THREE.TorusGeometry(r, tube, round, along, arc), o);
  }

  extrude(shape, depth, o = {}) {
    return this.add(extruded(shape, depth, o.b ?? 0.02, o.curve ?? 14), o);
  }

  leaf(o = {}) {
    return this.add(cached("leaf", leafGeometry), o);
  }

  /** alone: not one of a heap, so its outline shows. */
  crumple(r, o = {}, seed = 3) {
    const detail = lite ? (o.alone ? 2 : 1) : 3;
    return this.add(cached(`cr${seed},${detail}`, () => crumpledGeometry(seed, detail)), {
      c: C.paper,
      f: F.paper,
      ...o,
      s: r,
    });
  }

  build() {
    // Parts whose shadow is worth drawing go first, so the shadow pass can stop after them
    if (lite) this.chunks.sort((a, b) => b.casts - a.casts);
    const g = new THREE.BufferGeometry();
    const join = (key, size, Type, normalized) => {
      const out = new Type(this.count * size);
      let offset = 0;
      this.chunks.forEach((chunk) => {
        out.set(chunk[key], offset);
        offset += chunk[key].length;
      });
      return new THREE.BufferAttribute(out, size, normalized);
    };
    g.setAttribute("position", join("P", 3, Float32Array));
    g.setAttribute("normal", join("N", 4, Int16Array, true));
    g.setAttribute("color", join("K", 4, Uint8Array, true));
    g.setAttribute("aMat", join("M", 2, Float32Array));
    const length = this.chunks.reduce((sum, { index }) => sum + index.length, 0);
    const index = this.count > 65535 ? new Uint32Array(length) : new Uint16Array(length);
    let at = 0;
    let first = 0;
    let cast = 0;
    this.chunks.forEach((chunk) => {
      for (let i = 0; i < chunk.index.length; i++) index[at++] = first + chunk.index[i];
      first += chunk.P.length / 3;
      if (chunk.casts) cast = at;
    });
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.userData.cast = cast;
    g.computeBoundingSphere();
    this.chunks = [];
    this.count = 0;
    return g;
  }
}

/** Mesh a signed distance function with naive surface nets. Used for the molar. */
export function meshField(field, min, max, n) {
  const N = n + 1;
  const step = max.map((v, i) => (v - min[i]) / n);
  const values = new Float32Array(N * N * N);
  const id = (x, y, z) => x + y * N + z * N * N;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++)
        values[id(x, y, z)] = field(min[0] + x * step[0], min[1] + y * step[1], min[2] + z * step[2]);

  const verts = [];
  const cell = new Int32Array(N * N * N).fill(-1);
  const corners = [];
  for (let i = 0; i < 8; i++) corners.push([i & 1, (i >> 1) & 1, (i >> 2) & 1]);
  const edges = [];
  for (let a = 0; a < 8; a++)
    [1, 2, 4].forEach((bit) => {
      if (!(a & bit)) edges.push([a, a | bit]);
    });

  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        let hits = 0;
        edges.forEach(([a, b]) => {
          const A = corners[a];
          const B = corners[b];
          const va = values[id(x + A[0], y + A[1], z + A[2])];
          const vb = values[id(x + B[0], y + B[1], z + B[2])];
          if (va < 0 === vb < 0) return;
          const t = va / (va - vb);
          cx += A[0] + (B[0] - A[0]) * t;
          cy += A[1] + (B[1] - A[1]) * t;
          cz += A[2] + (B[2] - A[2]) * t;
          hits++;
        });
        if (!hits) continue;
        cell[id(x, y, z)] = verts.length / 3;
        verts.push(
          min[0] + (x + cx / hits) * step[0],
          min[1] + (y + cy / hits) * step[1],
          min[2] + (z + cz / hits) * step[2]
        );
      }

  const index = [];
  const edgeSet = new Set();
  const edge = (a, b) => edgeSet.add(a < b ? `${a}_${b}` : `${b}_${a}`);
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    edge(a, b);
    edge(b, c);
    edge(c, d);
    edge(d, a);
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < n; z++)
    for (let y = 1; y < n; y++)
      for (let x = 1; x < n; x++) {
        const v = values[id(x, y, z)] < 0;
        if (v !== values[id(x + 1, y, z)] < 0)
          quad(cell[id(x, y - 1, z - 1)], cell[id(x, y, z - 1)], cell[id(x, y, z)], cell[id(x, y - 1, z)], !v);
        if (v !== values[id(x, y + 1, z)] < 0)
          quad(cell[id(x - 1, y, z - 1)], cell[id(x - 1, y, z)], cell[id(x, y, z)], cell[id(x, y, z - 1)], !v);
        if (v !== values[id(x, y, z + 1)] < 0)
          quad(cell[id(x - 1, y - 1, z)], cell[id(x, y - 1, z)], cell[id(x, y, z)], cell[id(x - 1, y, z)], !v);
      }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  const e = step[0] * 0.5;
  const normals = [];
  const nv = new THREE.Vector3();
  for (let i = 0; i < verts.length; i += 3) {
    const [x, y, z] = [verts[i], verts[i + 1], verts[i + 2]];
    nv.set(
      field(x + e, y, z) - field(x - e, y, z),
      field(x, y + e, z) - field(x, y - e, z),
      field(x, y, z + e) - field(x, y, z - e)
    ).normalize();
    normals.push(nv.x, nv.y, nv.z);
  }
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indexFor(reordered(index, verts.length / 3), verts.length / 3));
  g.userData.edges = edgeSet;
  return g;
}

/** The lower molar from molar.js, standing on its roots with y starting at 0. */
const ROOT = 0.72; // toy proportions: shorter roots, so the crown carries the shape
export const TOOTH_FOOT = 1.16 * ROOT;

function toothMesh(n) {
  const pad = 0.04;
  const g = meshField(molar, MOLAR_MIN.map((v) => v - pad), MOLAR_MAX.map((v) => v + pad), n);
  const p = g.attributes.position;
  const nor = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) >= 0) continue;
    p.setY(i, p.getY(i) * ROOT);
    _v.set(nor.getX(i), nor.getY(i) / ROOT, nor.getZ(i)).normalize();
    nor.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}

export function molarGeometry(n = 44, scale = 1.02) {
  const g = toothMesh(n);
  g.translate(0, TOOTH_FOOT, 0);
  g.scale(scale, scale, scale);
  return g;
}

/** Quad edges and corner points of a coarse molar, for the part that is still a mesh. */
export function molarCage(n = 24) {
  const g = toothMesh(n);
  const p = g.attributes.position.array;
  const nor = g.attributes.normal.array;
  const lifted = p.map((v, i) => v + nor[i] * 0.012);
  const lines = [];
  g.userData.edges.forEach((key) => lines.push(...key.split("_").map(Number)));
  g.dispose();
  const wire = new THREE.BufferGeometry();
  wire.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lifted), 3));
  wire.setIndex(indexFor(lines, p.length / 3));
  const dots = new THREE.BufferGeometry();
  dots.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lifted), 3));
  return { wire, dots };
}
