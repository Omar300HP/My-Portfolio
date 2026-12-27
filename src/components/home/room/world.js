// Everything in the room that does not move, plus the moving parts as separate geometries.
import * as THREE from "three";
import {
  ALWAYS, C, F, Kit, PRINTED, archPath, gearShape, lite, molarCage, molarGeometry, roundedRect, seeded, setLite, slimNormals, TOOTH_FOOT,
} from "./kit";
import { ARMY, buildArmy } from "./army";
import { molar as molarField } from "./molar";
import { LAND, PLACES } from "./worldMap";

const HALF = Math.PI / 2;
export const WINDOW = { z: 0.3, bottom: 1.95, spring: 3.55, radius: 1.3 };
export const BENCH = [3.48, 0, 2.55];
export const LAB = [-1.65, 0, 0.35];
export const TOOTH = { y: 0.6, scale: 2.6, wide: 2.6, foot: TOOTH_FOOT };
export const LECTERN = { p: [-4.15, 0, 1.75], ry: 0.85, y: 1.5, tilt: -0.5, w: 1.2, h: 0.9 };
export const MACHINE = { p: [2.98, 1.2, -3.85], ry: 0.12, scale: 0.62 };
export const PRINTER = [-3.25, 1.5, -3.95];
export const PHONE = { p: [-4.45, 0, 3.55], ry: 0.98, tilt: -0.14, w: 1.44, h: 2.88, y: 2.1 };
export const MAP = { p: [0.1, 4.12, -4.86], w: 4.3, h: 2.5 };
export const BOARD = { p: [0.15, 1.62, -3.35], tilt: 0.42, w: 2.7, d: 1.75 };
export const POSTBOX = { p: [-2.25, 0, 4.4], ry: 0.7, scale: 0.74 };

function plant(k, p, seed, leaves, height, spread, tone = C.leaf) {
  const rand = seeded(seed);
  k.at(p, [0, 0, 0], () => {
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + rand() * 0.5;
      const t = i / leaves;
      const h = height * (0.35 + 0.65 * t);
      const r = spread * (1 - t * 0.72);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      k.tube([[0, 0, 0], [x * 0.25, h * 0.65, z * 0.25], [x * 0.8, h, z * 0.8]], 0.022, { c: C.leafDark, f: F.paint }, 8);
      const size = 0.62 + rand() * 0.3;
      k.add(leafAt(k), {
        p: [x * 0.8, h, z * 0.8],
        r: [0.75 - t * 0.55, HALF - a, 0],
        s: size * (0.7 + spread * 0.45),
        c: i % 3 === 0 ? C.leafDark : tone,
        f: F.paint,
      });
    }
  });
}
let leafSource = null;
function leafAt() {
  if (!leafSource) {
    const probe = new Kit();
    probe.leaf({ c: "#ffffff" });
    leafSource = probe.build();
  }
  return leafSource;
}

function pot(k, p, r, h, c) {
  k.cyl(r, r * 0.74, h, { p, c, f: F.clay, b: 0.05 });
  k.cyl(r * 1.1, r * 1.1, h * 0.2, { p: [p[0], p[1] + h * 0.82, p[2]], c, f: F.clay, b: 0.04 });
  k.cyl(r * 0.92, r * 0.92, 0.04, { p: [p[0], p[1] + h * 1.0, p[2]], c: "#4a2c1a", f: F.paper, b: 0.01 });
}

function mug(k, p, c, ry = 0) {
  k.at(p, [0, ry, 0], () => {
    k.lathe([[0, 0], [0.1, 0], [0.12, 0.02], [0.125, 0.24], [0.115, 0.255], [0.1, 0.24], [0.098, 0.05], [0, 0.04]], { c, f: F.gloss }, 24);
    k.cyl(0.1, 0.1, 0.02, { p: [0, 0.19, 0], c: "#3a1d10", f: F.gloss, b: 0.004 });
    k.torus(0.07, 0.022, { p: [0.13, 0.13, 0], c, f: F.gloss });
  });
}

function stool(k, p, seat, ry = 0) {
  k.at(p, [0, ry, 0], () => {
    for (let i = 0; i < 4; i++) {
      const a = i * HALF + 0.78;
      k.tube([[Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(a) * 0.26, 0.98, Math.sin(a) * 0.26]], 0.045, { c: C.wood, f: F.wood }, 4);
    }
    k.torus(0.35, 0.026, { p: [0, 0.4, 0], r: [HALF, 0, 0], c: C.woodDark, f: F.wood });
    k.cyl(0.42, 0.42, 0.15, { p: [0, 0.94, 0], c: seat, b: 0.07 });
  });
}

function lamp(k, p, ry, c, lean = 0) {
  // Anglepoise: base, two arms, shade tipped forward along +x
  k.at(p, [0, ry, 0], () => {
    k.cyl(0.24, 0.27, 0.09, { c, f: F.paint, b: 0.035 });
    k.tube([[0, 0.08, 0], [-0.3 - lean, 0.78, 0]], 0.028, { c: C.steel, f: F.metal }, 3);
    k.ball(0.06, { p: [-0.3 - lean, 0.78, 0], c, f: F.paint });
    k.tube([[-0.3 - lean, 0.78, 0], [0.3, 1.38, 0]], 0.028, { c: C.steel, f: F.metal }, 3);
    k.at([0.36, 1.36, 0], [0, 0, 0.62], () => {
      k.lathe([[0.02, 0.18], [0.09, 0.17], [0.1, 0.06], [0.17, 0], [0.27, -0.2], [0.28, -0.24], [0.25, -0.23], [0.15, -0.03], [0, 0.02]].reverse(), { c, f: F.paint }, 26);
      k.ball(0.105, { p: [0, -0.1, 0], c: "#ffd58a", glow: 4.5 });
    });
  });
}

function crate(k, w, h, d, o) {
  const t = 0.07;
  const { p, c = C.cream, f = F.clay } = o;
  k.at(p, [0, o.ry || 0, 0], () => {
    k.box(w, t, d, { c, f });
    k.box(w, h, t, { p: [0, 0, d / 2 - t / 2], c, f });
    k.box(w, h, t, { p: [0, 0, -d / 2 + t / 2], c, f });
    k.box(t, h, d, { p: [w / 2 - t / 2, 0, 0], c, f });
    k.box(t, h, d, { p: [-w / 2 + t / 2, 0, 0], c, f });
  });
}

export function receiptSheet(k, p, ry = 0, w = 0.56, len = 0.88, seed = 1) {
  const rand = seeded(seed * 91 + 7);
  k.at(p, [0, ry, 0], () => {
    k.box(w, 0.018, len, { c: C.paper, f: F.paper, b: 0.006 });
    k.box(w * 0.5, 0.01, 0.07, { p: [0, 0.014, -len * 0.38], c: C.ink, f: F.paper, b: 0.003 });
    for (let i = 0; i < 6; i++) {
      const z = -len * 0.24 + i * len * 0.095;
      const a = w * (0.28 + rand() * 0.2);
      k.box(a, 0.01, 0.026, { p: [-w * 0.4 + a / 2, 0.014, z], c: "#8b8fb0", f: F.paper, b: 0.003 });
      k.box(w * 0.14, 0.01, 0.026, { p: [w * 0.33, 0.014, z], c: "#8b8fb0", f: F.paper, b: 0.003 });
    }
    k.box(w * 0.32, 0.01, 0.05, { p: [w * 0.24, 0.014, len * 0.38], c: C.tomato, f: F.paper, b: 0.003 });
  });
}

const MW = 3.3;
const MD = 2.3;
export const LAYERS = [0.16, 0.42, 0.3, 0.46, 0.56]; // top to bottom, as in the machine chapter

