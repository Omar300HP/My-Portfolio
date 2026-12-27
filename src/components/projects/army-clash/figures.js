import * as THREE from "three";
import { STATS, TYPE_NAMES } from "@/lib/army-clash";
import {
  ARMY_PALETTES,
  UNIT_INSTANCE_ATTRIBUTES,
  buildUnitGeometries,
  createUnitDepthMaterial,
  createUnitMaterial,
} from "./units";
import { FIELD, UNIT_CAP } from "./ui-data";

const CAVALRY = 3;
const ARCHER = 2;
const FALL = 0.55; // seconds from upright to flat
const LIE = 5; // seconds a fallen toy stays on the field
const SINK = 0.8;
const EDGE = FIELD * 0.85; // how far out the camera goes along
const DEATH_TIME = FALL + LIE + SINK;

// Radians of leg swing per unit of ground covered
const STRIDE = [3.3, 3.4, 3.3, 1.45];
const RIM = [0.45, 0.45, 0.42, 0.5];

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Draws the simulation as toy soldiers: one InstancedMesh per army and type.
// It only reads the simulation. Everything a figure does on screen (gait, blow,
// bow draw, rout, topple) is worked out here from positions, cooldowns, targets
// and health, then posed on the GPU by the shader in units.js.
export class Figures {
  constructor({ detail, armies }) {
    this.time = { value: 0 };
    this.group = new THREE.Group();
    this.meshes = [];
    const geometries = buildUnitGeometries({ detail });
    armies.forEach((army) =>
      TYPE_NAMES.forEach((type) => {
        const source = geometries[type];
        const { joints } = source.userData;
        // The two armies share the vertex buffers and own their instance data
        const geometry = new THREE.BufferGeometry();
        geometry.index = source.index;
        Object.assign(geometry.attributes, source.attributes);
        geometry.boundingSphere = source.boundingSphere;
        Object.entries(UNIT_INSTANCE_ATTRIBUTES).forEach(([name, size]) =>
          geometry.setAttribute(
            name,
            new THREE.InstancedBufferAttribute(new Float32Array(UNIT_CAP * size), size).setUsage(THREE.DynamicDrawUsage),
          ),
        );
        const mesh = new THREE.InstancedMesh(geometry, createUnitMaterial(type, ARMY_PALETTES[army], joints, this.time), UNIT_CAP);
        mesh.customDepthMaterial = createUnitDepthMaterial(type, joints, this.time);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.meshes.push(mesh);
        this.group.add(mesh);
      }),
    );
    this.object = new THREE.Object3D();
    this.tilt = new THREE.Quaternion();
    this.axis = new THREE.Vector3();
    this.sim = null;
  }

