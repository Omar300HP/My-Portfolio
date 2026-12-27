// Two toy armies as instanced figures: one draw per unit type and side.
import * as THREE from "three";
import { bodyFragment, bodyVertex, contourFragment } from "./shaders";

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

export function createArmy(units, { keep, stand, raw, mat, depth }) {
  const dark = [], ring = [], paint = [];
  const bodyMat = keep(new THREE.ShaderMaterial({
    vertexShader: bodyVertex, fragmentShader: bodyFragment, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { ...raw, uHasMap: { value: 0 }, uMap: { value: null } },
  }));
  const ringMat = keep(new THREE.ShaderMaterial({
    vertexShader: bodyVertex, fragmentShader: contourFragment, uniforms: raw, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
  }));
  const groups = units.map((u) => {
    const g = keep(new THREE.BufferGeometry());
    const put = (name, arr, size) => g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    put("position", u.mesh.position, 3);
    put("normal", u.mesh.normal, 3);
    put("color", u.mesh.color, 3);
    put("aMat", u.mesh.mat, 2);
    put("aAo", u.mesh.ao, 1);
    g.setIndex(new THREE.BufferAttribute(u.mesh.index, 1));
    // The three looks of a figure share one set of positions.
    const where = new THREE.InstancedBufferAttribute(new Float32Array(u.places.length * 16), 16).setUsage(THREE.DynamicDrawUsage);
    const make = (material, order, list) => {
      const o = new THREE.InstancedMesh(g, material, u.places.length);
      o.instanceMatrix = where;
      keep(o);
      list.push(stand(o, order));
      return o;
    };
    const solid = make(mat, 1, paint);
    solid.castShadow = solid.receiveShadow = true;
    solid.customDepthMaterial = depth;
    make(bodyMat, 0, dark);
    make(ringMat, 6, ring);
    return { ...u, where };
  });

  // `gone` is how far each side has walked. Steps follow the walk, so scrolling back walks them back.
  // Nobody moves while it stays the same, so nothing is worked out or sent to the graphics card again.
  let walked = null;
  function march(gone = 0) {
    if (gone === walked) return;
    walked = gone;
    for (const g of groups) {
      const horse = g.kind === "rider";
      g.places.forEach(([x, z, dir, phase], i) => {
        const pace = gone * (horse ? 6.5 : 9) + phase;
        const walking = Math.min(1, gone * 6);
        const reach = horse ? gone * 1.12 : gone;
        const idle = Math.sin(phase) * 0.012;
        p.set(x + dir * reach, Math.abs(Math.sin(pace)) * (horse ? 0.11 : 0.06) * walking, z);
        e.set(Math.sin(pace) * 0.07 * walking, dir > 0 ? 0 : Math.PI, (horse ? Math.cos(pace) * 0.1 : -0.06) * walking + idle);
        m.compose(p, q.setFromEuler(e), one).toArray(g.where.array, i * 16);
      });
      g.where.needsUpdate = true;
    }
  }
  march();
  return { dark, ring, paint, march };
}
