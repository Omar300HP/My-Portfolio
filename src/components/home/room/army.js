// Army Clash on a low table: two toy armies facing each other. Every figure of one kind is a single
// instanced mesh, whatever its side, so the whole battle, table included, costs six draw calls.
import * as THREE from "three";
import { C, F, Kit, TEAM } from "./kit";

export const ARMY = { p: [-0.65, 0, 3.55], ry: 0.6, w: 2.9, d: 1.5, top: 0.5 };

const HALF = Math.PI / 2;
const BLUE = "#2a55ea";
const RED = "#ee3d22";
const STEEL = "#e6e9f2";
const SIZE = { sword: 1.5, spear: 1.5, archer: 1.5, horse: 1.42 };
const TOWER = 1.17;

const team = { c: "#ffffff", f: F.paint, w: TEAM };
const base = (k, r = 0.085) => k.cyl(r, r, 0.022, { ...team, b: 0.006, seg: 14 });

function person(k, y = 0.022) {
  [-0.03, 0.03].forEach((z) => k.box(0.042, 0.1, 0.042, { p: [0, y, z], c: C.ink, f: F.paint, b: 0.01 }));
  k.box(0.085, 0.125, 0.12, { ...team, p: [0, y + 0.09, 0], b: 0.028 });
  k.ball(0.046, { p: [0.004, y + 0.252, 0], c: "#f6c08c" });
}
const helmet = (k, y) => k.cyl(0.02, 0.054, 0.056, { ...team, p: [0, y, 0], b: 0.012, seg: 12 });

