import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { At, Merged } from "@/three/planet/merge";
import { boxBuildings, DEER, frameMatrix, LANDMARK } from "@/three/planet/planet-layout";
import { Bl, Bx, Cn, Cy, Rod } from "@/three/planet/prims";
import type { PlanetLook } from "@/three/planet/osaka";

/**
 * 地球儀の 裏＝京都・神戸・奈良（docs/design/14_地球儀の配置.md §3。番号 K・B・N は 表の 番号）。
 * 伏見稲荷（K1）は エリアの ミニチュア（areas.tsx）。ネオンモール（K7）は 地球儀から 帰りの 通勤の 夜の 駅へ 移した（src/factory/neon-mall.tsx。So さん 2026-12-13）。
 */

const KINKAKU_PINES: [number, number][] = [
  [-0.17, -0.06],
  [0.18, -0.08],
  [0.13, 0.12],
];

export function KansaiSide(look: PlanetLook) {
  const { night, low, still } = look;
  return (
    <group>
      <Merged deps={[night, low]}>
        <KansaiStatic night={night} low={low} />
      </Merged>
      <Deer still={still || low} />
    </group>
  );
}

function KansaiStatic({ night, low }: { night: boolean; low: boolean }) {
  const L = LANDMARK;
  const roofs = useMemo(() => boxBuildings().filter((b) => b.roof && (!low || b.low)), [low]);
  const lampKind = night ? "glow" : "lit";
  const lampCol = night ? "#ffd27a" : "#f4efe4";
  return (
    <group>
      {/* K2 金閣（2段の 金の 箱＋屋根。池は 地表の 絵。松 3本は 小さな 形で 作る） */}
      <At {...L.K2_kinkaku}>
        <Bx p={[0, 0.035, 0]} s={[0.16, 0.07, 0.12]} c="#e8c04a" />
        <Bx p={[0, 0.075, 0]} s={[0.2, 0.012, 0.16]} c="#4a3a30" />
        <Bx p={[0, 0.11, 0]} s={[0.12, 0.06, 0.09]} c="#e8c04a" />
        <Cn p={[0, 0.17, 0]} rad={0.12} h={0.06} c="#4a3a30" />
        <Bl p={[0, 0.21, 0]} d={0.022} c="#ffd44f" />
        {KINKAKU_PINES.map(([x, z], i) => (
          <group key={x} position={[x, 0, z]} rotation={[0, i * 1.3, 0]}>
            <Rod a={[0, 0, 0]} b={[0.012, 0.07, 0]} rad={0.006} c="#7a5a40" />
            <Bl p={[0.012, 0.08, 0]} d={0.06} s={[1.3, 0.45, 1]} c="#3f8f5a" />
            <Bl p={[-0.02, 0.06, 0.01]} d={0.045} s={[1.3, 0.45, 1]} c="#4a9a62" />
            <Bl p={[0.035, 0.05, -0.01]} d={0.04} s={[1.3, 0.45, 1]} c="#4a9a62" />
          </group>
        ))}
      </At>

      {/* K3 五重塔（箱と 屋根 5段。上ほど 小さい） */}
      <At {...L.K3_pagoda}>
        {[0, 1, 2, 3, 4].map((i) => {
          const k = 1 - i * 0.12;
          const y = i * 0.085;
          return (
            <group key={i}>
              <Bx p={[0, y + 0.03, 0]} s={[0.09 * k, 0.06, 0.09 * k]} c="#4a3328" />
              <Cn p={[0, y + 0.075, 0]} rad={0.13 * k} h={0.035} c="#3b3b46" />
            </group>
          );
        })}
        <Cy p={[0, 0.46, 0]} rt={0.005} rb={0.01} h={0.09} c="#c8a040" seg={5} />
      </At>

      {/* K4 嵐山の 竹林（細い 筒 16本×2列、間に 小道。低画質は 半分） */}
      <At {...L.K4_bamboo}>
        {[-1, 1].flatMap((side) =>
          Array.from({ length: low ? 8 : 16 }, (_, i) => {
            const n = low ? 8 : 16;
            const z = -0.2 + (i / (n - 1)) * 0.4;
            const x = side * (0.045 + ((i * 7) % 3) * 0.012);
            const h = 0.18 + ((i * 5 + (side > 0 ? 3 : 0)) % 5) * 0.02;
            return (
              <group key={`${side}${i}`}>
                <Cy p={[x, h / 2, z]} rt={0.005} h={h} c="#7fbf5a" seg={5} />
                <Bl p={[x, h, z]} d={0.035} s={[1, 1.6, 1]} c="#9ad46c" />
              </group>
            );
          }),
        )}
      </At>

      {/* K5 京都駅前の タワー（白い 先細りの 筒＋朱色の 輪の 展望台） */}
      <At {...L.K5_kyotoTower}>
        <Bx p={[0, 0.03, 0]} s={[0.15, 0.06, 0.08]} c="#f6f6f2" />
        <Cy p={[0, 0.2, 0]} rt={0.014} rb={0.032} h={0.28} c="#ffffff" seg={10} />
        <Cy p={[0, 0.345, 0]} rt={0.042} rb={0.036} h={0.035} c="#e8583c" seg={12} />
        <Cy p={[0, 0.39, 0]} rt={0.004} rb={0.012} h={0.06} c="#ffffff" seg={6} />
      </At>

      {/* K6 町家の 黒い 屋根・B3 異人館の となりの 家の 急な 屋根（箱は 箱ビル） */}
      {roofs.map((b, i) => (
        <group key={i} matrix={b.m} matrixAutoUpdate={false}>
          {b.roof === "machiya" ? (
            <group position={[0, b.h + 0.006, 0]} rotation={[0, Math.PI / 2, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[0.95, 1, 0.5]}>
                <cylinderGeometry args={[0.04, 0.04, b.w + 0.01, 3]} />
                <meshStandardMaterial color="#4a4a55" />
              </mesh>
            </group>
          ) : (
            <Cn p={[0, b.h + 0.04, 0]} rad={0.065} h={0.08} c="#7a4a52" />
          )}
        </group>
      ))}

      {/* B1 ポートタワー（真ん中が 細い 赤い 筒） */}
      <At {...L.B1_portTower}>
        <Cy p={[0, 0.12, 0]} rt={0.03} rb={0.06} h={0.24} c="#e23b3b" seg={12} />
        <Cy p={[0, 0.34, 0]} rt={0.05} rb={0.03} h={0.2} c="#e23b3b" seg={12} />
        <Cy p={[0, 0.45, 0]} rt={0.04} rb={0.05} h={0.02} c="#fff4ea" seg={12} />
        <Cy p={[0, 0.48, 0]} rt={0.004} rb={0.008} h={0.04} c="#ffffff" seg={5} />
      </At>

      {/* B2 港の 白い 船（水面は 地表の 絵） */}
      <At {...L.B2_harbor} yaw={0.4}>
        <Bx p={[0, 0.012, 0]} s={[0.14, 0.03, 0.045]} c="#ffffff" />
        <Bx p={[-0.02, 0.04, 0]} s={[0.06, 0.03, 0.035]} c="#f2f6fa" />
        <Bx p={[0, 0.002, 0]} s={[0.142, 0.008, 0.047]} c="#3f6fb0" />
      </At>

      {/* B3 異人館（れんが色の 箱＋急な 屋根＋金の 風見鶏） */}
      <At {...L.B3_ijinkan}>
        <Bx p={[0, 0.05, 0]} s={[0.12, 0.1, 0.09]} c="#b5654a" />
        <Cn p={[0, 0.15, 0]} rad={0.1} h={0.1} c="#5a4a5a" />
        <Rod a={[0, 0.19, 0]} b={[0, 0.23, 0]} rad={0.003} c="#d4a83a" />
        <Bx p={[0, 0.235, 0]} s={[0.022, 0.014, 0.004]} c="#e8c04a" />
        <Bx
          p={[0, 0.06, 0.046]}
          s={[0.07, 0.03, 0.004]}
          c={night ? "#ffe99e" : "#fff6e6"}
          kind={night ? "glow" : "lit"}
        />
      </At>

      {/* B4 六甲の 山（緑の 円すい 3つ） */}
      <At {...L.B4_rokko}>
        <Cn p={[-0.16, 0.08, 0]} rad={0.13} h={0.16} c="#7cc47a" seg={8} />
        <Cn p={[0, 0.1, -0.04]} rad={0.16} h={0.2} c="#6db86c" seg={8} />
        <Cn p={[0.16, 0.07, 0.02]} rad={0.12} h={0.14} c="#8fd08a" seg={8} />
      </At>

      {/* N1 大仏殿（横長の 箱＋2段の 屋根＋金の 飾り 2つ） */}
      <At {...L.N1_daibutsu}>
        <Bx p={[0, 0.06, 0]} s={[0.34, 0.12, 0.18]} c="#f5ead6" />
        <Bx p={[0, 0.06, 0.091]} s={[0.12, 0.06, 0.004]} c="#8a5a3c" />
        <group position={[0, 0.15, 0]} scale={[1.75, 1, 1]}>
          <Cn p={[0, 0, 0]} rad={0.15} h={0.07} c="#5f5a6a" />
        </group>
        <Bx p={[0, 0.2, 0]} s={[0.2, 0.04, 0.1]} c="#f5ead6" />
        <group position={[0, 0.25, 0]} scale={[1.9, 1, 1]}>
          <Cn p={[0, 0, 0]} rad={0.1} h={0.06} c="#5f5a6a" />
        </group>
        <Bl p={[-0.1, 0.285, 0]} d={0.026} s={[0.7, 1.4, 0.7]} c="#e8c04a" />
        <Bl p={[0.1, 0.285, 0]} d={0.026} s={[0.7, 1.4, 0.7]} c="#e8c04a" />
      </At>

      {/* N3 春日の 鳥居（今までの もの）と 前の 石灯籠 4つ（低画質は 2つ） */}
      <At {...L.N3_kasugaTorii}>
        <Cy p={[-0.08, 0.11, 0]} rt={0.016} rb={0.018} h={0.22} c="#e84f45" seg={6} />
        <Cy p={[0.08, 0.11, 0]} rt={0.016} rb={0.018} h={0.22} c="#e84f45" seg={6} />
        <Bx p={[0, 0.22, 0]} s={[0.26, 0.032, 0.04]} c="#e84f45" />
        <Bx p={[0, 0.17, 0]} s={[0.2, 0.02, 0.03]} c="#e84f45" />
        {(low
          ? [
              [-0.07, 0.1],
              [0.07, 0.1],
            ]
          : [
              [-0.07, 0.07],
              [0.07, 0.07],
              [-0.09, 0.16],
              [0.09, 0.16],
            ]
        ).map(([x, z]) => (
          <group key={`${x},${z}`} position={[x!, 0, z!]}>
            <Cy p={[0, 0.006, 0]} rt={0.012} rb={0.015} h={0.012} c="#c9c4b8" seg={6} />
            <Cy p={[0, 0.025, 0]} rt={0.005} h={0.03} c="#c9c4b8" seg={6} />
            <Bx p={[0, 0.045, 0]} s={[0.018, 0.014, 0.018]} c={lampCol} kind={lampKind} />
            <Cn p={[0, 0.058, 0]} rad={0.016} h={0.012} c="#b8b2a6" seg={6} />
            <Bl p={[0, 0.066, 0]} d={0.007} c="#b8b2a6" />
          </group>
        ))}
      </At>
    </group>
  );
}

/** 鹿 1頭の 形（体・首・頭・足 4本・耳。頂点の 色で 1つに まとめる。高さ 0.07）。 */
function deerGeometry(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string][] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Matrix4, col: string) => {
    g.applyMatrix4(m);
    parts.push([g.index ? g.toNonIndexed() : g, col]);
  };
  const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
  const body = "#c8915a";
  add(new THREE.BoxGeometry(0.05, 0.024, 0.022), T(0, 0.04, 0), body);
  add(
    new THREE.BoxGeometry(0.012, 0.03, 0.012),
    T(0.022, 0.06, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.4)),
    body,
  );
  add(new THREE.BoxGeometry(0.02, 0.013, 0.013), T(0.032, 0.074, 0), body);
  add(new THREE.BoxGeometry(0.004, 0.01, 0.01), T(0.026, 0.084, 0), "#a87444");
  for (const [x, z] of [
    [-0.019, -0.007],
    [-0.019, 0.007],
    [0.019, -0.007],
    [0.019, 0.007],
  ]) {
    add(new THREE.BoxGeometry(0.006, 0.03, 0.006), T(x!, 0.015, z!), "#a87444");
  }
  add(new THREE.BoxGeometry(0.012, 0.01, 0.012), T(-0.026, 0.048, 0), "#fff6ea");
  const geos = parts.map(([g, col]) => {
    const c = new THREE.Color(col);
    const n = g.getAttribute("position").count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute("uv");
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());
  return merged;
}

/** N2 奈良の 鹿 5頭（1つの 形を インスタンスで。ゆっくり 首を ふるように 向きを かえる）。 */
function Deer({ still }: { still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => deerGeometry(), []);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  const bases = useMemo(() => DEER.map((d, i) => frameMatrix(d.lat, d.lon, { yaw: i * 1.7 })), []);
  const tmp = useMemo(() => new THREE.Matrix4(), []);
  const place = (t: number) => {
    const im = ref.current;
    if (!im) return;
    bases.forEach((b, i) => {
      const sway = still ? 0 : Math.sin(t * 0.7 + i * 2.1) * 0.5;
      tmp
        .copy(b)
        .multiply(new THREE.Matrix4().makeRotationY(sway))
        .scale(new THREE.Vector3(0.85, 0.85, 0.85));
      im.setMatrixAt(i, tmp);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => place(0));
  useFrame((state) => {
    if (!still) place(state.clock.elapsedTime);
  });
  return (
    <instancedMesh
      ref={ref}
      args={[geo, undefined, DEER.length]}
      frustumCulled={false}
      raycast={() => {}}
    >
      <meshStandardMaterial vertexColors roughness={0.85} />
    </instancedMesh>
  );
}
