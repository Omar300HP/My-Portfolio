// Every model in the dental and project chapters, built from real meshes and reduced to three things:
// a painted solid, a wire cage, and points sampled evenly over the surface.
import * as THREE from "three";
import { marchingCubes, quadCage, sampleField } from "./mesher";
import { MOLAR_MAX, MOLAR_MIN, molar, molarColor } from "./molar";
import { receiptRows, scribble } from "./receiptLayout";
import { ARMY_PALETTES, buildUnitGeometries } from "@/components/projects/army-clash/units";

let seed = 9;
const rand = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const gauss = () => (rand() + rand() + rand() - 1.5) * 0.82;

// The workshop's paints and finishes: [roughness, metalness].
const paint = (hex) => new THREE.Color(hex).toArray();
const C = Object.fromEntries(
  Object.entries({
    marigold: "#f7a413", tomato: "#e2361f", cobalt: "#1f45c9", wall: "#3f68e6", cream: "#ffeccb", paper: "#fff8ea",
    ink: "#1b2150", wood: "#dc9550", woodDark: "#a9622d", leaf: "#1f8a57", gum: "#f0705c", steel: "#cdd3e2", gold: "#ffc14a",
  }).map(([k, v]) => [k, paint(v)])
);
const F = { clay: [0.72, 0], paint: [0.42, 0], gloss: [0.2, 0], metal: [0.28, 0.92], wood: [0.62, 0], paper: [0.92, 0] };

/* ---------- building blocks ---------- */

function axis(half, r, len) {
  const out = [];
  for (let i = 0; i < 3; i++) out.push(-half + r - r * Math.tan((Math.PI / 4) * (1 - i / 3)));
  const inner = half - r;
  const n = Math.max(1, Math.round((inner * 2) / len));
  for (let i = 0; i <= n; i++) out.push(-inner + (inner * 2 * i) / n);
  for (let i = 1; i <= 3; i++) out.push(inner + r * Math.tan((Math.PI / 4) * (i / 3)));
  return out;
}

// Rounded box with even topology: three loops in each bevel, a regular grid on the faces.
function rbox(w, h, d, r = 0.03, len = 0.12) {
  const half = [w / 2, h / 2, d / 2];
  const rad = Math.min(r, ...half) - 1e-4;
  const ax = half.map((v) => axis(v, rad, len));
  const pos = [], nor = [], idx = [];
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const base = pos.length / 3;
      const B = ax[b], C = ax[c];
      for (const vc of C)
        for (const vb of B) {
          const p = [0, 0, 0];
          p[a] = s * half[a];
          p[b] = vb;
          p[c] = vc;
          const q = p.map((v, i) => Math.max(-half[i] + rad, Math.min(half[i] - rad, v)));
          const n = p.map((v, i) => v - q[i]);
          const l = Math.hypot(...n) || 1;
          for (let i = 0; i < 3; i++) {
            nor.push(n[i] / l);
            pos.push(q[i] + (n[i] / l) * rad);
          }
        }
      const m = B.length;
      for (let i = 0; i < C.length - 1; i++)
        for (let j = 0; j < m - 1; j++) {
          const o = base + i * m + j;
          if (s > 0) idx.push(o, o + 1, o + m, o + 1, o + m + 1, o + m);
          else idx.push(o, o + m, o + 1, o + 1, o + m, o + m + 1);
        }
    }
  }
  return make(pos, nor, idx);
}

function make(pos, nor, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(Array.isArray(idx) ? idx : new THREE.BufferAttribute(idx, 1));
  return g;
}

function lathe(pts, seg = 48) {
  return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
}

// Round slab with a softened rim.
function puck(r, h, bevel = 0.03, seg = 40) {
  const pts = [[0.0001, -h / 2], [r * 0.5, -h / 2]];
  for (let i = 0; i <= 4; i++) {
    const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2);
    pts.push([r - bevel + Math.cos(a) * bevel, -h / 2 + bevel + Math.sin(a) * bevel]);
  }
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    pts.push([r - bevel + Math.cos(a) * bevel, h / 2 - bevel + Math.sin(a) * bevel]);
  }
  pts.push([r * 0.5, h / 2], [0.0001, h / 2]);
  return lathe(pts, seg);
}

function rod(a, b, r, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg, 8, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}

function extrude(shape, depth, bevel = 0.02, curveSegments = 20) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  g.userData.edges = true;
  return g;
}

const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  const edges = g.userData.edges;
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(s, s, s)
    )
  );
  g.userData.edges = edges;
  return g;
};

// Quad edges only: a diagonal is the longest side of both of its triangles.
function quadWire(g) {
  if (g.userData.edges) return new Float32Array(new THREE.EdgesGeometry(g, 24).attributes.position.array);
  const p = g.attributes.position.array;
  const ix = g.index.array;
  const n = p.length / 3;
  const seen = new Map();
  const len = (a, b) =>
    (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2;
  for (let i = 0; i < ix.length; i += 3) {
    const t = [ix[i], ix[i + 1], ix[i + 2]];
    const l = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])];
    const long = l.indexOf(Math.max(...l));
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      if (l[k] < 1e-9) continue;
      const key = Math.min(a, b) * n + Math.max(a, b);
      seen.set(key, (seen.get(key) || 0) + (k === long ? 1 : 0));
    }
  }
  const out = [];
  seen.forEach((longest, key) => {
    if (longest === 2) return;
    const a = Math.floor(key / n) * 3, b = (key % n) * 3;
    out.push(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2]);
  });
  return new Float32Array(out);
}

/* ---------- merging, occlusion, sampling ---------- */

// parts: { geo | mesh, wire?, color?, weight?, tone? }
function assemble(parts) {
  let nv = 0, ni = 0, nw = 0;
  const list = parts.map((p) => {
    let position, normal, index, colors = p.colors;
    if (p.mesh) ({ position, normal, index } = p.mesh);
    else {
      position = p.geo.attributes.position.array;
      normal = p.geo.attributes.normal.array;
      index = p.geo.index ? p.geo.index.array : Uint32Array.from({ length: position.length / 3 }, (_, i) => i);
    }
    const wire = p.wire || quadWire(p.geo);
    nv += position.length / 3;
    ni += index.length;
    nw += wire.length;
    return { position, normal, index, wire, colors, color: p.color || C.cream, fin: p.fin || F.paint, weight: p.weight ?? 1, tone: p.tone ?? 1 };
  });
  const out = {
    position: new Float32Array(nv * 3),
    normal: new Float32Array(nv * 3),
    color: new Float32Array(nv * 3),
    mat: new Float32Array(nv * 2),
    index: new Uint32Array(ni),
    wire: new Float32Array(nw),
    ao: null,
    tri: new Float32Array((ni / 3) * 2), // weight and tone per triangle
  };
  let v = 0, i = 0, w = 0;
  for (const p of list) {
    out.position.set(p.position, v * 3);
    out.normal.set(p.normal, v * 3);
    const n = p.position.length / 3;
    if (p.colors) out.color.set(p.colors, v * 3);
    else for (let k = 0; k < n; k++) out.color.set(p.color, (v + k) * 3);
    for (let k = 0; k < n; k++) out.mat.set(p.fin, (v + k) * 2);
    for (let k = 0; k < p.index.length; k++) out.index[i + k] = p.index[k] + v;
    for (let k = 0; k < p.index.length / 3; k++) {
      out.tri[(i / 3 + k) * 2] = p.weight;
      out.tri[(i / 3 + k) * 2 + 1] = p.tone;
    }
    out.wire.set(p.wire, w);
    v += n;
    i += p.index.length;
    w += p.wire.length;
  }
  return out;
}

