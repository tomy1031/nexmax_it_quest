import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSettings, type AvatarConfig } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import type { Season } from "@/lib/season";
import { HubTown } from "@/three/HubTown";
import { NexmaxModel } from "@/three/Nexmax";
import { usePhotoFace } from "@/three/photo-face";
import type { AreaTheme, TownArea } from "@/three/town-layout";

const BASE = import.meta.env.BASE_URL;

/**
 * ステージ選択の背景になる「バーチャル大阪プラザ（VR出発広場）」。
 * 明るいパステル虹の空（nanobanana 生成）と桜・小川・曲がり道マップが広がり、
 * 自分のアバターとネクマックスが並んで出迎え、クリックやボタンホバーで元気に反応する。
 */
export function StageHubScene<Id extends string | number>({
  avatar,
  motion,
  expression,
  onAvatarClick,
  town,
}: {
  avatar: AvatarConfig;
  motion: ChibiMotion;
  expression: Expression;
  onAvatarClick: () => void;
  /** うしろの 複数エリア 3D マップ（src/three/HubTown.tsx）。 */
  town?: {
    areas: readonly TownArea<Id>[];
    activeArea: AreaTheme;
    selected: Id;
    onSelect: (id: Id) => void;
    night: boolean;
    season: Season;
  };
}) {
  const low = useSettings((s) => s.quality) === "low";
  const night = Boolean(town?.night);
  const photoFace = usePhotoFace();

  return (
    <Canvas
      camera={{ position: [0.55, 3.2, 6.75], fov: 39, near: 0.1, far: 120 }}
      dpr={low ? 1 : [1, 1.5]}
      gl={{ antialias: !low }}
    >
      {/* 全部 クリアで 夜（アバターと町が見える明るさは残す）。昼は澄んだ青空と春の日ざし */}
      <color attach="background" args={[night ? "#24305e" : "#5cc6ff"]} />
      <fog attach="fog" args={[night ? "#2c3a6c" : "#bce8ff", 32, 95]} />
      <ambientLight intensity={night ? 0.68 : 0.86} color={night ? "#cdd7ff" : "#fffcf5"} />
      <hemisphereLight
        args={[night ? "#8fa2e0" : "#dff6ff", night ? "#3a4a6a" : "#9ae062", 0.74]}
      />
      <directionalLight
        position={[5, 10, 6]}
        intensity={night ? 0.56 : 1.18}
        color={night ? "#dfe6ff" : "#fff6e0"}
      />

      <HubCamera />
      {night ? <NightSky /> : <RainbowSkyBackdrop />}
      <PlazaGround />
      <PortalArch />
      <SakuraTrees season={town?.season ?? "spring"} />
      {!night && <PastelSkyline />}
      {!night && <FloatingClouds />}
      {!low && <PlazaPetals />}
      {town && (
        <HubTown
          areas={town.areas}
          activeArea={town.activeArea}
          selected={town.selected}
          onSelect={town.onSelect}
          night={night}
          season={town.season}
          low={low}
        />
      )}

      {/* プレイヤーのアバター（中央手前プラザのVRパッドの上。左下の札と重ならない位置） */}
      <group
        position={[-1.45, 0.04, 0.85]}
        rotation={[0, 0.25, 0]}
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
          <Chibi config={avatar} motion={motion} expression={expression} photoFace={photoFace} />
        </Suspense>
      </group>

      {/* ネクマックス（アバターのとなりでふわふわ浮かぶ案内役） */}
      <FloatingNexmax position={[-0.38, 0.45, 0.62]} />
    </Canvas>
  );
}

/**
 * カメラ（ゆっくり ゆれる）。左〜中央の 曲がり道マップと 手前の アバター・ネクマックスを
 * 見下ろしすぎず、右の 一覧・カードと 重ならない 構図で 映す。
 */
function HubCamera() {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    state.camera.position.x = 0.55 + Math.sin(t * 0.32) * 0.06;
    state.camera.position.y = 3.2 + Math.sin(t * 0.46) * 0.035;
    state.camera.lookAt(-0.75, 1.12, -2.5);
  });
  return null;
}