  // Per-unit display state, rebuilt only when a new simulation arrives.
  adopt(sim) {
    const { n, posX, posZ, yaw } = sim.world;
    this.sim = sim;
    this.fromX = Float32Array.from(posX);
    this.fromZ = Float32Array.from(posZ);
    this.shownX = Float32Array.from(posX);
    this.shownZ = Float32Array.from(posZ);
    this.shownYaw = Float32Array.from(yaw);
    this.shownHp = new Float32Array(n).fill(1);
    this.gait = new Float32Array(n);
    this.move = new Float32Array(n);
    this.fight = new Float32Array(n);
    this.rout = new Float32Array(n);
    this.seed = new Float32Array(n);
    this.fall = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.seed[i] = (i * 0.6180339) % 1;
      this.gait[i] = this.seed[i] * 6.28;
      this.fall[i] = this.seed[i] * 7 - 3.5;
    }
  }

  /** Call right before each tick, so frames can be drawn between two ticks. */
  remember(sim) {
    if (this.sim !== sim) this.adopt(sim);
    this.fromX.set(sim.world.posX);
    this.fromZ.set(sim.world.posZ);
  }

  /** dt runs on battle time (slowed in the climax); blend is the position between two ticks. */
  update(sim, clocks, dt, elapsed, blend, onDust) {
    this.time.value = elapsed;
    const { meshes, object } = this;
    for (let m = 0; m < meshes.length; m++) meshes[m].count = 0;
    if (!sim) return;
    if (this.sim !== sim) this.adopt(sim);

    const { n, posX, posZ, hp, maxHp, team, type, alive, fleeing, yaw, cd, target } = sim.world;
    const step = Math.max(dt, 1e-4);
    const kMove = ease(9, dt);
    const kFight = ease(8, dt);
    const kTurn = ease(11, dt);
    const kSlow = ease(5, dt);

    for (let i = 0; i < n; i++) {
      const kind = type[i];
      const mesh = meshes[team[i] * TYPE_NAMES.length + kind];
      const x = this.fromX[i] + (posX[i] - this.fromX[i]) * blend;
      const z = this.fromZ[i] + (posZ[i] - this.fromZ[i]) * blend;
      const covered = Math.hypot(x - this.shownX[i], z - this.shownZ[i]);
      this.shownX[i] = x;
      this.shownZ[i] = z;

      let down = 0;
      let sink = 0;
      if (alive[i]) {
        let turn = (yaw[i] - this.shownYaw[i]) % (Math.PI * 2);
        if (turn > Math.PI) turn -= Math.PI * 2;
        else if (turn < -Math.PI) turn += Math.PI * 2;
        this.shownYaw[i] += turn * kTurn;
        const pace = clamp01(covered / step / (STATS.speed[kind] * 0.9));
        this.move[i] += ((pace < 0.08 ? 0 : pace) - this.move[i]) * kMove;
        this.gait[i] += covered * STRIDE[kind];
        this.rout[i] += (fleeing[i] - this.rout[i]) * kSlow;

        const t = target[i];
        let engaged = 0;
        if (t >= 0 && alive[t] && !fleeing[i] && sim.step > 0) {
          const reach = STATS.range[kind] * (kind === ARCHER ? 1 : 1.25);
          const dx = posX[t] - posX[i];
          const dz = posZ[t] - posZ[i];
          if (dx * dx + dz * dz < reach * reach) engaged = 1;
        }
        this.fight[i] += (engaged - this.fight[i]) * kFight;
        if (kind === CAVALRY && this.move[i] > 0.7) onDust(x, z, 0.75, dt * 5);
        else if (this.rout[i] > 0.5) onDust(x, z, 0.4, dt * 0.8);
      } else {
        // Knocked over: the toy tips about the edge of its stand, rattles, lies
        // there for a while and is then taken off the table.
        const was = clocks[i];
        clocks[i] = was < 0 ? 0 : was + dt;
        const c = clocks[i];
        if (c > DEATH_TIME) continue;
        if (was < FALL && c >= FALL) onDust(x, z, 0.65, 3);
        const f = Math.min(1, c / FALL);
        const rattle = c > FALL ? Math.abs(Math.sin((c - FALL) * 13)) * Math.exp(-(c - FALL) * 9) * 0.16 : 0;
        down = f * f * 1.66 - rattle;
        sink = clamp01((c - FALL - LIE) / SINK);
        this.move[i] *= 1 - kMove;
        this.fight[i] *= 1 - kFight;
        this.rout[i] *= 1 - kSlow;
      }
      this.shownHp[i] += (clamp01(hp[i] / maxHp[i]) - this.shownHp[i]) * kSlow;

      object.position.set(x, 0, z);
      object.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.shownYaw[i]);
      if (down > 0) {
        // Infantry falls any way but forwards; a horse always goes over on its side
        const side = this.fall[i] < 0 ? -1 : 1;
        const way = this.shownYaw[i] + (kind === CAVALRY ? side * 1.57 : Math.PI + this.fall[i] * 0.5);
        const dx = Math.sin(way);
        const dz = Math.cos(way);
        const rim = RIM[kind];
        const s = Math.sin(down) * rim;
        const c = (1 - Math.cos(down)) * rim;
        object.quaternion.premultiply(this.tilt.setFromAxisAngle(this.axis.set(dz, 0, -dx), down));
        object.position.set(x + dx * c, s - sink * sink * 1.1, z + dz * c);
      }
      object.updateMatrix();

      const at = mesh.count++;
      object.matrix.toArray(mesh.instanceMatrix.array, at * 16);
      const a = mesh.geometry.attributes.iMove.array;
      const b = mesh.geometry.attributes.iState.array;
      const o = at * 4;
      a[o] = this.gait[i] % (Math.PI * 2);
      a[o + 1] = this.move[i];
      a[o + 2] = this.fight[i];
      a[o + 3] = 1 - clamp01(cd[i] / STATS.cooldown[kind]);
      b[o] = this.shownHp[i];
      b[o + 1] = this.seed[i];
      b[o + 2] = this.rout[i];
    }

    for (let m = 0; m < meshes.length; m++) {
      const mesh = meshes[m];
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.iMove.needsUpdate = true;
      mesh.geometry.attributes.iState.needsUpdate = true;
    }
  }

  /**
   * Moves `spot` to the middle of the melee nearest to it. sim.fight averages every
   * hit, so with two fights going on it points at the empty ground between them;
   * the camera wants one of them. Once the battle is decided it goes along with the
   * nearest runaways instead, up to the edge of the field.
   */
  followMelee(sim, spot, dt) {
    const { n, type, alive, fleeing } = sim.world;
    const decided = sim.isOver();
    let sum = 0;
    let sx = 0;
    let sz = 0;
    let near = Infinity;
    let nearest = -1;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      if (decided ? !fleeing[i] : type[i] === ARCHER || this.fight[i] < 0.5) continue;
      const dx = this.shownX[i] - spot.x;
      const dz = this.shownZ[i] - spot.z;
      const d = dx * dx + dz * dz;
      if (d < near) {
        near = d;
        nearest = i;
      }
      const w = Math.exp(-d / 130);
      sum += w;
      sx += this.shownX[i] * w;
      sz += this.shownZ[i] * w;
    }
    if (nearest < 0) return;
    const far = sum < 1.5;
    const k = ease(far ? 6 : 2, dt);
    const x = far ? this.shownX[nearest] : sx / sum;
    const z = far ? this.shownZ[nearest] : sz / sum;
    spot.x += (Math.max(-EDGE, Math.min(EDGE, x)) - spot.x) * k;
    spot.z += (Math.max(-EDGE, Math.min(EDGE, z)) - spot.z) * k;
  }

  dispose() {
    this.meshes.forEach((mesh) => {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.customDepthMaterial.dispose();
      mesh.dispose();
    });
  }
}

