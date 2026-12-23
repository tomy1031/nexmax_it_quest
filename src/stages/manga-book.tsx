import { Suspense, useEffect, useMemo, useState } from "react";
import { useTexture } from "@react-three/drei";
import { box, FLAT, merge } from "@/factory/kit";
import { BASE_URL } from "@/lib/env";
import { kashiItem } from "@/lib/manga-kashi";
import { onFx } from "@/stages/events";
import type { Shot, V3 } from "@/three/layout";

/**
 * 先輩が 貸して くれる まんが（docs/design/24_レクチャーの時間.md §10）の 3D の 本。
 * 台本の fx「manga-<content/manga-kashi.json の id>」で 机の 上に 出る。表紙は ライブラリの 本と 同じ 絵。
 */
const W = 0.2;
const D = 0.27;
const H = 0.024;

/** 台本の fx から、いま 机に ある まんが（content/library/manga/ の id）。 */
export function useMangaFx(): string | null {
  const [manga, setManga] = useState<string | null>(null);
  useEffect(
    () =>
      onFx((id) => {
        if (!id.startsWith("manga-")) return;
        const item = kashiItem(id.slice("manga-".length));
        if (item) setManga(item.manga);
      }),
    [],
  );
  return manga;
}

/** 本を 上から 見る カメラ（台本の focus「manga-kashi」）。 */
export function mangaShot([x, y, z]: V3): Shot {
  return { pos: [x - 0.1, y + 0.62, z + 0.62], look: [x, y, z - 0.02], fov: 42 };
}

export function MangaBook({ manga, at, yaw = 0.18 }: { manga: string; at: V3; yaw?: number }) {
  return (
    <Suspense fallback={null}>
      <Book manga={manga} at={at} yaw={yaw} />
    </Suspense>
  );
}

function Book({ manga, at, yaw }: { manga: string; at: V3; yaw: number }) {
  const cover = useTexture(`${BASE_URL}library/covers/${manga}.webp`);
  const body = useMemo(
    () =>
      merge([
        box(W, 0.003, D, "#c88cf5", { pos: [0, 0.0015, 0] }),
        box(W - 0.01, H - 0.006, D - 0.012, "#fffaf0", { pos: [0.004, H / 2, 0] }),
        box(0.006, H, D, "#ff9ec4", { pos: [-W / 2 + 0.003, H / 2, 0] }),
      ]),
    [],
  );
  useEffect(() => () => body.dispose(), [body]);
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <mesh geometry={body} material={FLAT} raycast={() => null} />
      <mesh position={[0, H + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[W, D]} />
        <meshBasicMaterial map={cover} toneMapped={false} />
      </mesh>
    </group>
  );
}
