import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useRef } from "react";
import * as THREE from "three";
import { JpProp } from "@/factory/jp-props";
import { lookOf } from "@/stages/stage2/compe-parts";
import { Chibi } from "@/three/Chibi";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";

/**
 * 店からの ビデオの 絵（docs/design/28_予約のページ.md §9。絵が できるまでの 仮。青山の 店の 中）。
 * 1つの 部屋を、場面ごとに ちがう カメラで 写す: s1 店の 中 ／ s2 電話 ／ s3 抹茶 ／ s4 顔 ／ s5 お客さま。
 */
const SHOTS: Record<string, { from: [number, number, number]; to: [number, number, number] }> = {
  s1: { from: [0.25, 1.5, 3.0], to: [0.1, 1.05, 0] },
  s2: { from: [1.1, 1.35, 1.75], to: [0.72, 0.88, 0.62] },
  s3: { from: [-0.35, 1.45, 1.75], to: [-0.4, 0.85, 0.6] },
  s4: { from: [0, 1.5, 2.1], to: [0, 1.25, 0] },
  s5: { from: [-1.35, 1.65, 3.7], to: [-1.45, 0.72, 1.1] },
};
const OGAWA = lookOf("ogawa");
const GUESTS: AvatarConfig[] = [
  { ...DEFAULT_AVATAR, bag: false, bagStyle: "none" },
  {
    ...DEFAULT_AVATAR,
    figure: "f",
    hairStyle: "long",
    hair: "#5a3822",

    bag: false,
    bagStyle: "none",
  },
];

/** ゆっくり 近づく カメラ（場面が 変わったら、すぐ その 場所へ）。 */
function Cam({ scene }: { scene: string }) {
  const camera = useThree((s) => s.camera);
  const at = useRef({ scene: "", t: 0 });
  useFrame((_, dt) => {
    if (at.current.scene !== scene) at.current = { scene, t: 0 };
    at.current.t += dt;
    const shot = SHOTS[scene] ?? SHOTS.s1!;
    const k = 1 - Math.min(0.08, at.current.t * 0.012);
    camera.position.set(
      shot.to[0] + (shot.from[0] - shot.to[0]) * k,
      shot.to[1] + (shot.from[1] - shot.to[1]) * k,
      shot.to[2] + (shot.from[2] - shot.to[2]) * k,
    );
    camera.lookAt(...shot.to);
  });
  return null;
}

/** 茶せん（抹茶を 点てる 道具）。s3 では 回して 点てる。 */
function Chasen({ on }: { on: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime * 7;
    g.position.set(on ? Math.sin(t) * 0.035 : 0.24, on ? 0.12 : 0.05, on ? Math.cos(t) * 0.02 : 0);
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.1, 12]} />
        <meshStandardMaterial color="#d9b77c" />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.026, 0.045, 0.09, 14, 1, true]} />
        <meshStandardMaterial color="#e8cf9c" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** 抹茶の 茶わん。 */
function Matcha() {
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.12, 0.075, 0.12, 24, 1, true]} />
        <meshStandardMaterial color="#5b4a42" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.076, 0.07, 0.01, 24]} />
        <meshStandardMaterial color="#5b4a42" />
      </mesh>
      <mesh position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.105, 0.1, 0.01, 24]} />
        <meshStandardMaterial color="#7fae3f" />
      </mesh>
    </group>
  );
}

