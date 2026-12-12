import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Season } from "@/lib/season";
import { MiniTree } from "@/three/planet/areas";
import { PLANET_RADIUS, surfaceTransform } from "@/three/planet/planet-layout";

/** 北極付近のミニチュア大阪城（パステルミントの瓦と金のしゃちほこ） */
export function OsakaCastleLandmark({ season }: { season: Season }) {
  const { position, quaternion } = useMemo(() => surfaceTransform(52, 4, PLANET_RADIUS - 0.03), []);
  const treeColor = season === "spring" ? "#ffc2df" : "#78d674";
  return (
    <group position={position} quaternion={quaternion}>
      {/* 石垣 */}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 0.16, 8]} />
        <meshStandardMaterial color="#d8d2c5" roughness={0.92} />
      </mesh>
      {/* 1層目 */}
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[0.3, 0.16, 0.3]} />
        <meshStandardMaterial color="#fffcf5" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.28, 0.09, 4]} />
        <meshStandardMaterial color="#58bfa0" roughness={0.75} />
      </mesh>
      {/* 2層目 */}
      <mesh position={[0, 0.39, 0]}>
        <boxGeometry args={[0.19, 0.12, 0.19]} />
        <meshStandardMaterial color="#fffcf5" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.48, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.19, 0.1, 4]} />
        <meshStandardMaterial color="#4cb596" roughness={0.75} />
      </mesh>
      {/* 金の飾り */}
      <mesh position={[0, 0.55, 0]}>
        <sphereGeometry args={[0.042, 8, 8]} />
        <meshStandardMaterial color="#ffd44f" roughness={0.4} />
      </mesh>
      <MiniTree position={[0.32, 0.02, 0.16]} color={treeColor} scale={0.85} />
      <MiniTree position={[-0.32, 0.02, -0.12]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** 大阪のシンボルのミニチュアタワー（通天閣イメージ） */
export function OsakaTowerLandmark() {
  const { position, quaternion } = useMemo(
    () => surfaceTransform(-44, 4, PLANET_RADIUS - 0.02),
    [],
  );
  return (
    <group position={position} quaternion={quaternion}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.08, 0.16, 0.32, 6]} />
        <meshStandardMaterial color="#ff9d8a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[0.17, 0.11, 0.17]} />
        <meshStandardMaterial color="#fff8e8" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.02, 0.06, 0.22, 8]} />
        <meshStandardMaterial color="#ff7a70" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.65, 0]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#ffe46b" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** ゆっくり回るパステル観覧車 */
export function FerrisWheelLandmark() {
  const { position, quaternion } = useMemo(
    () => surfaceTransform(-36, -68, PLANET_RADIUS - 0.02),
    [],
  );
  const wheelRef = useRef<THREE.Group>(null);
  useFrame((_, d) => {
    if (wheelRef.current) wheelRef.current.rotation.z += Math.min(d, 0.05) * 0.5;
  });
  const podColors = ["#ff9ec8", "#ffe47a", "#8ae6ff", "#98f0b8", "#d6b8ff", "#ffb88a"];
  return (
    <group position={position} quaternion={quaternion}>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.03, 0.1, 0.3, 6]} />
        <meshStandardMaterial color="#fff4df" roughness={0.85} />
      </mesh>
      <group ref={wheelRef} position={[0, 0.34, 0.04]}>
        <mesh>
          <torusGeometry args={[0.22, 0.02, 8, 24]} />
          <meshStandardMaterial color="#ffd56b" roughness={0.6} />
        </mesh>
        {podColors.map((col, i) => {
          const a = (i / podColors.length) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0]}>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color={col} roughness={0.7} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/** 惑星の赤道付近をぐるっと走るミニ大阪メトロ電車 */
export function OrbitingOsakaTrain() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.28;
  });
  const r = PLANET_RADIUS + 0.07;
  return (
    <group ref={ref} rotation={[0.38, 0, -0.22]}>
      <group position={[0, 0, r]}>
        <mesh>
          <boxGeometry args={[0.26, 0.1, 0.11]} />
          <meshStandardMaterial color="#f8fbff" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.058]}>
          <boxGeometry args={[0.26, 0.03, 0.01]} />
          <meshStandardMaterial color="#e84848" />
        </mesh>
      </group>
    </group>
  );
}

/** 球体いっぱいにパステルの家々・赤い鳥居・桜並木を散らしてにぎやかな大阪の星にする */
export function AmbientTownDetails({ season }: { season: Season }) {
  const treeColor =
    season === "spring"
      ? "#ffc4e0"
      : season === "summer"
        ? "#74d670"
        : season === "autumn"
          ? "#f5be3d"
          : "#edf4fa";
  const houses = useMemo(
    (): [number, number, string, string][] => [
      [18, 2, "#fff5df", "#ff8c78"],
      [-26, 56, "#f2f8ff", "#6db6f5"],
      [42, -98, "#fff4e6", "#f2a65a"],
      [40, 108, "#f0fbf4", "#5bc28c"],
      [-18, 128, "#f7f1ff", "#9b80e0"],
      [-24, -124, "#fff2f6", "#f07da0"],
      [26, -152, "#eef8ff", "#5fa8e6"],
      [14, -118, "#fff7e2", "#e88b52"],
    ],
    [],
  );
  const trees = useMemo(
    () => [
      [34, 34],
      [32, -28],
      [-28, 22],
      [-28, -22],
      [6, 58],
      [4, -62],
      [36, 136],
      [-34, 146],
      [-32, -142],
      [46, 168],
      [-48, 88],
      [-48, -110],
    ],
    [],
  );

  return (
    <group>
      {/* パステルのミニチュア住宅・お店 */}
      {houses.map(([lat, lon, wall, roof], i) => {
        const tf = surfaceTransform(lat, lon, PLANET_RADIUS - 0.02);
        return (
          <group key={`h-${i}`} position={tf.position} quaternion={tf.quaternion}>
            <mesh position={[0, 0.09, 0]}>
              <boxGeometry args={[0.17, 0.14, 0.15]} />
              <meshStandardMaterial color={wall} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[0.14, 0.09, 4]} />
              <meshStandardMaterial color={roof} roughness={0.75} />
            </mesh>
          </group>
        );
      })}
      {/* 季節の木・桜並木 */}
      {trees.map(([lat, lon], i) => {
        const tf = surfaceTransform(lat!, lon!, PLANET_RADIUS - 0.02);
        return (
          <group key={`t-${i}`} position={tf.position} quaternion={tf.quaternion}>
            <MiniTree position={[0, 0, 0]} color={treeColor} scale={0.9} />
          </group>
        );
      })}
    </group>
  );
}
