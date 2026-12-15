import { useFrame } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Season } from "@/lib/season";
import { JpProp } from "@/factory/jp-props";
import { At, Merged, SignQuads } from "@/three/planet/merge";
import { quadAt } from "@/three/planet/quads";
import {
  frameMatrix,
  HOUSES,
  LANDMARK,
  PLANET_RADIUS,
  seasonTreeColor,
  TREES,
} from "@/three/planet/planet-layout";
import { Bl, Bx, Cn, Cy, Rod, Tree } from "@/three/planet/prims";

/**
 * 地球儀の 表＝大阪（docs/design/14_地球儀の配置.md §2。番号 O1〜O16 は 表の 番号）。
 * 動かない 物は Merged で 1つの 形に まとめる。動く 物（観覧車・たこの 足・電車）だけ 別に 描く。
 */

export type PlanetLook = { night: boolean; season: Season; low: boolean; still: boolean };

const RAD30 = Math.PI / 6;

export function OsakaSide(look: PlanetLook) {
  const { night, season, low, still } = look;
  return (
    <group>
      <Merged deps={[night, season, low]}>
        <OsakaStatic night={night} season={season} low={low} />
      </Merged>
      <OsakaSigns night={night} low={low} />
      <RedWheel night={night} still={still || low} />
      <BayWheel night={night} still={still || low} />
      <TakoSign still={still || low} />
      <LoopTrain />
      {!low && (
        <Suspense fallback={null}>
          <OsakaGlbs />
        </Suspense>
      )}
    </group>
  );
}