// Spread n points over the surface by walking it in equal steps of area. Returns pos4 and nor4,
// where the fourth values are free (0) and tone.
function sampleSurface(m, n) {
  const { position: p, normal: q, index: ix, tri } = m;
  const tris = ix.length / 3;
  const cum = new Float32Array(tris);
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    total += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * tri[t * 2];
    cum[t] = total;
  }
  const pos = new Float32Array(n * 4), nor = new Float32Array(n * 4);
  let t = 0;
  for (let i = 0; i < n; i++) {
    const goal = ((i + rand()) / n) * total;
    while (t < tris - 1 && cum[t] < goal) t++;
    const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
    let u = rand(), v = rand();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const s = 1 - u - v;
    for (let k = 0; k < 3; k++) {
      pos[i * 4 + k] = p[a + k] * s + p[b + k] * u + p[c + k] * v;
      nor[i * 4 + k] = q[a + k] * s + q[b + k] * u + q[c + k] * v;
    }
    nor[i * 4 + 3] = tri[t * 2 + 1];
  }
  return { pos, nor };
}

// Occlusion per vertex from a few hundred surface discs: cheap, and enough to seat parts together.
function occlude(m, count = 900) {
  const s = sampleSurface({ ...m, tri: m.tri.map((v, i) => (i % 2 ? v : 1)) }, count);
  const { position: p, normal: q, index: ix } = m;
  let area = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  const disc = area / count;
  const ao = new Float32Array(p.length / 3);
  for (let i = 0; i < ao.length; i++) {
    const j = i * 3;
    let o = 0;
    for (let k = 0; k < count; k++) {
      const e = k * 4;
      const dx = s.pos[e] - p[j], dy = s.pos[e + 1] - p[j + 1], dz = s.pos[e + 2] - p[j + 2];
      const c1 = dx * q[j] + dy * q[j + 1] + dz * q[j + 2];
      if (c1 <= 0.004) continue;
      const d2 = dx * dx + dy * dy + dz * dz;
      const c2 = -(dx * s.nor[e] + dy * s.nor[e + 1] + dz * s.nor[e + 2]);
      if (c2 <= 0) continue;
      o += (disc * c1 * c2) / (d2 * (Math.PI * d2 + disc));
    }
    ao[i] = Math.max(0.12, 1 - o * 0.95);
  }
  return ao;
}

const joinSamples = (list) => {
  const n = list.reduce((s, l) => s + l.pos.length, 0);
  const pos = new Float32Array(n), nor = new Float32Array(n);
  let o = 0;
  for (const l of list) {
    pos.set(l.pos, o);
    nor.set(l.nor, o);
    o += l.pos.length;
  }
  return { pos, nor };
};

const cloud = (n, fn) => {
  const pos = new Float32Array(n * 4), nor = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [x, y, z, nx = 0, ny = 0, nz = 0, tone = 1] = fn(i);
    pos.set([x, y, z, 0], i * 4);
    nor.set([nx, ny, nz, tone], i * 4);
  }
  return { pos, nor };
};

// A point that travels: the normal slot holds the path, tone above 2 marks it.
const stream = (n, paths) =>
  cloud(n, () => {
    const [a, b] = paths[Math.floor(rand() * paths.length)];
    const j = 0.004;
    return [a[0] + gauss() * j, a[1] + gauss() * j, a[2] + gauss() * j, b[0] - a[0], b[1] - a[1], b[2] - a[2], 3];
  });

/* ---------- the shapes ---------- */

function tooth(cell, cageCell) {
  const grid = sampleField(molar, MOLAR_MIN, MOLAR_MAX, cell);
  const mesh = marchingCubes(grid, molar);
  const n = mesh.position.length / 3;
  const colors = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  const c = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = mesh.position.subarray(i * 3, i * 3 + 3);
    const [a, b, d] = mesh.normal.subarray(i * 3, i * 3 + 3);
    molarColor(x, y, z, c);
    // Occlusion straight from the field: how open is the space in front of this point.
    let o = 0;
    for (const h of [0.03, 0.07, 0.13, 0.22]) {
      o += Math.max(0, h - Math.max(0, molar(x + a * h, y + b * h, z + d * h))) / h;
    }
    const open = Math.max(0, 1 - o * 0.3);
    ao[i] = 0.18 + 0.82 * open;
    const warm = 1 - open;
    colors[i * 3] = c[0] * (1 - 0.05 * warm);
    colors[i * 3 + 1] = c[1] * (1 - 0.2 * warm);
    colors[i * 3 + 2] = c[2] * (1 - 0.42 * warm);
  }
  const cage = quadCage(sampleField(molar, MOLAR_MIN, MOLAR_MAX, cageCell), molar);
  const m = assemble([{ mesh, wire: cage, colors, fin: [0.3, 0] }]);
  m.ao = ao;
  return { m, grid };
}

