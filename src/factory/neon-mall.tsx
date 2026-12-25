import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { box, merge } from "@/factory/kit";
import { useSettings } from "@/lib/store";
import { loadSignTexture } from "@/three/planet/quads";

/**
 * ネオンモールの 光る 広告（帰りの 通勤の 夜の 駅の かべ。docs/design/14_地球儀の配置.md の「ネオンモールを 帰りの 通勤の 夜へ」）。
 * So さん 2026-12-13「ネオンモールの ネオンは 地球儀では なく ステージ（帰りの 通勤の 夜）に」。
 * 帰りの 駅は 全部 地下で 外が 見えないので、遠くの 建物では なく、線路の 向こうの かべの 光る 広告の 箱の 中に、
 * 夜の ネオンモールの 絵（neon-mall-night）を 置き、マゼンタの 帯と 屋上の 看板だけ 前に 出す。
 * プノンペンの 大きな モールを 思わせる 形。実在の ロゴ・店名・書体は 使わない（看板は 仮の 画像 neonmall-logo.webp）。
 *
 * 軽さ: わく・絵・帯（マゼンタ）・看板の 字の 4回だけ 描く。
 * マゼンタの 帯は 4秒で ゆっくり 明暗。画質「軽い」と「動きを 減らす」設定では 止める。点光源は 画質「ふつう」だけ。
 * 板は XY の 面で、+z の 方を 向く（うしろの 面が かべに つく）。
 */

/** 箱の 外の 大きさ（横・たて）。 */
const NEON_AD_SIZE: [number, number] = [3.1, 1.7];

/** 中の 絵（neon-mall-night）の 大きさと、うしろの 面からの 出。 */
const ART: ArtItem[] = [{ at: [0, 0, 0.068], size: [2.92, 1.512] }];
/** 絵の 中の マゼンタの 帯の 所（まん中の x・y と 長さ）。光る 帯を 同じ 所に 重ねる。 */
const BAND = { x: 0.175, y: 0.234, w: 1.98 };
/** 看板の 字の まん中の 高さ（帯の 上の 夜空）。 */
const LOGO_Y = BAND.y + 0.27;

const MAGENTA = new THREE.Color("#ff2fa0");

/** 光る 箱の わく（かどの 丸い クリーム色）と、看板の 足と うしろの こい 板（白い 字が 読めるように）。 */
function frameGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [
    box(NEON_AD_SIZE[0], NEON_AD_SIZE[1], 0.06, "#fff3dc", { pos: [0, 0, 0.03], round: 0.028 }),
    ...[-0.45, 0.45].map((dx) =>
      box(0.035, 0.12, 0.02, "#fff0d2", { pos: [BAND.x + dx, BAND.y + 0.07, 0.076] }),
    ),
    box(1.32, 0.38, 0.016, "#ff5fb8", { pos: [BAND.x, LOGO_Y, 0.078], round: 0.007 }),
    box(1.27, 0.33, 0.02, "#3a2050", { pos: [BAND.x, LOGO_Y, 0.086], round: 0.009 }),
  ];
  const g = merge(p);
  p.forEach((x) => x.dispose());
  return g;
}

/** マゼンタの 帯（本体の 上の ふち。前に 出す）。 */
function magentaGeometry(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(BAND.w, 0.046, 0.016).translate(BAND.x, BAND.y, 0.078);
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
  const geo = useMemo(() => frameGeometry(), []);
  const magenta = useMemo(() => magentaGeometry(), []);
  const logoGeo = useMemo(
    () => new THREE.PlaneGeometry(1.2, 0.3).translate(BAND.x, LOGO_Y, 0.099),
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
      <ArtQuads name="neon-mall-night" items={ART} />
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
