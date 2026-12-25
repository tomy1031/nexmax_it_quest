import { onScreen, tween } from "@/app/movie/film-time";
import { lightLine, title, twinkle } from "@/app/movie/graphics/brushes";
import { curve } from "@/app/movie/graphics/path";
import type { Keys } from "@/app/movie/graphics/part1-tools";
import { INK, type Part } from "@/app/movie/graphics/tools";
import { t as ui } from "@/lib/t";

/** 夜の 大阪（14.4〜17.8）。1本の 光の 線が、塔 → 観覧車 → 城の 形を なぞり、高い 所に 星が 残る。 */
const PAIR_AT = 14;
/** film-shots.tsx の Pair と 同じ カメラ。 */
const camera: Keys = [
  { t: 0, pos: [0, 1.12, 2.0], look: [0, 0.98, 0], fov: 38 },
  { t: 4, pos: [0.35, 1.25, 3.3], look: [0, 0.98, -0.6], fov: 42 },
];
/** 町の 中の 置き場所（film-sets.tsx の NightCity と 同じ）: 横・奥・大きさ・向き */
const PLACE = {
  tower: [-6.5, -8.5, 6.4, 0.3],
  wheel: [1.2, -10, 7, 0.1],
  keep: [8.5, -9.5, 7, -0.3],
} as const;
type Spot = [keyof typeof PLACE, number, number, number?];
/** 建物の 中の 点（横・高さ・手前）が 画面の どこか。 */
function at(t: number, [name, x, y, z = 0]: Spot) {
  const [px, pz, s, yaw] = PLACE[name];
  const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
  return onScreen(camera, Math.max(0, t - PAIR_AT), [
    px + s * (c * x + n * z),
    s * y - 3.4,
    pz + s * (c * z - n * x) - 9,
  ]);
}
const cabin = (deg: number): Spot => {
  const a = (deg * Math.PI) / 180;
  return ["wheel", Math.sin(a) * 0.58, 0.63 + Math.cos(a) * 0.58, 0.06];
};
const OUTLINE: Spot[] = [
  ["tower", -0.28, 0.93],
  ["tower", -0.27, 1.05],
  ["tower", -0.19, 1.13],
  ["tower", -0.035, 1.18],
  ["tower", 0, 1.36],
  ["tower", 0.035, 1.18],
  ["tower", 0.19, 1.13],
  ["tower", 0.27, 1.05],
  ...[-66, -48, -30, -12, 6, 24, 42, 56].map(cabin),
  ["keep", -0.37, 0.98, 0.26],
  ["keep", -0.16, 1.07],
  ["keep", -0.17, 1.14],
  ["keep", -0.1, 1.065],
  ["keep", 0.1, 1.065],
  ["keep", 0.17, 1.14],
  ["keep", 0.16, 1.07],
  ["keep", 0.37, 0.98, 0.26],
];
/** 星が 残る 所と、光が そこを 通る 秒・大きさ。 */
const STARS: [Spot, number, number][] = [
  [["tower", 0, 1.38], 15.55, 30],
  [cabin(-48), 15.7, 22],
  [cabin(6), 15.78, 28],
  [cabin(50), 15.86, 20],
  [["keep", -0.17, 1.17], 15.98, 24],
  [["keep", 0.17, 1.17], 16.06, 30],
];
const osaka: Part = {
  from: 14.4,
  to: 17.8,
  draw(_, t, g) {
    title(g, ui("movie.osaka"), 54, 186, { from: 14.55, to: 17.7, size: 104, align: "left" });
    title(g, "2032", 56, 262, {
      from: 14.72,
      to: 17.7,
      size: 62,
      align: "left",
      color: INK.gold,
    });
    const points = OUTLINE.map((s) => at(t, s));
    const first = points[0]!;
    const last = points.at(-1)!;
    const road = curve(
      [-60, 330],
      [90, 318],
      [Math.min(230, first.x - 40), 296],
      ...points.map((p): [number, number] => [p.x, p.y]),
      [Math.max(1640, last.x + 60), last.y - 90],
    );
    lightLine(g, road, {
      head: (q) => tween(q, 14.75, 1.75, "move"),
      trail: 0.42,
      width: 10,
      sparks: 9,
      seed: "sky",
    });
    for (const [spot, when, r] of STARS) {
      const p = at(t, spot);
      twinkle(g, p.x, p.y, r, when + 0.35, 1.4);
    }
  },
};
export const osakaParts: Part[] = [osaka];
