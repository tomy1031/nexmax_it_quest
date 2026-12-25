import { clamp01 } from "@/app/movie/film-time";
import { lightLine, type LightLine } from "@/app/movie/graphics/brushes";
import { type Pt, track } from "@/app/movie/graphics/path";
import type { Tools } from "@/app/movie/graphics/tools";

/**
 * 頭の 場所を「何秒に どこ」で 決める 光の 線。動く 紙の かどや 回る 輪など、道の 形が 変わる 物を 追える。
 * at は 秒 → 場所（from より 前は よばれない）。尾は trail 秒だけ 前の 場所まで。
 */
export function comet(
  g: Tools,
  at: (t: number) => Pt,
  o: Omit<LightLine, "head" | "trail"> & { from: number; to: number; trail?: number },
) {
  const { from, to, trail = 0.42, ...rest } = o;
  const t = g.t;
  if (t <= from || t >= to + trail) return;
  // 光の つぶの ために、尾より 少し 前まで 道を 作る
  const [a, b] = [Math.max(from, t - trail - 0.7), Math.min(t, to)];
  if (b <= a) return;
  const n = Math.max(4, Math.ceil((b - a) * 120));
  const pts = Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n));
  const p = track(pts);
  if (p.length < 1) return;
  const sum = [0];
  for (let i = 1; i <= n; i += 1)
    sum.push(sum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  const u = (q: number) => {
    const x = clamp01((q - a) / (b - a)) * n;
    const i = Math.min(n - 1, Math.floor(x));
    return (sum[i]! + (sum[i + 1]! - sum[i]!) * (x - i)) / p.length;
  };
  lightLine(g, p, { ...rest, head: u, trail });
}
