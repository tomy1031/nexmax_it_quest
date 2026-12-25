import { LatheGeometry, Vector2 } from "three";
import { box, block, merge, paint } from "@/factory/kit";

/**
 * まくらもとの 物。最初の 場面（目覚まし）で 大きく うつるので、角ばらない 丸い 形に する。
 */

/** 横から 見た 線（半径, 高さ）を ぐるっと 回した 形。下から 上へ 書く。 */
const turn = (line: [number, number][], color: string, seg = 28) =>
  paint(
    new LatheGeometry(
      line.map(([r, y]) => new Vector2(r, y)),
      seg,
    ),
    color,
    null,
  );

/** 点の 間を なめらかに つなぐ（Catmull-Rom）。 */
function curve(pts: [number, number][], n = 5): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [a, b, c, d] = [
      pts[Math.max(0, i - 1)]!,
      pts[i]!,
      pts[i + 1]!,
      pts[i + 2] ?? pts[i + 1]!,
    ];
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const at = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([Math.max(0, at(0)), at(1)]);
    }
  }
  return [...out, pts[pts.length - 1]!];
}

/** 電気スタンド（高さ 0.45。home/table-lamp と 同じ 大きさ・置き場所）。 */
export function tableLamp() {
  const wood = "#e0b98a";
  return merge([
    // 木の 台（丸い 皿 → 丸い 玉 → 細い 首）
    turn(
      [
        [0, 0],
        ...curve([
          [0.066, 0.002],
          [0.074, 0.012],
          [0.068, 0.026],
          [0.034, 0.036],
        ]),
        ...curve([
          [0.03, 0.038],
          [0.064, 0.074],
          [0.074, 0.112],
          [0.06, 0.152],
          [0.026, 0.182],
          [0.017, 0.2],
          [0.016, 0.25],
        ]),
      ],
      wood,
    ),
    turn(
      [
        [0.018, 0.196],
        [0.026, 0.199],
        [0.027, 0.206],
        [0.018, 0.21],
      ],
      "#c98f4e",
    ),
    // 布の かさ（ふちに 細い 帯）
    turn(
      [
        [0.112, 0.226],
        [0.122, 0.23],
        [0.0845, 0.438],
        [0.078, 0.443],
        [0, 0.441],
      ],
      "#fff3da",
      36,
    ),
    turn(
      [
        [0.1215, 0.226],
        [0.1255, 0.229],
        [0.1235, 0.243],
        [0.1175, 0.246],
      ],
      "#f1cf98",
      36,
    ),
    turn(
      [
        [0.0865, 0.43],
        [0.0885, 0.434],
        [0.087, 0.444],
        [0.076, 0.447],
      ],
      "#f1cf98",
      36,
    ),
    // かさの うらがわ（下から 見えた ときに 向こうが すけない）
    turn(
      [
        [0.078, 0.436],
        [0.116, 0.23],
      ],
      "#ffe9bf",
      36,
    ),
  ]);
}

/** 目覚まし時計（画面は +x。横はば 0.27・おく行き 0.12）。 */
export function alarmClock() {
  return merge([
    block(0.12, 0.13, 0.27, "#f7ead0", { round: 0.032 }),
    // 数字の 画面の わく
    box(0.01, 0.1, 0.238, "#2b2f3a", { pos: [0.0575, 0.065, 0], round: 0.004 }),
    // 上の 止める ボタン
    block(0.056, 0.022, 0.1, "#f08a6b", { pos: [-0.006, 0.126, 0], round: 0.01 }),
    ...[-0.09, 0.09].map((z) =>
      block(0.07, 0.012, 0.03, "#c9a06a", { pos: [0, -0.004, z], round: 0.004 }),
    ),
  ]);
}