function volume(grid) {
  // Distance field packed to bytes, so the cut face can show enamel, dentine and pulp.
  const bytes = new Uint8Array(grid.data.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.max(0, Math.min(255, (grid.data[i] + 0.5) * (255 / 0.6)));
  const size = [grid.nx, grid.ny, grid.nz];
  return { bytes, size, min: grid.min, span: size.map((s) => (s - 1) * grid.cell) };
}

function servers(small) {
  const parts = [];
  // Four server slabs
  for (let i = 0; i < 4; i++) {
    const y = -0.92 + i * 0.27;
    parts.push({ geo: at(rbox(1.56, 0.22, 1.1, 0.045, 0.16), 0, y, 0), color: [C.cobalt, C.marigold, C.cream, C.cobalt][i] });
    parts.push({ geo: at(rbox(1.42, 0.14, 0.04, 0.015, 0.2), 0, y, 0.54), color: C.ink });
    for (let k = 0; k < 6; k++) parts.push({ geo: at(rbox(0.15, 0.09, 0.04, 0.014, 0.08), -0.59 + k * 0.175, y, 0.56), color: [C.wall, C.cream, C.cobalt, C.wall][i], weight: 1.8 });
    for (let k = 0; k < 2; k++) parts.push({ geo: at(puck(0.024, 0.03, 0.01, 16), 0.52 + k * 0.09, y, 0.565, Math.PI / 2), color: k ? C.leaf : C.marigold, fin: F.gloss, weight: 4 });
  }
  for (const [x, z] of [[-0.66, -0.42], [0.66, -0.42], [-0.66, 0.36], [0.66, 0.36]])
    parts.push({ geo: at(rbox(0.09, 0.86, 0.09, 0.02, 0.2), x, -0.5, z), color: C.ink });
  // Screen on a stand, with the finished design on it
  const lean = -0.16;
  parts.push({ geo: at(puck(0.3, 0.05, 0.022, 36), 0, 0.03, -0.1), color: C.cream });
  parts.push({ geo: at(rbox(0.1, 0.4, 0.05, 0.02, 0.1), 0, 0.2, -0.17), color: C.cream });
  parts.push({ geo: at(rbox(1.5, 0.98, 0.07, 0.034, 0.12), 0, 0.72, -0.08, lean), color: C.cream });
  parts.push({ geo: at(rbox(1.4, 0.88, 0.03, 0.013, 0.12), 0, 0.72 + 0.006, -0.042, lean), color: C.ink, fin: F.gloss });
  const cell = small ? 0.055 : 0.042;
  const g = sampleField(molar, MOLAR_MIN, MOLAR_MAX, cell);
  const mini = marchingCubes(g, molar);
  const M = new THREE.Matrix4().compose(new THREE.Vector3(-0.3, 0.76, 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.4, 0)), new THREE.Vector3(0.37, 0.37, 0.37));
  const geo = make(mini.position, mini.normal, mini.index);
  geo.applyMatrix4(M);
  const cage = new THREE.BufferGeometry();
  cage.setAttribute("position", new THREE.BufferAttribute(quadCage(sampleField(molar, MOLAR_MIN, MOLAR_MAX, 0.1), molar, { relax: 6, lift: 0.012 }), 3));
  cage.applyMatrix4(M);
  parts.push({ geo, wire: cage.attributes.position.array, color: C.paper, fin: F.gloss, weight: 2.6 });
  for (let i = 0; i < 4; i++) {
    const y = 0.98 - i * 0.16;
    parts.push({ geo: at(rbox(i === 0 ? 0.5 : 0.34 + (i % 2) * 0.12, 0.07, 0.03, 0.014, 0.1), (i === 0 ? 0.32 : 0.24 + (i % 2) * 0.06), 0.72 + (y - 0.72) * Math.cos(lean) - 0.035 * Math.sin(lean), -0.08 + (y - 0.72) * Math.sin(lean) + 0.05 * Math.cos(lean), lean), color: [C.marigold, C.wall, C.wall, C.leaf][i], weight: 2 });
  }
  const m = assemble(parts);
  m.ao = occlude(m, 1200);
  return { m };
}

function receipt(n) {
  // Follow the paper down its length, turning as it curls.
  const L = 3.3, W = 1.12, rows = 190, cols = 26;
  const spine = [];
  let a = 0, y = 0, z = 0;
  let first = 0;
  const bend = (v) => {
    if (v < 0.15) return -2.7 * (1 - v / 0.15) - 0.6;
    if (v > 0.78) return -(1.2 + 11 * Math.pow((v - 0.78) / 0.22, 1.1));
    return 0.5 * Math.sin(((v - 0.15) / 0.63) * Math.PI * 2);
  };
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    spine.push([y, z, a]);
    if (Math.abs(v - 0.45) < 0.5 / rows) first = a;
    a += (bend(v) * L) / rows;
    y -= (Math.cos(a) * L) / rows;
    z += (Math.sin(a) * L) / rows;
  }
  // Turn the sheet so that its printed middle faces forward.
  const ca = Math.cos(-first), sa = Math.sin(-first);
  for (const s of spine) {
    const [yy, zz] = s;
    s[0] = yy * ca + zz * sa;
    s[1] = -yy * sa + zz * ca;
    s[2] -= first;
  }
  const my = (Math.min(...spine.map((s) => s[0])) + Math.max(...spine.map((s) => s[0]))) / 2;
  const mz = spine[Math.floor(rows * 0.45)][1];
  const surf = (u, v, out) => {
    const f = Math.min(rows - 1e-3, Math.max(0, v * rows));
    const i = Math.floor(f), t = f - i;
    const A = spine[i], B = spine[i + 1];
    const ang = A[2] + (B[2] - A[2]) * t;
    const wave = 0.028 * Math.sin(u * 5.2 + v * 7) * (0.4 + v);
    out[0] = (u - 0.5) * W;
    out[1] = A[0] + (B[0] - A[0]) * t - my + wave * Math.sin(ang);
    out[2] = A[1] + (B[1] - A[1]) * t - mz + wave * Math.cos(ang);
    out[3] = 0.1 * Math.cos(u * 5.2 + v * 7) * (0.4 + v);
    out[4] = Math.sin(ang);
    out[5] = Math.cos(ang);
    return out;
  };
  const pos = [], nor = [], uv = [], idx = [], wire = [];
  const o = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      // Torn edge
      const tear = i === rows ? (j % 2 ? -0.35 : 0.0) / rows * 2 : i === 0 ? ((j % 2 ? 0.35 : 0) / rows) * 2 : 0;
      surf(u, i / rows + tear, o);
      pos.push(o[0], o[1], o[2]);
      const l = Math.hypot(o[3], o[4], o[5]);
      nor.push(-o[3] / l, o[4] / l, o[5] / l);
      uv.push(u, 1 - i / rows);
      if (i < rows && j < cols) {
        const k = i * (cols + 1) + j;
        idx.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
      }
    }
  const P = (i, j) => pos.slice((i * (cols + 1) + j) * 3, (i * (cols + 1) + j) * 3 + 3);
  for (let i = 0; i <= rows; i += 5) for (let j = 0; j < cols; j++) wire.push(...P(i, j), ...P(i, j + 1));
  for (let j = 0; j <= cols; j += 2) for (let i = 0; i < rows; i++) wire.push(...P(i, j), ...P(i + 1, j));
  const m = assemble([{ geo: make(pos, nor, idx), wire: new Float32Array(wire), color: C.paper, fin: F.paper, tone: 0.42 }]);
  m.uv = new Float32Array(uv);
  m.ao = occlude(m, 500);
  // Points: a dim sheet, and bright handwriting on it.
  const marks = [];
  receiptRows().forEach((r, k) => r.words.forEach(([x, w]) => marks.push([x, w, r.v, r.h, k + x * 7, w * (r.strong ? 2.2 : 1), r.rule])));
  const sum = marks.reduce((s, w) => s + w[5], 0);
  const ink = Math.floor(n * 0.42);
  let mi = 0, acc = marks[0][5];
  const print = cloud(ink, (i) => {
    while ((i / ink) * sum > acc && mi < marks.length - 1) acc += marks[++mi][5];
    const [x, w, v, h, s, , rule] = marks[mi];
    const [u, vv] = rule ? [x + w * rand(), v] : scribble(x, w, v, h, rand(), s);
    surf(u + gauss() * 0.003, vv + gauss() * 0.0008, o);
    return [o[0], o[1], o[2] + 0.006, 0, 0.0, 1, 1.5];
  });
  return { m, samples: joinSamples([sampleSurface(m, n - ink), print]) };
}

