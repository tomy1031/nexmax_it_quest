/** 光の 線が 通る 道。at(u) の u は 0（はじめ）〜 1（おわり）。長さで 等しく 進む。 */
export type Pt = { x: number; y: number };
export type Path = {
  length: number;
  at: (u: number) => Pt;
  /** 進む 向き（ラジアン） */
  dir: (u: number) => number;
};

/** 細かい 点の 列から 道を 作る。 */
export function track(points: Pt[]): Path {
  const sum = [0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    sum.push(sum[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = sum.at(-1)!;
  const at = (u: number) => {
    const d = Math.min(1, Math.max(0, u)) * length;
    let lo = 0;
    let hi = sum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (sum[m]! <= d) lo = m;
      else hi = m;
    }
    const a = points[lo]!;
    const b = points[hi]!;
    const k = sum[hi]! > sum[lo]! ? (d - sum[lo]!) / (sum[hi]! - sum[lo]!) : 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
  const e = Math.min(0.01, 2 / Math.max(length, 1));
  return {
    length,
    at,
    dir: (u) => {
      const a = at(Math.max(0, u - e));
      const b = at(Math.min(1, u + e));
      return Math.atan2(b.y - a.y, b.x - a.x);
    },
  };
}

/** 点を なめらかに つないだ 道。例 curve([100, 200], [400, 120], [900, 300]) */
export function curve(...pts: [number, number][]): Path {
  const out: Pt[] = [];
  const p = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))]!;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const n = Math.max(8, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 8));
    for (let k = i ? 1 : 0; k <= n; k += 1) {
      const s = k / n;
      const f = (q: 0 | 1) =>
        0.5 *
        (2 * b[q] +
          (c[q] - a[q]) * s +
          (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * s * s +
          (3 * b[q] - a[q] - 3 * c[q] + d[q]) * s * s * s);
      out.push({ x: f(0), y: f(1) });
    }
  }
  return track(out);
}
/** まっすぐの 折れ線。 */
export const lines = (...pts: [number, number][]) => track(pts.map(([x, y]) => ({ x, y })));
/** だ円の 弧。角度は 度（0 右・90 下・-90 上）。turns 1 で 1周・-1 で 逆まわり。 */
export function arc(cx: number, cy: number, rx: number, ry = rx, startDeg = -90, turns = 1): Path {
  const n = Math.max(24, Math.ceil(Math.abs(turns) * 96));
  return track(
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((startDeg + (360 * turns * i) / n) * Math.PI) / 180;
      return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    }),
  );
}
/** 角の 丸い 四角の ふち（左上から 右回り。turns が 負なら 逆）。 */
export function frame(x: number, y: number, w: number, h: number, r = 24): Path {
  return svg(
    `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}`,
  );
}
/** SVG の 道の 書き方（"M100 200C…"）から 作る。 */
export function svg(d: string): Path {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
  el.setAttribute("d", d);
  const len = el.getTotalLength();
  const n = Math.max(16, Math.ceil(len / 6));
  return track(
    Array.from({ length: n + 1 }, (_, i) => {
      const p = el.getPointAtLength((len * i) / n);
      return { x: p.x, y: p.y };
    }),
  );
}
/** 道を つなぐ（間が あいて いれば まっすぐ つながる）。 */
export const join = (...paths: Path[]) =>
  track(
    paths.flatMap((p) => {
      const n = Math.max(2, Math.ceil(p.length / 6));
      return Array.from({ length: n + 1 }, (_, i) => p.at(i / n));
    }),
  );
/** 道の a〜b（0〜1）だけ。a > b で 逆むき。 */
export function part(p: Path, a: number, b: number): Path {
  const n = Math.max(2, Math.ceil((p.length * Math.abs(b - a)) / 6));
  return track(Array.from({ length: n + 1 }, (_, i) => p.at(a + ((b - a) * i) / n)));
}
