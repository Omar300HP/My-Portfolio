// Slope of an implicit field. Kept apart from the mesher so the page can use it without loading three.js.
export function fieldNormal(fn, x, y, z, out, e = 0.006) {
  const gx = fn(x + e, y, z) - fn(x - e, y, z);
  const gy = fn(x, y + e, z) - fn(x, y - e, z);
  const gz = fn(x, y, z + e) - fn(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
  return l / (2 * e);
}
