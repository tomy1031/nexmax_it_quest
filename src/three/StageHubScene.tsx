import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSettings, type AvatarConfig } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import type { Season } from "@/lib/season";
import { HubTown } from "@/three/HubTown";
import { NexmaxModel } from "@/three/Nexmax";
import type { TownRow } from "@/three/town-layout";

/**
 * ステージ選択の背景になる「バーチャル大阪プラザ（VR出発広場）」。
 * ダイブで光のポータルを抜けた先に広がる、春空と桜とVRテレポートパッドの広場。
 * 自分のアバターとネクマックスが並んで出迎え、クリックやボタンホバーで元気に反応する。
 */
export function StageHubScene<Id extends string | number>({
  avatar,
  motion,
  expression,
  onAvatarClick,
  onAvatarHover,
  town,
}: {
  avatar: AvatarConfig;
  motion: ChibiMotion;
  expression: Expression;
  onAvatarClick: () => void;
  /** アバターに マウスが 乗った・はなれた（「クリックで アクション」の 小さい 札を 出す）。 */
  onAvatarHover?: (on: boolean) => void;
  /** うしろの 小さい 町（建物を 押すと ステージの カードが 開く。src/three/HubTown.tsx）。 */
  town?: {
    rows: readonly TownRow<Id>[];
    selected: Id;
    onSelect: (id: Id) => void;
    night: boolean;
    season: Season;
  };
}) {
  const low = useSettings((s) => s.quality) === "low";
  const night = Boolean(town?.night);

  return (
    <Canvas
      camera={{ position: [0.4, 2.75, 6.2], fov: 38, near: 0.1, far: 120 }}
      dpr={low ? 1 : [1, 1.5]}
      // 色の 整え方は ステージの 3D（src/three/World.tsx）と 同じ（強い 色調補正を かけない。かけると 灰色に くすむ）
      gl={{ antialias: !low, toneMapping: THREE.NoToneMapping }}
    >
      {/*
        全部 クリアで 夜（07 の E1）。紺や 黒に しない。すみれ色の 夕ぐれ（アバターが 見える ように 明るさは 少しだけ 下げる）。
        昼は 春の 空（うすい 水色）。霧は 灰色に しない（うすい 空色）。光は あたたかい 白 ＋ 空の 水色 ＋ 地面の クリーム色の 照り返し
        （docs/design/10_見た目の決まり.md §6。明るさは src/three/helpers.tsx の Lights の「day」と 同じ 数。
        この 広場は 歩かず、かげの 地図も 使わないので、Lights は 使わずに ここで 決める）。
      */}
      <color attach="background" args={[night ? SKY_NIGHT : SKY_DAY]} />
      <fog attach="fog" args={[night ? "#8f7cc4" : "#e2f5ff", 18, 48]} />
      <hemisphereLight
        args={[night ? "#e3d6ff" : "#dcf1ff", night ? "#8a76b0" : "#f6e4c4", night ? 1.45 : 1.7]}
      />
      <directionalLight
        position={[5, 9, 6]}
        intensity={night ? 1.0 : 2.5}
        color={night ? "#ffd9c2" : "#fff1d8"}
      />
      <ambientLight intensity={night ? 0.4 : 0.32} color={night ? "#d9ccff" : "#fff6ea"} />

      <HubCamera />
      <PlazaGround />
      <PortalArch />
      <SakuraTrees season={town?.season ?? "spring"} />
      {night ? <NightSky /> : <PastelSkyline />}
      {!night && <FloatingClouds />}
      {!low && <PlazaPetals />}
      {town && (
        <HubTown
          rows={town.rows}
          selected={town.selected}
          onSelect={town.onSelect}
          night={night}
          season={town.season}
          low={low}
        />
      )}

      {/* プレイヤーのアバター（左側プラザのVRパッドの上） */}
      <group
        position={[-1.25, 0.04, 0.25]}
        rotation={[0, 0.3, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onAvatarClick();
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
          onAvatarHover?.(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onAvatarHover?.(false);
        }}
      >
        <Suspense fallback={null}>
          <Chibi config={avatar} motion={motion} expression={expression} />
        </Suspense>
      </group>

      {/* ネクマックス（アバターのとなりでふわふわ浮かぶ案内役） */}
      <FloatingNexmax position={[-0.08, 0.45, -0.1]} />
    </Canvas>
  );
}

/** 空の 色。昼 = 春の 水色／夜 = すみれ色の 夕ぐれ（紺の 黒に しない）。 */
const SKY_DAY = "#bfeaff";
const SKY_NIGHT = "#6d5cab";
/** 目印の 輪の 色（あたたかい 黄色と ミント。シアンの 光は 使わない。docs/design/10_見た目の決まり.md §6）。 */
const RING_WARM = "#ffd465";
const RING_MINT = "#74dec0";

/**
 * カメラ（ゆっくり ゆれる）。うしろの 町の 2つの 通りが 重ならない くらいに 少しだけ 上から 見る
 * （見下ろしすぎない。アバターと ネクマックスは 前と 同じ あたりに 見える）。
 */
function HubCamera() {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    state.camera.position.x = 0.4 + Math.sin(t * 0.35) * 0.08;
    state.camera.position.y = 2.75 + Math.sin(t * 0.5) * 0.04;
    state.camera.lookAt(-0.4, 1.2, -1.5);
  });
  return null;
}

