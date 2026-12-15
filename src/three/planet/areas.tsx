import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Season } from "@/lib/season";
import type { TownArea } from "@/three/town-layout";
import { Bx, Bl } from "@/three/planet/prims";
import { Merged } from "@/three/planet/merge";
import {
  AREA_GLOBE_COORDS,
  AREA_MINIATURE,
  PLANET_RADIUS,
  surfaceTransform,
} from "@/three/planet/planet-layout";

/** 球面上に 1つの大阪エリアのミニチュア 3D 街並みを配置。 */
export function AreaDistrict3D<Id extends string | number>({
  area,
  season,
  night,
  low,
  still,
  highlighted,
  onClick,
  onHover,
}: {
  area: TownArea<Id>;
  season: Season;
  night: boolean;
  low: boolean;
  still: boolean;
  highlighted: boolean;
  onClick: () => void;
  onHover: (on: boolean) => void;
}) {
  const coord = AREA_GLOBE_COORDS[area.id];
  const mini = AREA_MINIATURE[area.id];
  const { position, quaternion } = useMemo(
    () => surfaceTransform(coord.lat, coord.lon, PLANET_RADIUS - 0.02),
    [coord.lat, coord.lon],
  );
  const ringRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (still) {
      ringRef.current?.scale.setScalar(highlighted ? 1.12 : 1);
      groupRef.current?.scale.setScalar(1);
      return;
    }
    const t = state.clock.elapsedTime;
    if (ringRef.current) {
      const s = highlighted ? 1.18 + Math.sin(t * 5) * 0.06 : 1 + Math.sin(t * 2) * 0.03;
      ringRef.current.scale.set(s, s, 1);
    }
    if (groupRef.current) {
      const targetScale = highlighted ? 1.12 : 1.0;
      const cur = groupRef.current.scale.x;
      const next = THREE.MathUtils.lerp(
        cur,
        targetScale,
        1 - Math.exp(-10 * Math.min(delta, 0.05)),
      );
      groupRef.current.scale.setScalar(next);
    }
  });

  const treeColor =
    season === "spring"
      ? "#ffc0dc"
      : season === "summer"
        ? "#6fd46c"
        : season === "autumn"
          ? "#f5be3d"
          : "#eef5fa";

  return (
    <group position={position} quaternion={quaternion}>
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover(false);
        }}
      >
        <Merged deps={[night, season, low, highlighted]}>
          {/* 地面のあたたかい円形プラザ台座 */}
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.38, 0.41, 0.04, 24]} />
            <meshStandardMaterial color={highlighted ? "#fff6cc" : "#fff8eb"} roughness={0.85} />
          </mesh>
          {/* 選択・ホバー時の繊細な光るリング */}
          <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.042, 0]}>
            <ringGeometry args={[0.37, 0.43, 32]} />
            <meshBasicMaterial
              color={highlighted ? "#ffe26a" : coord.color}
              transparent
              opacity={highlighted ? 0.95 : 0.78}
              toneMapped={false}
            />
          </mesh>

          {/* エリアごとの特徴的なミニチュア建物（台座と 合わせて 1つの 形に まとめて 描く。リングは 半透明なので 別） */}
          {mini === "onboarding" && <OnboardingMiniature night={night} treeColor={treeColor} />}
          {mini === "work" && <WorkMiniature night={night} treeColor={treeColor} />}
          {mini === "team" && <TeamMiniature night={night} treeColor={treeColor} />}
          {mini === "life" && <LifeMiniature night={night} treeColor={treeColor} />}
          {mini === "kurashi" && <KurashiMiniature night={night} treeColor={treeColor} />}
          {mini === "kyoto" && <KyotoMiniature treeColor={treeColor} low={low} />}
        </Merged>
      </group>
    </group>
  );
}

export function MiniTree({
  position,
  color,
  scale = 1,
}: {
  position: [number, number, number];
  color: string;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.025, 0.036, 0.18, 8]} />
        <meshStandardMaterial color="#9c7154" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <sphereGeometry args={[0.11, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
    </group>
  );
}

