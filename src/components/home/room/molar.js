// A lower first molar as an implicit field: five cusps, fissures, a cervical line and two roots.
// Units: the crown is about 1.1 wide, the whole tooth about 1.95 tall. y is up, z+ is the cheek side.

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x, w) => Math.exp(-(x * x) / (w * w));

// Smooth curve through (y, value) keys.
function curve(keys) {
  return (y) => {
    if (y <= keys[0][0]) return keys[0][1];
    const last = keys.length - 1;
    if (y >= keys[last][0]) return keys[last][1];
    let i = 0;
    while (y > keys[i + 1][0]) i++;
    const p1 = keys[i], p2 = keys[i + 1];
    const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(last, i + 2)];
    const h = p2[0] - p1[0];
    const t = (y - p1[0]) / h;
    const m1 = i === 0 ? (p2[1] - p1[1]) / h : (p2[1] - p0[1]) / (p2[0] - p0[0]);
    const m2 = i + 2 > last ? (p2[1] - p1[1]) / h : (p3[1] - p1[1]) / (p3[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * p2[1] + (t3 - t2) * h * m2;
  };
}

const halfX = curve([[-0.42, 0.34], [-0.2, 0.4], [0, 0.445], [0.2, 0.53], [0.4, 0.575], [0.62, 0.55], [0.9, 0.46]]);
const halfZ = curve([[-0.42, 0.29], [-0.2, 0.345], [0, 0.39], [0.2, 0.485], [0.38, 0.515], [0.62, 0.46], [0.9, 0.36]]);

// x, z, tip height, slope, ridge pull towards the centre
const CUSPS = [
  [-0.27, 0.25, 0.765, 0.74],
  [0.09, 0.265, 0.745, 0.76],
  [0.37, 0.12, 0.69, 0.8],
  [-0.25, -0.25, 0.83, 0.82],
  [0.21, -0.25, 0.8, 0.82],
];

function occlusal(x, z) {
  let h = -9;
  for (let i = 0; i < 5; i++) {
    const c = CUSPS[i];
    const dx = x - c[0], dz = z - c[1];
    const len = Math.hypot(c[0], c[1]);
    const ux = -c[0] / len, uz = -c[1] / len;
    const along = dx * ux + dz * uz;
    const across = -dx * uz + dz * ux;
    // A gentle ridge runs from each tip to the middle, so the cusp is long that way and steep across.
    // The switch between the two sides has to be smooth or the surface tears.
    const inner = step(-0.16, 0.16, along);
    const a = along * (1 - 0.2 * inner);
    const b = across * (0.95 + 0.17 * inner);
    const d = Math.sqrt(a * a + b * b + 0.0075) - 0.0866;
    h = smax(h, c[2] - c[3] * d, 0.035);
  }
  // Marginal ridges close the table at both ends.
  const m = Math.abs(x + 0.005) - 0.45;
  const zz = Math.sqrt(z * z + 0.01);
  h = smax(h, 0.64 - 0.55 * zz - 1.9 * (Math.sqrt(m * m + 0.004) - 0.0632), 0.09);
  // Fissures.
  const zig = 0.03 * Math.sin(x * 11 + 0.6);
  h -= 0.05 * bump(z - zig, 0.04) * step(0.42, 0.22, Math.abs(x));
  h -= 0.032 * bump(x + 0.09 + z * 0.12, 0.042) * step(-0.02, 0.12, z);
  h -= 0.028 * bump(x - 0.255 + (z - 0.2) * 0.25, 0.04) * step(0.0, 0.14, z);
  h -= 0.032 * bump(x + 0.02, 0.042) * step(0.02, -0.12, z);
  return h;
}

function root(x, y, z, side) {
  const t = Math.max(0, (0.02 - y) / 1.17);
  const wide = side < 0 ? 1.06 : 1;
  const cx = side * (0.205 + 0.2 * t - 0.09 * t * t) + 0.13 * t * t;
  const cz = 0.02 * t;
  const taper = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(t, 1), 5)));
  const rx = (0.232 - 0.15 * Math.pow(t, 0.75)) * taper * wide;
  // Shallow groove down the flat face of each root.
  const rz = (0.345 - 0.235 * Math.pow(t, 1.15)) * taper;
  const dx = x - cx, dz = z - cz;
  const len = Math.hypot(dx, dz);
  if (t >= 1 || rx < 1e-3) return Math.hypot(len, y + 1.15);
  const e = 2.3;
  const r = Math.pow(Math.pow(Math.abs(dx) / rx, e) + Math.pow(Math.abs(dz) / rz, e), 1 / e);
  let d = r < 1e-4 ? -rx : len * (1 - 1 / r);
  d += 0.018 * bump(dz, 0.09) * step(0.05, 0.3, t) * step(1, 0.6, t);
  return d;
}

export function molar(x, y, z) {
  let d = 9;
  if (y > -0.55) {
    const a = halfX(y), b = halfZ(y);
    const e = 2.75;
    const r = Math.pow(Math.pow(Math.abs(x) / a, e) + Math.pow(Math.abs(z) / b, e), 1 / e);
    const len = Math.hypot(x, z);
    let side = r < 1e-4 ? -Math.min(a, b) : len * (1 - 1 / r);
    const rise = step(0.08, 0.62, y);
    const cheek = step(0.05, 0.3, z), tongue = step(-0.05, -0.3, z);
    side += 0.042 * rise * cheek * bump(x + 0.12, 0.085);
    side += 0.028 * rise * cheek * bump(x - 0.3, 0.07);
    side += 0.038 * rise * tongue * bump(x + 0.02, 0.085);
    // Enamel ends in a small step at the wavy cervical line.
    const line = 0.0 + 0.05 * (Math.abs(x) - Math.abs(z)) * 2;
    side += 0.02 * step(line + 0.035, line - 0.02, y);
    // The lower end of the trunk closes between the roots.
    const floor = -(y + 0.3) * 0.8 + 0.12 * bump(x, 0.3);
    side = smax(side, floor, 0.16);
    d = y > 0.3 ? smax(side, (y - occlusal(x, z)) * 0.78, 0.085) : side;
  }
  if (y < 0.12) {
    const roots = smin(root(x, y, z, -1), root(x, y, z, 1), 0.05);
    d = smin(d, y > 0 ? roots + y * 0.8 : roots, 0.1);
  }
  return d;
}

export const MOLAR_MIN = [-0.68, -1.22, -0.62];
export const MOLAR_MAX = [0.68, 0.9, 0.62];

// Enamel is a cool bone white, the root a little warmer and duller.
export function molarColor(x, y, z, out) {
  const line = 0.1 * (Math.abs(x) - Math.abs(z));
  const t = step(line - 0.05, line + 0.04, y);
  const tip = step(0.1, 0.8, y);
  out[0] = 0.76 + 0.14 * t + 0.02 * tip;
  out[1] = 0.65 + 0.19 * t + 0.03 * tip;
  out[2] = 0.51 + 0.24 * t + 0.05 * tip;
}