/** The machine, simplified: five layers with one outline, one geometry each. */
function buildMachine() {
  const flat = { r: [-HALF, 0, 0] };
  const outline = (inset = 0) => roundedRect(MW - inset * 2, MD - inset * 2, 0.34 - inset);
  const plate = (k, h, y, c, f = F.paint, inset = 0) => k.extrude(outline(inset), h, { p: [0, y, 0], ...flat, c, f, b: 0.03, curve: 6 });
  const ring = (k, h, y, wall, c, f = F.paint) => {
    const s = outline();
    s.holes.push(outline(wall));
    k.extrude(s, h, { p: [0, y, 0], ...flat, c, f, b: 0.022, curve: 6 });
  };
  const posts = (k, h, y, c) =>
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => k.cyl(0.17, 0.17, h, { p: [x * (MW / 2 - 0.22), y, z * (MD / 2 - 0.22)], c, f: F.paint, b: 0.01, seg: 18 })));

  const top = new Kit();
  ring(top, 0.17, 0, 0.09, C.steel, [0.3, 0.75]);
  plate(top, 0.12, 0.02, C.ink, F.gloss, 0.08);
  // Live panel
  top.box(1.42, 0.03, 1.72, { p: [-0.78, 0.13, 0], c: C.cream, f: F.gloss, glow: ALWAYS + 0.2, b: 0.012 });
  [[C.tomato, 0.9], [C.cobalt, 0.6], [C.marigold, 1.1], [C.leaf, 0.75]].forEach(([c, w], i) => {
    top.box(0.2, 0.03, 0.2, { p: [-1.27, 0.15, -0.56 + i * 0.37], c, f: F.paint, b: 0.012 });
    top.box(w * 0.85, 0.03, 0.12, { p: [-1.07 + w * 0.425, 0.15, -0.56 + i * 0.37], c: C.ink, f: F.paint, b: 0.012 });
  });
  top.torus(0.64, 0.07, { p: [0.75, 0.16, -0.14], r: [HALF, 0, 0], c: C.steel, f: [0.25, 0.8] });
  top.cyl(0.58, 0.58, 0.04, { p: [0.75, 0.13, -0.14], c: C.cobalt, f: F.paint, b: 0.012, seg: 36 });
  top.cyl(0.23, 0.25, 0.24, { p: [1.2, 0.13, 0.76], c: C.tomato, f: F.paint, b: 0.05 });
  top.box(0.04, 0.02, 0.15, { p: [1.2, 0.365, 0.68], c: C.paper, f: F.paint, b: 0.008 });
  [0.2, 0.58].forEach((x) => top.box(0.27, 0.07, 0.2, { p: [x, 0.13, 0.82], c: C.cream, f: F.paint, b: 0.03 }));

  const optic = new Kit();
  plate(optic, 0.42, 0, C.cream);
  optic.torus(0.72, 0.06, { p: [0.75, 0.42, -0.14], r: [HALF, 0, 0], c: C.tomato, f: F.paint });
  optic.cyl(0.66, 0.66, 0.05, { p: [0.75, 0.4, -0.14], c: C.ink, f: F.paint, b: 0.012, seg: 36 });
  [[-1.15, -0.45], [-0.45, -0.45], [-1.15, 0.45], [-0.45, 0.45]].forEach(([x, z], i) => {
    optic.cyl(0.29, 0.29, 0.03, { p: [x, 0.41, z], c: C.ink, f: F.paint, b: 0.008, seg: 24 });
    if (i === 0) optic.ball(0.17, { p: [x, 0.58, z], c: C.tomato, f: F.paint });
    if (i === 1) optic.box(0.27, 0.27, 0.27, { p: [x, 0.43, z], c: C.steel, f: F.metal });
    if (i === 2) optic.torus(0.14, 0.065, { p: [x, 0.5, z], r: [HALF, 0, 0], c: C.marigold, f: F.paint });
    if (i === 3) optic.cyl(0.02, 0.18, 0.3, { p: [x, 0.43, z], c: C.leaf, f: F.paint, b: 0.012, seg: 24 });
  });

  const chip = new Kit();
  ring(chip, 0.3, 0, 0.12, C.steel, [0.32, 0.8]);
  for (let i = 0; i < 24; i++)
    [-1, 1].forEach((s) => chip.box(0.05, 0.22, 0.06, { p: [-1.24 + i * 0.108, 0.04, s * (MD / 2)], c: C.steel, f: F.metal, b: 0.012 }));
  for (let i = 0; i < 15; i++)
    [-1, 1].forEach((s) => chip.box(0.06, 0.22, 0.05, { p: [s * (MW / 2), 0.04, -0.76 + i * 0.108], c: C.steel, f: F.metal, b: 0.012 }));
  plate(chip, 0.1, 0.03, "#176b4a", F.paint, 0.11);
  chip.box(1.05, 0.07, 1.05, { p: [0, 0.12, 0], c: C.ink, f: F.paint });
  chip.box(0.8, 0.09, 0.8, { p: [0, 0.17, 0], c: C.steel, f: F.metal, b: 0.03 });
  for (let i = 0; i < 4; i++) [-1, 1].forEach((s) => chip.box(0.36, 0.08, 0.27, { p: [s * 1.12, 0.12, -0.6 + i * 0.4], c: C.ink, f: F.paint, b: 0.02 }));
  for (let i = 0; i < 9; i++)
    [-1, 1].forEach((s) => chip.box(0.05, 0.05, 0.1, { p: [-0.44 + i * 0.11, 0.12, s * 0.63], c: C.marigold, f: F.metal, b: 0.012 }));

  const drive = new Kit();
  plate(drive, 0.1, 0, C.cream);
  posts(drive, 0.32, 0.08, C.cream);
  ring(drive, 0.08, 0.38, 0.12, C.cream);
  const gear = (x, z, r, n, c, f, a) => {
    drive.extrude(gearShape(r, n, 0.1, r * 0.22), 0.16, { p: [x, 0.14, z], r: [-HALF, 0, a], c, f, b: 0.018 });
    drive.cyl(r * 0.3, r * 0.3, 0.22, { p: [x, 0.12, z], c: C.ink, f: F.paint, b: 0.02 });
  };
  gear(-0.62, 0.05, 0.84, 20, C.steel, F.metal, 0);
  gear(0.58, 0.28, 0.45, 11, C.tomato, F.paint, 0.2);
  gear(1.12, -0.42, 0.42, 10, C.marigold, F.paint, 0.1);

  const data = new Kit();
  plate(data, 0.15, 0, C.ink);
  posts(data, 0.38, 0.12, C.ink);
  ring(data, 0.08, 0.48, 0.12, C.ink);
  [0, 1, 2].forEach((i) => data.cyl(0.95, 0.95, 0.045, { p: [-0.42, 0.18 + i * 0.105, 0], c: "#e8ebf2", f: [0.16, 0.95], b: 0.014, seg: 48 }));
  data.cyl(0.24, 0.24, 0.34, { p: [-0.42, 0.15, 0], c: C.steel, f: F.metal, b: 0.03 });
  data.box(1.15, 0.04, 0.12, { p: [0.62, 0.43, 0.42], r: [0, 0.5, 0], c: C.tomato, f: F.paint, b: 0.015 });
  data.cyl(0.14, 0.14, 0.36, { p: [1.12, 0.14, 0.66], c: C.steel, f: F.metal, b: 0.03 });
  data.box(0.5, 0.26, 0.5, { p: [1.15, 0.15, -0.6], c: C.cobalt, f: F.paint, b: 0.04 });
  [-1, 1].forEach((x) => [-1, 1].forEach((z) => data.cyl(0.15, 0.13, 0.1, { p: [x * 1.3, -0.08, z * 0.8], c: "#0d1130", seg: 16 })));

  // Glass dome over the scan plate
  const dome = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * HALF;
    dome.push(new THREE.Vector2(Math.max(Math.cos(a) ** 0.8 * 0.6, 0.0001), 0.14 + Math.sin(a) * 0.62));
  }
  return { layers: [top, optic, chip, drive, data].map((k) => k.build()), dome: new THREE.LatheGeometry(dome, 40) };
}

/** Plinth, scanner column and lectern around the molar. */
function buildLab() {
  const k = new Kit();
  k.at(LAB, [0, 0, 0], () => {
    k.cyl(2.06, 2.14, 0.24, { p: [0, 0.05, 0], c: C.ink, f: F.paint, b: 0.08, seg: 64 });
    k.cyl(1.8, 1.85, 0.24, { p: [0, 0.24, 0], c: C.cream, f: F.paint, b: 0.07, seg: 64 });
    k.torus(1.64, 0.035, { p: [0, 0.48, 0], r: [HALF, 0, 0], c: C.marigold, f: F.metal });
    // Column behind and to the left
    k.at([-2.14, 0, -0.62], [0, 1.29, 0], () => {
      k.box(0.72, 0.26, 0.72, { p: [0, 0.05, 0], c: C.ink, f: F.paint, b: 0.08 });
      k.box(0.38, 5.05, 0.38, { p: [0, 0.2, 0], c: C.cream, f: F.paint, b: 0.1 });
      k.box(0.13, 4.6, 0.06, { p: [0, 0.45, 0.18], c: C.ink, f: F.paint, b: 0.02 });
      k.box(0.46, 0.2, 0.46, { p: [0, 5.18, 0], c: C.tomato, f: F.paint, b: 0.08 });
      for (let i = 0; i < 18; i++) k.box(0.03, 0.02, i % 4 ? 0.07 : 0.13, { p: [0.18, 0.9 + i * 0.24, 0.05], c: C.ink, b: 0.006 });
    });
  });
  // Screen on a stand
  k.at(LECTERN.p, [0, LECTERN.ry, 0], () => {
    k.cyl(0.4, 0.44, 0.1, { c: C.ink, f: F.paint, b: 0.04 });
    k.box(0.17, 1.4, 0.17, { p: [0, 0.05, -0.12], c: C.cream, f: F.paint, b: 0.05 });
    k.at([0, LECTERN.y, 0], [LECTERN.tilt, 0, 0], () => {
      k.box(LECTERN.w + 0.16, LECTERN.h + 0.16, 0.14, { p: [0, 0, -0.08], mid: true, c: C.tomato, f: F.paint, b: 0.06 });
    });
  });
  return k.build();
}

function buildLabParts() {
  // Turntable
  const plate = new Kit();
  plate.cyl(1.52, 1.56, 0.12, { p: [0, 0.47, 0], c: C.cobalt, f: F.paint, b: 0.04, seg: 56 });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    plate.box(i % 3 ? 0.08 : 0.17, 0.02, 0.028, { p: [Math.cos(a) * (i % 3 ? 1.42 : 1.38), 0.585, Math.sin(a) * (i % 3 ? 1.42 : 1.38)], r: [0, -a, 0], c: C.cream, f: F.paint, b: 0.006 });
  }
  // Scanner ring on its carriage; the glowing line faces inwards
  const ring = new Kit();
  ring.torus(1.92, 0.1, { r: [HALF, 0, 0], s: [1, 1, 1.15], c: C.tomato, f: F.paint });
  ring.torus(1.815, 0.026, { r: [HALF, 0, 0], c: "#ff6a3c", glow: ALWAYS + 2.6 });
  for (let i = 0; i < 4; i++) {
    const a = i * HALF + 0.42;
    ring.box(0.3, 0.3, 0.3, { p: [Math.cos(a) * 1.92, 0, Math.sin(a) * 1.92], r: [0, -a, 0], mid: true, c: C.cream, f: F.paint, b: 0.07 });
    ring.cyl(0.075, 0.075, 0.06, { p: [Math.cos(a) * 1.78, 0, Math.sin(a) * 1.78], r: [0, -a, HALF], mid: true, c: C.ink, f: F.gloss, b: 0.015 });
  }
  ring.at([-2.14, 0, -0.62], [0, 1.29, 0], () => {
    ring.box(0.6, 0.44, 0.62, { mid: true, c: C.tomato, f: F.paint, b: 0.09 });
    ring.cyl(0.13, 0.13, 0.05, { p: [0, 0, 0.32], r: [HALF, 0, 0], mid: true, c: C.cream, f: F.paint, b: 0.015 });
  });
  // Margin line: follow the neck of the tooth and drop control points on it
  const margin = new Kit();
  const pts = [];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    let lo = 0;
    let hi = 0.7;
    let y = 0;
    for (let j = 0; j < 22; j++) {
      const r = (lo + hi) / 2;
      y = 0.02 + 0.1 * (Math.abs(cx * r) - Math.abs(cz * r));
      if (molarField(cx * r, y, cz * r) < 0) lo = r;
      else hi = r;
    }
    const r = lo + 0.014;
    pts.push([cx * r, y, cz * r]);
  }
  margin.tube(pts, 0.011, { c: C.tomato, f: F.gloss, glow: ALWAYS + 0.5 }, 120, true);
  for (let i = 0; i < 10; i++) {
    const p = pts[i * 4];
    margin.ball(0.043, { p, c: i === 3 ? C.tomato : C.marigold, f: F.gloss, glow: ALWAYS + 0.25 });
  }
  return { plate: plate.build(), ring: ring.build(), margin: margin.build() };
}

