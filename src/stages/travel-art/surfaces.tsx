import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { merge, FLAT } from "@/factory/kit";
import { floorMaterial, type SurfaceName } from "@/factory/surface-atlas";
import { useSceneSeason } from "@/lib/season";
import { useSettings } from "@/lib/store";
import { FloorShadow } from "@/three/FloorShadow";

import type { Parts, PaintFloor } from "./drawing";
// この工房が置くのは描画だけ。衝突やタップには参加させない。
export function Detail({ make }: { make: (low: boolean) => Parts }) {
  const low = useSettings((s) => s.quality === "low");
  // 木の色は季節で変わる（garden.ts）。続けて別のステージに移っても、その日の季節で作り直す
  const season = useSceneSeason();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => merge(make(low)), [low, make, season]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

// 床の面に合わせて、照明・接地影・石材の粒と目地を1枚に焼く。座標はワールドと同じメートル。
// XY平面を-X回転するため、絵の下側が手前（+z）。画像の追加読込・毎フレームの描き直しは不要。
export function Surface({
  extent,
  y,
  draw,
  shadow = true,
  surf,
  gloss,
  dark,
}: {
  extent: [number, number, number, number];
  y: number;
  draw: PaintFloor;
  /** 物の かげを 落とす（川など、床では ない 絵は false）。 */
  shadow?: boolean;
  /** 重ねる 模様（書かなければ 床の 絵が 決めた 物。null は なし）。 */
  surf?: SurfaceName | null;
  /** つやだけ この 材質に する（絵に もう 木目が ある 床など）。書かなければ 重ねる 模様と 同じ。 */
  gloss?: SurfaceName | null;
  /** 物の かげの こさ（書かなければ 0.3）。日ざしの 強い 外は 0.45〜0.6。 */
  dark?: number;
}) {
  const [x0, z0, x1, z1] = extent;
  const low = useSettings((s) => s.quality === "low");
  const season = useSceneSeason();
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    const w = x1 - x0,
      d = z1 - z0,
      s = Math.min(low ? 64 : 110, (low ? 768 : 1536) / Math.max(w, d));
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(d * s);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(canvas.width / w, canvas.height / d);
    ctx.translate(-x0, -z0);
    draw(ctx);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = low ? 1 : 4;
    return map;
    // 地面の花びらは季節で変わる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x0, z0, x1, z1, low, draw, season]);
  useEffect(() => () => texture.dispose(), [texture]);
  const detail = surf === undefined ? (draw.surf === undefined ? "stone" : draw.surf) : surf;
  const shine = gloss === undefined ? detail : gloss;
  const material = useMemo(() => floorMaterial(texture, detail, shine), [texture, detail, shine]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(x0 + x1) / 2, y, (z0 + z1) / 2]}
        material={material}
        raycast={() => null}
      >
        <planeGeometry args={[x1 - x0, z1 - z0]} />
      </mesh>
      {shadow && (
        <FloorShadow
          size={[x1 - x0, z1 - z0]}
          position={[(x0 + x1) / 2, y + 0.004, (z0 + z1) / 2]}
          opacity={dark}
        />
      )}
    </>
  );
}