function archPath(w, h, P = THREE.Path) {
  // Pointed arch: two arcs struck from beyond the middle.
  const p = new P();
  const r = w * 0.86, spring = h - Math.sqrt(r * r - (r - w / 2) ** 2);
  const end = Math.acos((r - w / 2) / r);
  p.moveTo(w / 2, 0);
  p.lineTo(w / 2, spring);
  p.absarc(w / 2 - r, spring, r, 0, end, false);
  p.absarc(-w / 2 + r, spring, r, Math.PI - end, Math.PI, false);
  p.lineTo(-w / 2, 0);
  p.lineTo(w / 2, 0);
  return p;
}

function mosque() {
  const parts = [];
  const base = -1.02;
  // Four walls, each open through a tall pointed arch
  const S = 0.72, H = 0.8, T = 0.17;
  for (let i = 0; i < 4; i++) {
    const wall = new THREE.Shape();
    // The doorway is part of the outline: a hole touching the edge would be dropped.
    const door = archPath(0.78, 0.64).getPoints(12).slice(0, -1);
    wall.moveTo(-S, 0).lineTo(-S, H).lineTo(S, H).lineTo(S, 0);
    door.forEach((p) => wall.lineTo(p.x, p.y));
    wall.lineTo(-S, 0);
    const g = extrude(wall, T, 0.018, 12);
    parts.push({ geo: at(at(g, 0, base + 0.08, S - T / 2), 0, 0, 0, 0, (i * Math.PI) / 2, 0), color: C.cream });
    // Raised frame around the arch
    const frame = archPath(0.9, 0.7, THREE.Shape);
    frame.holes.push(archPath(0.8, 0.645));
    parts.push({ geo: at(at(extrude(frame, 0.05, 0.012, 12), 0, base + 0.08, S + 0.015), 0, 0, 0, 0, (i * Math.PI) / 2, 0), color: C.marigold, weight: 1.8 });
  }
  parts.push({ geo: at(rbox(1.78, 0.12, 1.78, 0.04, 0.17), 0, base + 0.02, 0), color: C.wood, fin: F.wood });
  parts.push({ geo: at(rbox(1.54, 0.09, 1.54, 0.03, 0.17), 0, base + 0.08 + H + 0.03, 0), color: C.wall });
  const roof = base + 0.08 + H + 0.075;
  // Drum with a ring of small arches
  parts.push({ geo: lathe([[0.58, roof], [0.6, roof + 0.02], [0.56, roof + 0.05], [0.53, roof + 0.07], [0.53, roof + 0.29], [0.57, roof + 0.31], [0.585, roof + 0.335], [0.57, roof + 0.36], [0.5, roof + 0.37]], 64), color: C.cream });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    parts.push({ geo: at(extrude(archPath(0.1, 0.17, THREE.Shape), 0.03, 0.008, 5), Math.sin(a) * 0.533, roof + 0.095, Math.cos(a) * 0.533, 0, a, 0), color: C.cobalt, weight: 1.6 });
  }
  // Pointed dome with fine ribs
  const top = roof + 0.36;
  const prof = [];
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const y = t * 0.86;
    const bulge = 0.53 * Math.pow(Math.max(0, 1 - Math.pow(t, 2.15)), 0.62) + 0.06 * Math.sin(Math.min(1, t * 2.1) * Math.PI) - 0.035 * Math.sin(Math.max(0, (t - 0.72) / 0.28) * Math.PI);
    prof.push([Math.max(0.0001, bulge), top + y]);
  }
  const dome = lathe(prof, 160);
  const p = dome.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(x, z);
    const k = 1 + 0.016 * Math.cos(a * 16);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  dome.computeVertexNormals();
  parts.push({ geo: dome, color: C.leaf, fin: [0.3, 0] });
  // Finial and crescent
  const tip = top + 0.84;
  parts.push({ geo: at(rbox(0.09, 0.09, 0.09, 0.0449, 0.05), 0, tip + 0.04, 0), color: C.gold, fin: F.metal, weight: 2 });
  parts.push({ geo: at(rbox(0.055, 0.055, 0.055, 0.0274, 0.05), 0, tip + 0.11, 0), color: C.gold, fin: F.metal, weight: 2 });
  parts.push({ geo: rod([0, tip, 0], [0, tip + 0.17, 0], 0.012), color: C.gold, fin: F.metal, weight: 2 });
  const R = 0.135, r = 0.112, off = 0.045;
  const yi = (R * R - r * r + off * off) / (2 * off);
  const ho = Math.asin(yi / R), hi = Math.asin((yi - off) / r);
  const c = new THREE.Shape();
  c.absarc(0, 0, R, Math.PI - ho, Math.PI * 2 + ho, false);
  c.absarc(0, off, r, hi, -Math.PI - hi, true);
  parts.push({ geo: at(extrude(c, 0.04, 0.009, 30), 0, tip + 0.17 + R, 0, 0, 0.5, 0), color: C.gold, fin: F.metal, weight: 3 });
  const m = assemble(parts);
  m.ao = occlude(m, 800);
  return { m };
}