const BULBS = [];
function buildRoom() {
  BULBS.length = 0;
  const k = new Kit();
  const rand = seeded(11);
  // Slab. Nothing lies below the floor or behind the walls, so what they are made of has no shadow to show.
  k.box(12.95, 0.62, 10.95, { p: [-0.15, -0.72, -0.15], c: C.cream, b: 0.28, cast: false });
  k.box(12.5, 0.5, 10.5, { p: [-0.15, -1.12, -0.15], c: C.cobalt, b: 0.22, cast: false });
  // Boards
  const tones = ["#d08444", "#c67937", "#d98f50", "#bd6f30", "#cc8040"];
  for (let row = 0; row < 16; row++) {
    const z = -5 + (row + 0.5) * 0.63;
    let x = -6;
    while (x < 6.0) {
      let len = 1.8 + rand() * 2.4;
      if (x + len > 5.3) len = 6.06 - x;
      k.box(len - 0.02, 0.12, 0.61, { p: [x + len / 2, -0.12, z], c: tones[Math.floor(rand() * 5)], f: F.wood, b: 0.028, cast: false });
      x += len;
    }
  }
  // Wall behind the desks
  const a = new THREE.Shape();
  a.moveTo(-6.5, -0.12);
  a.lineTo(6.12, -0.12);
  a.lineTo(6.12, 5.9);
  a.absarc(5.72, 5.9, 0.4, 0, HALF, false);
  a.lineTo(-6.5, 6.3);
  a.closePath();
  k.extrude(a, 0.5, { p: [0, 0, -5.5], c: C.cream, b: 0.12, cast: false });
  // Window wall
  const b = new THREE.Shape();
  b.moveTo(-5.12, -0.12);
  b.lineTo(5.5, -0.12);
  b.lineTo(5.5, 6.3);
  b.lineTo(-4.72, 6.3);
  b.absarc(-4.72, 5.9, 0.4, HALF, Math.PI, false);
  b.closePath();
  b.holes.push(archPath(THREE.Path, -WINDOW.z, WINDOW.bottom, WINDOW.spring, WINDOW.radius));
  const onB = [[-6.5, 0, 0], [0, HALF, 0]];
  k.at(...onB, () => k.extrude(b, 0.5, { c: C.cream, b: 0.12 }));

  // Corner post, so the two walls end in one clean edge
  k.box(0.66, 6.52, 0.66, { p: [-6.25, -0.12, -5.25], c: C.cream, b: 0.15 });

  // Paint and panelling
  k.box(11.95, 4.35, 0.08, { p: [0.0, 1.72, -4.99], c: C.wall, b: 0.03, cast: false });
  k.at(...onB, () => {
    const paint = new THREE.Shape();
    paint.moveTo(-4.98, 1.72);
    paint.lineTo(4.98, 1.72);
    paint.lineTo(4.98, 6.07);
    paint.lineTo(-4.98, 6.07);
    paint.closePath();
    paint.holes.push(archPath(THREE.Path, -WINDOW.z, WINDOW.bottom, WINDOW.spring, WINDOW.radius));
    k.extrude(paint, 0.06, { p: [0, 0, 0.47], c: C.wall, b: 0.02 });
  });
  for (let i = 0; i < 20; i++)
    k.box(0.585, 1.62, 0.09, { p: [-5.7 + i * 0.6, 0, -4.97], c: C.cobalt, f: F.paint, b: 0.03, cast: false });
  for (let i = 0; i < 17; i++)
    k.box(0.09, 1.62, 0.575, { p: [-5.97, 0, -4.7 + i * 0.592], c: C.cobalt, f: F.paint, b: 0.03, cast: false });
  k.box(12, 0.13, 0.2, { p: [0, 1.6, -4.93], c: C.cream, f: F.paint, b: 0.04 });
  k.box(0.2, 0.13, 10, { p: [-5.93, 1.6, 0], c: C.cream, f: F.paint, b: 0.04 });
  k.box(12, 0.24, 0.15, { p: [0, 0, -4.9], c: C.cream, f: F.paint, b: 0.04, cast: false });
  k.box(0.15, 0.24, 10, { p: [-5.9, 0, 0], c: C.cream, f: F.paint, b: 0.04, cast: false });

  // Round rug that marks out the lab
  k.at([LAB[0], 0, LAB[2]], [0, 0, 0], () => {
    [[2.95, C.tomato, 0], [2.75, C.cream, 0.008], [2.6, C.tomato, 0.016]].forEach(([r, c, y]) =>
      k.cyl(r, r, 0.045, { p: [0, y, 0], c, f: F.paper, b: 0.015, seg: 72, cast: false })
    );
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      k.cyl(0.07, 0.07, 0.02, { p: [Math.cos(a) * 2.35, 0.05, Math.sin(a) * 2.35], c: C.marigold, f: F.paper, b: 0.006, seg: 14 });
    }
  });

  // Festoon lights along both walls
  const strand = (from, to, n, sag) => {
    const pts = [];
    for (let i = 0; i <= n * 6; i++) {
      const t = i / (n * 6);
      pts.push([
        from[0] + (to[0] - from[0]) * t,
        from[1] - Math.sin(t * Math.PI) * sag,
        from[2] + (to[2] - from[2]) * t,
      ]);
    }
    k.tube(pts, 0.022, { c: C.ink, f: F.clay }, n * 5);
    for (let i = 1; i < n; i++) {
      const [x, y, z] = pts[i * 6];
      k.cyl(0.045, 0.05, 0.1, { p: [x, y - 0.11, z], c: C.ink, f: F.clay, b: 0.01, seg: 12 });
      k.ball(0.088, { p: [x, y - 0.18, z], c: "#ffb648", f: F.gloss, glow: 2.6 });
      BULBS.push([x, y - 0.18, z, 0.95, "#ff7a1c"]);
    }
  };
  strand([-5.7, 6.05, -4.75], [-1.9, 6.05, -4.75], 6, 0.22);
  strand([-1.9, 6.05, -4.75], [2.1, 6.05, -4.75], 6, 0.2);
  strand([2.1, 6.05, -4.75], [5.9, 6.05, -4.75], 6, 0.22);
  strand([-5.75, 6.05, -4.75], [-5.75, 6.05, -1.4], 5, 0.34);
  strand([-5.75, 6.05, -1.4], [-5.75, 6.05, 2.0], 5, 0.3);
  strand([-5.75, 6.05, 2.0], [-5.75, 6.05, 4.95], 5, 0.34);

  // Greenery
  pot(k, [-5.2, 0, -1.7], 0.42, 0.62, C.marigold);
  plant(k, [-5.2, 0.58, -1.7], 9, 13, 1.4, 0.62);
  // Upright leaves by the rack
  pot(k, [-5.4, 0, 4.6], 0.32, 0.44, C.cobalt);
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4;
    k.add(leafAt(), {
      p: [-5.4 + Math.cos(t) * 0.12, 0.42, 4.6 + Math.sin(t) * 0.12],
      r: [0.16, HALF - t, 0],
      s: [0.24, 0.8 + (i % 3) * 0.2, 0.32],
      c: i % 2 ? C.leaf : "#4dab6a",
      f: F.paint,
    });
  }

  // Toolbox and boxes
  k.at([5.05, 0, 0.1], [0, -0.45, 0], () => {
    k.box(1.05, 0.5, 0.52, { c: C.tomato, f: F.paint, b: 0.05 });
    k.box(1.09, 0.1, 0.56, { p: [0, 0.42, 0], c: C.tomato, f: F.paint, b: 0.035 });
    k.tube([[-0.28, 0.5, 0], [-0.26, 0.68, 0], [0.26, 0.68, 0], [0.28, 0.5, 0]], 0.03, { c: C.ink, f: F.clay }, 20);
    [-0.32, 0.32].forEach((x) => k.box(0.1, 0.16, 0.04, { p: [x, 0.36, 0.28], c: C.steel, f: F.metal, b: 0.012 }));
  });

  // Rolled drawings in a bin
  k.at([-1.35, 0, -4.3], [0, 0, 0], () => {
    k.lathe([[0, 0], [0.26, 0], [0.3, 0.75], [0.27, 0.75], [0.23, 0.05], [0, 0.05]], { c: C.marigold }, 24);
    [[0.08, 0.05, 1.5, 0.08], [-0.1, 0.02, 1.35, -0.09], [0, -0.1, 1.62, 0.02], [0.05, 0.12, 1.2, 0.14]].forEach(([x, z, h, t], i) =>
      k.cyl(0.07, 0.07, h, { p: [x, 0.06, z], r: [t * 0.6, 0, -t], c: i === 1 ? "#5d82f0" : C.paper, f: F.paper, b: 0.01, seg: 16 })
    );
  });

  // Stools
  stool(k, [1.75, 0, -1.55], C.marigold, 0.3);
  return k.build();
}

