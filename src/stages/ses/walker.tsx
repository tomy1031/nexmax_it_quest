import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import type { AvatarConfig } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";

/** SES の 場面で 決まった 点を 順に 歩く 人（ロビー・30階の オフィス）。 */

export interface Route {
  /** 変わるたびに 歩き直す。 */
  key: number;
  pts: [number, number][];
  /** 着いたら 向く 向き。 */
  face: number;
  /** はじめの 位置（はじめて 出る とき。あとから 付けると、そこへ 一気に 動いて から 歩く）。 */
  start?: [number, number];
  fast?: boolean;
  onEnd?: () => void;
}

/** 決まった 点を 順に 歩く 人（着いたら face を 向く）。 */
export function Walker({
  look,
  start,
  startYaw,
  route,
  talking,
  chest,
}: {
  look: AvatarConfig;
  start: [number, number];
  startYaw: number;
  route: Route;
  talking: boolean;
  chest?: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const pos = useRef(new THREE.Vector3(start[0], 0, start[1]));
  const yaw = useRef(startYaw);
  const idx = useRef(0);
  const ended = useRef(true);
  const motion = useRef<ChibiMotion>("idle");
  const routeRef = useRef(route);
  const talkRef = useRef(talking);
  useEffect(() => {
    talkRef.current = talking;
  }, [talking]);

  useEffect(() => {
    routeRef.current = route;
    if (route.start) {
      pos.current.set(route.start[0], 0, route.start[1]);
      if (route.pts.length === 0) yaw.current = route.face;
    }
    idx.current = 0;
    ended.current = route.pts.length === 0;
    // key が 変わった ときだけ 歩き直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.key]);

  useFrame((_, rawDt) => {
    const g = ref.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const r = routeRef.current;
    if (!ended.current) {
      const target = r.pts[idx.current];
      if (target) {
        const dx = target[0] - pos.current.x;
        const dz = target[1] - pos.current.z;
        const d = Math.hypot(dx, dz);
        const step = (r.fast ? 2.0 : 1.4) * dt;
        if (d <= step) {
          pos.current.set(target[0], 0, target[1]);
          idx.current += 1;
        } else {
          pos.current.x += (dx / d) * step;
          pos.current.z += (dz / d) * step;
          yaw.current = Math.atan2(dx, dz);
        }
      }
      if (idx.current >= r.pts.length) {
        ended.current = true;
        r.onEnd?.();
      }
    } else {
      // 着いたら ゆっくり face を 向く
      let d = r.face - yaw.current;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw.current += d * Math.min(1, dt * 6);
    }
    motion.current = !ended.current ? "walk" : talkRef.current ? "talking" : "idle";
    g.position.copy(pos.current);
    g.rotation.y = yaw.current;
  });

  return (
    <group ref={ref} position={[start[0], 0, start[1]]} rotation={[0, startYaw, 0]}>
      <Suspense fallback={null}>
        <Chibi config={look} motionRef={motion} expression="happy" chest={chest} />
      </Suspense>
    </group>
  );
}