function network(n) {
  // A form with its results charted on it, fed by a ring of linked stations.
  const parts = [];
  // Drawn flat facing +z, then leaned back on its base.
  const lean = (geo, x, y, z, color, weight = 1.4) => parts.push({ geo: at(at(geo, x, y, z), 0, 0.56, 0.04, -0.72), color, weight });
  lean(rbox(1.0, 1.24, 0.07, 0.034, 0.12), 0, 0, 0, C.paper);
  lean(rbox(1.0, 0.2, 0.05, 0.024, 0.12), 0, 0.52, 0.035, C.cobalt);
  lean(rbox(0.46, 0.055, 0.02, 0.009, 0.1), -0.18, 0.52, 0.066, C.cream);
  // Three fields: a label, and an answer in a box
  [[0.3, C.marigold], [0.44, C.wall], [0.22, C.leaf]].forEach(([w, color], i) => {
    const y = 0.31 - i * 0.17;
    lean(rbox(0.2, 0.045, 0.02, 0.009, 0.1), -0.33, y, 0.04, C.ink);
    lean(rbox(0.58, 0.115, 0.024, 0.011, 0.1), 0.16, y, 0.036, C.steel);
    lean(rbox(w, 0.06, 0.028, 0.012, 0.1), -0.09 + w / 2, y, 0.05, color);
  });
  // Bar chart standing off the paper
  [[0.17, C.cobalt], [0.27, C.marigold], [0.21, C.leaf], [0.37, C.tomato]].forEach(([h, color], i) => lean(rbox(0.13, h, 0.12, 0.025, 0.08), -0.29 + i * 0.193, -0.53 + h / 2, 0.08, color, 1.8));
  lean(rbox(0.84, 0.03, 0.03, 0.012, 0.12), 0, -0.545, 0.045, C.ink);
  parts.push({ geo: at(puck(0.62, 0.09, 0.04, 60), 0, 0, 0), color: C.ink });
  const nodes = [];
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2 + 0.2;
    const r = i % 2 ? 1.42 : 1.16;
    nodes.push([Math.sin(t) * r, 0.0, Math.cos(t) * r]);
  }
  nodes.forEach(([x, , z], i) => {
    parts.push({ geo: at(puck(0.25, 0.09, 0.04, 40), x, 0, z), color: C.ink });
    const floors = i % 2 ? 2 : 3;
    for (let k = 0; k < floors; k++) parts.push({ geo: at(puck(0.18, 0.1, 0.03, 36), x, 0.1 + k * 0.118, z), color: k === floors - 1 ? C.paper : [C.cobalt, C.marigold, C.leaf, C.cobalt][i % 4], weight: 1.3 });
  });
  const paths = [];
  const link = (p, q, back = true) => {
    parts.push({ geo: rod([p[0], 0, p[2]], [q[0], 0, q[2]], 0.022), color: C.steel, fin: F.metal, weight: 1.6 });
    paths.push([[p[0], 0.05, p[2]], [q[0], 0.05, q[2]]]);
    if (back) paths.push([[q[0], 0.05, q[2]], [p[0], 0.05, p[2]]]);
  };
  nodes.forEach((p, i) => {
    link(p, nodes[(i + 1) % 8]);
    link(p, [0, 0, 0], false);
    if (i % 2 === 0) link(p, nodes[(i + 2) % 8]);
  });
  const m = assemble(parts);
  m.ao = occlude(m, 1000);
  const flow = stream(Math.floor(n * 0.004), paths);
  return { m, samples: joinSamples([sampleSurface(m, n - flow.pos.length / 4), flow]) };
}

function book() {
  // An open book resting on a folding wooden stand.
  const parts = [];
  const depth = 1.34;
  const open = 0.36;
  const page = (side) => {
    const s = new THREE.Shape();
    const top = [], bottom = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const x = t * 0.94;
      const under = x * open;
      const thick = 0.13 * Math.sqrt(Math.min(1, t * 7)) * (1 - 0.35 * t) + 0.02;
      top.push([side * x, under + thick]);
      bottom.push([side * x, under]);
    }
    const loop = [...bottom, ...top.reverse()];
    if (side < 0) loop.reverse();
    loop.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return s;
  };
  for (const side of [-1, 1]) {
    const g = extrude(page(side), depth, 0.008, 4);
    parts.push({ geo: at(g, 0, 0.12, 0), wire: pageWire(side, open, depth), color: C.paper, fin: F.paper, weight: 1.1 });
    parts.push({ geo: at(rbox(1.04, 0.035, depth + 0.1, 0.015, 0.14), side * 0.5, 0.5 * open + 0.095, 0, 0, 0, side * Math.atan(open)), color: C.cobalt });
  }
  // Stand: two boards crossing below the spine, each ending in a pair of feet.
  for (const side of [-1, 1]) {
    const board = new THREE.Shape();
    const w = 0.56, up = 0.98, down = 1.02;
    board.moveTo(-w, up).lineTo(-w, -down).lineTo(-w + 0.24, -down);
    board.quadraticCurveTo(-w + 0.26, -down + 0.42, 0, -down + 0.6);
    board.quadraticCurveTo(w - 0.26, -down + 0.42, w - 0.24, -down);
    board.lineTo(w, -down).lineTo(w, up).lineTo(-w, up);
    const g = extrude(board, 0.075, 0.016, 14);
    g.rotateY(Math.PI / 2);
    g.userData.edges = true;
    parts.push({ geo: at(g, 0, -0.12, 0, 0, 0, side * -1.02), color: side < 0 ? C.wood : C.marigold, fin: F.wood });
  }
  // A ribbon to keep the place
  parts.push({ geo: at(rbox(0.07, 0.012, depth + 0.02, 0.005, 0.1), 0.03, 0.262, 0), color: C.tomato, weight: 2 });
  parts.push({ geo: at(rbox(0.07, 0.34, 0.012, 0.005, 0.08), 0.03, 0.095, depth / 2 + 0.012), color: C.tomato, weight: 2 });
  const m = assemble(parts);
  m.ao = occlude(m, 900);
  return { m };
}

function pageWire(side, open, depth) {
  const out = [];
  const P = (t, z) => [side * t * 0.94, t * 0.94 * open + 0.13 * Math.sqrt(Math.min(1, t * 7)) * (1 - 0.35 * t) + 0.02 + 0.12 + 0.004, z];
  for (let k = 0; k <= 12; k++) for (let i = 0; i < 16; i++) {
    const z = (k / 12 - 0.5) * depth;
    out.push(...P(i / 16, z), ...P((i + 1) / 16, z));
  }
  for (let i = 0; i <= 16; i += 2) for (let k = 0; k < 12; k++) out.push(...P(i / 16, (k / 12 - 0.5) * depth), ...P(i / 16, ((k + 1) / 12 - 0.5) * depth));
  return new Float32Array(out);
}