function buildAi() {
  const k = new Kit();
  const rand = seeded(4);
  k.at(BENCH, [0, 0, 0], () => {
    // Bench
    k.box(4.75, 0.18, 2.15, { p: [0, 1.32, 0], c: C.wood, f: F.wood, b: 0.06 });
    [-1.55, 1.55].forEach((x) => k.box(1.25, 1.24, 1.8, { p: [x, 0.1, -0.02], c: C.cream, f: F.paint, b: 0.05 }));
    [-1.55, 1.55].forEach((x) => k.box(1.1, 0.12, 1.6, { p: [x, 0, 0], c: C.ink }));
    for (let i = 0; i < 3; i++) {
      k.box(1.1, 0.33, 0.07, { p: [-1.55, 0.18 + i * 0.38, 0.9], c: i === 1 ? C.marigold : C.cream, f: F.paint, b: 0.03 });
      k.box(0.34, 0.06, 0.08, { p: [-1.55, 0.32 + i * 0.38, 0.96], c: C.ink, f: F.paint });
      k.box(0.07, 0.33, 0.9, { p: [2.18, 0.18 + i * 0.38, 0], c: C.cream, f: F.paint, b: 0.03 });
    }
    k.box(1.1, 1.08, 0.07, { p: [1.55, 0.18, 0.9], c: C.cream, f: F.paint, b: 0.03 });
    k.cyl(0.06, 0.06, 0.07, { p: [1.14, 0.74, 0.93], r: [HALF, 0, 0], c: C.ink, f: F.paint, b: 0.02 });
    k.box(1.85, 0.08, 1.5, { p: [0, 0.36, 0], c: C.wood, f: F.wood });
    crate(k, 0.8, 0.42, 0.9, { p: [-0.4, 0.44, 0.2], c: C.cobalt });
    crate(k, 0.7, 0.42, 0.9, { p: [0.45, 0.44, 0.2], c: C.tomato });
    for (let i = 0; i < 7; i++)
      k.crumple(0.15, { p: [-0.65 + (i % 4) * 0.17, 0.84 + (i % 2) * 0.05, 0.05 + (i % 3) * 0.2], r: [i, i * 2, 0] }, 3 + (i % 3));

    k.at([0, 1.5, 0], [0, 0, 0], () => {
      // Incoming: a crate of crumpled receipts
      crate(k, 1.2, 0.36, 1.3, { p: [-1.6, 0, 0.3], c: C.marigold, f: F.paint });
      for (let i = 0; i < 26; i++) {
        const layer = i < 13 ? 0 : i < 21 ? 1 : 2;
        const sx = 0.44 - layer * 0.1;
        k.crumple(0.175 + rand() * 0.03, {
          p: [-1.6 + (rand() - 0.5) * 2 * sx, 0.2 + layer * 0.16, 0.3 + (rand() - 0.5) * 2 * (sx + 0.04)],
          r: [rand() * 6, rand() * 6, rand() * 6],
          c: ["#fff8ea", "#f7ecd6", "#ffffff"][i % 3],
        }, 3 + (i % 3));
      }
      k.crumple(0.17, { p: [-0.78, 0.12, 0.78], r: [1, 2, 0], alone: true }, 4);
      k.crumple(0.15, { p: [-2.1, 0.11, -0.62], r: [2, 1, 0], alone: true }, 5);

      // Scanner bed
      k.box(1.42, 0.13, 1.25, { p: [0, 0, 0.42], c: C.ink, f: F.paint, b: 0.05 });
      k.box(1.16, 0.03, 1.02, { p: [0, 0.115, 0.42], c: "#fff3da", f: F.gloss, glow: 0.9, b: 0.012 });
      [-0.2, 1.04].forEach((z) => k.box(1.42, 0.05, 0.06, { p: [0, 0.12, z], c: C.steel, f: F.metal, b: 0.015 }));

      // Outgoing: tray with squared stacks
      k.box(1.35, 0.07, 1.25, { p: [1.58, 0, 0.32], c: C.cobalt, f: F.paint, b: 0.03 });
      [-0.6, 0.6].forEach((dz) => k.box(1.35, 0.2, 0.07, { p: [1.58, 0, 0.32 + dz], c: C.cobalt, f: F.paint, b: 0.03 }));
      k.box(0.07, 0.2, 1.25, { p: [2.24, 0, 0.32], c: C.cobalt, f: F.paint, b: 0.03 });
      [[1.92, 14, 2], [1.28, 6, 3]].forEach(([x, n, seed]) => {
        for (let i = 0; i < n - 1; i++)
          k.box(0.54, 0.018, 0.92, { p: [x, 0.07 + i * 0.019, 0.32], r: [0, (rand() - 0.5) * 0.04, 0], c: C.paper, f: F.paper, b: 0.006 });
        receiptSheet(k, [x, 0.07 + (n - 1) * 0.019, 0.32], 0.01, 0.54, 0.92, seed);
      });

      lamp(k, [-2.02, 0, -0.75], -0.45, C.cobalt);
      mug(k, [-0.95, 0, -0.55], C.tomato, 2.4);
      k.at([1.85, 0, -0.74], [0, 0.2, 0], () => {
        k.box(0.7, 0.09, 0.44, { c: C.cobalt, f: F.paper, b: 0.02 });
        k.box(0.64, 0.08, 0.42, { p: [0.02, 0.09, 0], r: [0, 0.14, 0], c: C.tomato, f: F.paper, b: 0.02 });
        k.box(0.56, 0.07, 0.38, { p: [0, 0.17, 0], r: [0, -0.1, 0], c: C.cream, f: F.paper, b: 0.02 });
      });
      // Robot plinth
      k.cyl(0.42, 0.48, 0.16, { p: [0, 0, -0.55], c: C.ink, f: F.paint, b: 0.05 });
      for (let i = 0; i < 6; i++)
        k.cyl(0.035, 0.035, 0.04, { p: [Math.cos(i * 1.05) * 0.4, 0.13, -0.55 + Math.sin(i * 1.05) * 0.4], c: C.steel, f: F.metal, b: 0.01, seg: 10 });
      k.tube([[0.2, 0.06, -0.8], [0.5, 0.03, -0.95], [0.9, 0.03, -0.85], [1.1, 0.02, -1.0], [1.15, -0.4, -1.12]], 0.03, { c: C.ink });
    });
    // A few that missed the crate
    k.crumple(0.17, { p: [-2.2, 0.14, 2.05], r: [0, 1, 2], alone: true }, 3);
    k.crumple(0.15, { p: [-2.4, 0.12, 1.45], r: [3, 1, 2], alone: true }, 5);
    k.crumple(0.16, { p: [-1.1, 0.13, 1.6], r: [1, 4, 2], alone: true }, 4);
  });
  return k.build();
}

// Robot arm link lengths, shared with the solver in Room.jsx
export const ARM = { base: 0.78, upper: 1.32, fore: 1.18, hand: 0.5 };

function buildArm() {
  const turret = new Kit();
  turret.cyl(0.36, 0.4, 0.3, { p: [0, 0.14, 0], c: C.tomato, f: F.paint, b: 0.08 });
  turret.cyl(0.41, 0.41, 0.06, { p: [0, 0.14, 0], c: C.cream, f: F.paint, b: 0.02 });
  [-1, 1].forEach((s) => turret.box(0.36, 0.56, 0.12, { p: [0, 0.4, s * 0.23], c: C.tomato, f: F.paint, b: 0.055 }));
  turret.cyl(0.21, 0.21, 0.66, { p: [0, ARM.base, 0], r: [HALF, 0, 0], mid: true, c: C.ink, f: F.paint, b: 0.04 });
  turret.cyl(0.1, 0.1, 0.72, { p: [0, ARM.base, 0], r: [HALF, 0, 0], mid: true, c: C.steel, f: F.metal, b: 0.03 });

  const link = (len, w, joint, c, stripe) => {
    const k = new Kit();
    k.box(len, w, w * 0.82, { p: [len / 2, 0, 0], mid: true, c, f: F.paint, b: w * 0.3 });
    k.box(len * 0.42, w * 0.5, w * 0.92, { p: [len * 0.5, 0, 0], mid: true, c: stripe, f: F.paint, b: 0.035 });
    k.cyl(w * 0.72, w * 0.72, w * 0.95, { r: [HALF, 0, 0], mid: true, c, f: F.paint, b: 0.05 });
    k.cyl(joint, joint, w * 1.3, { p: [len, 0, 0], r: [HALF, 0, 0], mid: true, c: C.ink, f: F.paint, b: 0.035 });
    k.cyl(joint * 0.5, joint * 0.5, w * 1.42, { p: [len, 0, 0], r: [HALF, 0, 0], mid: true, c: C.steel, f: F.metal, b: 0.02 });
    // Hose along the top
    k.tube([[0.1, w * 0.5, 0], [len * 0.3, w * 0.78, 0.03], [len * 0.7, w * 0.76, -0.02], [len - 0.08, w * 0.4, 0]], 0.03, { c: C.ink }, 20);
    return k;
  };
  const upper = link(ARM.upper, 0.29, 0.19, C.tomato, C.cream);
  const fore = link(ARM.fore, 0.23, 0.15, C.tomato, C.cream);

  const hand = new Kit();
  hand.cyl(0.12, 0.1, 0.2, { p: [0, -0.25, 0], c: C.cream, f: F.paint, b: 0.03 });
  hand.box(0.38, 0.09, 0.2, { p: [0, -0.33, 0], c: C.ink, f: F.paint, b: 0.03 });
  hand.cyl(0.05, 0.05, 0.03, { p: [0, -0.2, 0.1], r: [HALF, 0, 0], c: "#7dffb0", glow: ALWAYS + 1.6, b: 0.01 });
  const finger = new Kit();
  finger.box(0.055, 0.22, 0.12, { p: [0, -0.5, 0], c: C.steel, f: F.metal, b: 0.02 });
  finger.box(0.075, 0.08, 0.14, { p: [0, -0.53, 0], c: C.ink, b: 0.02 });

  const bar = new Kit();
  [-0.62, 0.62].forEach((z) => bar.box(0.16, 0.42, 0.09, { p: [0, 0.14, z], c: C.tomato, f: F.paint, b: 0.03 }));
  bar.box(0.2, 0.15, 1.34, { p: [0, 0.48, 0], c: C.tomato, f: F.paint, b: 0.05 });
  bar.box(0.09, 0.03, 1.1, { p: [0, 0.462, 0], c: "#ffd27a", glow: ALWAYS + 3, b: 0.01 });

  const sheet = new Kit();
  receiptSheet(sheet, [0, 0, 0], 0, 0.54, 0.92, 5);
  const ball = new Kit();
  ball.crumple(0.19, { alone: true }, 4);
  return {
    turret: turret.build(), upper: upper.build(), fore: fore.build(), hand: hand.build(),
    finger: finger.build(), bar: bar.build(), sheet: sheet.build(), ball: ball.build(),
  };
}