/** nanobanana で 作った 青空・虹・ふわふわ雲の 背景板（昼のみ）。 */
function RainbowSkyBackdrop() {
  const tex = useMemo(() => {
    const t = new THREE.TextureLoader().load(`${BASE}img/ui/bg-sky-clouds.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[-2.2, 6.2, -24]} rotation={[0.04, 0.06, 0]} raycast={() => null}>
      <planeGeometry args={[42, 23.6]} />
      <meshBasicMaterial map={tex} toneMapped={false} fog={false} depthWrite={false} />
    </mesh>
  );
}

function FloatingNexmax({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.y = position[1] + Math.sin(t * 2.1) * 0.09;
    ref.current.rotation.y = -0.22 + Math.sin(t * 0.9) * 0.1;
  });
  return (
    <group ref={ref} position={position} scale={0.78}>
      <Suspense fallback={null}>
        <NexmaxModel motion="wave" face="happy" />
      </Suspense>
    </group>
  );
}

function PlazaGround() {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ringRef.current) return;
    const s = 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.03;
    ringRef.current.scale.set(s, s, 1);
  });

  return (
    <group>
      {/* 鮮やかな 春の 芝生 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <circleGeometry args={[38, 48]} />
        <meshStandardMaterial color="#96dc5c" roughness={0.92} />
      </mesh>
      {/* あたたかい石だたみ広場 */}
      <mesh position={[-1.0, -0.01, 0.5]}>
        <cylinderGeometry args={[3.4, 3.6, 0.08, 40]} />
        <meshStandardMaterial color="#f5e3be" roughness={0.9} />
      </mesh>
      <mesh position={[-1.0, 0.006, 0.5]}>
        <cylinderGeometry args={[2.7, 2.7, 0.06, 36]} />
        <meshStandardMaterial color="#fff8ea" roughness={0.9} />
      </mesh>
      {/* 足もとの光る VR テレポートパッド */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.45, 0.046, 0.85]}>
        <ringGeometry args={[0.52, 0.66, 36]} />
        <meshBasicMaterial color="#4ce0ff" toneMapped={false} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[-1.45, 0.048, 0.85]}>
        <ringGeometry args={[0.74, 0.83, 36]} />
        <meshBasicMaterial color="#9ef7c8" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      {/* ネクマックスの下の小さな光の輪 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.38, 0.046, 0.62]}>
        <ringGeometry args={[0.33, 0.44, 32]} />
        <meshBasicMaterial color="#7aeaff" transparent opacity={0.82} toneMapped={false} />
      </mesh>

      {/* 花壇の花たち（パステルピンク・イエロー・スカイ・ラベンダー） */}
      {[
        [-3.6, 1.5, "#ffb3d1"],
        [-3.2, 1.85, "#fff09c"],
        [-3.8, 0.95, "#b3e6ff"],
        [1.1, 1.45, "#ffb3d1"],
        [1.45, 1.05, "#e0c3ff"],
        [-3.1, -1.7, "#ffc2df"],
        [0.45, -1.6, "#fff09c"],
      ].map(([x, z, col], i) => (
        <group key={i} position={[x as number, 0.08, z as number]}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.24, 10, 8]} />
            <meshStandardMaterial color="#83d178" roughness={0.9} />
          </mesh>
          <mesh position={[0.08, 0.17, 0.06]}>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshStandardMaterial color={col as string} roughness={0.7} />
          </mesh>
          <mesh position={[-0.1, 0.15, -0.05]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshStandardMaterial color="#ffffff" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 広場のおくに立つ、タイトル画像と同じ光の VR ポータルアーチ。 */
function PortalArch() {
  const inner = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (inner.current) inner.current.rotation.z = state.clock.elapsedTime * 0.45;
  });

  return (
    <group position={[-9.2, 1.0, -11.5]} rotation={[0, 0.55, 0]} scale={0.72}>
      <mesh position={[0, 1.62, 0]}>
        <torusGeometry args={[1.76, 0.1, 14, 64]} />
        <meshBasicMaterial color="#5ad8ff" toneMapped={false} />
      </mesh>
      <mesh ref={inner} position={[0, 1.62, 0.04]}>
        <torusGeometry args={[1.52, 0.048, 10, 48]} />
        <meshBasicMaterial color="#e8ffaa" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.62, -0.05]}>
        <circleGeometry args={[1.5, 40]} />
        <meshBasicMaterial color="#d8f7ff" transparent opacity={0.34} toneMapped={false} />
      </mesh>
      <mesh position={[-1.68, 0.22, 0]}>
        <cylinderGeometry args={[0.24, 0.32, 0.44, 16]} />
        <meshStandardMaterial color="#f5e6cc" roughness={0.85} />
      </mesh>
      <mesh position={[1.68, 0.22, 0]}>
        <cylinderGeometry args={[0.24, 0.32, 0.44, 16]} />
        <meshStandardMaterial color="#f5e6cc" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** 季節の まるくてかわいい 広場の 大きい 木。 */
const PLAZA_TREE: Record<Season, [string, string, string]> = {
  spring: ["#ffd4e7", "#ffc0dc", "#ffe8f3"],
  summer: ["#70cc64", "#5bc058", "#8ce078"],
  autumn: ["#f6c445", "#f0a93a", "#f8d572"],
  winter: ["#f4f7fb", "#e6edf5", "#ffffff"],
};

function SakuraTrees({ season }: { season: Season }) {
  const spots: [number, number, number, number][] = [
    [-8.8, 0, -1.6, 1.15],
    [4.4, 0, -2.6, 1.05],
    [5.8, 0, -7.2, 1.2],
    [-11.2, 0.2, -7.8, 1.28],
  ];
  const [a, b, c] = PLAZA_TREE[season];
  return (
    <group>
      {spots.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh position={[0, 0.85, 0]}>
            <cylinderGeometry args={[0.16, 0.24, 1.7, 10]} />
            <meshStandardMaterial color="#9c7258" roughness={0.95} />
          </mesh>
          <mesh position={[0, 2.25, 0]}>
            <sphereGeometry args={[1.08, 14, 12]} />
            <meshStandardMaterial color={a} roughness={0.9} />
          </mesh>
          <mesh position={[-0.66, 1.9, 0.25]}>
            <sphereGeometry args={[0.7, 12, 10]} />
            <meshStandardMaterial color={b} roughness={0.9} />
          </mesh>
          <mesh position={[0.66, 1.95, -0.15]}>
            <sphereGeometry args={[0.74, 12, 10]} />
            <meshStandardMaterial color={c} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 夜の 空（全部 クリアの ごほうび）: 月と 星。 */
const STARS = (() => {
  const arr = new Float32Array(70 * 3);
  for (let i = 0; i < 70; i += 1) {
    arr[i * 3] = ((i * 7.31) % 36) - 18;
    arr[i * 3 + 1] = 4.2 + ((i * 3.17) % 6);
    arr[i * 3 + 2] = -16 - ((i * 1.93) % 4);
  }
  return arr;
})();

function NightSky() {
  return (
    <group>
      <mesh position={[-2, 5.2, -18]}>
        <sphereGeometry args={[0.85, 20, 16]} />
        <meshBasicMaterial color="#fff3b8" toneMapped={false} fog={false} />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[STARS, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#fff6c8" size={0.13} toneMapped={false} fog={false} />
      </points>
    </group>
  );
}

/** 遠くに見える明るいパステルカラーの大阪の街並みシルエット（虹をかくさない低めバランス）。 */
function PastelSkyline() {
  const buildings: [number, number, number, number, string][] = [
    [-10.2, -15.5, 2.2, 3.8, "#ffe4ec"],
    [-7.4, -16.5, 2.5, 4.9, "#d8efff"],
    [-4.2, -17.0, 2.3, 4.1, "#fff4d9"],
    [-0.8, -17.5, 2.6, 5.2, "#dff5e7"],
    [2.8, -16.5, 2.4, 4.4, "#efe4fa"],
    [6.2, -15.5, 2.5, 3.9, "#ffe8d8"],
  ];
  return (
    <group>
      {buildings.map(([x, z, w, h, col], i) => (
        <mesh key={i} position={[x, h / 2 - 0.1, z]}>
          <boxGeometry args={[w, h, 1.8]} />
          <meshStandardMaterial color={col} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function FloatingClouds() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.position.x = Math.sin(state.clock.elapsedTime * 0.12) * 0.9;
  });
  const clouds: [number, number, number, number][] = [
    [-6.2, 6.2, -13, 1.05],
    [0.6, 6.8, -15, 1.2],
    [6.0, 5.9, -12, 0.95],
  ];
  return (
    <group ref={ref}>
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.85, 12, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.7, -0.14, 0]}>
            <sphereGeometry args={[0.58, 10, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.72, -0.12, 0]}>
            <sphereGeometry args={[0.64, 10, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const HUB_PETALS = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 1.93) % 12) - 6.2,
  y: ((i * 1.17) % 5.2) + 0.5,
  z: ((i * 1.61) % 7.5) - 4.5,
  speed: 0.35 + (i % 5) * 0.08,
  sway: (i % 7) * 0.4,
}));

function PlazaPetals() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => HUB_PETALS.map((d) => ({ ...d })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    data.forEach((_, i) => {
      c.set(i % 2 === 0 ? "#ffb8d8" : "#ffe0ee");
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data]);

  useFrame((state, rawDt) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    data.forEach((p, i) => {
      p.y -= p.speed * dt;
      if (p.y < 0.05) p.y = 5.6;
      dummy.position.set(p.x + Math.sin(t * 1.2 + p.sway) * 0.35, p.y, p.z);
      dummy.rotation.set(t + p.sway, t * 0.8 + p.sway, 0.4);
      dummy.scale.set(0.085, 0.055, 0.02);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, data.length]}>
      <circleGeometry args={[1, 6]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}
