// Geometry in and out of a worker as plain typed arrays, so nothing is copied on the way.
import * as THREE from "three";

/** Runs in the worker. Bounds are worked out here too, because the page would otherwise do it on first draw. */
export function pack(value, buffers) {
  if (!value || typeof value !== "object") return value;
  if (value.isBufferGeometry) {
    if (!value.boundingSphere) value.computeBoundingSphere();
    const attributes = Object.entries(value.attributes).map(([name, a]) => {
      buffers.add(a.array.buffer);
      return [name, a.array, a.itemSize, a.normalized];
    });
    if (value.index) buffers.add(value.index.array.buffer);
    const { center, radius } = value.boundingSphere;
    return { attributes, index: value.index?.array, cast: value.userData.cast, sphere: [...center.toArray(), radius] };
  }
  if (Array.isArray(value)) return value.map((v) => pack(v, buffers));
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, pack(v, buffers)]));
}

export function unpack(value) {
  if (!value || typeof value !== "object" || value.isBufferGeometry) return value;
  if (value.sphere) {
    const g = new THREE.BufferGeometry();
    value.attributes.forEach(([name, array, size, normalized]) => g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized)));
    if (value.index) g.setIndex(new THREE.BufferAttribute(value.index, 1));
    if (value.cast !== undefined) g.userData.cast = value.cast;
    const [x, y, z, radius] = value.sphere;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), radius);
    return g;
  }
  if (Array.isArray(value)) return typeof value[0] === "object" ? value.map(unpack) : value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, unpack(v)]));
}