function buildThreeD(molar, small) {
  const k = new Kit();
  const [px, py, pz] = PRINTER;
  // Table in the corner
  k.box(4.2, 0.16, 1.85, { p: [-3.75, 1.34, -4.0], c: C.wood, f: F.wood, b: 0.05 });
  [[-5.6, -4.7], [-5.6, -3.25], [-1.9, -4.7], [-1.9, -3.25]].forEach(([x, z]) =>
    k.box(0.18, 1.36, 0.18, { p: [x, 0, z], c: C.cream, f: F.paint, b: 0.04 })
  );
  k.box(3.9, 0.09, 1.55, { p: [-3.75, 0.42, -4.0], c: C.wood, f: F.wood });
  k.box(3.6, 0.14, 0.08, { p: [-3.75, 1.2, -3.2], c: C.cream, f: F.paint, b: 0.03 });
  const spool = (p, r, c, ry = 0, flat = false) =>
    k.at(p, flat ? [0, 0, 0] : [0, ry, HALF], () => {
      k.cyl(0.42 * r, 0.42 * r, 0.05, { p: [0, -0.18 * r, 0], c: C.ink, f: F.paint, b: 0.018 });
      k.cyl(0.42 * r, 0.42 * r, 0.05, { p: [0, 0.14 * r, 0], c: C.ink, f: F.paint, b: 0.018 });
      for (let i = 0; i < 5; i++) k.torus(0.31 * r, 0.036 * r, { p: [0, (-0.1 + i * 0.056) * r, 0], r: [HALF, 0, 0], c, f: F.gloss });
      k.cyl(0.3 * r, 0.3 * r, 0.28 * r, { p: [0, -0.13 * r, 0], c, f: F.paint });
    });
  spool([-5.05, 0.72, -3.7], 1, C.tomato, 0, true);
  spool([-5.05, 1.06, -3.7], 1, C.marigold, 0.4, true);
  spool([-4.05, 0.72, -3.65], 1, C.leaf, 0, true);
  crate(k, 1.15, 0.52, 1.0, { p: [-2.75, 0.51, -3.85], c: C.cobalt });
  k.add(small, { p: [-2.95, 0.72, -3.85], r: [0.4, 0.4, 0.5], s: 0.4, c: C.cream, w: PRINTED });
  k.add(small, { p: [-2.5, 0.75, -3.75], r: [0.3, 2, -0.6], s: 0.36, c: C.marigold, w: PRINTED });

  // Printer: gantry frame
  k.at([px, py, pz], [0, 0, 0], () => {
    k.box(2.35, 0.3, 1.75, { p: [0, 0.05, 0], c: C.ink, f: F.paint, b: 0.09 });
    [[-1, 0.7], [1, 0.7], [-1, -0.7], [1, -0.7]].forEach(([x, z]) => k.cyl(0.09, 0.11, 0.07, { p: [x, 0, z], c: "#0d1130" }));
    [-1.02, 1.02].forEach((x) => {
      k.box(0.2, 2.75, 0.3, { p: [x, 0.28, -0.3], c: C.marigold, f: F.paint, b: 0.06 });
      k.cyl(0.032, 0.032, 2.5, { p: [x * 0.84, 0.35, -0.3], c: C.steel, f: F.metal, b: 0.01, seg: 12 });
      k.cyl(0.11, 0.11, 0.18, { p: [x * 0.84, 0.33, -0.3], c: "#0d1130", f: F.paint, b: 0.02 });
    });
    k.box(2.3, 0.24, 0.34, { p: [0, 2.93, -0.3], c: C.marigold, f: F.paint, b: 0.07 });
    [-0.34, 0.34].forEach((x) => k.cyl(0.03, 0.03, 1.5, { p: [x, 0.39, 0], r: [HALF, 0, 0], mid: true, c: C.steel, f: F.metal, b: 0.01, seg: 12 }));
    // Control panel
    k.box(0.72, 0.2, 0.06, { p: [-0.55, 0.1, 0.89], c: C.cream, f: F.paint, b: 0.025 });
    k.box(0.4, 0.12, 0.03, { p: [-0.65, 0.14, 0.925], c: "#4fd6a0", glow: ALWAYS + 0.9, b: 0.01 });
    k.cyl(0.06, 0.06, 0.06, { p: [-0.32, 0.2, 0.92], r: [HALF, 0, 0], c: C.tomato, f: F.paint, b: 0.015 });
    [0.35, 0.55, 0.75].forEach((x, i) => k.ball(0.03, { p: [x, 0.2, 0.89], c: ["#ff5a3c", "#ffc04a", "#4fd6a0"][i], glow: ALWAYS + 1.5, w: 0.2 + i * 0.27 }));
    // Spool on top
    k.box(0.12, 0.62, 0.12, { p: [0, 3.12, -0.3], c: C.ink, f: F.paint });
    k.at([0.0, 3.68, -0.12], [0, 0, 0], () => {
      [-0.0, 0.34].forEach((z) => k.cyl(0.55, 0.55, 0.05, { p: [0, 0, z], r: [HALF, 0, 0], mid: true, c: C.tomato, f: F.paint, b: 0.018 }));
      for (let i = 0; i < 5; i++) k.torus(0.4, 0.045, { p: [0, 0, 0.05 + i * 0.06], c: C.cream, f: F.gloss });
      k.cyl(0.38, 0.38, 0.3, { p: [0, 0, 0.17], r: [HALF, 0, 0], mid: true, c: C.cream, f: F.paint });
      k.cyl(0.12, 0.12, 0.46, { p: [0, 0, 0.17], r: [HALF, 0, 0], mid: true, c: C.ink, f: F.paint, b: 0.02 });
    });
  });

  // Finished prints on the wall shelves
  [2.5, 4.12].forEach((y) => {
    k.box(0.9, 0.12, 3.1, { p: [-5.5, y, -3.3], c: C.wood, f: F.wood, b: 0.035 });
    [-4.4, -2.2].forEach((z) => k.box(0.6, 0.24, 0.07, { p: [-5.65, y - 0.24, z], c: C.cream, f: F.paint, b: 0.025 }));
  });
  const S = -5.42;
  k.add(molar, { p: [S, 4.24, -4.1], r: [0, 1.1, 0], s: 0.86, c: C.paper, f: F.paint, w: PRINTED });
  k.add(new THREE.TorusKnotGeometry(0.31, 0.11, lite ? 64 : 110, lite ? 8 : 14), { p: [S, 4.74, -3.05], r: [0, 1.2, 0], c: C.tomato, f: F.paint, w: PRINTED });
  k.cyl(0.24, 0.27, 0.07, { p: [S, 4.24, -3.05], c: C.ink, f: F.paint });
  k.add(small, { p: [S, 4.24, -2.15], r: [0, 1.3, 0], s: 0.56, c: C.marigold, f: F.paint, w: PRINTED });
  // A full dental arch
  k.at([S + 0.05, 2.62, -4.0], [0.0, HALF + 0.35, 0], () => {
    const arch = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * 2 - 1;
      arch.push([t * 0.55 * (1 - 0.08 * t * t), 0.16, 0.36 - Math.pow(Math.abs(t), 2.4) * 0.78]);
    }
    k.tube(arch, 0.15, { c: "#f0705a", f: F.paint }, 40);
    for (let i = 0; i < 14; i++) {
      const u = ((i + 0.5) / 14) * 20;
      const a = arch[Math.floor(u)];
      const b = arch[Math.min(Math.floor(u) + 1, 20)];
      const f = u - Math.floor(u);
      const back = Math.abs(i - 6.5) / 6.5;
      k.box(0.105 + back * 0.03, 0.2 - back * 0.04, 0.09 + back * 0.08, {
        p: [a[0] + (b[0] - a[0]) * f, 0.24, a[2] + (b[2] - a[2]) * f],
        r: [0, -Math.atan2(b[2] - a[2], b[0] - a[0]), 0],
        c: C.paper, f: F.gloss, b: 0.04,
      });
    }
  });
  // Twisted vase
  const vase = new THREE.LatheGeometry(
    [[0, 0], [0.2, 0], [0.29, 0.16], [0.28, 0.34], [0.16, 0.58], [0.19, 0.74], [0.17, 0.74], [0.13, 0.58], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), lite ? 32 : 48
  );
  const vp = vase.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const a = Math.atan2(vp.getZ(i), vp.getX(i));
    const s = 1 + 0.09 * Math.sin(a * 8 + vp.getY(i) * 5);
    vp.setX(i, vp.getX(i) * s);
    vp.setZ(i, vp.getZ(i) * s);
  }
  vase.computeVertexNormals();
  k.add(vase, { p: [S, 2.62, -3.0], c: C.marigold, f: F.paint, w: PRINTED });
  k.at([S, 3.0, -2.2], [0, 0.9, 0], () => k.extrude(gearShape(0.36, 12, 0.09, 0.12), 0.18, { p: [0, 0, -0.09], c: C.cream, f: F.paint, w: PRINTED, b: 0.015 }));

  // On the table beside the printer
  k.at([-3.35, 0, -4.9], [0, 0, 0], () => {
    k.at([-1.75, 1.5, 0.85], [0, 0.5, 0], () => {
      k.box(0.6, 0.04, 0.42, { c: C.cobalt, b: 0.015 });
      k.add(small, { p: [0, 0.04, 0], s: 0.34, c: C.tomato, f: F.paint, w: PRINTED });
    });
    k.cyl(0.13, 0.12, 0.3, { p: [-1.9, 1.5, 0.35], c: C.tomato, f: F.paint });
    [[-0.04, 0.1, C.marigold], [0.04, -0.08, C.steel], [0, 0.02, C.cream]].forEach(([x, t, c]) =>
      k.cyl(0.02, 0.02, 0.55, { p: [-1.9 + x, 1.55, 0.35], r: [t, 0, -t * 1.5], c, f: F.paint, b: 0.006, seg: 10 })
    );
  });
  return k.build();
}

