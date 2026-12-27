// The margin line. Everything here works on the molar's exact field rather than on its triangles, so a
// point is always truly on the tooth and the curve between two points hugs it. Points are [x, y, z].
import { fieldNormal } from "./field";
import { molar } from "./molar";

export const MIN_POINTS = 4;
export const MAX_POINTS = 24;
const PER = 14; // curve samples between two points
const n = [0, 0, 0];

// Slide a nearby position onto the surface.
export function settle(p, steps = 5) {
  for (let i = 0; i < steps; i++) {
    const g = Math.max(0.45, fieldNormal(molar, p[0], p[1], p[2], n));
    const f = Math.max(-0.12, Math.min(0.12, molar(p[0], p[1], p[2]) / g));
    p[0] -= n[0] * f;
    p[1] -= n[1] * f;
    p[2] -= n[2] * f;
    if (Math.abs(f) < 1e-5) break;
  }
  return p;
}

// Where a ray meets the tooth. When it misses, the closest place it passed is used instead, so a point
// dragged off the edge keeps sliding along the outline. `strict` returns null on a miss.
export function castRay(o, d, strict = false) {
  const cy = -0.16, r = 1.32;
  const ox = o[0], oy = o[1] - cy, oz = o[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
  const at = (t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  if (disc < 0) return strict ? null : settle(at(-b), 12);
  const h = Math.sqrt(disc);
  let t = -b - h, best = Infinity, bestT = t;
  const end = -b + h;
  while (t < end) {
    const p = at(t);
    const f = molar(p[0], p[1], p[2]);
    if (f < 0.0015) return settle(p, 4);
    if (f < best) {
      best = f;
      bestT = t;
    }
    t += Math.min(0.055, Math.max(0.003, f * 0.6));
  }
  return strict ? null : settle(at(bestT), 12);
}

// Can this surface point be seen from the eye, or is tooth in the way?
export function inSight(p, eye) {
  let dx = eye[0] - p[0], dy = eye[1] - p[1], dz = eye[2] - p[2];
  const l = Math.hypot(dx, dy, dz);
  dx /= l;
  dy /= l;
  dz /= l;
  fieldNormal(molar, p[0], p[1], p[2], n);
  if (n[0] * dx + n[1] * dy + n[2] * dz < 0.06) return false;
  for (let t = 0.05; t < 1.3; ) {
    const f = molar(p[0] + dx * t, p[1] + dy * t, p[2] + dz * t);
    if (f < 0) return false;
    t += Math.max(0.03, Math.min(0.12, f * 0.7));
  }
  return true;
}

// The starting line follows the neck, where enamel meets root.
export function startPoints(count = 11) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.25) / count) * Math.PI * 2;
    const ux = Math.sin(a), uz = Math.cos(a);
    let y = 0.03, r = 0.4;
    for (let k = 0; k < 5; k++) {
      let lo = 0.05, hi = 0.95;
      for (let j = 0; j < 22; j++) {
        r = (lo + hi) / 2;
        if (molar(ux * r, y, uz * r) < 0) lo = r;
        else hi = r;
      }
      y = 0.035 + 0.1 * (Math.abs(ux * r) - Math.abs(uz * r));
    }
    out.push(settle([ux * r, y, uz * r]));
  }
  return out;
}

// Closed Catmull-Rom (knots at the fourth root of the distance: round bends, no loops) through the points, with every sample settled on the surface.
export function trace(points, out) {
  const N = points.length;
  let o = 0;
  const p = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const P = [points[(i + N - 1) % N], points[i], points[(i + 1) % N], points[(i + 2) % N]];
    const t = [0];
    for (let k = 0; k < 3; k++) {
      const a = P[k], b = P[k + 1];
      t.push(t[k] + Math.max(1e-2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) ** 0.25));
    }
    for (let s = 0; s < PER; s++) {
      const u = t[1] + ((t[2] - t[1]) * s) / PER;
      for (let k = 0; k < 3; k++) {
        const mix = (a, b, ta, tb) => (a * (tb - u) + b * (u - ta)) / (tb - ta);
        const a1 = mix(P[0][k], P[1][k], t[0], t[1]);
        const a2 = mix(P[1][k], P[2][k], t[1], t[2]);
        const a3 = mix(P[2][k], P[3][k], t[2], t[3]);
        p[k] = mix(mix(a1, a2, t[0], t[2]), mix(a2, a3, t[1], t[3]), t[1], t[2]);
      }
      if (s > 0) settle(p, 4);
      out[o++] = p[0];
      out[o++] = p[1];
      out[o++] = p[2];
    }
  }
  return o / 3;
}

export const SAMPLES = PER;

const SIDES = 8;
// Writes a round cord along the traced samples into preallocated arrays.
export function cord(line, count, radius, position, normal) {
  let o = 0;
  for (let i = 0; i <= count; i++) {
    const c = (i % count) * 3, a = ((i + count - 1) % count) * 3, b = ((i + 1) % count) * 3;
    let tx = line[b] - line[a], ty = line[b + 1] - line[a + 1], tz = line[b + 2] - line[a + 2];
    const l = Math.hypot(tx, ty, tz) || 1;
    tx /= l;
    ty /= l;
    tz /= l;
    fieldNormal(molar, line[c], line[c + 1], line[c + 2], n, 0.02);
    const bx = ty * n[2] - tz * n[1], by = tz * n[0] - tx * n[2], bz = tx * n[1] - ty * n[0];
    for (let s = 0; s < SIDES; s++) {
      const w = (s / SIDES) * Math.PI * 2, x = Math.cos(w), y = Math.sin(w);
      const nx = bx * x + n[0] * y, ny = by * x + n[1] * y, nz = bz * x + n[2] * y;
      normal[o] = nx;
      normal[o + 1] = ny;
      normal[o + 2] = nz;
      position[o++] = line[c] + nx * radius + n[0] * radius * 0.45;
      position[o++] = line[c + 1] + ny * radius + n[1] * radius * 0.45;
      position[o++] = line[c + 2] + nz * radius + n[2] * radius * 0.45;
    }
  }
}

export function cordArrays() {
  const rings = MAX_POINTS * PER + 1;
  const index = new Uint16Array((rings - 1) * SIDES * 6);
  let o = 0;
  for (let i = 0; i < rings - 1; i++)
    for (let s = 0; s < SIDES; s++) {
      const a = i * SIDES + s, b = i * SIDES + ((s + 1) % SIDES);
      index.set([a, a + SIDES, b, b, a + SIDES, b + SIDES], o);
      o += 6;
    }
  return { position: new Float32Array(rings * SIDES * 3), normal: new Float32Array(rings * SIDES * 3), index, perSample: SIDES * 6 };
}