/** 動かない 大阪の 名所（1つの 形に まとまる）。 */
function OsakaStatic({ night, season, low }: { night: boolean; season: Season; low: boolean }) {
  const treeColor = seasonTreeColor(season);
  const sakura = season === "spring" ? "#ffc2df" : "#78d674";
  const L = LANDMARK;
  const windowCol = night ? "#ffe99e" : "#9fd8f0";
  const glassKind = night ? "glow" : "lit";
  return (
    <group>
      {/* O1 大阪城（1.15倍・石垣 2段・桜 6本。堀は 地表の 絵） */}
      <At {...L.O1_castle} lift={-0.01} scale={1.15}>
        <Cy
          p={[0, 0.04, 0]}
          rt={0.3}
          rb={0.34}
          h={0.08}
          c="#d8d2c5"
          seg={4}
          r={[0, Math.PI / 4, 0]}
        />
        <Cy
          p={[0, 0.12, 0]}
          rt={0.24}
          rb={0.28}
          h={0.08}
          c="#e4ded2"
          seg={4}
          r={[0, Math.PI / 4, 0]}
        />
        <Bx p={[0, 0.24, 0]} s={[0.3, 0.16, 0.3]} c="#fffcf5" />
        <Cn p={[0, 0.33, 0]} rad={0.31} h={0.11} c="#228e81" r={[0, Math.PI / 4, 0]} />
        <Bx p={[0, 0.41, 0]} s={[0.19, 0.12, 0.19]} c="#fffcf5" />
        <Cn p={[0, 0.5, 0]} rad={0.213} h={0.106} c="#299681" r={[0, Math.PI / 4, 0]} />
        {/* 石垣から重なる破風と金色の棟飾り。4面に窓を回す。 */}
        <Bx p={[0, 0.54, 0]} s={[0.12, 0.075, 0.12]} c="#fff9ea" />
        <Cn p={[0, 0.608, 0]} rad={0.139} h={0.068} c="#227a71" r={[0, Math.PI / 4, 0]} />
        <Bx p={[0, 0.642, 0]} s={[0.12, 0.015, 0.022]} c="#ffc448" />
        {[-1, 1].map((sign) => (
          <Bl key={sign} p={[sign * 0.056, 0.664, 0]} d={0.034} c="#ffcd56" />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <Bx p={[0, 0.218, 0.151]} s={[0.27, 0.042, 0.006]} c="#365c64" />
            <Bx p={[0, 0.395, 0.096]} s={[0.158, 0.035, 0.006]} c="#365c64" />
            <Bx p={[0, 0.539, 0.061]} s={[0.09, 0.029, 0.006]} c="#365c64" />
            {[-1, 0, 1].map((j) => (
              <Bx key={j} p={[j * 0.074, 0.218, 0.156]} s={[0.014, 0.048, 0.005]} c="#fff6dc" />
            ))}
          </group>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2 + 0.5;
          return (
            <Tree
              key={i}
              p={[Math.cos(a) * 0.43, 0.0, Math.sin(a) * 0.43]}
              color={sakura}
              scale={0.6}
            />
          );
        })}
      </At>

      {/* O2 梅田の グリッドの 高い ビル（低画質は 箱で 代用） */}
      {low && (
        <At {...L.O2_gridTower}>
          <Bx p={[0, 0.31, 0]} s={[0.15, 0.62, 0.12]} c="#bcd9f5" />
        </At>
      )}

      {/* O3 赤い 観覧車ビル（土台の 箱。輪は RedWheel） */}
      <At {...L.O3_redWheel}>
        <Bx p={[0, 0.09, 0]} s={[0.2, 0.2, 0.2]} c="#e8384a" />
        <Bx p={[0, 0.1, 0.101]} s={[0.16, 0.03, 0.004]} c={windowCol} kind={glassKind} />
      </At>

      {/* O4 大阪駅（白い 箱＋ななめの 大屋根＋ガラス） */}
      <At {...L.O4_station}>
        <Bx p={[0, 0.05, 0]} s={[0.34, 0.1, 0.16]} c="#f4f4f0" />
        <Bx p={[0, 0.045, 0.081]} s={[0.3, 0.04, 0.004]} c={windowCol} kind={glassKind} />
        <Bx p={[0, 0.125, -0.01]} s={[0.4, 0.012, 0.24]} r={[-0.22, 0, 0]} c="#dff1fa" />
        <Rod a={[-0.18, 0, 0.1]} b={[-0.18, 0.1, 0.1]} rad={0.006} c="#e0e0dc" />
        <Rod a={[0.18, 0, 0.1]} b={[0.18, 0.1, 0.1]} rad={0.006} c="#e0e0dc" />
      </At>

      {/* O7 戎橋 */}
      <At {...L.O7_bridge} lift={0.01}>
        <Bx p={[0, 0.02, 0]} s={[0.035, 0.01, 0.1]} c="#e9e2d2" />
        <Bx p={[-0.016, 0.031, 0]} s={[0.004, 0.012, 0.1]} c="#d9cfb8" />
        <Bx p={[0.016, 0.031, 0]} s={[0.004, 0.012, 0.1]} c="#d9cfb8" />
      </At>

      {/* O9 走る 人の 大看板の わく（板の 絵は OsakaSigns） */}
      <At {...L.O9_runner}>
        <group position={[0, 0.23, 0]} rotation={[-RAD30, 0, 0]}>
          <Bx p={[0, 0, -0.008]} s={[0.178, 0.238, 0.01]} c="#1f4fa8" />
        </group>
        <Rod a={[-0.05, 0.1, 0]} b={[-0.05, 0.16, -0.02]} rad={0.006} c="#8a96a8" />
        <Rod a={[0.05, 0.1, 0]} b={[0.05, 0.16, -0.02]} rad={0.006} c="#8a96a8" />
      </At>

      {/* O10 動く たこ看板の 体（足は TakoSign） */}
      <At {...L.O10_tako}>
        <Bl p={[0, 0.135, 0.05]} d={0.07} s={[1, 1.1, 1]} c="#e8483c" />
        <Bl p={[-0.014, 0.14, 0.083]} d={0.016} c="#ffffff" />
        <Bl p={[0.014, 0.14, 0.083]} d={0.016} c="#ffffff" />
        <Bl p={[0, 0.118, 0.085]} d={0.014} c="#b8302a" />
      </At>

      {/* O11 たこ焼きの 屋台（箱＋赤白の ひさし＋玉 3こ。のれんの 絵は OsakaSigns） */}
      <At {...L.O11_takoyaki}>
        <Bx p={[0, 0.03, 0]} s={[0.1, 0.06, 0.06]} c="#f5e3c2" />
        <Bx p={[0, 0.062, 0.006]} s={[0.104, 0.006, 0.05]} c="#c8a070" />
        {[-0.045, 0.045].map((x) => (
          <Rod key={x} a={[x, 0.06, 0.028]} b={[x, 0.1, 0.028]} rad={0.004} c="#9c7154" />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <Bx
            key={i}
            p={[-0.048 + i * 0.024, 0.104, 0.012]}
            s={[0.024, 0.006, 0.07]}
            r={[0.35, 0, 0]}
            c={i % 2 === 0 ? "#e8383a" : "#ffffff"}
          />
        ))}
        {[-0.02, 0, 0.02].map((x) => (
          <Bl key={x} p={[x, 0.072, 0.012]} d={0.018} c="#c98a42" />
        ))}
      </At>

      {/* O12 通天閣（ななめの 足 4本＋2段の 展望台＋先の 丸い 灯り） */}
      <At {...L.O12_tsutenkaku}>
        {[
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([sx, sz], i) => (
          <Rod
            key={i}
            a={[sx! * 0.1, 0, sz! * 0.1]}
            b={[sx! * 0.032, 0.3, sz! * 0.032]}
            rad={0.012}
            c="#ff9d8a"
          />
        ))}
        <Bx p={[0, 0.39, 0]} s={[0.07, 0.2, 0.07]} c="#ffb3a3" />
        <Bx p={[0, 0.3, 0]} s={[0.14, 0.05, 0.14]} c="#fff8e8" />
        <Bx p={[0, 0.52, 0]} s={[0.12, 0.06, 0.12]} c="#fff8e8" />
        <Bx p={[0, 0.555, 0]} s={[0.13, 0.01, 0.13]} c="#ff7a70" />
        <Cy p={[0, 0.62, 0]} rt={0.012} rb={0.03} h={0.12} c="#ff7a70" />
        <Bl p={[0, 0.69, 0]} d={0.05} c="#ffe46b" kind="glow" />
      </At>

      {/* O13 新世界の 赤ちょうちんの 列（低画質は 半分） */}
      <At {...L.O12_tsutenkaku}>
        {Array.from({ length: low ? 9 : 18 }, (_, i) => {
          const n = low ? 9 : 18;
          const a = (i / n) * Math.PI * 2;
          return (
            <Bl
              key={i}
              p={[Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15]}
              d={0.022}
              s={[1, 1.3, 1]}
              c={night ? "#ff6a4a" : "#e8483c"}
              kind={night ? "glow" : "lit"}
            />
          );
        })}
      </At>

      {/* O14 あべのの 高い ガラスビル（低画質は 箱で 代用） */}
      {low && (
        <At {...L.O14_abeno}>
          <Bx p={[0, 0.4, 0]} s={[0.13, 0.8, 0.12]} c="#bfe0f2" />
        </At>
      )}

      {/* O15 商店街の アーケード（半分の 筒の 屋根。南の 入口は GLB、低画質は 門の 箱） */}
      <At {...L.O15_shotengai}>
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.42, 10, 1, true, -Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color="#d8eef6" side={THREE.DoubleSide} />
        </mesh>
        {low && (
          <>
            <Bx p={[-0.05, 0.06, 0.23]} s={[0.012, 0.12, 0.012]} c="#c8462c" />
            <Bx p={[0.05, 0.06, 0.23]} s={[0.012, 0.12, 0.012]} c="#c8462c" />
            <Bx p={[0, 0.125, 0.23]} s={[0.12, 0.03, 0.014]} c="#c8462c" />
          </>
        )}
      </At>

      {/* O16 ベイエリアの 観覧車の 柱（輪は BayWheel） */}
      <At {...L.O16_bayWheel}>
        <Cy p={[0, 0.15, 0]} rt={0.03} rb={0.1} h={0.3} c="#fff4df" seg={6} />
      </At>

      {/* 今までの 家 7軒と 木 12本 */}
      {HOUSES.map(([lat, lon, wall, roof]) => (
        <At key={`h${lat},${lon}`} lat={lat} lon={lon}>
          <Bx p={[0, 0.09, 0]} s={[0.17, 0.14, 0.15]} c={wall} />
          <Cn p={[0, 0.19, 0]} rad={0.157} h={0.105} c={roof} r={[0, Math.PI / 4, 0]} />
          <Bx p={[0, 0.145, 0]} s={[0.215, 0.019, 0.194]} c={roof} />
          <Bx p={[-0.031, 0.067, 0.077]} s={[0.042, 0.096, 0.01]} c="#955947" />
          <Bx p={[0.035, 0.094, 0]} s={[0.058, 0.049, 0.16]} c={windowCol} kind={glassKind} />
          <Bx p={[0, 0.09, 0]} s={[0.174, 0.05, 0.081]} c={windowCol} kind={glassKind} />
          <Bx p={[0.056, 0.219, -0.032]} s={[0.033, 0.087, 0.035]} c="#c88163" />
        </At>
      ))}
      {TREES.map(([lat, lon]) => (
        <At key={`t${lat},${lon}`} lat={lat} lon={lon}>
          <Tree p={[0, 0, 0]} color={treeColor} scale={0.9} />
        </At>
      ))}

      {/* 並木の根元に高さの違う低木。低画質では既存の木だけ。 */}
      {!low &&
        TREES.map(([lat, lon], i) => (
          <At key={i} lat={lat} lon={lon}>
            <Bl p={[-0.09, 0.063, 0.016]} d={0.139} c={i % 2 ? "#6ab785" : "#349f80"} />
            <Bl p={[0.071, 0.049, 0.063]} d={0.108} c="#96d57d" />
            <Bl p={[-0.07, 0.217, 0.01]} d={0.13} c={treeColor} />
          </At>
        ))}
      {!low &&
        [
          [30, 10],
          [26, 25],
          [22, 38],
          [11, 42],
          [9, 19],
          [12, -36],
          [8, -38],
          [-25, 5],
          [-27, 13],
          [-29, 34],
          [1, -48],
          [34, -10],
        ].map(([lat, lon], i) => (
          <At key={i} lat={lat!} lon={lon!} scale={0.64 + (i % 3) * 0.1}>
            <Tree p={[0, 0, 0]} color={i % 3 === 1 ? treeColor : "#45b888"} />
            <Bl p={[0.064, 0.202, 0.028]} d={0.149} c={i % 3 === 1 ? treeColor : "#8ed679"} />
          </At>
        ))}

      {/* O5 環状線の 細い 線路の 輪（電車の 軌道に 合わせる） */}
      <group rotation={[0.38, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[PLANET_RADIUS + 0.018, 0.006, 4, 128]} />
          <meshStandardMaterial color="#b9a58c" />
        </mesh>
      </group>
    </group>
  );
}

/** 大阪の 看板の 絵（①③④⑤⑥。②は 箱ビルの 正面）。低画質は ①だけ。夜は ①〜④が 光る。 */
function OsakaSigns({ night, low }: { night: boolean; low: boolean }) {
  const L = LANDMARK;
  const q = useMemo(() => {
    const runner = frameMatrix(L.O9_runner.lat, L.O9_runner.lon);
    const tower = frameMatrix(L.O12_tsutenkaku.lat, L.O12_tsutenkaku.lon);
    const shoten = frameMatrix(L.O15_shotengai.lat, L.O15_shotengai.lon);
    const stall = frameMatrix(L.O11_takoyaki.lat, L.O11_takoyaki.lon);
    const station = frameMatrix(L.O4_station.lat, L.O4_station.lon);
    return {
      runner: [{ m: quadAt(runner, 0, 0.23, 0, 0.16, 0.22, { tilt: RAD30 }) }],
      tsutenkaku: [
        { m: quadAt(tower, 0, 0.39, 0.0365, 0.05, 0.18) },
        { m: quadAt(tower, 0, 0.39, -0.0365, 0.05, 0.18, { yaw: Math.PI }) },
      ],
      shotengai: [{ m: quadAt(shoten, 0, 0.13, 0.31, 0.16, 0.04) }],
      takoyaki: [{ m: quadAt(stall, 0, 0.078, 0.032, 0.08, 0.04) }],
      station: [{ m: quadAt(station, 0, 0.088, 0.0825, 0.1, 0.05) }],
    };
  }, [L]);
  return (
    <>
      <SignQuads file="runner-sign.webp" quads={q.runner} glow={night} />
      {!low && (
        <>
          <SignQuads file="tsutenkaku-sign.webp" quads={q.tsutenkaku} glow={night} />
          <SignQuads file="shotengai-banner.webp" quads={q.shotengai} glow={night} />
          <SignQuads file="takoyaki-noren.webp" quads={q.takoyaki} />
          <SignQuads file="osaka-station-sign.webp" quads={q.station} />
        </>
      )}
    </>
  );
}

/** 観覧車の 輪（輪・スポーク・かご。夜は かごが 光る）。 */
function Wheel({
  radius,
  pods,
  night,
  ring,
}: {
  radius: number;
  pods: string[];
  night: boolean;
  ring: string;
}) {
  return (
    <Merged deps={[night]}>
      <mesh>
        <torusGeometry args={[radius, radius * 0.07, 6, 28]} />
        <meshStandardMaterial color={ring} />
      </mesh>
      {pods.map((col, i) => {
        const a = (i / pods.length) * Math.PI * 2;
        return (
          <group key={i}>
            <Rod
              a={[0, 0, 0]}
              b={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}
              rad={radius * 0.025}
              c="#fff8ee"
            />
            <Bl
              p={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}
              d={radius * 0.36}
              c={night ? "#ffe9a0" : col}
              kind={night ? "glow" : "lit"}
            />
          </group>
        );
      })}
    </Merged>
  );
}

function useSpin(ref: React.RefObject<THREE.Group | null>, speed: number, still: boolean) {
  useFrame((_, d) => {
    if (ref.current && !still) ref.current.rotation.z += Math.min(d, 0.05) * speed;
  });
}

/** O3 赤い 観覧車（半径 0.12、ゆっくり 回る）。 */
function RedWheel({ night, still }: { night: boolean; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useSpin(ref, 0.3, still);
  return (
    <At {...LANDMARK.O3_redWheel}>
      <group ref={ref} position={[0, 0.3, 0.02]}>
        <Wheel
          radius={0.12}
          night={night}
          ring="#e8384a"
          pods={[
            "#ffffff",
            "#ffe47a",
            "#ffffff",
            "#ffd0d6",
            "#ffffff",
            "#ffe47a",
            "#ffffff",
            "#ffd0d6",
          ]}
        />
      </group>
    </At>
  );
}

/** O16 ベイエリアの 観覧車（今までの もの。夜は かごが 光る）。 */
function BayWheel({ night, still }: { night: boolean; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useSpin(ref, 0.5, still);
  return (
    <At {...LANDMARK.O16_bayWheel}>
      <group ref={ref} position={[0, 0.34, 0.04]}>
        <Wheel
          radius={0.22}
          night={night}
          ring="#ffd56b"
          pods={["#ff9ec8", "#ffe47a", "#8ae6ff", "#98f0b8", "#d6b8ff", "#ffb88a"]}
        />
      </group>
    </At>
  );
}

/** O10 たこ看板の 足 8本（±0.25 rad で ゆれる。1回で 描く）。 */
function TakoSign({ still }: { still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const base = useMemo(() => {
    const m = frameMatrix(LANDMARK.O10_tako.lat, LANDMARK.O10_tako.lon);
    return m.multiply(new THREE.Matrix4().makeTranslation(0, 0.12, 0.055));
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.006, 0.009, 0.075, 5);
    g.translate(0, -0.0375, 0);
    return g;
  }, []);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), r: new THREE.Matrix4(), e: new THREE.Euler() }),
    [],
  );
  const place = (t: number) => {
    const im = ref.current;
    if (!im) return;
    for (let i = 0; i < 8; i += 1) {
      const a = -1.35 + (i / 7) * 2.7;
      const sway = still ? 0 : Math.sin(t * 2.2 + i * 0.9) * 0.25;
      tmp.e.set(0.35, 0, a + sway);
      tmp.r.makeRotationFromEuler(tmp.e);
      tmp.m.copy(base).multiply(tmp.r);
      im.setMatrixAt(i, tmp.m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => place(0));
  useFrame((state) => {
    if (!still) place(state.clock.elapsedTime);
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, 8]} frustumCulled={false} raycast={() => {}}>
      <meshStandardMaterial color="#e8483c" roughness={0.8} />
    </instancedMesh>
  );
}

