import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { box, cyl, merge } from "@/factory/kit";
import { useSettings } from "@/lib/store";
import { loadSignTexture } from "@/three/planet/quads";

/**
 * ネオンモールの 光る 広告（帰りの 通勤の 夜の 駅の かべ。docs/design/14_地球儀の配置.md の「ネオンモールを 帰りの 通勤の 夜へ」）。
 * So さん 2026-12-13「ネオンモールの ネオンは 地球儀では なく ステージ（帰りの 通勤の 夜）に」。
 * 帰りの 駅は 全部 地下で 外が 見えないので、遠くの 建物では なく、線路の 向こうの かべの 光る 広告の 箱の 中に、
 * 夜の ネオンモールを 浅い 立体で 置く（ガラスの 入口・角の ガラスの 塔・横長の 本体・マゼンタと 紫の 帯・屋上の 看板）。
 * プノンペンの 大きな モールを 思わせる 形。実在の ロゴ・店名・書体は 使わない（看板は 仮の 画像 neonmall-logo.webp）。
 *
 * 軽さ: 動かない 所は 1つの 形（頂点の 色）、帯（マゼンタ）と 看板の 字で 合わせて 3回 描く。三角形は 約 600。
 * マゼンタの 帯は 4秒で ゆっくり 明暗。画質「軽い」と「動きを 減らす」設定では 止める。点光源は 画質「ふつう」だけ。
 * 板は XY の 面で、+z の 方を 向く（うしろの 面が かべに つく）。
 */

/** 箱の 外の 大きさ（横・たて）。 */
const NEON_AD_SIZE: [number, number] = [3.1, 1.7];

const IW = 2.9; // 中の 絵の 横
const IH = 1.5; // 中の 絵の たて
const Y0 = -0.5; // 地面の 高さ（箱の 中心が 0）
const BW = 2.0; // モールの 本体の 横
const BH = 0.5; // 本体の 高さ
const BZ = 0.12; // 本体の 前の 面
const TOP = Y0 + BH;

const MAGENTA = new THREE.Color("#ff2fa0");

function staticGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [
    // 箱の わく（銀色）と 夜空の 板・地面
    box(NEON_AD_SIZE[0], NEON_AD_SIZE[1], 0.06, "#b8bdc4", { pos: [0, 0, 0.03] }),
    box(IW, IH, 0.01, "#262a5c", { pos: [0, 0.05, 0.065] }),
    box(IW, 0.28, 0.012, "#3b3658", { pos: [0, Y0 - 0.14 + 0.0, 0.068] }),
    // 駐車場の 白い 線
    ...[-1.2, -0.9, 0.9, 1.2].map((x) =>
      box(0.02, 0.1, 0.004, "#8a8fae", { pos: [x, Y0 - 0.12, 0.076] }),
    ),
    // 本体（クリーム #f7f1e6 を 夜に 少し 暗く）
    box(BW, BH, 0.06, "#e2d8c8", { pos: [0.08, Y0 + BH / 2, BZ - 0.03] }),
    // 細い 紫の 帯（マゼンタの 下）
    box(BW + 0.02, 0.035, 0.012, "#a05cff", { pos: [0.08, TOP - 0.115, BZ + 0.006] }),
    // 屋上の ふちの 線（水色）
    box(BW + 0.02, 0.018, 0.02, "#37e0ff", { pos: [0.08, TOP + 0.009, BZ - 0.01] }),
    // ガラスの 入口（中央。前へ 出る。あたたかい 色で 光る）と、ガラスの 縦の 線
    box(0.52, 0.56, 0.05, "#ffd9a0", { pos: [0.08, Y0 + 0.28, BZ + 0.025] }),
    ...[-0.13, 0, 0.13].map((dx) =>
      box(0.012, 0.5, 0.004, "#c9a77a", { pos: [0.08 + dx, Y0 + 0.25, BZ + 0.052] }),
    ),
    // 入口の 白い ひさし
    box(0.72, 0.03, 0.08, "#ffffff", { pos: [0.08, Y0 + 0.4, BZ + 0.04] }),
    // 左はしの 角の ガラスの 塔（丸い）と 階の 線
    cyl(0.16, 0.66, "#ffe3b8", { pos: [-BW / 2 + 0.1, Y0 + 0.33, BZ - 0.02] }, 14),
    ...[0.18, 0.34, 0.5].map((y) =>
      cyl(0.165, 0.012, "#c9a77a", { pos: [-BW / 2 + 0.1, Y0 + y, BZ - 0.02] }, 14),
    ),
    // 屋上の 看板の 足と、裏の 濃い 板（白い 字が 読めるように）
    box(0.03, 0.12, 0.02, "#d8d2e0", { pos: [-0.4, TOP + 0.06, BZ - 0.04] }),
    box(0.03, 0.12, 0.02, "#d8d2e0", { pos: [0.56, TOP + 0.06, BZ - 0.04] }),
    box(1.3, 0.38, 0.016, "#c4007a", { pos: [0.08, TOP + 0.27, BZ - 0.042] }),
    box(1.26, 0.34, 0.02, "#3a2050", { pos: [0.08, TOP + 0.27, BZ - 0.03] }),
    // 入口の 左右の ヤシ（かげ絵）
    ...[-0.36, 0.52].flatMap((x) => [
      box(0.03, 0.34, 0.01, "#2c2a45", { pos: [x, Y0 + 0.17, BZ + 0.07] }),
      box(0.22, 0.04, 0.01, "#2f5a4a", { pos: [x, Y0 + 0.35, BZ + 0.072], rot: [0, 0, 0.35] }),
      box(0.22, 0.04, 0.01, "#2f5a4a", { pos: [x, Y0 + 0.35, BZ + 0.072], rot: [0, 0, -0.35] }),
    ]),
    // 星
    ...[
      [-1.25, 0.6],
      [-0.7, 0.68],
      [1.0, 0.62],
      [1.3, 0.45],
      [-1.3, 0.25],
      [1.25, 0.1],
    ].map(([x, y]) => box(0.025, 0.025, 0.004, "#fff6d8", { pos: [x!, y!, 0.072] })),
  ];
  const g = merge(p);
  p.forEach((x) => x.dispose());
  return g;
}

/** マゼンタの 帯（本体の 上の ふち。前に 出す）。 */
function magentaGeometry(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(BW + 0.04, 0.09, 0.016).translate(0.08, TOP - 0.05, BZ + 0.009);
}

export function NeonMallAd({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const still = useMemo(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
    [],
  );
  const geo = useMemo(() => staticGeometry(), []);
  const magenta = useMemo(() => magentaGeometry(), []);
  const logoGeo = useMemo(
    () => new THREE.PlaneGeometry(1.2, 0.3).translate(0.08, TOP + 0.27, BZ - 0.018),
    [],
  );
  useLayoutEffect(
    () => () => [geo, magenta, logoGeo].forEach((g) => g.dispose()),
    [geo, magenta, logoGeo],
  );
  const logo = useMemo(() => loadSignTexture("neonmall-logo.webp"), []);
  const magentaMat = useRef<THREE.MeshBasicMaterial>(null);
  // 4秒で ゆっくり 明暗（画質「軽い」・動きを 減らす 設定では 止める）
  const animate = !low && !still;
  useFrame((state) => {
    if (!animate || !magentaMat.current) return;
    const k = 1 + Math.sin((state.clock.elapsedTime / 4) * Math.PI * 2) * 0.22;
    magentaMat.current.color.copy(MAGENTA).multiplyScalar(k);
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} raycast={() => {}}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <mesh geometry={magenta} raycast={() => {}}>
        <meshBasicMaterial ref={magentaMat} color={MAGENTA} toneMapped={false} />
      </mesh>
      <mesh geometry={logoGeo} raycast={() => {}}>
        <meshBasicMaterial map={logo} transparent alphaTest={0.1} toneMapped={false} />
      </mesh>
      {/* 前の 床と かべを うすく マゼンタに 照らす（画質「ふつう」だけ） */}
      {!low && <pointLight position={[0, 0.2, 1.0]} color="#ff5fb8" intensity={1.6} distance={4} />}
    </group>
  );
}
