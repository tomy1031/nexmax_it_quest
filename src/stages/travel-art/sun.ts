import * as THREE from "three";
import type { TreeAt } from "@/factory/foliage";

/** 旅の 場面の 木かげ・光の すじ・水の 形の 計算（描く 部品は light.tsx）。 */

type V3 = readonly [number, number, number];

/** 木かげの 丸（まん中 x・z と 半径 m、こさ 0〜1）。 */
export type Shade = readonly [number, number, number, number?];

/** 木の 列から、日の 向きに ずらした 木かげを 作る。 */
export function shadesOf(trees: readonly TreeAt[], sun: V3, k = 1): Shade[] {
  const [dx, dz] = [-sun[0] / sun[1], -sun[2] / sun[1]];
  return trees
    .filter((t) => t.kind !== "shrub")
    .map((t) => {
      const s = t.s ?? 1;
      const h = (t.kind === "cedar" ? 3.4 : 2.9) * s;
      return [t.p[0] + dx * h, t.p[2] + dz * h, (t.kind === "cedar" ? 2.6 : 3.1) * s, k] as const;
    });
}

/** 光の すじ 1本: 地面に 当たる 所 x・z と、はば m。 */
export type SunBeam = readonly [number, number, number];

/** 海や 堀の 水の 形（寝かせる 前の XY の 面。WaterPlane の shape に 渡す）。四角は [左 x, 右 x, おく z, 手前 z]。 */
export function waterRects(
  rects: readonly (readonly [number, number, number, number])[],
): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const [x0, x1, z0, z1] of rects)
    pos.push(x0, -z1, 0, x1, -z1, 0, x1, -z0, 0, x0, -z1, 0, x1, -z0, 0, x0, -z0, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}