/** O5 環状線の 電車（3両・オレンジの 帯。今までの 軌道を 走る）。 */
function LoopTrain() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.28;
  });
  const r = PLANET_RADIUS + 0.07;
  return (
    <group rotation={[0.38, 0, 0]}>
      <group ref={ref}>
        <Merged deps={[]}>
          {[0, 1, 2].map((i) => {
            const a = -i * 0.15;
            return (
              <group key={i} position={[Math.sin(a) * r, 0, Math.cos(a) * r]} rotation={[0, a, 0]}>
                <Bx p={[0, 0, 0]} s={[0.24, 0.09, 0.1]} c="#f8fbff" />
                <Bx p={[0, -0.01, 0.0505]} s={[0.24, 0.024, 0.004]} c="#f08a2c" />
                <Bx p={[0, -0.01, -0.0505]} s={[0.24, 0.024, 0.004]} c="#f08a2c" />
                <Bx p={[0, 0.018, 0.0505]} s={[0.2, 0.022, 0.003]} c="#9fd8f0" />
              </group>
            );
          })}
        </Merged>
      </group>
    </group>
  );
}

/** 大阪の GLB（高画質だけ。梅田の グリッドの ビル・あべのの ガラスビル・道頓堀の 雑居ビル 2・商店街の 入口）。 */
function OsakaGlbs() {
  const L = LANDMARK;
  return (
    <>
      <At {...L.O2_gridTower} lift={-0.01}>
        <JpProp url="neon/grid-tower" position={[0, 0, 0]} scale={0.62 / 160} />
      </At>
      <At {...L.O14_abeno} lift={-0.01}>
        <JpProp url="neon/glass-tower" position={[0, 0, 0]} scale={0.8 / 170} />
      </At>
      {[-29.5, -18].map((lon) => (
        <At key={lon} lat={-27} lon={lon} flip lift={-0.02}>
          <JpProp url="town/zakkyo1" position={[0, 0, 0]} scale={0.012} />
        </At>
      ))}
      <At {...L.O15_shotengai}>
        <JpProp url="town/arcade" position={[0, 0, 0.25]} scale={0.0128} />
      </At>
    </>
  );
}
