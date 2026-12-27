// Turns an implicit field (negative inside) into triangles, and into a clean quad cage.
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js";
import { fieldNormal } from "./field";

export function sampleField(fn, min, max, cell) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const data = new Float32Array(nx * ny * nz);
  // Look at a coarse lattice first; only blocks the surface can pass through are worked out in full,
  // the rest are filled in between.
  const B = 4;
  const cx = Math.ceil((nx - 1) / B) + 1, cy = Math.ceil((ny - 1) / B) + 1, cz = Math.ceil((nz - 1) / B) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  let i = 0;
  for (let z = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++) coarse[i++] = fn(min[0] + x * B * cell, min[1] + y * B * cell, min[2] + z * B * cell);
  const reach = B * cell * 2.1;
  for (let bz = 0; bz < cz - 1; bz++)
    for (let by = 0; by < cy - 1; by++)
      for (let bx = 0; bx < cx - 1; bx++) {
        const o = bx + by * cx + bz * cx * cy;
        const c = [o, o + 1, o + cx, o + cx + 1, o + cx * cy, o + cx * cy + 1, o + cx * cy + cx, o + cx * cy + cx + 1].map((k) => coarse[k]);
        const lo = Math.min(...c), hi = Math.max(...c);
        const near = lo < reach && hi > -reach;
        const ex = bx === cx - 2 ? B : B - 1, ey = by === cy - 2 ? B : B - 1, ez = bz === cz - 2 ? B : B - 1;
        for (let k = 0; k <= ez; k++) {
          const z = bz * B + k;
          if (z >= nz) break;
          for (let j = 0; j <= ey; j++) {
            const y = by * B + j;
            if (y >= ny) break;
            for (let h = 0; h <= ex; h++) {
              const x = bx * B + h;
              if (x >= nx) break;
              let v;
              if (near) v = fn(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell);
              else {
                const u = h / B, w = j / B, t = k / B;
                const f0 = (c[0] * (1 - u) + c[1] * u) * (1 - w) + (c[2] * (1 - u) + c[3] * u) * w;
                const f1 = (c[4] * (1 - u) + c[5] * u) * (1 - w) + (c[6] * (1 - u) + c[7] * u) * w;
                v = f0 * (1 - t) + f1 * t;
              }
              data[x + y * nx + z * nx * ny] = v;
            }
          }
        }
      }
  return { data, nx, ny, nz, min, cell };
}

// Corner pairs and axis of the 12 cube edges, in the order used by the lookup tables.
const EDGES = [
  [0, 0, 0, 0], [1, 0, 0, 1], [0, 1, 0, 0], [0, 0, 0, 1],
  [0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 0], [0, 0, 1, 1],
  [0, 0, 0, 2], [1, 0, 0, 2], [1, 1, 0, 2], [0, 1, 0, 2],
];

export function marchingCubes(grid, fn) {
  const { data, nx, ny, nz, min, cell } = grid;
  const step = [1, nx, nx * ny];
  const cache = [0, 1, 2].map(() => new Int32Array(data.length).fill(-1));
  const position = [];
  const index = [];
  const verts = new Int32Array(12);

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const q = x + y * nx + z * nx * ny;
        let c = 0;
        if (data[q] > 0) c |= 1;
        if (data[q + 1] > 0) c |= 2;
        if (data[q + nx] > 0) c |= 8;
        if (data[q + 1 + nx] > 0) c |= 4;
        if (data[q + step[2]] > 0) c |= 16;
        if (data[q + 1 + step[2]] > 0) c |= 32;
        if (data[q + nx + step[2]] > 0) c |= 128;
        if (data[q + 1 + nx + step[2]] > 0) c |= 64;
        const bits = edgeTable[c];
        if (bits === 0) continue;
        for (let e = 0; e < 12; e++) {
          if (!(bits & (1 << e))) continue;
          const [ex, ey, ez, axis] = EDGES[e];
          const a = q + ex + ey * nx + ez * step[2];
          let id = cache[axis][a];
          if (id < 0) {
            const va = data[a];
            const vb = data[a + step[axis]];
            const t = va / (va - vb || 1e-9);
            const p = [min[0] + (x + ex) * cell, min[1] + (y + ey) * cell, min[2] + (z + ez) * cell];
            p[axis] += t * cell;
            id = position.length / 3;
            position.push(p[0], p[1], p[2]);
            cache[axis][a] = id;
          }
          verts[e] = id;
        }
        for (let k = c * 16; triTable[k] !== -1; k += 3) {
          index.push(verts[triTable[k]], verts[triTable[k + 1]], verts[triTable[k + 2]]);
        }
      }
    }
  }

  const pos = new Float32Array(position);
  const normal = new Float32Array(pos.length);
  const n = [0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) {
    fieldNormal(fn, pos[i], pos[i + 1], pos[i + 2], n);
    normal[i] = n[0];
    normal[i + 1] = n[1];
    normal[i + 2] = n[2];
  }
  orient(pos, normal, index);
  return { position: pos, normal, index: new Uint32Array(index) };
}

