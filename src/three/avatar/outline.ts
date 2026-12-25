import { MathUtils, Vector3, type BufferGeometry } from "three";
import { fine, grid, type P2, type Paint } from "@/three/avatar/form";

/** 小物の 平たい 形（めがねの わく・髪の ピン・ペンダント）を、ふちの 点で 決める。 */
const { lerp } = MathUtils;
export const TURN = Math.PI * 2;

/** 形の ふちの 点（てっぺんから 時計回り。めがねの わく・ピン・ちょうの 羽）。 */
export type Outline = P2[];
/** 点を ならべ直す: 曲がった 所は 細かく、まっすぐな 所は あらく。 */
export function even(line: Outline, about: number): Outline {
  const count = fine(about);
  const n = line.length;
  const at = (i: number) => line[((i % n) + n) % n]!;
  const dir = (i: number) => Math.atan2(at(i + 1)[1] - at(i)[1], at(i + 1)[0] - at(i)[0]);
  const len = line.map((_, i) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]));
  const all = len.reduce((x, y) => x + y, 0);
  const bend = (i: number) => {
    const d = dir(i) - dir(i - 1);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  const cost = [0];
  for (let i = 0; i < n; i += 1)
    cost.push(cost[i]! + (0.75 * len[i]!) / all + (bend(i) + bend(i + 1)) / 2 / TURN);
  let k = 0;
  return Array.from({ length: count }, (_, j): P2 => {
    const want = (j / count) * cost[n]!;
    while (cost[k + 1]! < want) k += 1;
    const f = (want - cost[k]!) / (cost[k + 1]! - cost[k]!);
    return [lerp(at(k)[0], at(k + 1)[0], f), lerp(at(k)[1], at(k + 1)[1], f)];
  });
}
/** 角の 丸い 四角（n = 2 で 丸・大きいほど 四角い）。move で 形を くずす。 */
export const rounded = (
  w: number,
  h: number,
  n: number,
  move: (x: number, y: number) => P2 = (x, y) => [x, y],
  count = 22,
): Outline =>
  even(
    Array.from({ length: 120 }, (_, i): P2 => {
      const a = (i / 120) * TURN;
      const pw = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / n);
      const [x, y] = move(pw(Math.sin(a)), pw(Math.cos(a)));
      return [x * w, y * h];
    }),
    count,
  );
/** 多角形の 角を 丸く する。 */
const soften = (p: Outline, k: number): Outline =>
  p.flatMap((a, i): P2[] => {
    const b = p[(i + 1) % p.length]!;
    return [
      [lerp(a[0], b[0], k), lerp(a[1], b[1], k)],
      [lerp(a[0], b[0], 1 - k), lerp(a[1], b[1], 1 - k)],
    ];
  });
export const star = (r: number, inner: number): Outline => {
  const sharp = Array.from({ length: 10 }, (_, i): P2 => {
    const a = (i / 10) * TURN;
    const q = i % 2 ? r * inner : r;
    return [Math.sin(a) * q, Math.cos(a) * q];
  });
  return even([0.2, 0.25, 0.25].reduce(soften, sharp), 25);
};
export const heart = (r: number): Outline =>
  even(
    Array.from({ length: 120 }, (_, i): P2 => {
      const a = (i / 120) * TURN;
      const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      // 下の 先は 丸く
      const round = Math.max(0, -y - 11) ** 1.4 * 0.2;
      return [Math.sin(a) ** 3 * r * 1.02, ((y + 2 + round) / 16) * r];
    }),
    24,
  );

/**
 * ふちの 点から、ふっくら した 形を 作る（裏は 平ら・表が 前 z へ ふくらむ）。
 * high = 厚み、dent = 場所ごとの 高さの 倍率（花びらの みぞ など）。色の 式の v は ふち 0 → まん中 1。
 */
export function puff(
  line: Outline,
  high: number,
  color: Paint,
  o: { rows?: number; dent?: (x: number, y: number) => number; back?: number } = {},
): BufferGeometry {
  const n = line.length;
  const rows = o.rows ?? 3;
  return grid(
    (u, v) => {
      const p = line[Math.round(u * n) % n]!;
      const j = Math.round(v * (rows + 1));
      // いちばん 外の 輪は 裏の ふち
      if (!j) return new Vector3(p[0] * 0.97, p[1] * 0.97, -(o.back ?? 0.004));
      const k = 1 - (j - 1) / rows;
      const [x, y] = [p[0] * k, p[1] * k];
      const up = Math.sqrt(Math.max(0, 1 - k ** 2.6));
      return new Vector3(x, y, high * lerp(0.35, 1, up) * (o.dent?.(x, y) ?? 1));
    },
    n,
    rows + 1,
    { loop: true, flip: true, exact: true, color },
  );
}
