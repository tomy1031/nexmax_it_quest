import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Merged } from "@/three/planet/merge";
import { PLANET_RADIUS } from "@/three/planet/planet-layout";
import { loopRailPoint } from "@/three/planet/rail-path";
import { Bx } from "@/three/planet/prims";

/** 画質「軽い」と動きを減らす設定では、模型の電車は線路上に停車する。 */
export function LoopTrain({ still, low }: { still: boolean; low: boolean }) {
  const cars = useRef<Array<THREE.Group | null>>([]);
  const scratch = useMemo(
    () => ({
      here: new THREE.Vector3(),
      back: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      basis: new THREE.Matrix4(),
    }),
    [],
  );
  const tracks = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const n = low ? 76 : 128;
    const points: number[] = [];
    for (const rail of [-1, 1]) {
      for (let i = 0; i <= n; i += 1) {
        const phase = (i / n) * Math.PI * 2;
        loopRailPoint(phase, PLANET_RADIUS + 0.016, p);
        loopRailPoint(phase + 0.003, PLANET_RADIUS + 0.016, q);
        dir.subVectors(q, p).cross(p).normalize();
        p.addScaledVector(dir, rail * 0.032);
        if (i > 0 && i < n) points.push(p.x, p.y, p.z);
        points.push(p.x, p.y, p.z);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return geometry;
  }, [low]);
  useLayoutEffect(() => () => tracks.dispose(), [tracks]);

  const place = (elapsed: number) => {
    const { here, back, ahead, tangent, up, side, basis } = scratch;
    for (let i = 0; i < 3; i += 1) {
      const car = cars.current[i];
      if (!car) continue;
      const phase = 0.12 + elapsed * 0.28 - i * 0.15;
      const radius = PLANET_RADIUS + 0.064;
      loopRailPoint(phase, radius, here);
      loopRailPoint(phase - 0.003, radius, back);
      loopRailPoint(phase + 0.003, radius, ahead);
      up.copy(here).normalize();
      tangent.subVectors(ahead, back).normalize();
      side.crossVectors(tangent, up).normalize();
      basis.makeBasis(tangent, up, side);
      car.position.copy(here);
      car.quaternion.setFromRotationMatrix(basis);
    }
  };
  useLayoutEffect(() => place(0));
  useFrame(({ clock }) => {
    if (!still) place(clock.elapsedTime);
  });

  return (
    <>
      <lineSegments geometry={tracks} raycast={() => {}}>
        <lineBasicMaterial color="#7e8c97" />
      </lineSegments>
      {[0, 1, 2].map((i) => (
        <group
          key={i}
          ref={(el) => {
            cars.current[i] = el;
          }}
        >
          <Merged deps={[]}>
            <Bx p={[0, 0, 0]} s={[0.23, 0.085, 0.104]} c="#f8fbff" />
            <Bx p={[0, 0.042, 0]} s={[0.226, 0.012, 0.1]} c="#ec7a2f" />
            <Bx p={[0, 0.048, 0]} s={[0.222, 0.008, 0.066]} c="#e9eff3" />
            {[-0.06, 0.06].map((x) => (
              <Bx key={x} p={[x, 0.056, 0]} s={[0.055, 0.014, 0.04]} c="#a9b9c6" />
            ))}
            {[-1, 1].map((side) => (
              <group key={side}>
                <Bx p={[0, -0.009, side * 0.053]} s={[0.23, 0.022, 0.005]} c="#ec903f" />
                {[-0.071, 0, 0.071].map((x) => (
                  <Bx key={x} p={[x, 0.019, side * 0.053]} s={[0.048, 0.024, 0.006]} c="#6da2b7" />
                ))}
              </group>
            ))}
            {i === 0 && <Bx p={[0.117, 0.017, 0]} s={[0.006, 0.031, 0.076]} c="#608fa0" />}
          </Merged>
        </group>
      ))}
    </>
  );
}