// A flat outline puffed up like a cushion: edge(angle) is its rim, depth how fat the middle is.
function pillow(edge, depth, around = 60, across = 10) {
  const pos = [], idx = [];
  for (let j = 0; j <= across; j++) {
    const a = (j / across - 0.5) * Math.PI;
    const k = Math.max(0, Math.cos(a)) ** 0.6;
    for (let i = 0; i < around; i++) {
      const t = (i / around) * Math.PI * 2;
      const r = edge(t) * k;
      pos.push(Math.cos(t) * r, Math.sin(t) * r, Math.sin(a) * depth);
      if (j === across) continue;
      const o = j * around + i, p = j * around + ((i + 1) % around);
      idx.push(o, p, o + around, p, p + around, o + around);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function heartEdge(t) {
  // Where a ray from the middle leaves the curve (x² + y² - 1)³ = x² y³.
  let lo = 0, hi = 2;
  for (let i = 0; i < 18; i++) {
    const r = (lo + hi) / 2, x = r * Math.cos(t), y = r * Math.sin(t);
    if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 > 0) hi = r;
    else lo = r;
  }
  return lo;
}

function toybox() {
  // A toy keyboard being smashed, with a duckling, a rocket and a heart popping out of the keys.
  const parts = [];
  const add = (geo, color, weight = 1, fin = F.gloss) => parts.push({ geo, color, fin, weight });
  const ball = (r, sx = 1, sy = 1, sz = 1, seg = 20) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz);
  const yellow = paint("#ffd21f"), orange = paint("#f4700f"), pink = paint("#ff5c93"), violet = paint("#8457d9");

  // Keyboard
  add(at(rbox(2.5, 0.24, 1.18, 0.11, 0.34), 0, 0, 0), C.cobalt, 0.8, F.paint);
  const key = (x, z, wide, color, down) => {
    const g = rbox(wide, 0.17, 0.245, 0.06, 0.3);
    // Narrower at the top, as a keycap is.
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = (p.getY(i) + 0.085) / 0.17;
      p.setX(i, p.getX(i) * (1 - (0.045 / wide) * k));
      p.setZ(i, p.getZ(i) * (1 - 0.17 * k));
    }
    add(at(g, x, down ? 0.11 : 0.19, z), color, 1.25);
  };
  const { cream: w, marigold: m, tomato: t, leaf: l, wall: b } = C;
  [w, m, w, t, w, l, w, m].forEach((c, i) => key(-0.9975 + i * 0.285, -0.3, 0.245, c, i === 6));
  [t, w, l, w, m, w, b].forEach((c, i) => key(-1.02 + i * 0.285, -0.005, 0.245, c, i === 1));
  key(0.99, -0.005, 0.27, pink);
  [[-0.9975, 0.245, m], [-0.7125, 0.245, w], [-0.05, 1.01, w], [0.6125, 0.245, t], [0.8975, 0.245, w]].forEach(([x, wide, c]) => key(x, 0.29, wide, c, wide > 0.5));

  // Duckling, facing front and a little to its right
  const duck = (geo, color, weight = 1.3) => add(at(at(geo, 0, 0, 0, 0, -0.42, 0), -0.06, 0.74, 0, -0.22, 0, 0, 1.12), color, weight);
  duck(ball(0.4, 1.02, 0.82, 1.1, 30), yellow);
  duck(at(lathe([[0.17, 0], [0.11, 0.13], [0.04, 0.23], [0.0001, 0.25]], 18), 0, 0.08, -0.3, -0.95), yellow);
  duck(at(ball(0.32, 1, 0.98, 0.98, 30), 0, 0.5, 0.15), yellow);
  duck(at(ball(0.06, 0.75, 1.25, 0.75, 10), 0.01, 0.82, 0.15, 0, 0, -0.5), yellow, 2);
  duck(at(ball(0.045, 0.75, 1.2, 0.75, 8), -0.05, 0.815, 0.14, 0, 0, 0.6), yellow, 2);
  duck(at(ball(0.155, 1.15, 0.42, 1.05), 0, 0.46, 0.48, -0.08), orange, 2.2);
  duck(at(ball(0.12, 1.08, 0.36, 1), 0, 0.39, 0.45, 0.16), orange, 2);
  for (const s of [-1, 1]) {
    duck(at(ball(0.062, 1, 1.15, 0.8, 14), s * 0.13, 0.57, 0.43), C.ink, 4);
    duck(at(ball(0.022, 1, 1, 0.7, 8), s * 0.115, 0.598, 0.481), C.paper, 3);
    duck(at(ball(0.062, 1, 0.66, 0.4, 12), s * 0.22, 0.455, 0.39, 0, s * 0.6, 0), pink, 2);
    duck(at(ball(0.23, 0.36, 0.62, 1, 18), s * 0.39, 0.01, -0.03, -0.3, s * -0.12, 0), m, 1.4);
  }

  // Rocket, leaning out to the right
  const rocket = (geo, color, weight = 1.4) => add(at(geo, 0.9, 0.97, -0.12, -0.2, 0, -0.52, 1.05), color, weight);
  rocket(lathe([[0.0001, -0.33], [0.13, -0.33], [0.18, -0.26], [0.21, -0.07], [0.2, 0.13], [0.16, 0.27]], 26), w);
  rocket(lathe([[0.172, 0.25], [0.166, 0.28], [0.13, 0.39], [0.075, 0.48], [0.0001, 0.53]], 26), t);
  rocket(at(new THREE.TorusGeometry(0.092, 0.027, 8, 24), 0, 0.05, 0.2), m, 2);
  rocket(at(ball(0.085, 1, 1, 0.4, 16), 0, 0.05, 0.2), b, 2);
  const fin = new THREE.Shape();
  fin.moveTo(0.13, 0.02).quadraticCurveTo(0.38, -0.1, 0.36, -0.42).quadraticCurveTo(0.27, -0.3, 0.13, -0.3).lineTo(0.13, 0.02);
  for (const turn of [0, Math.PI, Math.PI / 2]) rocket(at(extrude(fin, 0.07, 0.025, 8), 0, 0, 0, 0, turn, 0), t, 1.6);
  rocket(lathe([[0.0001, -0.4], [0.11, -0.4], [0.09, -0.33], [0.0001, -0.33]], 18), C.ink);
  rocket(lathe([[0.0001, -0.69], [0.045, -0.6], [0.09, -0.48], [0.075, -0.41], [0.0001, -0.39]], 16), orange, 2);
  rocket(at(ball(0.05, 1, 1.7, 1, 10), 0, -0.47, 0.055), yellow, 2);

  // A fat heart on the left, and a star above it all
  add(at(pillow(heartEdge, 0.42, 56, 10), -0.93, 0.84, -0.08, -0.25, 0.25, 0.3, 0.27), pink, 1.5);
  const tip = (a) => {
    const step = Math.PI / 5;
    const u = Math.abs(((((a - Math.PI / 2) % (2 * step)) + 2 * step) % (2 * step)) - step) / step;
    // A straight side from an outer point (u = 1) to an inner one (u = 0).
    const o = 1, n = 0.55, v = (1 - u) * step;
    return (o * n * Math.sin(step)) / (o * Math.sin(v) + n * Math.sin(step - v));
  };
  add(at(pillow(tip, 0.34, 60, 8), 0.4, 1.56, -0.2, -0.2, 0.2, -0.22, 0.2), m, 2);

  // Pop lines off the keys, and confetti
  const dash = (x, y, z, lean, color) => add(at(new THREE.CapsuleGeometry(0.028, 0.15, 3, 8), x, y, z, 0, 0, lean), color, 2);
  dash(-0.66, 0.54, 0.14, 1.1, w);
  dash(-0.6, 0.74, 0.1, 0.7, w);
  dash(0.5, 1.06, 0.14, -1.15, w);
  dash(0.44, 1.24, 0.1, -0.75, w);
  [
    [-1.27, 0.55, 0.15, b], [-1.22, 1.3, -0.2, m], [-0.95, 1.4, 0.1, l], [-1.18, 0.82, 0.2, violet], [-0.6, 1.62, -0.1, b],
    [-0.32, 1.78, 0.2, t], [0.08, 1.76, -0.25, m], [0.66, 1.36, 0.1, violet], [1.3, 0.62, 0.1, l], [1.27, 1.4, -0.1, pink],
    [0.72, 1.74, 0, b], [-0.66, 1.34, 0.25, t], [1.36, 1.02, 0, m], [1.05, 1.72, 0, w], [-1.02, 1.7, -0.15, w],
  ].forEach(([x, y, z, color], i) => {
    const g = i % 3 ? new THREE.BoxGeometry(0.1, 0.065, 0.02) : ball(0.042, 1, 1, 1, 10);
    add(at(g, x, y, z, i * 1.1, i * 0.7, i * 0.9), color, 3);
  });

  const s = assemble(parts);
  s.ao = occlude(s, 600).map((v) => 0.3 + 0.7 * v);
  return { m: s };
}

