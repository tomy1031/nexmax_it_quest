import { MathUtils, Ray, Vector3, type BufferGeometry } from "three";
import { onBody, type Torso } from "@/three/avatar/form";

const { clamp, lerp } = MathUtils;
/** 測る 角度（正面 0 〜 後ろ π。服は 左右 ほぼ 同じ なので 左だけ）と 高さ。 */
const [COLS, ROWS] = [12, 10];
const [LOW, HIGH] = [0.3, 0.632];
/** これより 厚い 所（フード・大きい えり）は、ひもが 下を 通る。 */
const MOST = 0.026;

/** 体の 表の 点と、面の 向き。 */
export function bodyFace(t: Torso, a: number, y: number): [Vector3, Vector3] {
  const du = onBody(t, a + 0.03, y).sub(onBody(t, a - 0.03, y));
  const dv = onBody(t, a, y + 0.004).sub(onBody(t, a, y - 0.004));
  return [onBody(t, a, y), du.cross(dv).normalize()];
}

/**
 * 着て いる 上着の 厚み（体の 表から 服の 表まで m）を 測る。かばんの ひもと 袋が、うすい シャツでも 厚い コートでも 服の 上に 乗る。
 * 返す 関数は [角度, 高さ] → 厚み。
 */
export function thicknessOf(geos: BufferGeometry[], t: Torso): (a: number, y: number) => number {
  const hit = new Vector3();
  // 三角形と、その 高さの 下と 上（ちがう 高さの 物を すぐ とばす）
  const tris = geos.flatMap((g) => {
    const pos = g.getAttribute("position");
    const idx = g.index!;
    return Array.from({ length: idx.count / 3 }, (_, k) => {
      const p = [0, 1, 2].map((i) =>
        new Vector3().fromBufferAttribute(pos, idx.getX(k * 3 + i)),
      ) as [Vector3, Vector3, Vector3];
      const ys = p.map((q) => q.y);
      return { p, low: Math.min(...ys), high: Math.max(...ys) };
    });
  });
  const table: number[][] = [];
  for (let r = 0; r <= ROWS; r += 1) {
    const y = lerp(LOW, HIGH, r / ROWS);
    table.push(
      Array.from({ length: COLS + 1 }, (_, i) => {
        const [p, n] = bodyFace(t, (i / COLS) * Math.PI, y);
        const from = p.clone().addScaledVector(n, 0.1);
        const ray = new Ray(from, n.clone().negate());
        const [low, high] = [Math.min(p.y, from.y), Math.max(p.y, from.y)];
        let far = 0;
        for (const q of tris)
          if (q.high > low && q.low < high && ray.intersectTriangle(...q.p, false, hit))
            far = Math.max(far, 0.1 - hit.distanceTo(from));
        return Math.min(far, MOST);
      }),
    );
  }
  return (angle, y) => {
    const u = (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / Math.PI) * COLS;
    const v = clamp((y - LOW) / (HIGH - LOW), 0, 1) * ROWS;
    const [i, j] = [Math.min(COLS - 1, Math.floor(u)), Math.min(ROWS - 1, Math.floor(v))];
    const row = (r: number) => lerp(table[r]![i]!, table[r]![i + 1]!, u - i);
    return lerp(row(j), row(j + 1), v - j);
  };
}
