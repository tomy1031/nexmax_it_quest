import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useRef } from "react";
import type * as THREE from "three";
import { plazaLook } from "@/lib/outfit";
import { useSettings, type AvatarConfig } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { NexmaxModel } from "@/three/Nexmax";

/**
 * ステージ選択画面のイラスト背景の上に、透過 3D キャンバスで
 * 自分のアバターとネクマックスを重ねて表示する部品。
 * クリックや「はじめる」ホバーで手を振ったりくるっと反応する。
 */
export function StageAvatarOverlay({
  avatar,
  motion,
  expression,
  onAvatarClick,
}: {
  avatar: AvatarConfig;
  motion: ChibiMotion;
  expression: Expression;
  onAvatarClick: () => void;
}) {
  const low = useSettings((s) => s.quality) === "low";

  return (
    <Canvas
      camera={{ position: [0.05, 1.15, 3.8], fov: 31, near: 0.1, far: 30 }}
      // 小さい 1まいの 絵なので、かるい でも ふちを なめらかに する
      dpr={low ? 1 : [1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
    >
      <ambientLight intensity={1.15} color="#fffdf8" />
      <hemisphereLight args={["#eefaff", "#b8ee88", 0.82]} />
      <directionalLight position={[3, 6, 6]} intensity={1.2} color="#fff9e8" />

      {/* プレイヤーの 3D アバター（金の台座の中央に足がしっかり乗る高さ） */}
      <group
        position={[-0.08, -0.78, 0]}
        rotation={[0, 0.22, 0]}
        scale={1.08}
        onClick={(e) => {
          e.stopPropagation();
          onAvatarClick();
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <Suspense fallback={null}>
          <Chibi
            detail="close"
            config={plazaLook(avatar)}
            motion={motion}
            expression={expression}
            probe
          />
        </Suspense>
      </group>

      {/* となりでふわふわ浮かぶ 3D ネクマックス */}
      <FloatingBuddy low={low} position={[0.68, 0.08, 0.1]} />
    </Canvas>
  );
}

function FloatingBuddy({ position, low }: { position: [number, number, number]; low: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.y = position[1] + Math.sin(t * 2.2) * 0.07;
    ref.current.rotation.y = -0.22 + Math.sin(t * 0.9) * 0.1;
  });
  return (
    <group ref={ref} position={position} scale={0.78}>
      <Suspense fallback={null}>
        <NexmaxModel motion="wave" face="happy" outline={!low} lightFace={low} />
      </Suspense>
    </group>
  );
}