// The gum around the molar and its neighbours. The molar itself is not part of it: it stands at the origin.
function jaw(small) {
  const R = 3.1;
  const place = (along) => [Math.sin(along / R) * R, Math.cos(along / R) * R - R, along / R];
  const seats = [
    { along: -2.02, s: [0.62, 0.96, 0.8], w: 0.37 },
    { along: -1.0, s: [0.7, 0.97, 0.86], w: 0.42 },
    { along: 1.17, s: [0.97, 0.98, 1], w: 0.57 },
  ];
  const gaps = [-2.45, -1.53, -0.57, 0.6, 1.76];
  const middle = -0.33, half = 2.32;
  const smax = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  };
  const field = (x, y, z) => {
    const rho = Math.hypot(x, z + R) - R;
    const along = Math.atan2(x, z + R) * R;
    let top = -0.1;
    // The gum rises between the teeth and dips around each neck.
    for (const g of gaps) top += 0.17 * Math.exp(-(((along - g) / 0.2) ** 2)) * Math.exp(-((rho / 0.5) ** 2));
    const side = Math.abs(rho) - 0.6 - 0.1 * Math.min(1, Math.max(0, -y));
    const ends = Math.abs(along - middle) - half;
    return smax(smax(smax(side, ends, 0.55), y - top, 0.34), -(y + 1.2), 0.3) * 0.85;
  };
  const cell = small ? 0.07 : 0.05;
  const gum = marchingCubes(sampleField(field, [-2.9, -1.3, -1.9], [2.6, 0.32, 0.95], cell), field);
  const parts = [{ mesh: gum, wire: new Float32Array(0), color: C.gum, fin: [0.34, 0] }];
  const cast = marchingCubes(sampleField(molar, MOLAR_MIN, MOLAR_MAX, small ? 0.05 : 0.034), molar);
  for (const { along, s: k } of seats) {
    const [x, z, turn] = place(along);
    const g = make(cast.position.slice(), cast.normal.slice(), cast.index.slice());
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(...k)));
    g.normalizeNormals();
    parts.push({ geo: g, wire: new Float32Array(0), color: C.cream, fin: [0.3, 0] });
  }
  const m = assemble(parts);
  // Kept light: this is a painted toy, not a clinical scan.
  m.ao = occlude(m, 2000).map((v) => 0.5 + 0.5 * v);
  return { m, meshOnly: true };
}

// A toy browser window for the molar to stand in front of.
function viewer() {
  const parts = [];
  parts.push({ geo: at(rbox(2.7, 2.5, 0.16, 0.07, 0.3), 0, 0, 0), color: C.cream });
  parts.push({ geo: at(rbox(2.5, 2.06, 0.06, 0.028, 0.3), 0, -0.12, 0.07), color: paint("#18278a"), fin: [0.5, 0] });
  [C.tomato, C.marigold, C.leaf].forEach((color, i) => parts.push({ geo: at(puck(0.05, 0.05, 0.02, 24), -1.16 + i * 0.16, 1.08, 0.09, Math.PI / 2), color, fin: F.gloss }));
  parts.push({ geo: at(rbox(0.9, 0.1, 0.05, 0.024, 0.2), 0.1, 1.08, 0.08), color: C.wood, fin: F.paint });
  // Tool buttons down the side
  [C.marigold, C.tomato, C.wall, C.wall].forEach((color, i) => parts.push({ geo: at(rbox(0.2, 0.2, 0.08, 0.035, 0.1), 1.05, 0.7 - i * 0.28, 0.12), color }));
  // Floor grid lines on the screen
  for (let i = 0; i < 4; i++) parts.push({ geo: at(rbox(2.0 - i * 0.02, 0.014, 0.02, 0.006, 0.4), -0.16, -1.02 + i * 0.13 * (1 - i * 0.12), 0.1), color: C.wall });
  const m = assemble(parts);
  m.ao = occlude(m, 500);
  return { m, meshOnly: true };
}

// The figures of the game itself (units.js is a copy of its models), turned to face +x and scaled to this field.
const FIGURE = { sword: "swordsman", spear: "spearman", archer: "archer", rider: "cavalry" };
const FIGURE_SCALE = 0.57;

function soldiers(side) {
  const made = buildUnitGeometries({ detail: 0.8, palette: ARMY_PALETTES[side < 0 ? "A" : "B"] });
  return (kind) => {
    const g = at(made[FIGURE[kind]], 0, 0, 0, 0, Math.PI / 2, 0, FIGURE_SCALE);
    const m = assemble([{ geo: g, colors: g.attributes.color.array, wire: new Float32Array(0) }]);
    const finish4 = g.attributes.aMat.array;
    for (let i = 0; i < m.mat.length / 2; i++) m.mat.set([finish4[i * 4], finish4[i * 4 + 1]], i * 2);
    m.ao = occlude(m, 420).map((v) => 0.35 + 0.65 * v);
    return m;
  };
}

// Where everyone stands at the start: three ranks on foot with riders on the wings.
function ranks() {
  const out = { sword: [], spear: [], archer: [], rider: [] };
  const wide = 6;
  [["sword", 1.15], ["spear", 2.0], ["archer", 2.85]].forEach(([kind, x], k) => {
    for (let i = 0; i < wide; i++) out[kind].push([x + (rand() - 0.5) * 0.12, (i - (wide - 1) / 2 + (k % 2 ? 0.25 : 0)) * 0.74 + (rand() - 0.5) * 0.05]);
  });
  for (const z of [-2.6, 2.6]) for (const x of [1.9, 3.1]) out.rider.push([x, z + (rand() - 0.5) * 0.1]);
  return out;
}