/** 店の 電話（置いた まま）。 */
function Denwa() {
  return (
    <group>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[0.26, 0.08, 0.24]} />
        <meshStandardMaterial color="#3d4148" />
      </mesh>
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2].map((c) => (
          <mesh key={`${r}${c}`} position={[0.01 + c * 0.04, 0.085, -0.05 + r * 0.04]}>
            <boxGeometry args={[0.028, 0.012, 0.026]} />
            <meshStandardMaterial color="#f1f1ee" />
          </mesh>
        )),
      )}
      {/* 受話器 */}
      <group position={[-0.08, 0.1, 0]}>
        <mesh>
          <boxGeometry args={[0.05, 0.035, 0.24]} />
          <meshStandardMaterial color="#23262b" />
        </mesh>
        {[-0.1, 0.1].map((z) => (
          <mesh key={z} position={[0, -0.012, z]}>
            <boxGeometry args={[0.062, 0.05, 0.05]} />
            <meshStandardMaterial color="#23262b" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Room({ scene, talking }: { scene: string; talking: boolean }) {
  return (
    <>
      <color attach="background" args={["#efe4cf"]} />
      <hemisphereLight args={["#fffdf7", "#e8d2b0", 1.5]} />
      <directionalLight position={[2, 3.5, 3]} intensity={1.4} />
      {/* 床・後ろの かべ・たな */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial color="#c79f6f" />
      </mesh>
      <mesh position={[0, 1.6, -1.1]}>
        <planeGeometry args={[9, 3.4]} />
        <meshStandardMaterial color="#e6d8ba" />
      </mesh>
      {[1.35, 1.8].map((y) => (
        <group key={y} position={[0, y, -0.95]}>
          <mesh>
            <boxGeometry args={[4.4, 0.05, 0.26]} />
            <meshStandardMaterial color="#a9794b" />
          </mesh>
          {[-1.8, -1.45, -1.1, -0.75, 0.75, 1.1, 1.45, 1.8].map((x, i) => (
            <mesh key={x} position={[x, 0.15, 0]}>
              <cylinderGeometry args={[0.09, 0.09, 0.24, 16]} />
              <meshStandardMaterial color={i % 3 === 1 ? "#d8c08a" : "#4f7d3f"} />
            </mesh>
          ))}
        </group>
      ))}
      {/* カウンター（小川店長の 前） */}
      <mesh position={[0, 0.38, 0.6]}>
        <boxGeometry args={[2.4, 0.76, 0.5]} />
        <meshStandardMaterial color="#8a5f3b" />
      </mesh>
      <mesh position={[0, 0.78, 0.6]}>
        <boxGeometry args={[2.5, 0.05, 0.6]} />
        <meshStandardMaterial color="#c08d5c" />
      </mesh>
      <group position={[-0.4, 0.805, 0.62]}>
        <Matcha />
        <Chasen on={scene === "s3"} />
      </group>
      <group position={[0.72, 0.805, 0.62]}>
        <Denwa />
      </group>
      <Suspense fallback={null}>
        {/* カウンターの 向こうは、床が 高い（顔と 手が 見える） */}
        <group position={[0, 0.42, 0]}>
          <Chibi config={OGAWA} motion={talking ? "talking" : "idle"} expression="happy" />
        </group>
        {/* お客さま 2人（s5 で 写る。後ろ姿） */}
        {GUESTS.map((g, i) => (
          <group
            key={i}
            position={[-2.2 + i * 1.4, 0, 1.45]}
            rotation={[0, i === 0 ? 2.2 : -2.2, 0]}
          >
            <Chibi config={g} motion="idle" />
          </group>
        ))}
        <mesh position={[-1.5, 0.66, 1.1]}>
          <cylinderGeometry args={[0.55, 0.55, 0.05, 28]} />
          <meshStandardMaterial color="#c08d5c" />
        </mesh>
        <mesh position={[-1.5, 0.33, 1.1]}>
          <cylinderGeometry args={[0.06, 0.06, 0.64, 12]} />
          <meshStandardMaterial color="#6b4a30" />
        </mesh>
        {[-1.72, -1.3].map((x) => (
          <group key={x} position={[x, 0.685, 1.15]}>
            <Matcha />
          </group>
        ))}
        <JpProp url="food/plate" position={[-1.5, 0.69, 0.9]} />
      </Suspense>
    </>
  );
}

export function ShopVideo({ scene, talking }: { scene: string; talking: boolean }) {
  return (
    <Canvas
      // 開く ときの 動き（大きく なる）の 間でも、ほんとうの 大きさで はかる
      resize={{ offsetSize: true }}
      dpr={[1, 1.5]}
      gl={{ toneMapping: THREE.NoToneMapping }}
      camera={{ fov: 36, position: [0, 1.3, 3], near: 0.05, far: 30 }}
    >
      <Cam scene={scene} />
      <Room scene={scene} talking={talking} />
    </Canvas>
  );
}

/** Zoomの 顔（山本社長）。 */
export function ZoomFaceVideo({ who, talking }: { who: string; talking: boolean }) {
  return (
    <Canvas
      // 開く ときの 動き（大きく なる）の 間でも、ほんとうの 大きさで はかる
      resize={{ offsetSize: true }}
      dpr={[1, 1.5]}
      gl={{ toneMapping: THREE.NoToneMapping }}
      camera={{ fov: 26, position: [0, 1.0, 2.4] }}
      onCreated={({ camera }) => camera.lookAt(0, 0.93, 0)}
    >
      <color attach="background" args={["#cfe0ec"]} />
      <hemisphereLight args={["#fffdf7", "#ffe4d4", 1.6]} />
      <directionalLight position={[1.5, 3, 3]} intensity={1.4} />
      <Suspense fallback={null}>
        <Chibi config={lookOf(who)} motion={talking ? "talking" : "idle"} expression="happy" />
      </Suspense>
    </Canvas>
  );
}
