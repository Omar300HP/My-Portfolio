import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildScenery, createGroundMaterial, createSkyMaterial } from "./scenery";

export const HORIZON = "#fcc862";
const REACH = 60; // half the width of the area that receives shadows

// The place: painted ground, camps and woods outside the fighting area, a
// marigold backdrop, one warm key light whose soft shadow covers the whole field.
export default function Battlefield({ quality }) {
  const { gl, scene } = useThree();
  const stage = useMemo(() => {
    const target = new THREE.Object3D();
    return {
      ground: createGroundMaterial(),
      sky: createSkyMaterial(HORIZON),
      scenery: buildScenery(quality.detail),
      solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      target,
    };
  }, [quality]);
  useEffect(
    () => () => {
      stage.ground.dispose();
      stage.sky.dispose();
      stage.scenery.dispose();
      stage.solid.dispose();
    },
    [stage],
  );

  // Studio light box, so steel helmets and brass have something to reflect
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const light = generator.fromScene(room, 0.04);
    scene.environment = light.texture;
    scene.environmentIntensity = 0.38;
    room.dispose();
    generator.dispose();
    return () => {
      scene.environment = null;
      light.dispose();
    };
  }, [gl, scene]);

  return (
    <>
      <fog attach="fog" args={[HORIZON, 95, 235]} />
      <hemisphereLight args={["#fff1d2", "#7f8c4a", 0.55]} />
      <directionalLight
        position={[-46, 74, 34]}
        target={stage.target}
        intensity={3.1}
        color="#ffe6bd"
        castShadow
        shadow-mapSize={[quality.shadow, quality.shadow]}
        shadow-camera-left={-REACH}
        shadow-camera-right={REACH}
        shadow-camera-top={REACH}
        shadow-camera-bottom={-REACH}
        shadow-camera-near={10}
        shadow-camera-far={190}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-radius={2.6}
      />
      <directionalLight position={[50, 26, -40]} intensity={0.45} color="#9db4ff" />
      <primitive object={stage.target} />
      <mesh rotation-x={-Math.PI / 2} material={stage.ground} receiveShadow>
        <circleGeometry args={[420, 64]} />
      </mesh>
      <mesh geometry={stage.scenery} material={stage.solid} castShadow receiveShadow />
      <mesh material={stage.sky} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[430, 32, 16]} />
      </mesh>
    </>
  );
}