function buildPrinterParts() {
  const gantry = new Kit();
  gantry.cyl(0.035, 0.035, 1.8, { p: [0, 0.05, 0], r: [0, 0, HALF], mid: true, c: C.steel, f: F.metal, b: 0.01, seg: 12 });
  gantry.cyl(0.035, 0.035, 1.8, { p: [0, 0.2, 0], r: [0, 0, HALF], mid: true, c: C.steel, f: F.metal, b: 0.01, seg: 12 });
  [-0.86, 0.86].forEach((x) => gantry.box(0.22, 0.36, 0.3, { p: [x, -0.05, 0], c: C.tomato, f: F.paint, b: 0.05 }));
  const head = new Kit();
  head.box(0.38, 0.4, 0.34, { p: [0, -0.06, 0.18], c: C.tomato, f: F.paint, b: 0.07 });
  head.cyl(0.12, 0.12, 0.04, { p: [0, 0.14, 0.36], r: [HALF, 0, 0], mid: true, c: C.ink, f: F.paint, b: 0.012 });
  head.cyl(0.08, 0.08, 0.05, { p: [0, 0.14, 0.375], r: [HALF, 0, 0], mid: true, c: C.cream, f: F.paint, b: 0.01, seg: 6 });
  head.cyl(0.07, 0.025, 0.15, { p: [0, -0.21, 0.18], c: "#e0a040", f: F.metal, b: 0.01 });
  head.ball(0.03, { p: [0, -0.21, 0.18], c: "#ff6a2c", glow: ALWAYS + 2.5 });
  const bed = new Kit();
  bed.box(1.5, 0.07, 1.4, { p: [0, 0, 0], c: C.steel, f: [0.35, 0.6], b: 0.02 });
  bed.box(1.4, 0.03, 1.3, { p: [0, 0.06, 0], c: "#2b3270", f: F.clay, b: 0.01 });
  return { gantry: gantry.build(), head: head.build(), bed: bed.build() };
}

function buildFullStack() {
  const k = new Kit();
  const rand = seeded(21);
  // Rack
  k.at([5.18, 0, -4.12], [0, 0, 0], () => {
    const W = 1.4;
    const H = 4.1;
    const D = 1.45;
    k.box(W, H, 0.08, { p: [0, 0.1, -D / 2], c: C.ink, f: F.paint });
    [-1, 1].forEach((s) => {
      k.box(0.09, H, D, { p: [s * (W / 2 - 0.045), 0.1, 0], c: C.ink, f: F.paint, b: 0.03 });
      k.box(0.12, H, 0.12, { p: [s * (W / 2 - 0.05), 0.1, D / 2 - 0.02], c: "#2a3272", f: F.paint, b: 0.03 });
    });
    k.box(W + 0.06, 0.16, D + 0.06, { p: [0, H + 0.04, 0], c: C.ink, f: F.paint, b: 0.06 });
    k.box(W + 0.06, 0.14, D + 0.06, { p: [0, 0.08, 0], c: C.ink, f: F.paint, b: 0.05 });
    [[-0.55, 0.55], [0.55, 0.55], [-0.55, -0.55], [0.55, -0.55]].forEach(([x, z]) => k.cyl(0.08, 0.08, 0.1, { p: [x, 0, z], c: "#0d1130" }));
    for (let i = 0; i < 9; i++) k.box(0.02, 0.05, 0.9, { p: [W / 2 + 0.005, 0.7 + i * 0.11, 0], c: "#0d1130", b: 0.008 });
    for (let i = 0; i < 9; i++) k.box(0.02, 0.05, 0.9, { p: [W / 2 + 0.005, 2.6 + i * 0.11, 0], c: "#0d1130", b: 0.008 });
    const units = ["blade", "blade", "patch", "disk", "disk", "blade", "fan", "blade"];
    units.forEach((type, i) => {
      const y = 0.32 + i * 0.475;
      const z = D / 2 - 0.12;
      const face = type === "disk" ? C.cream : type === "fan" ? "#39458f" : type === "patch" ? "#39458f" : i % 2 ? C.cobalt : C.cream;
      k.box(1.18, 0.43, 1.0, { p: [0, y, z - 0.5], c: face, f: F.paint, b: 0.03 });
      const zz = z + 0.01;
      [-0.52, 0.52].forEach((x) => k.box(0.035, 0.26, 0.06, { p: [x, y + 0.085, zz + 0.02], c: C.steel, f: F.metal, b: 0.012 }));
      const led = (x, dy, c) =>
        k.ball(0.028, { p: [x, y + dy, zz + 0.008], c, glow: ALWAYS + 2.6, w: 0.05 + rand() * 0.9 });
      if (type === "blade") {
        for (let j = 0; j < 7; j++) k.box(0.035, 0.2, 0.02, { p: [-0.4 + j * 0.07, y + 0.11, zz], c: C.ink, b: 0.008 });
        for (let j = 0; j < 4; j++) {
          led(0.18 + j * 0.085, 0.27, "#3ef08c");
          led(0.18 + j * 0.085, 0.16, j % 2 ? "#ffb52e" : "#3ef08c");
        }
      } else if (type === "disk") {
        for (let j = 0; j < 5; j++) {
          k.box(0.17, 0.32, 0.03, { p: [-0.38 + j * 0.19, y + 0.055, zz], c: C.ink, f: F.paint, b: 0.014 });
          k.box(0.1, 0.03, 0.03, { p: [-0.38 + j * 0.19, y + 0.12, zz + 0.012], c: C.steel, f: F.metal, b: 0.008 });
          led(-0.38 + j * 0.19, 0.3, j === 3 ? "#ff5a3c" : "#3ef08c");
        }
      } else if (type === "patch") {
        for (let j = 0; j < 8; j++) k.box(0.075, 0.075, 0.03, { p: [-0.4 + j * 0.114, y + 0.23, zz], c: "#0d1130", b: 0.01 });
        [[0, 3], [1, 5], [2, 7], [4, 6]].forEach(([f, t], j) => {
          const x1 = -0.4 + f * 0.114;
          const x2 = -0.4 + t * 0.114;
          k.tube([[x1, y + 0.265, zz], [x1, y + 0.22, zz + 0.13], [(x1 + x2) / 2, y - 0.05 - j * 0.04, zz + 0.2], [x2, y + 0.22, zz + 0.13], [x2, y + 0.265, zz]], 0.022, { c: [C.tomato, C.marigold, C.paper, C.leaf][j], f: F.paint }, 22);
        });
      } else {
        [-0.26, 0.04, 0.34].forEach((x) => {
          k.torus(0.13, 0.02, { p: [x, y + 0.215, zz + 0.01], c: C.steel, f: F.metal });
          k.cyl(0.05, 0.05, 0.03, { p: [x, y + 0.215, zz], r: [HALF, 0, 0], c: C.cream, f: F.paint, b: 0.01 });
          for (let j = 0; j < 5; j++) k.box(0.1, 0.03, 0.015, { p: [x + Math.cos(j * 1.257) * 0.07, y + 0.215 + Math.sin(j * 1.257) * 0.07, zz], r: [0, 0, j * 1.257], mid: true, c: "#8d99e6", f: F.paint, b: 0.005 });
        });
      }
    });
  });
  // Table for the machine
  k.at([MACHINE.p[0], 0, MACHINE.p[2]], [0, MACHINE.ry, 0], () => {
    k.box(2.5, 0.16, 1.75, { p: [0, 1.04, 0], c: C.wood, f: F.wood, b: 0.05 });
    [-1.08, 1.08].forEach((x) => [-0.7, 0.7].forEach((z) => k.box(0.17, 1.06, 0.17, { p: [x, 0, z], c: C.tomato, f: F.paint, b: 0.04 })));
    k.box(2.1, 0.08, 1.35, { p: [0, 0.34, 0], c: C.wood, f: F.wood });
    crate(k, 0.9, 0.42, 0.95, { p: [-0.5, 0.42, 0.05], c: C.marigold });
    k.box(0.62, 0.36, 0.7, { p: [0.55, 0.42, 0.05], c: C.cobalt, f: F.paint, b: 0.04 });
    k.box(0.2, 0.05, 0.04, { p: [0.55, 0.6, 0.41], c: C.cream, f: F.paint, b: 0.015 });
  });
  // Cables from the rack to the machine
  [[0, C.tomato], [0.14, C.marigold], [0.28, "#5d82f0"]].forEach(([o, c], i) =>
    k.tube([[4.56, 1.9 - o, -3.75 + o], [4.46, 1.32 - i * 0.08, -3.55 + o * 0.6], [4.34, 1.0 + i * 0.1, -3.7 + o * 0.7], [4.22, 1.34, -3.9 + o], [3.95, 1.38, -3.98 + o]], 0.034, { c, f: F.paint }, 40)
  );
  return k.build();
}