function orient(pos, normal, index) {
  let vote = 0;
  for (let i = 0; i < index.length; i += 3 * 17) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    vote +=
      (uy * vz - uz * vy) * normal[a] + (uz * vx - ux * vz) * normal[a + 1] + (ux * vy - uy * vx) * normal[a + 2];
  }
  if (vote >= 0) return;
  for (let i = 0; i < index.length; i += 3) {
    const t = index[i + 1];
    index[i + 1] = index[i + 2];
    index[i + 2] = t;
  }
}

// Surface nets give one vertex per cell and quads between them; relaxing the vertices along the
// surface turns that into the even topology of a finished mesh. Returns line segments.
export function quadCage(grid, fn, { relax = 10, lift = 0.005 } = {}) {
  const { data, nx, ny, nz, min, cell } = grid;
  const sz = nx * ny;
  const id = new Int32Array(data.length).fill(-1);
  const pos = [];
  const pairs = [[0, 1], [0, nx], [0, sz], [1, 1 + nx], [1, 1 + sz], [nx, nx + 1], [nx, nx + sz], [sz, sz + 1], [sz, sz + nx], [1 + nx, 1 + nx + sz], [1 + sz, 1 + nx + sz], [nx + sz, 1 + nx + sz]];
  const xyz = (o) => [o % nx, Math.floor((o % sz) / nx), Math.floor(o / sz)];
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const q = x + y * nx + z * sz;
        let n = 0, sx = 0, sy = 0, sZ = 0;
        for (const [a, b] of pairs) {
          const va = data[q + a], vb = data[q + b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          const A = xyz(a), B = xyz(b);
          sx += A[0] + (B[0] - A[0]) * t;
          sy += A[1] + (B[1] - A[1]) * t;
          sZ += A[2] + (B[2] - A[2]) * t;
          n++;
        }
        if (!n) continue;
        id[q] = pos.length / 3;
        pos.push(min[0] + (x + sx / n) * cell, min[1] + (y + sy / n) * cell, min[2] + (z + sZ / n) * cell);
      }

  // Two cells sharing a face are joined when that face is crossed by the surface.
  const segs = [];
  const link = (a, b) => a >= 0 && b >= 0 && segs.push(a, b);
  const mixed = (...o) => {
    let neg = 0;
    for (const k of o) if (data[k] < 0) neg++;
    return neg > 0 && neg < o.length;
  };
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const q = x + y * nx + z * sz;
        if (id[q] < 0) continue;
        if (mixed(q, q + nx, q + sz, q + nx + sz)) link(id[q], id[q - 1]);
        if (mixed(q, q + 1, q + sz, q + 1 + sz)) link(id[q], id[q - nx]);
        if (mixed(q, q + 1, q + nx, q + 1 + nx)) link(id[q], id[q - sz]);
      }

  const count = pos.length / 3;
  let p = new Float32Array(pos);
  const n = [0, 0, 0];
  const sum = new Float32Array(count * 3);
  const deg = new Uint8Array(count);
  for (let i = 0; i < segs.length; i++) deg[segs[i]]++;
  for (let r = 0; r < relax; r++) {
    sum.fill(0);
    for (let i = 0; i < segs.length; i += 2) {
      const a = segs[i] * 3, b = segs[i + 1] * 3;
      for (let k = 0; k < 3; k++) {
        sum[a + k] += p[b + k];
        sum[b + k] += p[a + k];
      }
    }
    for (let i = 0; i < count; i++) {
      const d = deg[i] || 1;
      const j = i * 3;
      let x = p[j] + (sum[j] / d - p[j]) * 0.6;
      let y = p[j + 1] + (sum[j + 1] / d - p[j + 1]) * 0.6;
      let z = p[j + 2] + (sum[j + 2] / d - p[j + 2]) * 0.6;
      for (let s = 0; s < 2; s++) {
        const g = fieldNormal(fn, x, y, z, n) || 1;
        const f = Math.max(-cell, Math.min(cell, fn(x, y, z) / Math.max(g, 0.4)));
        x -= n[0] * f;
        y -= n[1] * f;
        z -= n[2] * f;
      }
      p[j] = x;
      p[j + 1] = y;
      p[j + 2] = z;
    }
  }
  for (let i = 0; i < count; i++) {
    const j = i * 3;
    fieldNormal(fn, p[j], p[j + 1], p[j + 2], n);
    for (let k = 0; k < 3; k++) p[j + k] += n[k] * lift;
  }
  const out = new Float32Array(segs.length * 3);
  for (let i = 0; i < segs.length; i++) out.set(p.subarray(segs[i] * 3, segs[i] * 3 + 3), i * 3);
  return out;
}
