// Gets the graphics card ready without holding up the page. Drawing with a program that is still being
// compiled blocks until it is done, which on Direct3D takes seconds for this room. So every program is
// started early, from stand-in meshes, and nothing is drawn until the driver says they have all finished.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const breathe = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Waits, without blocking, until the graphics card has worked through everything sent to it so far. */
export async function drained(gl, stopped) {
  const c = gl.getContext();
  const fence = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0);
  c.flush();
  do await breathe(6);
  while (!stopped() && fence && c.getSyncParameter(fence, c.SYNC_STATUS) !== c.SIGNALED);
  if (fence) c.deleteSync(fence);
}

/**
 * Starts compiling what each job needs, one at a time. Every canvas on the page shares one queue to the
 * graphics card, so a pile of programs here would leave the other chapters waiting for their answers.
 */
async function start(gl, jobs, stopped) {
  const programs = new Set();
  for (const { object, scene, camera, target = null } of jobs) {
    if (stopped()) break;
    gl.setRenderTarget(target);
    const materials = gl.compile(object, camera, scene);
    gl.setRenderTarget(null);
    materials.forEach((m) => gl.properties.get(m).programs?.forEach((p) => programs.add(p)));
    await drained(gl, stopped);
  }
  return programs;
}

/** Waits for the programs, then reads their inputs one at a time, which is the part three.js does on first use. */
async function finish(gl, programs, stopped) {
  const waiting = new Set(programs);
  while (waiting.size && !stopped()) {
    waiting.forEach((p) => p.isReady() && waiting.delete(p));
    if (waiting.size) await breathe(12);
  }
  for (const program of programs) {
    await drained(gl, stopped);
    if (stopped()) return;
    program.getUniforms();
    program.getAttributes();
  }
}

// three.js writes a different shader for a mesh without normals, so each stand-in needs exactly the
// attributes of the real thing. Get one wrong and that program is compiled again, on the spot, at first draw.
const TOY = { position: 3, normal: 3, color: 3, aMat: 4 };
const PLAIN = { position: 3, normal: 3, uv: 2 };
const BARE = { position: 3 };

function standIn(material, shape, Type = THREE.Mesh) {
  const g = new THREE.BufferGeometry();
  Object.entries(shape).forEach(([name, size]) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(size * 3), size)));
  if (Type !== THREE.InstancedMesh) return new Type(g, material);
  const mesh = new Type(g, material, 1);
  mesh.setColorAt(0, new THREE.Color());
  return mesh;
}

/**
 * Compiles the whole room and bakes its light box. The lights must already be in the scene.
 * Resolves with the light box, which the caller disposes, or null if it was stopped.
 */
export async function warmPrograms({ gl, scene, camera, kit, stopped }) {
  const pmrem = new THREE.PMREMGenerator(gl);
  const studio = new RoomEnvironment();
  // The filter that turns the light box into reflections is the slowest shader of all. three.js only offers
  // to compile it on the spot, so reach in for it; if a later version moves it, that is what happens instead.
  let blank = null;
  if (pmrem._setSize && pmrem._allocateTargets) {
    pmrem._setSize(256);
    blank = pmrem._allocateTargets();
    scene.environment = blank.texture; // same shape as the real one, so the room compiles against it
  }
  const cube = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
  const flat = new THREE.OrthographicCamera();
  const depthTarget = new THREE.WebGLRenderTarget(4, 4);
  const depth = () => new THREE.MeshDepthMaterial({ side: THREE.BackSide });
  const own = [depth(), depth(), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false })];
  const { mats, tooth } = kit;

  const roomJobs = [
    [tooth.body, { position: 3, normal: 3 }], [mats.room, TOY], [mats.print, TOY], [mats.army, TOY, THREE.InstancedMesh],
    [kit.glass, PLAIN], [kit.paperMat, PLAIN], [kit.scannerMat, PLAIN], [kit.underMat, PLAIN], [kit.scanMat, PLAIN], [kit.skyMat, PLAIN],
    [kit.beamMat, { position: 3, aT: 1 }], [kit.haloMat, { position: 3, aSize: 1, color: 3 }, THREE.Points],
    [tooth.wire, BARE, THREE.LineSegments], [tooth.dots, BARE, THREE.Points],
  ].map(([material, shape, Type]) => ({ object: standIn(material, shape, Type), scene, camera }));
  roomJobs.push(
    { object: kit.blots, scene, camera },
    { object: standIn(own[0], TOY), scene, camera, target: depthTarget },
    { object: standIn(own[1], TOY, THREE.InstancedMesh), scene, camera, target: depthTarget }
  );
  const PLANES = { position: 3, uv: 2, faceIndex: 1 };
  const studioJobs = blank ? [
    { object: standIn(pmrem._ggxMaterial, PLANES), camera: flat, target: blank },
    { object: standIn(pmrem._blurMaterial, PLANES), camera: flat, target: blank },
    { object: studio, camera: cube, target: blank },
    { object: standIn(own[2], PLAIN), camera: cube, target: blank },
  ] : [];

  const studioPrograms = await start(gl, studioJobs, stopped);
  const roomPrograms = await start(gl, roomJobs, stopped);
  await finish(gl, studioPrograms, stopped);
  let lightBox = null;
  if (!stopped()) {
    lightBox = pmrem.fromScene(studio, 0.04);
    scene.environment = lightBox.texture;
  }
  await finish(gl, roomPrograms, stopped);

  studio.dispose();
  pmrem.dispose();
  blank?.dispose();
  depthTarget.dispose();
  return { lightBox, release: () => own.forEach((m) => m.dispose()) };
}

const BATCH = 90000; // vertices sent per step

/** Sends every mesh to the graphics card a little at a time, drawing each one once behind the still picture. */
export async function warmMeshes({ gl, scene, camera, lights, stopped }) {
  const meshes = [];
  scene.traverseVisible((o) => {
    if ((o.isMesh || o.isPoints || o.isLine) && o.geometry) meshes.push(o);
  });
  const was = meshes.map((o) => o.frustumCulled);
  meshes.forEach((o) => { o.visible = false; });
  const draw = () => {
    lights.forEach((l) => { l.shadow.needsUpdate = true; });
    gl.render(scene, camera);
  };
  draw();
  for (let i = 0; i < meshes.length && !stopped();) {
    await drained(gl, stopped);
    if (stopped()) break;
    const batch = [];
    for (let n = 0; i < meshes.length && (!n || n + meshes[i].geometry.attributes.position.count < BATCH); i++) {
      n += meshes[i].geometry.attributes.position.count;
      batch.push(meshes[i]);
    }
    batch.forEach((o) => { o.visible = true; o.frustumCulled = false; });
    draw();
    batch.forEach((o) => { o.visible = false; });
  }
  meshes.forEach((o, i) => { o.visible = true; o.frustumCulled = was[i]; });
}