/** One figure of each kind, looking along +x. */
export function buildArmy() {
  const table = new Kit();
  table.at(ARMY.p, [0, ARMY.ry, 0], () => {
    const { w, d, top } = ARMY;
    table.box(w, 0.16, d, { p: [0, top - 0.19, 0], c: C.cream, f: F.paint, b: 0.06 });
    table.box(w - 0.16, 0.05, d - 0.16, { p: [0, top - 0.05, 0], c: "#4fae62", f: F.clay, b: 0.02 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) =>
      table.cyl(0.09, 0.06, top - 0.17, { p: [x * (w / 2 - 0.2), 0, z * (d / 2 - 0.2)], c: C.wood, f: F.wood, b: 0.02, seg: 16 })
    );
    // A track across the middle, a hill and a few trees
    table.box(0.2, 0.012, d - 0.18, { p: [0, top - 0.006, 0], c: "#f0cf8b", f: F.clay, b: 0.005 });
    table.ball(0.2, { p: [0.12, top - 0.01, -0.55], s: [1.5, 0.42, 0.6], c: "#3f9854" });
    [[-0.34, -0.6, 0.22], [0.4, -0.61, 0.26], [0.12, -0.58, 0.3]].forEach(([x, z, h]) => {
      table.cyl(0.018, 0.022, 0.07, { p: [x, top, z], c: C.woodDark, f: F.wood, b: 0.004, seg: 8 });
      table.cyl(0.008, h * 0.42, h, { p: [x, top + 0.05, z], c: C.leafDark, f: F.paint, b: 0.008, seg: 12 });
    });
    // A tower with a flagpole behind each army
    [[-1, BLUE], [1, RED]].forEach(([side, c]) => {
      table.at([side * TOWER, top, -0.46], [0, 0, 0], () => {
        table.cyl(0.13, 0.15, 0.34, { c: C.paper, f: F.paint, b: 0.02, seg: 18 });
        table.cyl(0.17, 0.15, 0.07, { p: [0, 0.32, 0], c, f: F.paint, b: 0.015, seg: 18 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          table.box(0.06, 0.07, 0.06, { p: [Math.cos(a) * 0.135, 0.37, Math.sin(a) * 0.135], r: [0, -a, 0], c: C.paper, f: F.paint, b: 0.01 });
        }
        table.box(0.07, 0.13, 0.02, { p: [0, 0.03, 0.145], c: C.ink, f: F.paint, b: 0.006 });
        table.cyl(0.013, 0.013, 0.72, { p: [0, 0.36, 0], c: C.wood, f: F.wood, b: 0.004, seg: 8 });
        table.ball(0.03, { p: [0, 1.09, 0], c: C.marigold, f: F.metal });
      });
    });
  });

  const sword = new Kit();
  base(sword);
  person(sword);
  helmet(sword, 0.292);
  sword.cyl(0.078, 0.078, 0.022, { ...team, p: [0.066, 0.17, -0.045], r: [0, 0, -HALF], b: 0.007, seg: 16 });
  sword.ball(0.022, { p: [0.09, 0.17, -0.045], c: C.marigold, f: F.metal });
  sword.at([0.03, 0.2, 0.085], [0, 0, -0.42], () => {
    sword.box(0.024, 0.05, 0.024, { c: C.marigold, f: F.paint, b: 0.006 });
    sword.box(0.024, 0.016, 0.075, { p: [0, 0.045, 0], c: C.marigold, f: F.paint, b: 0.005 });
    sword.box(0.036, 0.21, 0.014, { p: [0, 0.055, 0], c: STEEL, f: F.metal, b: 0.005 });
  });

  const spear = new Kit();
  base(spear);
  person(spear);
  helmet(spear, 0.292);
  spear.box(0.024, 0.2, 0.13, { ...team, p: [0.075, 0.05, -0.035], b: 0.01 });
  spear.box(0.028, 0.2, 0.026, { p: [0.076, 0.05, -0.035], c: C.paper, f: F.paint, b: 0.008 });
  spear.at([-0.02, 0.05, 0.085], [0, 0, -0.38], () => {
    spear.cyl(0.011, 0.011, 0.44, { c: C.wood, f: F.wood, b: 0.003, seg: 7 });
    spear.cyl(0.002, 0.026, 0.085, { p: [0, 0.43, 0], c: STEEL, f: F.metal, b: 0.002, seg: 8 });
  });

  const archer = new Kit();
  base(archer);
  person(archer);
  archer.cyl(0.004, 0.062, 0.105, { ...team, p: [-0.012, 0.272, 0], r: [0, 0, 0.16], b: 0.004, seg: 12 });
  archer.box(0.13, 0.034, 0.034, { ...team, p: [0.085, 0.188, 0.045], b: 0.01 });
  archer.torus(0.145, 0.012, { p: [0.03, 0.205, 0.05], r: [0, 0, -1.15], c: C.marigold, f: F.paint }, 2.3);
  archer.cyl(0.006, 0.006, 0.23, { p: [-0.03, 0.205, 0.05], r: [0, 0, -HALF], c: C.paper, f: F.paint, b: 0.002, seg: 6 });
  archer.cyl(0.034, 0.03, 0.13, { p: [-0.07, 0.13, -0.02], r: [0, 0, 0.3], c: C.woodDark, f: F.wood, b: 0.008, seg: 10 });

  const horse = new Kit();
  const coat = { c: "#a8642f", f: F.paint };
  horse.box(0.36, 0.024, 0.15, { ...team, b: 0.01 });
  [[-0.1, 0.035], [-0.1, -0.035], [0.1, 0.035], [0.1, -0.035]].forEach(([x, z]) =>
    horse.box(0.036, 0.12, 0.034, { ...coat, p: [x, 0.02, z], b: 0.009 })
  );
  horse.box(0.29, 0.12, 0.115, { ...coat, p: [0, 0.12, 0], b: 0.04 });
  horse.box(0.12, 0.05, 0.13, { ...team, p: [-0.02, 0.2, 0], b: 0.018 });
  horse.box(0.085, 0.19, 0.07, { ...coat, p: [0.115, 0.17, 0], r: [0, 0, -0.5], b: 0.026 });
  horse.box(0.15, 0.07, 0.066, { ...coat, p: [0.24, 0.3, 0], r: [0, 0, -0.35], b: 0.024 });
  horse.box(0.03, 0.17, 0.024, { p: [0.09, 0.2, 0], r: [0, 0, -0.5], c: C.ink, f: F.paint, b: 0.008 });
  horse.box(0.036, 0.15, 0.03, { p: [-0.18, 0.08, 0], r: [0, 0, -0.3], c: C.ink, f: F.paint, b: 0.01 });
  horse.box(0.08, 0.125, 0.11, { ...team, p: [-0.02, 0.235, 0], b: 0.026 });
  horse.ball(0.046, { p: [-0.015, 0.4, 0], c: "#f6c08c" });
  helmet(horse, 0.436);
  horse.at([-0.08, 0.2, 0.085], [0, 0, -0.62], () => {
    horse.cyl(0.011, 0.011, 0.42, { c: C.wood, f: F.wood, b: 0.003, seg: 7 });
    horse.cyl(0.002, 0.028, 0.09, { p: [0, 0.41, 0], c: STEEL, f: F.metal, b: 0.002, seg: 8 });
  });

  // Cloth with a wave already in it; swinging it about the pole does the rest
  const flag = new Kit();
  const cloth = new THREE.Shape();
  const wave = (x) => Math.sin(x * 15) * 0.035 * Math.min(x * 5, 1);
  for (let i = 0; i <= 14; i++) cloth[i ? "lineTo" : "moveTo"](i * 0.034, wave(i * 0.034) + 0.007);
  for (let i = 14; i >= 0; i--) cloth.lineTo(i * 0.034, wave(i * 0.034) - 0.007);
  flag.extrude(cloth, 0.3, { ...team, r: [-HALF, 0, 0], b: 0 });

  return { table: table.build(), kinds: { sword: sword.build(), spear: spear.build(), archer: archer.build(), horse: horse.build() }, flag: flag.build() };
}

// Where everyone stands on the blue side; red is its mirror. step: how far they advance, at: when.
const FILE = [-0.4, -0.06, 0.28];
const RANKS = [
  ...FILE.map((z, i) => ({ kind: "spear", x: -0.36, z, step: i === 1 ? 0.12 : 0, at: 0 })),
  ...FILE.map((z, i) => ({ kind: "sword", x: -0.64, z: z + 0.08, step: i === 2 ? 0.16 : 0, at: 2.6 })),
  ...FILE.slice(0, 2).map((z) => ({ kind: "archer", x: -0.9, z: z + 0.02, step: 0, at: 0 })),
  { kind: "horse", x: -1.06, z: 0.24, step: 0.1, at: 5.3 },
  { kind: "horse", x: -0.86, z: 0.56, step: 0.34, at: 5 },
];
const CYCLE = 9;

const smooth = (a, b, t) => {
  const k = Math.min(Math.max((t - a) / (b - a), 0), 1);
  return k * k * (3 - 2 * k);
};

/** The instanced meshes, plus an update that moves them without allocating. */
export function createArmy(world, material) {
  const group = new THREE.Group();
  group.position.set(ARMY.p[0], ARMY.top, ARMY.p[2]);
  group.rotation.y = ARMY.ry;
  const colours = [new THREE.Color(BLUE), new THREE.Color(RED)];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  const make = (geometry, count) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const kinds = Object.entries(world.kinds).map(([kind, geometry]) => {
    const spots = RANKS.filter((r) => r.kind === kind);
    const mesh = make(geometry, spots.length * 2);
    spots.forEach((_, i) => [0, 1].forEach((side) => mesh.setColorAt(i * 2 + side, colours[side])));
    return { mesh, spots, horse: kind === "horse", size: new THREE.Vector3().setScalar(SIZE[kind]) };
  });
  const flags = make(world.flag, 2);
  [0, 1].forEach((side) => flags.setColorAt(side, colours[side]));

  const update = (t) => {
    for (let k = 0; k < kinds.length; k++) {
      const { mesh, spots, horse, size } = kinds[k];
      for (let i = 0; i < spots.length; i++) {
        const spot = spots[i];
        for (let side = 0; side < 2; side++) {
          const way = side ? -1 : 1;
          // Red answers a moment after blue
          const a = (((t - spot.at - side * 0.35) % CYCLE) + CYCLE) % CYCLE;
          const out = spot.step ? smooth(0, 1.1, a) - smooth(2.6, 3.7, a) : 0;
          const walking = out > 0.01 && out < 0.99 ? 1 : 0;
          const striking = out >= 0.99 ? 1 : 0;
          p.set((spot.x + out * spot.step) * way, walking * Math.abs(Math.sin(a * 9)) * 0.028, spot.z);
          e.set(0, side ? Math.PI : 0, horse ? walking * Math.sin(a * 9) * 0.12 : -striking * Math.max(0, Math.sin(a * 8)) * 0.22);
          m.compose(p, q.setFromEuler(e), size);
          mesh.setMatrixAt(i * 2 + side, m);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (let side = 0; side < 2; side++) {
      p.set(side ? TOWER : -TOWER, 0.74, -0.46);
      e.set(0, 0.12 + Math.sin(t * 2.1 + side * 1.7) * 0.26 + Math.sin(t * 5.3 + side) * 0.08, 0);
      m.compose(p, q.setFromEuler(e), one);
      flags.setMatrixAt(side, m);
    }
    flags.instanceMatrix.needsUpdate = true;
  };
  update(0);

  const dispose = () => [...kinds.map((k) => k.mesh), flags].forEach((mesh) => mesh.dispose());
  return { group, update, dispose };
}