const PUFFS = 140;

// Dense in the middle, gone at the rim
function cotton() {
  const material = new THREE.MeshLambertMaterial({ color: "#f6e4b8", transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float core = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      diffuseColor.a = smoothstep(0.05, 0.95, core) * 0.6;
      #include <opaque_fragment>`,
    );
  };
  return material;
}

// Little cotton puffs behind hooves and under falling toys, one draw call.
export class Dust {
  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 2),
      cotton(),
      PUFFS,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.data = new Float32Array(PUFFS * 5); // x, z, size, age, drift
    for (let i = 0; i < PUFFS; i++) this.data[i * 5 + 3] = 9;
    this.next = 0;
    this.matrix = new THREE.Matrix4();
    this.emit = this.emit.bind(this);
  }

  /** `chance` is the expected number of puffs; above 1 it emits that many at once. */
  emit(x, z, size, chance) {
    for (let left = chance; left > 0; left--) {
      if (left < 1 && Math.random() > left) return;
      const o = this.next * 5;
      this.next = (this.next + 1) % PUFFS;
      this.data[o] = x + (Math.random() - 0.5) * 0.9;
      this.data[o + 1] = z + (Math.random() - 0.5) * 0.9;
      this.data[o + 2] = size * (0.45 + Math.random() * 0.45);
      this.data[o + 3] = 0;
      this.data[o + 4] = Math.random();
    }
  }

  update(dt) {
    let count = 0;
    for (let i = 0; i < PUFFS; i++) {
      const o = i * 5;
      const age = this.data[o + 3];
      if (age > 1) continue;
      this.data[o + 3] = age + dt * 1.25;
      const size = this.data[o + 2] * Math.min(1, age * 6) * (1 - age * age);
      this.matrix.makeScale(size * 1.15, size * 0.85, size);
      this.matrix.setPosition(this.data[o] + (this.data[o + 4] - 0.5) * age, 0.1 + age * (0.4 + this.data[o + 4] * 0.5), this.data[o + 1]);
      this.mesh.setMatrixAt(count++, this.matrix);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
