// Procedural geometry for the machine. Every builder returns geometry whose
// base sits at y = 0 and grows upward, so parts can be stacked by height.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils";

export function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = w / 2;
  const y = d / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function circlePath(x, y, r) {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
}

// Shape space is x right, y away from the viewer. The result is y up.
export function extrude(shape, h, { bevel = 0.018, curve = 14, crease = 0.55 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, h - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: curve,
  });
  g.translate(0, 0, bevel);
  g.rotateX(-Math.PI / 2);
  const out = toCreasedNormals(g, crease);
  if (out !== g) g.dispose();
  return flattenCaps(out);
}

// Smooth bevels must not bend the reflection on large flat faces: give those their own normal back.
function flattenCaps(g) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    const y = p.getY(i);
    if (Math.abs(p.getY(i + 1) - y) > 1e-5 || Math.abs(p.getY(i + 2) - y) > 1e-5) continue;
    const up = n.getY(i) + n.getY(i + 1) + n.getY(i + 2) > 0 ? 1 : -1;
    for (let j = 0; j < 3; j++) n.setXYZ(i + j, 0, up, 0);
  }
  return g;
}

export function lathe(profile, segments = 96, crease = 0.5) {
  // Faces point outward when the profile runs counter-clockwise, so turn it if needed.
  let area = 0;
  profile.forEach(([x, y], i) => {
    const [nx, ny] = profile[(i + 1) % profile.length];
    area += x * ny - nx * y;
  });
  const points = area < 0 ? [...profile].reverse() : profile;
  const g = new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments
  );
  const out = toCreasedNormals(g, crease);
  if (out !== g) g.dispose();
  return out;
}

// One rounded corner of a thin wall that follows the body outline.
export function cornerPost(w, d, r, wall, run) {
  const shape = new THREE.Shape();
  const x = w / 2;
  const y = d / 2;
  const ri = Math.max(0.01, r - wall);
  shape.moveTo(x - r - run, y);
  shape.lineTo(x - r - run, y - wall);
  shape.lineTo(x - r, y - wall);
  shape.absarc(x - r, y - r, ri, Math.PI / 2, 0, true);
  shape.lineTo(x - wall, y - r - run);
  shape.lineTo(x, y - r - run);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  return shape;
}

// Round knob outline with soft grip flutes.
export function flutedShape(r, depth, flutes) {
  const pts = [];
  const n = flutes * 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const R = r - depth * (0.5 + 0.5 * Math.cos(a * flutes));
    pts.push(new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R));
  }
  return new THREE.Shape(pts);
}

const PRESSURE = (20 * Math.PI) / 180;
const inv = (a) => Math.tan(a) - a;

// Involute spur gear, tooth centred on angle 0.
export function gearShape(teeth, module, { bore = 0.06, holes = 0, holeRadius = 0, holeAt = 0 } = {}) {
  const r = (teeth * module) / 2;
  const base = r * Math.cos(PRESSURE);
  const outer = r + module * 0.95;
  const root = r - module * 1.2;
  const halfAtPitch = Math.PI / (2 * teeth) - 0.012 * (module / r);
  const half = (R) => halfAtPitch + inv(PRESSURE) - inv(Math.acos(Math.min(1, base / R)));
  const start = Math.max(base * 1.0005, root);
  const steps = 5;
  const s = new THREE.Shape();
  const at = (R, a) => [R * Math.cos(a), R * Math.sin(a)];
  for (let t = 0; t < teeth; t++) {
    const c = (t / teeth) * Math.PI * 2;
    const hs = half(start);
    if (t === 0) s.moveTo(...at(root, c - hs));
    else s.lineTo(...at(root, c - hs));
    for (let i = 0; i <= steps; i++) {
      const R = start + ((outer - start) * i) / steps;
      s.lineTo(...at(R, c - half(R)));
    }
    for (let i = steps; i >= 0; i--) {
      const R = start + ((outer - start) * i) / steps;
      s.lineTo(...at(R, c + half(R)));
    }
    s.lineTo(...at(root, c + hs));
  }
  s.closePath();
  s.holes.push(circlePath(0, 0, bore));
  for (let i = 0; i < holes; i++) {
    const a = ((i + 0.5) / holes) * Math.PI * 2;
    s.holes.push(circlePath(Math.cos(a) * holeAt, Math.sin(a) * holeAt, holeRadius));
  }
  return s;
}