function FloatingNexmax({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.y = position[1] + Math.sin(t * 2.1) * 0.09;
    ref.current.rotation.y = -0.25 + Math.sin(t * 0.9) * 0.1;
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
    // ゆっくり 息を する（約 1.6 秒で 1回。100% → 103%）
    const s = 1.015 + Math.sin(state.clock.elapsedTime * 3.9) * 0.015;
    ringRef.current.scale.set(s, s, 1);
  });

  return (
    <group>
      {/* 広いパステル芝生 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <circleGeometry args={[34, 48]} />
        <meshStandardMaterial color="#bfe6a0" roughness={0.95} />
      </mesh>
      {/* あたたかい石だたみ広場 */}
      <mesh position={[-0.75, -0.01, -0.1]}>
        <cylinderGeometry args={[3.9, 4.1, 0.08, 40]} />
        <meshStandardMaterial color="#efd3b2" roughness={0.9} />
      </mesh>
      <mesh position={[-0.75, 0.005, -0.1]}>
        <cylinderGeometry args={[3.2, 3.2, 0.06, 36]} />
        <meshStandardMaterial color="#fff1d7" roughness={0.9} />
      </mesh>
      {/* 足もとの 輪（あたたかい 黄色の 輪と、ゆっくり 息を する ミントの 輪。ネオンの ように 光らせない） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.25, 0.045, 0.25]}>
        <circleGeometry args={[0.72, 40]} />
        <meshBasicMaterial color="#fff6dc" transparent opacity={0.7} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.25, 0.047, 0.25]}>
        <ringGeometry args={[0.6, 0.72, 40]} />
        <meshBasicMaterial color={RING_WARM} transparent opacity={0.9} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[-1.25, 0.046, 0.25]}>
        <ringGeometry args={[0.82, 0.89, 40]} />
        <meshBasicMaterial color={RING_MINT} transparent opacity={0.6} />
      </mesh>
      {/* ネクマックスの下の小さな 輪 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.08, 0.045, -0.1]}>
        <ringGeometry args={[0.36, 0.45, 32]} />
        <meshBasicMaterial color={RING_MINT} transparent opacity={0.7} />
      </mesh>

      {/* 花壇の花たち */}
      {[
        [-3.4, 1.3, "#ffb3d1"],
        [-3.1, 1.65, "#fff09c"],
        [-3.6, 0.85, "#b3e6ff"],
        [1.8, 1.6, "#ffb3d1"],
        [2.2, 1.25, "#fff09c"],
        [-2.7, -2.5, "#ffc2df"],
        [0.9, -2.6, "#b7f09a"],
      ].map(([x, z, col], i) => (
        <group key={i} position={[x as number, 0.08, z as number]}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.24, 10, 8]} />
            <meshStandardMaterial color="#87cf7c" roughness={0.9} />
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

/** 広場のおくに立つ VR ポータルアーチ（ミントと あたたかい 黄色の 輪。シアンの 光は 使わない）。 */
function PortalArch() {
  const inner = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (inner.current) inner.current.rotation.z = state.clock.elapsedTime * 0.45;
  });

  return (
    <group position={[-12.4, 1.59, -12.6]} rotation={[0, 0.55, 0]} scale={0.7}>
      {/* 外側の光の輪 */}
      <mesh position={[0, 1.62, 0]}>
        <torusGeometry args={[1.76, 0.1, 14, 64]} />
        <meshBasicMaterial color={RING_MINT} />
      </mesh>
      {/* 内側のミントゴールドの光の輪 */}
      <mesh ref={inner} position={[0, 1.62, 0.04]}>
        <torusGeometry args={[1.52, 0.048, 10, 48]} />
        <meshBasicMaterial color={RING_WARM} />
      </mesh>
      {/* ポータル内の淡い光膜 */}
      <mesh position={[0, 1.62, -0.05]}>
        <circleGeometry args={[1.5, 40]} />
        <meshBasicMaterial color="#fff6dc" transparent opacity={0.4} />
      </mesh>
      {/* アーチの土台 */}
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

/**
 * どう森ふうの まるくてかわいい 木（広場の 両はし。うしろの 町を かくさない 所に 置く）。
 * 色は 季節（春 桜・夏 緑・秋 イチョウ・冬 雪の 白）。
 */
const PLAZA_TREE: Record<Season, [string, string, string]> = {
  spring: ["#ffc2dc", "#ffb6d5", "#ffd9ea"],
  summer: ["#7fcf7a", "#6cc36f", "#96dc8a"],
  autumn: ["#f6c445", "#f0a93a", "#f8d572"],
  winter: ["#f4f7fb", "#e6edf5", "#ffffff"],
};

function SakuraTrees({ season }: { season: Season }) {
  const spots: [number, number, number, number][] = [
    [-8.4, 0, -2.6, 1.05],
    [3.8, 0, -2.0, 0.95],
    [5.6, 0, -6.4, 1.15],
    [-11.6, 0, -7.4, 1.2],
  ];
  const [a, b, c] = PLAZA_TREE[season];
  return (
    <group>
      {spots.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh position={[0, 0.85, 0]}>
            <cylinderGeometry args={[0.16, 0.24, 1.7, 10]} />
            <meshStandardMaterial color="#a76c45" roughness={0.95} />
          </mesh>
          <mesh position={[0, 2.25, 0]}>
            <sphereGeometry args={[1.05, 14, 12]} />
            <meshStandardMaterial color={a} roughness={0.9} />
          </mesh>
          <mesh position={[-0.65, 1.9, 0.25]}>
            <sphereGeometry args={[0.68, 12, 10]} />
            <meshStandardMaterial color={b} roughness={0.9} />
          </mesh>
          <mesh position={[0.65, 1.95, -0.15]}>
            <sphereGeometry args={[0.72, 12, 10]} />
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

/** 遠くに見える明るいパステルカラーの大阪の街並みシルエット。 */
function PastelSkyline() {
  const buildings: [number, number, number, number, string][] = [
    [-9.5, -13, 2.4, 5.2, "#ffd0de"],
    [-6.6, -14, 2.8, 7.0, "#cfe8ff"],
    [-3.2, -15, 2.5, 5.8, "#ffeab8"],
    [0.5, -15.5, 3.0, 8.2, "#cdeed6"],
    [4.2, -14.5, 2.6, 6.4, "#e4d6fa"],
    [7.6, -13.5, 2.8, 5.5, "#ffdcc6"],
  ];
  return (
    <group>
      {buildings.map(([x, z, w, h, col], i) => (
        <mesh key={i} position={[x, h / 2 - 0.1, z]}>
          <boxGeometry args={[w, h, 2.0]} />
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
    [-5.5, 5.8, -11, 1.1],
    [0.4, 6.4, -13, 1.25],
    [5.8, 5.5, -10.5, 1.0],
  ];
  return (
    <group ref={ref}>
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.9, 12, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.75, -0.15, 0]}>
            <sphereGeometry args={[0.62, 10, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.78, -0.12, 0]}>
            <sphereGeometry args={[0.68, 10, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const HUB_PETALS = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 1.93) % 11) - 5.5,
  y: ((i * 1.17) % 5) + 0.5,
  z: ((i * 1.61) % 7) - 4.2,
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
      if (p.y < 0.05) p.y = 5.4;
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