/** エリア1：大阪の駅・桜並木・小さな電車 */
function OnboardingMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffe99e" : "#8fd8ff";
  return (
    <group>
      {/* 駅舎 */}
      <mesh position={[-0.08, 0.16, 0]}>
        <boxGeometry args={[0.34, 0.24, 0.24]} />
        <meshStandardMaterial color="#fff3dc" roughness={0.85} />
      </mesh>
      {/* 赤い屋根 */}
      <mesh position={[-0.08, 0.34, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.28, 0.18, 4]} />
        <meshStandardMaterial color="#f07268" roughness={0.75} />
      </mesh>
      {/* 駅の窓 */}
      <mesh position={[-0.08, 0.17, 0.125]}>
        <boxGeometry args={[0.2, 0.08, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      <Bx p={[-0.08, 0.277, 0]} s={[0.406, 0.026, 0.32]} c="#bc4b4d" />
      <Bx p={[-0.08, 0.118, 0.138]} s={[0.088, 0.156, 0.035]} c="#456777" />
      <Bx p={[-0.08, 0.217, 0.157]} s={[0.29, 0.022, 0.082]} c="#df6a5b" />
      <Bx p={[0.17, 0.055, 0.18]} s={[0.27, 0.029, 0.117]} c="#526372" />
      {[-1, 0, 1].map((i) => (
        <Bx key={i} p={[0.18 + 0.068 * i, 0.128, 0.227]} s={[0.046, 0.03, 0.01]} c="#364f65" />
      ))}
      {/* 小さな御堂筋電車 */}
      <mesh position={[0.18, 0.1, 0.18]}>
        <boxGeometry args={[0.22, 0.1, 0.09]} />
        <meshStandardMaterial color="#f2f5f8" roughness={0.5} />
      </mesh>
      <mesh position={[0.18, 0.1, 0.228]}>
        <boxGeometry args={[0.22, 0.028, 0.01]} />
        <meshStandardMaterial color="#e64545" roughness={0.5} />
      </mesh>
      <MiniTree position={[0.24, 0.04, -0.14]} color={treeColor} scale={1.1} />
      <MiniTree position={[-0.28, 0.04, 0.16]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** エリア2：ネクストメイク ITカンパニー本社ビル＋屋上ガーデン */
function WorkMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#fff0a8" : "#7ad4ff";
  return (
    <group>
      {/* メイン IT ビル */}
      <mesh position={[0, 0.24, -0.02]}>
        <boxGeometry args={[0.36, 0.4, 0.28]} />
        <meshStandardMaterial color="#f5f8ff" roughness={0.7} />
      </mesh>
      {/* 青い屋根トリム */}
      <mesh position={[0, 0.45, -0.02]}>
        <boxGeometry args={[0.39, 0.05, 0.31]} />
        <meshStandardMaterial color="#3c9be6" roughness={0.6} />
      </mesh>
      {/* ガラス窓列 */}
      {[0.18, 0.31].map((y, i) => (
        <mesh key={i} position={[0, y, 0.125]}>
          <boxGeometry args={[0.26, 0.07, 0.02]} />
          <meshBasicMaterial color={winCol} />
        </mesh>
      ))}
      {/* 屋上庭園とガラスの外壁。広場と一緒にまとめて描く。 */}
      <Bx p={[0, 0.483, -0.02]} s={[0.32, 0.025, 0.24]} c="#6fbf9a" />
      <Bx p={[-0.073, 0.52, -0.044]} s={[0.127, 0.075, 0.115]} c="#ffeacb" />
      <Bx p={[-0.073, 0.562, -0.044]} s={[0.14, 0.014, 0.124]} c="#4189ac" />
      {[-1, 1].map((i) => (
        <Bl key={i} p={[0.092, 0.535, i * 0.055 - 0.02]} d={0.098} c="#399c72" />
      ))}
      {[0.18, 0.31].map((y) => (
        <group key={y}>
          <Bx p={[0, y, -0.02]} s={[0.365, 0.081, 0.206]} c="#51afc6" />
          <Bx p={[0, y + 0.046, -0.02]} s={[0.38, 0.014, 0.301]} c="#faf5d9" />
        </group>
      ))}
      {/* パラソルテラス */}
      <mesh position={[0.24, 0.12, 0.14]}>
        <cylinderGeometry args={[0.015, 0.015, 0.16, 6]} />
        <meshStandardMaterial color="#a88060" />
      </mesh>
      <mesh position={[0.24, 0.21, 0.14]}>
        <coneGeometry args={[0.1, 0.06, 8]} />
        <meshStandardMaterial color="#ff7a8a" />
      </mesh>
      <MiniTree position={[-0.26, 0.04, 0.12]} color={treeColor} scale={0.95} />
    </group>
  );
}

/** エリア3：チームオフィス＋抹茶カフェ＋パステル虹アーチ */
function TeamMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffe99e" : "#96e8ff";
  return (
    <group>
      {/* ミント色オフィス */}
      <mesh position={[-0.14, 0.22, -0.04]}>
        <boxGeometry args={[0.24, 0.36, 0.22]} />
        <meshStandardMaterial color="#e8fff5" roughness={0.75} />
      </mesh>
      <mesh position={[-0.14, 0.41, -0.04]}>
        <boxGeometry args={[0.26, 0.04, 0.24]} />
        <meshStandardMaterial color="#30be8a" roughness={0.6} />
      </mesh>
      <mesh position={[-0.14, 0.23, 0.075]}>
        <boxGeometry args={[0.16, 0.14, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      {/* 抹茶カフェ */}
      <mesh position={[0.16, 0.13, 0.08]}>
        <boxGeometry args={[0.22, 0.18, 0.18]} />
        <meshStandardMaterial color="#f5e3c2" roughness={0.85} />
      </mesh>
      <mesh position={[0.16, 0.25, 0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.18, 0.11, 4]} />
        <meshStandardMaterial color="#68a866" roughness={0.8} />
      </mesh>
      {/* 小さな虹アーチ */}
      <mesh position={[0, 0.18, -0.18]}>
        <torusGeometry args={[0.3, 0.025, 8, 24, Math.PI]} />
        <meshBasicMaterial color="#ff9ec8" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.18, -0.18]}>
        <torusGeometry args={[0.265, 0.022, 8, 24, Math.PI]} />
        <meshBasicMaterial color="#7de0ff" toneMapped={false} />
      </mesh>
      <MiniTree position={[0.28, 0.04, -0.1]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** エリア4：商店街（食堂・コンビニ・病院） */
function LifeMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffea99" : "#9be4ff";
  return (
    <group>
      {/* 食堂（オレンジ屋根） */}
      <mesh position={[-0.18, 0.13, 0.08]}>
        <boxGeometry args={[0.2, 0.18, 0.18]} />
        <meshStandardMaterial color="#fff1d8" roughness={0.85} />
      </mesh>
      <mesh position={[-0.18, 0.25, 0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.16, 0.1, 4]} />
        <meshStandardMaterial color="#f2884b" roughness={0.75} />
      </mesh>
      {/* コンビニ（みどり帯） */}
      <mesh position={[0.04, 0.14, -0.12]}>
        <boxGeometry args={[0.22, 0.2, 0.18]} />
        <meshStandardMaterial color="#f7fff9" roughness={0.75} />
      </mesh>
      <mesh position={[0.04, 0.25, -0.12]}>
        <boxGeometry args={[0.24, 0.045, 0.2]} />
        <meshStandardMaterial color="#38c47c" roughness={0.65} />
      </mesh>
      {/* 病院（ミント水色） */}
      <mesh position={[0.19, 0.16, 0.1]}>
        <boxGeometry args={[0.2, 0.24, 0.18]} />
        <meshStandardMaterial color="#eafbf8" roughness={0.75} />
      </mesh>
      <mesh position={[0.19, 0.29, 0.1]}>
        <boxGeometry args={[0.22, 0.04, 0.2]} />
        <meshStandardMaterial color="#4bbab0" roughness={0.65} />
      </mesh>
      <mesh position={[0.19, 0.17, 0.195]}>
        <boxGeometry args={[0.12, 0.08, 0.015]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      <MiniTree position={[-0.26, 0.04, -0.16]} color={treeColor} scale={0.9} />
    </group>
  );
}

/** エリア5：区役所・銀行・赤い郵便ポスト */
function KurashiMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffea99" : "#94dcff";
  return (
    <group>
      {/* 区役所＋時計台 */}
      <mesh position={[-0.1, 0.18, -0.02]}>
        <boxGeometry args={[0.3, 0.28, 0.22]} />
        <meshStandardMaterial color="#f6f0ff" roughness={0.8} />
      </mesh>
      <mesh position={[-0.1, 0.35, -0.02]}>
        <boxGeometry args={[0.14, 0.12, 0.14]} />
        <meshStandardMaterial color="#8d72d8" roughness={0.7} />
      </mesh>
      <mesh position={[-0.1, 0.18, 0.095]}>
        <boxGeometry args={[0.2, 0.1, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      {/* 銀行（エメラルド屋根） */}
      <mesh position={[0.18, 0.14, 0.04]}>
        <boxGeometry args={[0.2, 0.2, 0.18]} />
        <meshStandardMaterial color="#eefaf2" roughness={0.8} />
      </mesh>
      <mesh position={[0.18, 0.26, 0.04]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.16, 0.1, 4]} />
        <meshStandardMaterial color="#389c72" roughness={0.7} />
      </mesh>
      {/* 赤い郵便ポスト */}
      <mesh position={[0.04, 0.1, 0.22]}>
        <cylinderGeometry args={[0.04, 0.04, 0.14, 10]} />
        <meshStandardMaterial color="#e84848" roughness={0.6} />
      </mesh>
      <MiniTree position={[-0.28, 0.04, 0.16]} color={treeColor} scale={0.9} />
    </group>
  );
}

/** 2週目の 週末：京都の 伏見稲荷（K1）（赤い 鳥居が 何本も 続く 道と 小さな お社） */
function KyotoMiniature({ treeColor, low }: { treeColor: string; low: boolean }) {
  const red = "#e2543c";
  return (
    <group>
      {/* 千本鳥居 7本（奥へ 少しずつ 小さく。低画質は 半分） */}
      {(low ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6]).map((i) => {
        const z = 0.24 - i * 0.075;
        const k = 1 - i * 0.05;
        return (
          <group key={i} position={[-0.08, 0, z]} scale={k}>
            <mesh position={[-0.09, 0.12, 0]}>
              <cylinderGeometry args={[0.016, 0.018, 0.24, 6]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
            <mesh position={[0.09, 0.12, 0]}>
              <cylinderGeometry args={[0.016, 0.018, 0.24, 6]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.245, 0]}>
              <boxGeometry args={[0.28, 0.03, 0.04]} />
              <meshStandardMaterial color="#3b2a24" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.22, 0.02, 0.03]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
          </group>
        );
      })}
      {/* 小さな お社 */}
      <mesh position={[0.2, 0.1, -0.08]}>
        <boxGeometry args={[0.16, 0.14, 0.14]} />
        <meshStandardMaterial color="#fff3e6" roughness={0.85} />
      </mesh>
      <mesh position={[0.2, 0.2, -0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.14, 0.08, 4]} />
        <meshStandardMaterial color={red} roughness={0.75} />
      </mesh>
      <MiniTree position={[0.24, 0.04, 0.16]} color={treeColor} scale={0.85} />
    </group>
  );
}