// Angle of gear 2 that keeps it meshed with gear 1, both seen from above.
export function meshAngle(theta1, z1, z2, phi) {
  const f1 = ((phi - theta1) * z1) / (Math.PI * 2);
  return phi + Math.PI - ((Math.PI * 2) / z2) * (0.5 - f1);
}

// --- Molar: a smooth union of a crown, four cusps and two roots, meshed with surface nets.

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const ellipsoid = (x, y, z, rx, ry, rz) => {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const taper = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r1 + (r2 - r1) * t);
};
const CUSPS = [
  [-0.21, 0.36, 0.17, 0.175],
  [0.2, 0.34, 0.18, 0.165],
  [-0.2, 0.32, -0.17, 0.165],
  [0.21, 0.35, -0.16, 0.17],
];

function molar(x, y, z) {
  let d = ellipsoid(x, y - 0.2, z, 0.43, 0.34, 0.37);
  d = smin(d, ellipsoid(x, y - 0.02, z, 0.34, 0.26, 0.28), 0.12);
  for (const [cx, cy, cz, r] of CUSPS) d = smin(d, Math.hypot(x - cx, y - cy, z - cz) - r, 0.09);
  // Fissures between the cusps
  d = smax(d, -ellipsoid(x, y - 0.6, z, 0.24, 0.15, 0.07), 0.12);
  d = smax(d, -ellipsoid(x, y - 0.6, z, 0.07, 0.13, 0.24), 0.12);
  // Roots, slightly curved
  for (const side of [-1, 1]) {
    d = smin(d, taper(x, y, z, side * 0.17, -0.02, 0, side * 0.25, -0.36, 0.01, 0.19, 0.13), 0.1);
    d = smin(d, taper(x, y, z, side * 0.25, -0.36, 0.01, side * 0.2, -0.68, 0.03, 0.13, 0.055), 0.06);
  }
  return d;
}

// Distance from the axis to the surface at a given angle and height.
export function molarRadius(angle, y) {
  let near = 0;
  let far = 0.6;
  for (let i = 0; i < 24; i++) {
    const r = (near + far) / 2;
    if (molar(Math.cos(angle) * r, y, Math.sin(angle) * r) < 0) near = r;
    else far = r;
  }
  return near;
}

export function molarGeometry(n = 50) {
  const min = [-0.56, -0.82, -0.5];
  const size = [1.12, 1.5, 1.0];
  const h = size[1] / n;
  const nx = Math.ceil(size[0] / h) + 1;
  const ny = n + 1;
  const nz = Math.ceil(size[2] / h) + 1;
  const field = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) field[id(i, j, k)] = molar(min[0] + i * h, min[1] + j * h, min[2] + k * h);

  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const index = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        const edge = (a, b, c, d, e, f) => {
          const v0 = field[id(i + a, j + b, k + c)];
          const v1 = field[id(i + d, j + e, k + f)];
          if (v0 < 0 === v1 < 0) return;
          const t = v0 / (v0 - v1);
          sx += a + (d - a) * t;
          sy += b + (e - b) * t;
          sz += c + (f - c) * t;
          count++;
        };
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            edge(0, a, b, 1, a, b);
            edge(a, 0, b, a, 1, b);
            edge(a, b, 0, a, b, 1);
          }
        if (!count) continue;
        cell[id(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + sx / count) * h, min[1] + (j + sy / count) * h, min[2] + (k + sz / count) * h);
      }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v = field[id(i, j, k)] < 0;
        if (v !== field[id(i + 1, j, k)] < 0)
          quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !v);
        if (v !== field[id(i, j + 1, k)] < 0)
          quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !v);
        if (v !== field[id(i, j, k + 1)] < 0)
          quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !v);
      }

  const normal = new Float32Array(pos.length);
  const e = 0.012;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    const y = pos[i + 1];
    const z = pos[i + 2];
    const gx = molar(x + e, y, z) - molar(x - e, y, z);
    const gy = molar(x, y + e, z) - molar(x, y - e, z);
    const gz = molar(x, y, z + e) - molar(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    normal[i] = gx / l;
    normal[i + 1] = gy / l;
    normal[i + 2] = gz / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
