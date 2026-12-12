import { useMemo } from "react";
import { PLANET_RADIUS, surfaceTransform } from "@/three/planet/planet-layout";

/** 奈良の 春日の 赤い 小さな 鳥居（16,122） */
export function KasugaTorii() {
  const torii = useMemo(() => surfaceTransform(16, 122, PLANET_RADIUS - 0.02), []);
  return (
    <group position={torii.position} quaternion={torii.quaternion}>
      <mesh position={[-0.08, 0.11, 0]}>
        <cylinderGeometry args={[0.016, 0.018, 0.22, 6]} />
        <meshStandardMaterial color="#e84f45" />
      </mesh>
      <mesh position={[0.08, 0.11, 0]}>
        <cylinderGeometry args={[0.016, 0.018, 0.22, 6]} />
        <meshStandardMaterial color="#e84f45" />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[0.26, 0.032, 0.04]} />
        <meshStandardMaterial color="#e84f45" />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.2, 0.02, 0.03]} />
        <meshStandardMaterial color="#e84f45" />
      </mesh>
    </group>
  );
}