function buildMobile() {
  const k = new Kit();
  // Window joinery
  k.at([-6.5, 0, 0], [0, HALF, 0], () => {
    const { z, bottom, spring, radius } = WINDOW;
    const frame = archPath(THREE.Shape, -z, bottom - 0.16, spring, radius + 0.17);
    frame.holes.push(archPath(THREE.Path, -z, bottom + 0.05, spring, radius - 0.06));
    k.extrude(frame, 0.16, { p: [0, 0, 0.47], c: C.cream, f: F.paint, b: 0.045, curve: 28 });
    const inner = archPath(THREE.Shape, -z, bottom, spring, radius);
    inner.holes.push(archPath(THREE.Path, -z, bottom + 0.1, spring, radius - 0.12));
    k.extrude(inner, 0.12, { p: [0, 0, 0.16], c: C.cream, f: F.paint, b: 0.03, curve: 28 });
    k.box(0.09, 2.85, 0.1, { p: [-z, bottom, 0.22], c: C.cream, f: F.paint, b: 0.025 });
    [bottom + 0.82, spring].forEach((y) => k.box(2.5, 0.09, 0.1, { p: [-z, y - 0.045, 0.22], c: C.cream, f: F.paint, b: 0.025 }));
    [0.785, 2.357].forEach((a) =>
      k.box(1.2, 0.08, 0.09, { p: [-z + Math.cos(a) * 0.62, spring + Math.sin(a) * 0.62, 0.22], r: [0, 0, a], mid: true, c: C.cream, f: F.paint, b: 0.025 })
    );
    k.box(3.2, 0.14, 0.62, { p: [-z, bottom - 0.2, 0.72], c: C.cream, f: F.paint, b: 0.05 });
  });
  // On the sill
  pot(k, [-5.72, 1.89, 1.05], 0.15, 0.22, C.tomato);
  for (let i = 0; i < 7; i++)
    k.add(leafAt(), { p: [-5.72, 2.1, 1.05], r: [0.35 + (i % 3) * 0.22, i * 0.9, 0], s: [0.16, 0.42, 0.3], c: i % 2 ? C.leaf : "#4dab6a", f: F.paint });
  k.cyl(0.1, 0.1, 0.24, { p: [-5.72, 1.89, -0.5], c: C.marigold, f: F.paint });

  // Phone on its stand
  k.at(PHONE.p, [0, PHONE.ry, 0], () => {
    k.cyl(1.05, 1.12, 0.2, { c: C.marigold, f: F.paint, b: 0.08, seg: 40 });
    k.cyl(0.78, 0.84, 0.16, { p: [0, 0.18, 0], c: C.cream, f: F.paint, b: 0.06, seg: 40 });
    k.box(0.34, 1.9, 0.22, { p: [0, 0.25, -0.42], r: [-0.2, 0, 0], c: C.marigold, f: F.paint, b: 0.07 });
    k.box(1.1, 0.17, 0.62, { p: [0, 0.32, 0.12], r: [PHONE.tilt, 0, 0], c: C.marigold, f: F.paint, b: 0.06 });
    k.box(1.1, 0.2, 0.12, { p: [0, 0.44, 0.38], r: [PHONE.tilt, 0, 0], c: C.marigold, f: F.paint, b: 0.045 });
    k.at([0, PHONE.y, 0], [PHONE.tilt, 0, 0], () => {
      k.extrude(roundedRect(PHONE.w + 0.2, PHONE.h + 0.2, 0.34), 0.24, { p: [0, 0, -0.2], c: C.ink, f: F.gloss, b: 0.06, curve: 10 });
      k.box(0.05, 0.42, 0.09, { p: [PHONE.w / 2 + 0.1, 0.5, -0.08], c: C.tomato, f: F.paint, b: 0.018 });
      k.box(0.05, 0.22, 0.09, { p: [-PHONE.w / 2 - 0.1, 0.8, -0.08], c: C.steel, f: F.metal, b: 0.018 });
    });
  });
  return k.build();
}

const project = ([lon, lat]) => [((lon - 6) / 360) * 4.18, ((lat - 14) / 360) * 4.18 * 1.34];
export const PINS = [
  { job: "swiso", at: project(PLACES.alexandria), c: C.marigold },
  { job: "3sixty", at: project([PLACES.atlanta[0] - 3, PLACES.atlanta[1] - 1]), c: C.tomato },
  { job: "atomica", at: project([PLACES.atlanta[0] + 6, PLACES.atlanta[1] + 4]), c: C.tomato },
  { job: "omnix", at: project(PLACES.uae), c: C.leaf },
];

function buildHistory() {
  let k = new Kit();
  // Map in a frame
  k.at(MAP.p, [0, 0, 0], () => {
    const { w, h } = MAP;
    k.box(w + 0.3, h + 0.3, 0.12, { p: [0, 0, 0], mid: true, c: C.wood, f: F.wood, b: 0.045 });
    k.box(w + 0.02, h + 0.02, 0.1, { p: [0, 0, 0.03], mid: true, c: "#17318f", f: F.paper, b: 0.02 });
    LAND.forEach((ring) => {
      const s = new THREE.Shape(ring.map((pt) => new THREE.Vector2(...project(pt))));
      k.extrude(s, 0.07, { p: [0, 0, 0.07], c: C.cream, f: F.paper, b: 0.012, cast: false });
    });
    // Thread between the pins, in the order the work happened
    for (let i = 0; i < PINS.length - 1; i++) {
      const [x1, y1] = PINS[i].at;
      const [x2, y2] = PINS[i + 1].at;
      const d = Math.hypot(x2 - x1, y2 - y1);
      const up = i === 2 ? d * 0.26 : d * 0.13;
      k.tube([[x1, y1, 0.32], [(x1 + x2) / 2, (y1 + y2) / 2 + up, 0.3], [x2, y2, 0.32]], 0.018, { c: C.tomato, f: F.clay }, 24);
    }
  });
  const map = k.build();
  k = new Kit();

  // Drafting table
  k.at([BOARD.p[0], 0, BOARD.p[2]], [0, 0, 0], () => {
    [-1.05, 1.05].forEach((x) => {
      k.box(0.12, 1.5, 0.14, { p: [x, 0.05, 0.1], r: [-0.24, 0, 0], c: C.cream, f: F.paint, b: 0.04 });
      k.box(0.12, 1.5, 0.14, { p: [x, 0.05, -0.25], r: [0.24, 0, 0], c: C.cream, f: F.paint, b: 0.04 });
      k.box(0.16, 0.12, 1.25, { p: [x, 0, -0.08], c: C.ink, f: F.paint, b: 0.04 });
    });
    k.cyl(0.05, 0.05, 2.1, { p: [0, 0.7, -0.08], r: [0, 0, HALF], mid: true, c: C.steel, f: F.metal, seg: 14 });
  });
  k.at(BOARD.p, [BOARD.tilt, 0, 0], () => {
    k.box(BOARD.w, 0.12, BOARD.d, { p: [0, -0.12, 0], c: C.wood, f: F.wood, b: 0.04 });
    k.box(BOARD.w, 0.09, 0.09, { p: [0, 0, BOARD.d / 2 - 0.05], c: C.woodDark, f: F.wood, b: 0.025 });
    // Straightedge on a rail
    k.box(BOARD.w - 0.1, 0.035, 0.1, { p: [0, 0.02, -0.68], c: C.cream, f: F.paint, b: 0.012 });
    [-1.22, 1.22].forEach((x) => k.cyl(0.07, 0.07, 0.08, { p: [x, 0.02, -0.68], c: C.tomato, f: F.paint, b: 0.02, seg: 18 }));
    // Vernier callipers
    k.at([-0.62, 0.03, 0.12], [0, 0.42, 0], () => {
      const m = { c: "#dfe4f0", f: [0.26, 0.85] };
      k.box(1.35, 0.05, 0.13, { p: [0.12, 0, 0], ...m, b: 0.015 });
      const jaw = (dir, len) => {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(dir * 0.17, 0);
        s.lineTo(dir * 0.15, -len * 0.45);
        s.lineTo(dir * 0.02, -len);
        s.lineTo(0, -len);
        s.closePath();
        return s;
      };
      k.extrude(jaw(-1, 0.52), 0.05, { p: [-0.42, 0.05, 0.03], r: [HALF, 0, 0], ...m, b: 0.01 });
      k.extrude(jaw(1, 0.52), 0.05, { p: [-0.02, 0.05, 0.03], r: [HALF, 0, 0], ...m, b: 0.01 });
      k.extrude(jaw(-1, 0.26), 0.05, { p: [-0.42, 0.0, -0.03], r: [-HALF, 0, 0], ...m, b: 0.01 });
      k.extrude(jaw(1, 0.26), 0.05, { p: [-0.02, 0.0, -0.03], r: [-HALF, 0, 0], ...m, b: 0.01 });
      k.box(0.44, 0.085, 0.2, { p: [0.2, -0.005, 0], c: C.ink, f: F.paint, b: 0.025 });
      k.box(0.24, 0.02, 0.11, { p: [0.2, 0.075, 0], c: "#bfe8cf", f: F.gloss, glow: ALWAYS + 0.3, b: 0.006 });
      for (let i = 0; i < 8; i++) k.box(0.008, 0.01, i % 4 ? 0.04 : 0.07, { p: [0.47 + i * 0.038, 0.046, 0.02], c: C.ink, b: 0.002 });
    });
    k.cyl(0.028, 0.028, 0.62, { p: [-0.75, 0.06, 0.62], r: [0, 0.2, HALF], mid: true, c: C.marigold, f: F.paint, b: 0.008, seg: 6 });
  });
  return { map, board: k.build() };
}

