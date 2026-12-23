import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { FLAT } from "@/factory/kit";

const URL = `${import.meta.env.BASE_URL}models/nara/deer.glb`;

/** 奈良の 鹿の 大きさ（もとの 模型は 大きい 種類の 鹿なので 小さく する）。 */
const SCALE = 0.66;

export interface DeerState {
  /** 行きたい 所（ここまで 歩く）。 */
  to: [number, number];
  /** 着いた あとの 向き。 */
  yaw: number;
  /** おじぎを 始めた 時（performance.now()）。 */
  bowAt: number;
  /** せんべいを 食べ始めた 時。 */
  eatAt: number;
}

/**
 * 奈良公園の 鹿（polyfork の Deer。骨と「歩く・立つ」の 動きが 入って いる）。
 * 首の 骨を 動かして、おじぎ・食べる・草を 食べる（grazing）を 作る。state は 場面が 書きかえる（React を 通さない）。
 */
export function Deer({
  start,
  yaw = 0,
  state,
  grazing = false,
  size = 1,
  phase = 0,
}: {
  start: [number, number];
  yaw?: number;
  state?: React.RefObject<DeerState>;
  grazing?: boolean;
  size?: number;
  phase?: number;
}) {
  const gltf = useGLTF(URL);
  const root = useRef<THREE.Group>(null);
  const obj = useMemo(() => {
    const o = cloneSkinned(gltf.scene);
    o.traverse((c) => {
      const m = c as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.material = FLAT;
        // 首を 曲げても 消えない（はじめの 形で 見えるかを 決めない）
        m.frustumCulled = false;
      }
    });
    return o;
  }, [gltf]);
  const bones = useMemo(
    () => ({
      neck: obj.getObjectByName("Neck"),
      head: obj.getObjectByName("Head"),
      tail: obj.getObjectByName("Tail"),
    }),
    [obj],
  );
  const { actions } = useAnimations(gltf.animations, root);
  useEffect(() => {
    const idle = actions.Idle;
    const walk = actions.Walk;
    idle?.play();
    if (idle) idle.time = phase * 1.7;
    walk?.play();
    walk?.setEffectiveWeight(0);
    return () => {
      idle?.stop();
      walk?.stop();
    };
  }, [actions, phase]);

  const gait = useRef(0);
  const neckNow = useRef(0);
  // 動き（mixer）が 骨を 書いた あとに 首を 足すので、useAnimations より 後ろに 置く
  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const s = state?.current;
    let moving = false;
    let want = s ? s.yaw : yaw;
    if (s) {
      const dx = s.to[0] - g.position.x;
      const dz = s.to[1] - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.04) {
        const v = Math.min(d, Math.min(dt, 0.1) * 1.5);
        g.position.x += (dx / d) * v;
        g.position.z += (dz / d) * v;
        want = Math.atan2(dx, dz);
        moving = true;
      }
    }
    let diff = want - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 5);
    gait.current += ((moving ? 1 : 0) - gait.current) * Math.min(1, dt * 7);
    actions.Walk?.setEffectiveWeight(gait.current);
    actions.Idle?.setEffectiveWeight(1 - gait.current);

    // 首: おじぎ（1.4秒）・食べる（口を 前へ 出して 上下）・草を 食べる（下げた まま）
    const now = performance.now();
    let down = 0;
    let chew = 0;
    if (s) {
      const b = (now - s.bowAt) / 1400;
      if (b > 0 && b < 1) down = Math.sin(b * Math.PI) * 1.05;
      const e = (now - s.eatAt) / 1500;
      if (e > 0 && e < 1) {
        down = Math.max(down, 0.35);
        chew = Math.sin(e * 40) * 0.08;
      }
    }
    if (grazing) {
      const c = Math.sin(clock.elapsedTime * 0.35 + phase * 6);
      down = c > -0.35 ? 1.45 : 0.1;
    }
    neckNow.current += (down - neckNow.current) * Math.min(1, dt * 7);
    bones.neck?.rotateX(neckNow.current);
    bones.head?.rotateX(neckNow.current * 0.35 + chew);
    bones.tail?.rotateY(Math.sin(clock.elapsedTime * 7 + phase * 9) * 0.25);
  });

  return (
    <group ref={root} position={[start[0], 0, start[1]]} rotation={[0, yaw, 0]}>
      <primitive object={obj} scale={SCALE * size} />
    </group>
  );
}