function army(n) {
  const parts = [];
  parts.push({ geo: at(rbox(9.3, 0.3, 7, 0.14, 0.5), 0, -0.15, 0), color: paint("#2a9d5f"), weight: 0.5, tone: 0.6 });
  parts.push({ geo: at(rbox(9.7, 0.28, 7.4, 0.13, 0.6), 0, -0.36, 0), color: C.wood, fin: F.wood, weight: 0.5, tone: 0.8 });
  // Mown stripes, a stream of stepping stones, trees and tents to make a place of it
  for (let i = 0; i < 4; i++) parts.push({ geo: at(rbox(1.0, 0.02, 6.7, 0.009, 1.2), -3.4 + i * 2.27, 0.004, 0), color: paint("#36ad6b"), weight: 0.3, tone: 0.6 });
  const tree = (x, z, s) => {
    parts.push({ geo: at(puck(0.09, 0.4, 0.02, 14), x, 0.2 * s, z, 0, 0, 0, s), color: C.woodDark, fin: F.wood });
    parts.push({ geo: at(lathe([[0.0001, 0], [0.42, 0.02], [0.44, 0.08], [0.24, 0.5], [0.0001, 0.86]], 22), x, 0.3 * s, z, 0, 0, 0, s), color: C.leaf });
    parts.push({ geo: at(lathe([[0.0001, 0], [0.32, 0.02], [0.34, 0.07], [0.18, 0.4], [0.0001, 0.7]], 22), x, 0.75 * s, z, 0, 0, 0, s), color: C.leaf });
  };
  tree(-4.18, -3.02, 1.1);
  tree(4.18, -3.02, 1.15);
  tree(-0.35, -3.2, 0.62);
  tree(0.3, -3.16, 0.78);
  for (const side of [-1, 1]) {
    const c = side < 0 ? C.cobalt : C.tomato;
    parts.push({ geo: at(puck(0.045, 2.3, 0.02, 12), side * 3.95, 1.12, -0.9), color: C.cream });
    parts.push({ geo: at(rbox(0.86, 0.56, 0.04, 0.018, 0.12), side * 3.5, 1.92, -0.9), color: c, weight: 1.6 });
    parts.push({ geo: at(rbox(0.12, 0.12, 0.12, 0.0599, 0.06), side * 3.95, 2.32, -0.9), color: C.gold, fin: F.metal });
  }
  const m = assemble(parts);
  m.ao = occlude(m, 900);

  const stand = ranks();
  const kinds = Object.keys(stand);
  const units = [];
  const each = Math.floor((n * 0.78) / (2 * kinds.reduce((s, k) => s + stand[k].length, 0)));
  const list = [];
  const top = [];
  for (const side of [-1, 1]) {
    const figure = soldiers(side);
    for (const kind of kinds) {
      const body = figure(kind);
      const places = stand[kind].map(([x, z]) => [side * x, z, -side, rand() * 6.28]);
      units.push({ mesh: { position: body.position, normal: body.normal, color: body.color, mat: body.mat, ao: body.ao, index: body.index }, kind, places });
      for (const [x, z, dir] of places) {
        const s = sampleSurface(body, each);
        for (let i = 0; i < s.pos.length; i += 4) {
          s.pos[i] = s.pos[i] * dir + x;
          s.pos[i + 2] = s.pos[i + 2] * dir + z;
          s.pos[i + 3] = dir;
          s.nor[i] *= dir;
          s.nor[i + 2] *= dir;
          s.nor[i + 3] = 1.25;
        }
        list.push(s);
        top.push([x, 1.7, z]);
      }
    }
  }
  const used = list.reduce((s, l) => s + l.pos.length / 4, 0);
  return { m, units, top, samples: joinSamples([sampleSurface(m, n - used), ...list]) };
}

/* ---------- public ---------- */

function finish(id, built, n) {
  if (built.meshOnly) {
    const { position, normal, color, mat, ao, index } = built.m;
    return { id, mesh: { position, normal, color, mat, ao, index } };
  }
  const s = built.samples || sampleSurface(built.m, n);
  // Order points along a diagonal, then deal them out with one shared shuffle. The same point keeps
  // roughly the same side of every shape, so a change of shape reads as a flow and not as static.
  const key = new Float32Array(n);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    key[i] = s.pos[i * 4] * 0.8 + s.pos[i * 4 + 1] * 0.6;
    lo = Math.min(lo, key[i]);
    hi = Math.max(hi, key[i]);
  }
  for (let i = 0; i < n; i++) key[i] += (rand() - 0.5) * (hi - lo) * 0.35;
  const order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => key[a] - key[b]);
  const deal = shuffle(n);
  const pos = new Float32Array(n * 4), nor = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = order[i] * 4, b = deal[i] * 4;
    for (let k = 0; k < 4; k++) {
      pos[b + k] = s.pos[a + k];
      nor[b + k] = s.nor[a + k];
    }
  }
  const out = { id, pos, nor };
  if (built.m) {
    const { position, normal, color, mat, ao, index, wire, uv } = built.m;
    Object.assign(out, { mesh: { position, normal, color, mat, ao, index, uv }, wire });
  }
  if (built.grid) out.volume = volume(built.grid);
  if (built.units) Object.assign(out, { units: built.units, top: built.top });
  return out;
}

let dealt = null;
function shuffle(n) {
  if (dealt && dealt.length === n) return dealt;
  dealt = Uint32Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = dealt[i];
    dealt[i] = dealt[j];
    dealt[j] = t;
  }
  return dealt;
}

export function builders({ count, small }) {
  return {
    tooth: () => finish("tooth", tooth(small ? 0.026 : 0.018, small ? 0.075 : 0.062), count),
    viewer: () => finish("viewer", viewer()),
    jaw: () => finish("jaw", jaw(small)),
    army: () => finish("army", army(count), count),
    mosque: () => finish("mosque", mosque(), count),
    receipt: () => finish("receipt", receipt(count), count),
    servers: () => finish("servers", servers(small), count),
    network: () => finish("network", network(count), count),
    book: () => finish("book", book(), count),
    toybox: () => finish("toybox", toybox(), count),
  };
}

export function buffersOf(shape) {
  const list = Object.values(shape.mesh || {}).filter(Boolean).map((a) => a.buffer);
  if (shape.pos) list.push(shape.pos.buffer, shape.nor.buffer);
  if (shape.wire) list.push(shape.wire.buffer);
  if (shape.volume) list.push(shape.volume.bytes.buffer);
  for (const u of shape.units || []) list.push(...Object.values(u.mesh).map((a) => a.buffer));
  return [...new Set(list)];
}