function buildHistoryParts() {
  const gear = (r, teeth, c, dark) => {
    const k = new Kit();
    const th = 0.085;
    k.extrude(gearShape(r, teeth, th, r * 0.62), 0.17, { r: [-HALF, 0, 0], c, f: F.paint, b: 0.02 });
    k.cyl(r * 0.26, r * 0.26, 0.2, { c, f: F.paint, b: 0.03 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.box(r * 0.5, 0.11, 0.09, { p: [Math.cos(a) * r * 0.42, 0.03, Math.sin(a) * r * 0.42], r: [0, -a, 0], c, f: F.paint, b: 0.03 });
    }
    k.cyl(r * 0.12, r * 0.12, 0.25, { c: dark, f: F.metal, b: 0.02 });
    return k.build();
  };
  const pin = PINS.map(({ c }) => {
    const k = new Kit();
    k.cyl(0.014, 0.008, 0.26, { r: [HALF, 0, 0], c: C.steel, f: F.metal, b: 0.003, seg: 8 });
    k.ball(0.115, { p: [0, 0, 0.3], c, f: F.gloss });
    return k.build();
  });
  return { gearA: gear(0.52, 16, C.tomato, C.steel), gearB: gear(0.33, 10, C.marigold, C.steel), pins: pin };
}

function buildContact() {
  const k = new Kit();
  k.at([0, 0, 0], [0, 0, 0], () => {
    k.cyl(0.62, 0.66, 0.26, { c: C.ink, f: F.paint, b: 0.06 });
    k.cyl(0.54, 0.54, 1.72, { p: [0, 0.24, 0], c: C.tomato, f: F.paint, b: 0.03, seg: 36 });
    k.cyl(0.57, 0.57, 0.08, { p: [0, 0.42, 0], c: C.tomato, f: F.paint, b: 0.03, seg: 36 });
    k.cyl(0.66, 0.6, 0.18, { p: [0, 1.92, 0], c: C.tomato, f: F.paint, b: 0.06, seg: 36 });
    k.lathe([[0.62, 2.08], [0.56, 2.16], [0.4, 2.26], [0.2, 2.31], [0, 2.32]], { c: C.tomato, f: F.paint }, 36);
    // Slot with a hood
    k.box(0.68, 0.24, 0.16, { p: [0, 1.52, 0.47], c: C.tomato, f: F.paint, b: 0.05 });
    k.box(0.52, 0.075, 0.05, { p: [0, 1.6, 0.545], c: "#0d1130", b: 0.015 });
    // Envelope plate
    k.box(0.5, 0.36, 0.07, { p: [0, 0.92, 0.51], c: C.cream, f: F.paint, b: 0.025 });
    const flap = (s) => k.box(0.27, 0.02, 0.02, { p: [s * 0.1, 1.13, 0.55], r: [0, 0, s * 0.55], mid: true, c: C.ink, b: 0.006 });
    flap(1);
    flap(-1);
  });
  // Post on the floor
  const letter = (p, ry, c) =>
    k.at(p, [0, ry, 0], () => {
      k.box(0.62, 0.035, 0.42, { c, f: F.paper, b: 0.01 });
      k.box(0.1, 0.012, 0.1, { p: [0.21, 0.033, -0.11], c: C.tomato, f: F.paper, b: 0.003 });
    });
  letter([-0.08, 0, 0.84], 0.1, C.paper);
  letter([-0.06, 0.035, 0.82], -0.2, "#ffd58a");
  return k.build();
}

export function envelope() {
  const k = new Kit();
  k.box(0.46, 0.035, 0.36, { mid: true, c: C.paper, f: F.paper, b: 0.01 });
  k.box(0.08, 0.012, 0.08, { p: [0.14, 0.02, 0.08], mid: true, c: C.marigold, f: F.paper, b: 0.003 });
  return k.build();
}

function buildCat() {
  const fur = "#f2902a";
  const body = new Kit();
  body.ball(0.42, { p: [0, 0.24, 0], s: [1.12, 0.62, 0.86], c: fur });
  body.ball(0.3, { p: [-0.24, 0.22, 0.04], s: [1, 0.72, 1.02], c: fur });
  body.ball(0.2, { p: [0.16, 0.16, 0.3], s: [1.3, 0.5, 0.7], c: C.cream });
  for (let i = 0; i < 3; i++) body.torus([0.236, 0.25, 0.235][i], 0.02, { p: [-0.18 + i * 0.16, 0.235, 0], r: [0, HALF, 0], s: [1.27, 1, 1], c: "#c9641a" }, Math.PI);
  const head = new Kit();
  head.ball(0.23, { p: [0, 0, 0], s: [1.05, 0.88, 0.95], c: fur });
  head.ball(0.1, { p: [0, -0.06, 0.17], s: [1.2, 0.7, 0.8], c: C.cream });
  head.ball(0.025, { p: [0, -0.02, 0.25], c: C.tomato });
  [-1, 1].forEach((s) => {
    head.cyl(0.012, 0.085, 0.17, { p: [s * 0.135, 0.13, 0], r: [0, 0, -s * 0.25], c: fur, b: 0.01, seg: 12 });
    head.torus(0.035, 0.009, { p: [s * 0.095, 0.02, 0.205], r: [0, s * 0.35, Math.PI], c: C.ink }, Math.PI);
  });
  const tail = new Kit();
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = 2.9 - (i / 12) * 2.5;
    pts.push([Math.cos(a) * 0.52, 0.09, Math.sin(a) * 0.46]);
  }
  tail.tube(pts, 0.07, { c: fur }, 26);
  tail.ball(0.082, { p: pts[12], c: C.cream });
  return { body: body.build(), head: head.build(), tail: tail.build() };
}

function buildBeam() {
  // The window outline swept along the light to the floor
  const { z, bottom, spring, radius } = WINDOW;
  const ring = [];
  const r = radius - 0.14;
  ring.push([bottom + 0.1, z - r], [bottom + 0.1, z + r]);
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    ring.push([spring + Math.sin(a) * r, z + Math.cos(a) * r]);
  }
  ring.push(ring[0]);
  const pos = [];
  const t = [];
  const far = ([y, zz]) => {
    const l = (y - 0.06) / SUN.dir[1];
    return [-5.95 + -SUN.dir[0] * l * 1, 0.06, zz - SUN.dir[2] * l];
  };
  for (let i = 0; i < ring.length - 1; i++) {
    const a = [-5.95, ring[i][0], ring[i][1]];
    const b = [-5.95, ring[i + 1][0], ring[i + 1][1]];
    const c = far(ring[i]);
    const d = far(ring[i + 1]);
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);
    t.push(0, 1, 0, 0, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1));
  return g;
}
// Unit vector from the room towards the light outside the window
const sunV = new THREE.Vector3(-0.68, 0.68, 0.27).normalize();
export const SUN = { dir: [sunV.x, sunV.y, sunV.z] };

// Contact shadows on the floor: x, z, width, depth, turn, strength
export const BLOTS = [
  [3.48, 2.55, 6.0, 3.3, 0], [-3.75, -4.1, 5.4, 2.9, 0], [5.18, -4.1, 2.3, 2.5, 0], [2.98, -3.85, 3.5, 2.6, 0],
  [0.15, -3.45, 3.2, 2.3, 0], [-4.45, 3.55, 3.2, 3.2, 0], [-2.25, 4.4, 1.5, 1.5, 0.7],
  [-5.2, -1.7, 1.4, 1.4, 0], [-5.4, 4.6, 1.1, 1.1, 0], [5.05, 0.1, 1.7, 1.1, -0.45],
  [1.75, -1.55, 1.5, 1.5, 0], [-1.35, -4.3, 1.0, 1.0, 0], [-1.86, 4.88, 0.7, 0.5, 0.7],
  [ARMY.p[0], ARMY.p[2], 3.5, 2.1, ARMY.ry],
  [-1.65, 0.35, 6.0, 6.0, 0], [-4.15, 1.75, 1.3, 1.3, 0],
];

const HALOS = [
  // x, y, z, size, colour
  [1.78, 2.72, 1.95, 2.2, "#ff9a3a"], [0.1, 5.9, -4.4, 2.2, "#ff8a30"],
];

let cache = null;
/** Everything in one go. Runs in the worker, or on the page where workers are missing. */
export function getWorld(fewer = false) {
  if (cache?.lite === fewer) return cache.world;
  setLite(fewer);
  leafSource = null;
  const print = molarGeometry(lite ? 26 : 42);
  const small = molarGeometry(lite ? 14 : 22);
  const k = new Kit();
  k.add(print, { s: 0.94, r: [0, 0.35, 0], c: C.paper, f: F.paint, w: PRINTED });
  const cage = molarCage(17);
  const tooth = slimNormals(molarGeometry(lite ? 42 : 66, 1));
  tooth.translate(0, -TOOTH.foot, 0);
  const world = {
    room: buildRoom(),
    lab: buildLab(),
    labParts: buildLabParts(),
    tooth,
    cage,
    ai: buildAi(),
    arm: buildArm(),
    threeD: buildThreeD(print, small),
    print: k.build(),
    printer: buildPrinterParts(),
    fullstack: buildFullStack(),
    machine: buildMachine(),
    mobile: buildMobile(),
    army: buildArmy(),
    history: buildHistory(),
    historyParts: buildHistoryParts(),
    contact: buildContact(),
    envelope: envelope(),
    cat: buildCat(),
    beam: buildBeam(),
    scan: Array.from(cage.dots.attributes.position.array).filter((_, i) => Math.floor(i / 3) % 2 === 0),
    halos: [...HALOS, ...BULBS],
  };
  cache = { lite, world };
  return world;
}
