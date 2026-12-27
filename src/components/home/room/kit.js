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

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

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
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.001),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments,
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
  const g = new THREE.SphereGeometry(0.5, 12, 12);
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

function crumpledGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3);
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
    const geo = source.index ? source.toNonIndexed() : source;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const n = pos.count;
    const s = Array.isArray(o.s) ? o.s : [o.s, o.s, o.s];
    _m.compose(_p.set(...o.p), _q.setFromEuler(_e.set(...o.r)), _s.set(...s));
    _m.premultiply(this.frames[this.frames.length - 1]);
    _n.getNormalMatrix(_m);
    _c.set(o.c);
    const P = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    const K = new Float32Array(n * 3);
    const M = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(pos, i);
      _v.y += lift;
      _v.applyMatrix4(_m).toArray(P, i * 3);
      _v.fromBufferAttribute(nor, i).applyMatrix3(_n).normalize().toArray(N, i * 3);
      _c.toArray(K, i * 3);
      M[i * 4] = o.f[0];
      M[i * 4 + 1] = o.f[1];
      M[i * 4 + 2] = o.glow;
      M[i * 4 + 3] = o.w;
    }
    this.chunks.push({ P, N, K, M });
    this.count += n;
    return this;
  }

  // Boxes and cylinders stand on their position unless { mid: true }.
  box(w, h, d, o = {}) {
    const b = Math.min(o.b ?? Math.min(w, h, d) * 0.22, Math.min(w, h, d) * 0.49);
    // Anything thin gets a single bevel step; the rest gets a proper round
    const steps = [w, h, d].sort((m, n) => m - n)[1] < 0.2 ? 1 : 2;
    const g = cached(`b${w},${h},${d},${b}`, () => new RoundedBoxGeometry(w, h, d, steps, b));
    return this.add(g, o, o.mid ? 0 : h / 2);
  }

  cyl(top, bottom, h, o = {}) {
    const b = o.b ?? Math.min(0.04, h * 0.3);
    const seg = o.seg ?? 28;
    const g = cached(`c${top},${bottom},${h},${b},${seg}`, () =>
      roundedCylinder(top, bottom, h, b, seg)
    );
    return this.add(g, o, o.mid ? -h / 2 : 0);
  }

  ball(r, o = {}) {
    const small = r < 0.05;
    const g = cached(`ball${small}`, () => new THREE.SphereGeometry(1, small ? 10 : 24, small ? 7 : 16));
    const s = Array.isArray(o.s) ? o.s.map((k) => k * r) : r;
    return this.add(g, { ...o, s });
  }

  lathe(points, o = {}, segments = 32) {
    return this.add(
      new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments),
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
    return this.add(new THREE.TubeGeometry(curve, segments, radius, 9, closed), o);
  }

  torus(r, tube, o = {}, arc = Math.PI * 2) {
    return this.add(new THREE.TorusGeometry(r, tube, 12, 36, arc), o);
  }

  extrude(shape, depth, o = {}) {
    return this.add(extruded(shape, depth, o.b ?? 0.02, o.curve ?? 14), o);
  }

  leaf(o = {}) {
    return this.add(cached("leaf", leafGeometry), o);
  }

  crumple(r, o = {}, seed = 3) {
    return this.add(cached(`cr${seed}`, () => crumpledGeometry(seed)), {
      c: C.paper,
      f: F.paper,
      ...o,
      s: r,
    });
  }

  build() {
    const g = new THREE.BufferGeometry();
    const join = (key, size) => {
      const out = new Float32Array(this.count * size);
      let offset = 0;
      this.chunks.forEach((chunk) => {
        out.set(chunk[key], offset);
        offset += chunk[key].length;
      });
      return new THREE.BufferAttribute(out, size);
    };
    g.setAttribute("position", join("P", 3));
    g.setAttribute("normal", join("N", 3));
    g.setAttribute("color", join("K", 3));
    g.setAttribute("aMat", join("M", 4));
    g.computeBoundingSphere();
    this.chunks = [];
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
  g.setIndex(index);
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
  g.userData.edges.forEach((key) => {
    const [a, b] = key.split("_").map(Number);
    lines.push(...lifted.slice(a * 3, a * 3 + 3), ...lifted.slice(b * 3, b * 3 + 3));
  });
  g.dispose();
  const wire = new THREE.BufferGeometry();
  wire.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const dots = new THREE.BufferGeometry();
  dots.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lifted), 3));
  return { wire, dots };
}
