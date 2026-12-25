import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MathUtils,
  ShapeUtils,
  Vector2,
  Vector3,
  type Matrix4,
} from "three";

/**
 * アバターの 土台の 形（頭と 体）。数字の 表と 式だけで 決める。
 * 頭・髪・服・めがね・かばんは、みんな この 式の 上に のせるので、ここの 数字を 変えると いっしょに 合う。
 * 座標は 身長 168cm の 人（全身 約1.15m）。頭の 部品は 頭の まん中が 原点、体の 部品は 足の 下が y=0。
 */

const { smoothstep, lerp, clamp } = MathUtils;
export type P3 = [number, number, number];
export type P2 = [number, number];

/** 関節（体の 座標）。 */
export const JOINT = {
  head: [0, 0.854, 0] as P3,
  shoulder: [0.112, 0.587, -0.004] as P3,
  hip: [0.064, 0.3, 0] as P3,
};
/** 腕を 体の 丸みに そわせて 外へ 開く 角度（腕の 部品の 中で 足す）。 */
export const ARM_OUT = 0.15;
/** 頭の 大きさ（頭の 部品を まとめて 大きく する）・胴の 長さ（こしを 動かさずに 縮める）・うでの 長さ。 */
export const HEAD_SIZE = 1.12;
export const TORSO_SIZE = 0.925;
export const ARM_SIZE = 0.95;
/** 頭の 座標の 高さ ⇔ 体の 座標の 高さ（立って いる とき）。 */
export const headToBody = (y: number) =>
  JOINT.hip[1] + (JOINT.head[1] + y * HEAD_SIZE - JOINT.hip[1]) / TORSO_SIZE;

// ── 頭 ──────────────────────────────────────────────

/** 頭や 髪の かたまり。角の 丸い 四角（n が 大きいほど 四角い）を、横・前・後ろで つなぐ。 */
export interface Lump {
  /** 横の 半分・前・後ろの 長さ。 */
  w: number;
  front: number;
  back: number;
  /** てっぺんと 下の 高さ。 */
  top: number;
  low: number;
  /** いちばん ふくらむ 高さ（前・後ろ）。 */
  midF: number;
  midB: number;
  /** 四角さ: 上から 見た 形・上半分・下半分。 */
  plan: number;
  up: number;
  down: number;
}
export const SKULL: Lump = {
  w: 0.226,
  front: 0.202,
  back: 0.2,
  top: 0.218,
  low: -0.212,
  midF: -0.062,
  midB: -0.012,
  plan: 2.3,
  up: 2.36,
  down: 2.22,
};

/** 向き（phi = 上から 見た 角度。0 が 正面・＋が 自分の 左。al = 真上からの 角度）の 表面までの 長さ。 */
export function reach(l: Lump, phi: number, al: number): number {
  const s = Math.abs(Math.sin(phi));
  const c = Math.cos(phi);
  const d = c > 0 ? l.front : l.back;
  const R = ((s / l.w) ** l.plan + (Math.abs(c) / d) ** l.plan) ** (-1 / l.plan);
  const y0 = lerp(l.midF, l.midB, smoothstep(-c, -0.55, 0.55));
  const sa = Math.sin(al) / R;
  const ca = Math.cos(al);
  let r = 0.24;
  for (let i = 0; i < 24; i += 1) {
    const y = r * ca - y0;
    const H = y > 0 ? l.top - y0 : y0 - l.low;
    const n = y > 0 ? l.up : l.down;
    const a = (r * sa) ** n;
    const b = (Math.abs(y) / H) ** n;
    const f = a + b - 1;
    const df = (n * (a + (b * r * ca) / (y || 1e-9))) / r;
    const step = clamp(f / (Math.abs(df) > 0.5 ? df : 0.5), -0.06, 0.06);
    r = Math.max(0.02, r - step);
    if (Math.abs(step) < 1e-7) break;
  }
  return r;
}
export function dirOf(phi: number, al: number): Vector3 {
  return new Vector3(Math.sin(al) * Math.sin(phi), Math.cos(al), Math.sin(al) * Math.cos(phi));
}
export function onLump(l: Lump, d: Vector3, lift = 0): Vector3 {
  const n = d.clone().normalize();
  const r = reach(l, Math.atan2(n.x, n.z), Math.acos(clamp(n.y, -1, 1)));
  return n.multiplyScalar(r + lift);
}
/** 上から 見た 角度と 高さで 決める 表面の 点。 */
export function atHeight(l: Lump, phi: number, y: number, lift = 0): Vector3 {
  let a = 0.02;
  let b = Math.PI - 0.02;
  for (let i = 0; i < 26; i += 1) {
    const m = (a + b) / 2;
    if (reach(l, phi, m) * Math.cos(m) > y) a = m;
    else b = m;
  }
  return onLump(l, dirOf(phi, (a + b) / 2), lift);
}
/** 顔の 前の 面（正面から 見た 横 x・高さ y の 所の 奥行き）。 */
export function faceZ(x: number, y: number): number {
  let lo = 0;
  let hi = 0.3;
  for (let i = 0; i < 22; i += 1) {
    const z = (lo + hi) / 2;
    const p = new Vector3(x, y, z);
    const r = p.length();
    if (r < reach(SKULL, Math.atan2(x, z), Math.acos(clamp(y / r, -1, 1)))) lo = z;
    else hi = z;
  }
  return (lo + hi) / 2;
}

/** えりあし: 耳の 後ろから 首へ、内へ 細く する（正面から 見て、あごの 横に 髪が 三角に のぞかない）。頭と 短い 髪が 同じ 式を 使う。 */
export function nape(p: Vector3): Vector3 {
  const k = smoothstep(-p.z, -0.03, 0.07) * smoothstep(-p.y, 0.02, 0.15);
  p.x *= 1 - 0.27 * k;
  p.z *= 1 - 0.05 * k;
  return p;
}

// ── 胴 ──────────────────────────────────────────────

/** なめらかに つなぐ 表（高さ → 値）。 */
export function curve(points: readonly P2[]) {
  const n = points.length;
  const slope = points.map((_, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(n - 1, i + 1)]!;
    return (b[1] - a[1]) / (b[0] - a[0] || 1);
  });
  return (x: number) => {
    if (x <= points[0]![0]) return points[0]![1];
    if (x >= points[n - 1]![0]) return points[n - 1]![1];
    let i = 1;
    while (points[i]![0] < x) i += 1;
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    const h = x1 - x0;
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      y0 * (2 * t3 - 3 * t2 + 1) +
      slope[i - 1]! * h * (t3 - 2 * t2 + t) +
      y1 * (3 * t2 - 2 * t3) +
      slope[i]! * h * (t3 - t2)
    );
  };
}

/** 胴の 形（高さごとの 横はばの 半分と、前・後ろの 厚み）。 */
export interface Torso {
  w: (y: number) => number;
  f: (y: number) => number;
  b: (y: number) => number;
}
const NECK: [number, number, number, number][] = [
  [0.6, 0.1, 0.086, 0.086],
  [0.626, 0.076, 0.071, 0.073],
  [0.645, 0.055, 0.057, 0.06],
  [0.66, 0.047, 0.05, 0.052],
];
const torso = (rows: [number, number, number, number][]): Torso => ({
  w: curve(rows.map((r) => [r[0], r[1]])),
  f: curve(rows.map((r) => [r[0], r[2]])),
  b: curve(rows.map((r) => [r[0], r[3]])),
});
/** 男の人・女の人の 胴。すそへ 丸く 広がる つりがね。 */
export const TORSO: Record<"m" | "f", Torso> = {
  m: torso([
    [0.255, 0.144, 0.117, 0.115],
    [0.31, 0.155, 0.127, 0.123],
    [0.38, 0.155, 0.128, 0.122],
    [0.46, 0.146, 0.121, 0.116],
    [0.54, 0.129, 0.106, 0.105],
    ...NECK,
  ]),
  f: torso([
    [0.255, 0.15, 0.121, 0.12],
    [0.31, 0.151, 0.123, 0.121],
    [0.38, 0.143, 0.119, 0.114],
    [0.46, 0.133, 0.113, 0.107],
    [0.54, 0.12, 0.101, 0.099],
    ...NECK,
  ]),
};
const PLAN = 2.35;
/** 胴の 表の 点。a は 正面から 自分の 左へ 回る 角度、lift は 浮かせる 長さ。 */
export function onBody(t: Torso, a: number, y: number, lift = 0): Vector3 {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const W = t.w(y) + lift;
  const D = (c > 0 ? t.f(y) : t.b(y)) + lift;
  const r = ((Math.abs(s) / W) ** PLAN + (Math.abs(c) / D) ** PLAN) ** (-1 / PLAN);
  return new Vector3(s * r, y, c * r);
}
/** 正面から 見た 横 x・高さ y の 所の 胴の 表（えり・ポケット・ボタンを 紙を はる ように 置く）。 */
export function frontOf(t: Torso, x: number, y: number, lift = 0): Vector3 {
  const W = t.w(y) + lift;
  const D = t.f(y) + lift;
  const k = clamp(Math.abs(x) / W, 0, 0.999);
  return new Vector3(x, y, D * (1 - k ** PLAN) ** (1 / PLAN));
}

// ── くわしさ ────────────────────────────────────────

/** far = 通行人・小さく 写る 人、normal = ふつう、close = 着がえの 画面・顔の 大写し。 */
export type Detail = "far" | "normal" | "close";
const FINE: Record<Detail, number> = { far: 0.68, normal: 1, close: 1.3 };
let now: Detail = "normal";
/** f の 中で 作る 形の 細かさを 決める。grid・tube・ball の 分け方は 自動で 変わるので、部品の 式は 気に しなくて よい。 */
export function atDetail<T>(d: Detail, f: () => T): T {
  const old = now;
  now = d;
  try {
    return f();
  } finally {
    now = old;
  }
}
/** いまの くわしさ（far の とき 小さい かざりを はぶく など、式が 自分で 変えたい ときだけ 見る）。 */
export const detailNow = () => now;
/** 分ける 数を くわしさに 合わせる。 */
export const fine = (n: number) => (n <= 2 ? n : Math.max(3, Math.round(n * FINE[now])));
/** 分ける 場所の 表も、間かくの 形を のこして 増やす・減らす。 */
export function fineCuts(list: number[]): number[] {
  const n = list.length - 1;
  const m = fine(n);
  if (m === n) return list;
  return Array.from({ length: m + 1 }, (_, i) => {
    const x = (i / m) * n;
    const k = Math.min(n - 1, Math.floor(x));
    return MathUtils.lerp(list[k]!, list[k + 1]!, x - k);
  });
}

// ── 面を 作る 道具 ──────────────────────────────────

/** 同じ 場所の 点を まとめて、面の 向きを なめらかに する（つなぎ目が 出ない）。 */
export function smoothNormals(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute("position");
  const idx = g.index!;
  const sum = new Map<string, Vector3>();
  const key = (i: number) =>
    `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`;
  const keys = Array.from({ length: pos.count }, (_, i) => key(i));
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
    a.fromBufferAttribute(pos, t[0]);
    b.fromBufferAttribute(pos, t[1]).sub(a);
    c.fromBufferAttribute(pos, t[2]).sub(a);
    b.cross(c);
    for (const j of t) {
      const v = sum.get(keys[j]!);
      if (v) v.add(b);
      else sum.set(keys[j]!, b.clone());
    }
  }
  const nor = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const v = a.copy(sum.get(keys[i]!) ?? b.set(0, 1, 0)).normalize();
    nor.set([v.x, v.y, v.z], i * 3);
  }
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  return g;
}

export type Paint = string | ((p: Vector3, u: number, v: number) => Color);
const tmp = new Color();

export interface GridOptions {
  /** u の 方向が 輪に なる（筒）。 */
  loop?: boolean;
  color?: Paint;
  /** 面を 裏がえす。 */
  flip?: boolean;
  /** ふちを 内がわへ 折る 長さ（厚み）。 */
  rim?: number;
  /** 折る ふち（u0・u1・v0・v1）。 */
  rims?: string;
  us?: number[];
  vs?: number[];
  /** 分け方を くわしさで 変えない（ひだの 数などと 合わせて ある とき。自分で fine() を 使う）。 */
  exact?: boolean;
}
/** 0〜1 の 分け方。ふちの すぐ 内がわに 1本 足す（ふちの 丸みを 小さく する）。 */
export const cuts = (n: number, edge = 0): number[] => {
  const base = Array.from({ length: n + 1 }, (_, i) => i / n);
  return edge ? [0, edge, ...base.slice(1, -1), 1 - edge, 1] : base;
};
/** 2つの 数字（0〜1）→ 点 の 式から、なめらかな 面を 作る。 */
export function grid(
  fn: (u: number, v: number) => Vector3,
  nu: number,
  nv: number,
  o: GridOptions = {},
): BufferGeometry {
  const fit = o.exact ? (l: number[]) => l.slice() : fineCuts;
  const us = fit(o.us ?? cuts(nu));
  const vs = fit(o.vs ?? cuts(nv));
  if (o.loop) us.pop();
  const U = us.length;
  const V = vs.length;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const paintAt = (p: Vector3, u: number, v: number) => {
    const c = typeof o.color === "function" ? o.color(p, u, v) : tmp.set(o.color ?? "#ffffff");
    col.push(c.r, c.g, c.b);
  };
  const pts: Vector3[] = [];
  for (const v of vs)
    for (const u of us) {
      const p = fn(u, v);
      pts.push(p);
      pos.push(p.x, p.y, p.z);
      paintAt(p, u, v);
    }
  const tri = (a: number, b: number, c: number) => {
    if (o.flip) idx.push(a, c, b);
    else idx.push(a, b, c);
  };
  const at = (i: number, j: number) => j * U + (i % U);
  const cols = o.loop ? U : U - 1;
  for (let j = 0; j < V - 1; j += 1)
    for (let i = 0; i < cols; i += 1) {
      tri(at(i, j), at(i + 1, j), at(i, j + 1));
      tri(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
  if (o.rim) {
    // ふちの 点を、面の 裏の 方へ 折る
    const g0 = new BufferGeometry();
    g0.setAttribute("position", new Float32BufferAttribute(pos.slice(), 3));
    g0.setIndex(idx.slice());
    smoothNormals(g0);
    const n0 = g0.getAttribute("normal");
    const which = o.rims ?? (o.loop ? "v0v1" : "u0u1v0v1");
    const edge = (list: number[], turn: boolean) => {
      const from = pos.length / 3;
      list.forEach((k) => {
        const p = pts[k]!;
        const q = new Vector3().fromBufferAttribute(n0, k).multiplyScalar(-o.rim!).add(p);
        pos.push(q.x, q.y, q.z);
        col.push(col[k * 3]!, col[k * 3 + 1]!, col[k * 3 + 2]!);
      });
      const n = list.length;
      for (let i = 0; i < n - 1; i += 1) {
        const [a, b, c, d] = [list[i]!, list[i + 1]!, from + i, from + i + 1];
        if (turn) {
          tri(a, c, b);
          tri(b, c, d);
        } else {
          tri(a, b, c);
          tri(b, d, c);
        }
      }
    };
    const row = (j: number) => {
      const r = us.map((_, i) => at(i, j));
      return o.loop ? [...r, r[0]!] : r;
    };
    const side = (i: number) => vs.map((_, j) => at(i, j));
    if (which.includes("v0")) edge(row(0), true);
    if (which.includes("v1")) edge(row(V - 1), false);
    if (which.includes("u0")) edge(side(0), false);
    if (which.includes("u1")) edge(side(U - 1), true);
    g0.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return smoothNormals(g);
}

/** 点の 列に そう 丸い 管。radius は [横, 厚み]。前の 向きは up で 決める。 */
export function tube(
  at: (t: number) => Vector3,
  size: (t: number) => P2,
  rows: number,
  sides: number,
  out: (p: Vector3, t: number) => Vector3,
  o: GridOptions & { square?: number } = {},
): BufferGeometry {
  const ts = o.exact ? (o.vs ?? cuts(rows)) : fineCuts(o.vs ?? cuts(rows));
  const frames = new Map<number, [Vector3, Vector3, Vector3]>();
  for (const t of ts) {
    const p = at(t);
    const d = at(Math.min(1, t + 0.01))
      .sub(at(Math.max(0, t - 0.01)))
      .normalize();
    const n = out(p, t).clone();
    const s = new Vector3().crossVectors(d, n).normalize();
    frames.set(t, [p, s, new Vector3().crossVectors(s, d).normalize()]);
  }
  const e = 2 / (o.square ?? 2);
  const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  return grid(
    (u, v) => {
      const [p, s, n] = frames.get(v)!;
      const [w, h] = size(v);
      const a = u * Math.PI * 2;
      return p
        .clone()
        .addScaledVector(s, pw(Math.cos(a)) * w)
        .addScaledVector(n, pw(Math.sin(a)) * h);
    },
    o.exact ? sides : fine(sides),
    ts.length - 1,
    { loop: true, flip: true, ...o, vs: ts, exact: true },
  );
}

/** 点を 通る なめらかな 線（t は 0〜1）。 */
export function spline(points: P3[]): (t: number) => Vector3 {
  const p = points.map((v) => new Vector3(...v));
  const n = p.length - 1;
  return (t) => {
    const x = clamp(t, 0, 1) * n;
    const i = Math.min(n - 1, Math.floor(x));
    const f = x - i;
    const g = (k: number) => p[clamp(k, 0, n)]!;
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const h = (k: "x" | "y" | "z") =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * f +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3);
    return new Vector3(h("x"), h("y"), h("z"));
  };
}

/** 玉（角の 立ち方 e と、点を 動かす 式を 選べる）。 */
export function ball(
  at: P3,
  r: P3,
  cols: number,
  rows: number,
  o: { e?: number; color?: Paint; bend?: (p: Vector3) => Vector3 } = {},
): BufferGeometry {
  const e = o.e ?? 1;
  const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  return grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const b = (v - 0.5) * Math.PI;
      const c = Math.max(0, Math.cos(b));
      const p = new Vector3(
        r[0] * pw(c) * pw(Math.sin(a)),
        r[1] * pw(Math.sin(b)),
        r[2] * pw(c) * pw(Math.cos(a)),
      );
      return (o.bend ? o.bend(p) : p).add(new Vector3(...at));
    },
    cols,
    rows,
    { loop: true, color: o.color },
  );
}

/**
 * 紙を 切り抜いた 形（しるし・花びら・ポケット）。outline は 左回りの 点、at は 紙の 上の 点 → 置く 場所（onBody・frontOf など）。
 * thick を 書くと、ふちに 厚みが つく。split = 面を 4つに 分ける 回数（曲がった 体に そう。大きい しるしは 1）。
 */
export function sheet(
  outline: P2[],
  at: (x: number, y: number) => Vector3,
  o: { color?: Paint; thick?: number; split?: number } = {},
): BufferGeometry {
  const pts = ShapeUtils.isClockWise(outline.map(([x, y]) => new Vector2(x, y)))
    ? [...outline].reverse()
    : outline;
  const all = [...pts];
  let tris = ShapeUtils.triangulateShape(
    pts.map(([x, y]) => new Vector2(x, y)),
    [],
  );
  for (let k = 0; k < (o.split ?? 0); k += 1) {
    const half = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const hit = half.get(key);
      if (hit !== undefined) return hit;
      const [p, q] = [all[a]!, all[b]!];
      half.set(key, all.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) - 1);
      return all.length - 1;
    };
    tris = tris.flatMap(([a, b, c]) => {
      const [ab, bc, ca] = [mid(a!, b!), mid(b!, c!), mid(c!, a!)];
      return [
        [a!, ab, ca],
        [ab, b!, bc],
        [ca, bc, c!],
        [ab, bc, ca],
      ];
    });
  }
  const pos: number[] = [];
  const col: number[] = [];
  const ps = all.map(([x, y]) => at(x, y));
  const mid = ps.reduce((a, p) => a.add(p), new Vector3()).divideScalar(ps.length);
  const [a0, b0, c0] = tris[0]!.map((i) => ps[i]!) as [Vector3, Vector3, Vector3];
  const out = b0.clone().sub(a0).cross(c0.clone().sub(a0)).normalize();
  const add = (p: Vector3, i: number) => {
    pos.push(p.x, p.y, p.z);
    const c =
      typeof o.color === "function"
        ? o.color(p, all[i]![0], all[i]![1])
        : tmp.set(o.color ?? "#ffffff");
    col.push(c.r, c.g, c.b);
  };
  ps.forEach(add);
  const idx = tris.flat();
  if (o.thick) {
    const n = ps.length;
    ps.forEach((p, i) => add(p.clone().lerp(mid, -0.03).addScaledVector(out, -o.thick!), i));
    for (let i = 0; i < pts.length; i += 1) {
      const j = (i + 1) % pts.length;
      idx.push(i, n + i, j, j, n + i, n + j);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return smoothNormals(g);
}
/**
 * まるい 布（おなかの 色ちがい・ほっぺ・ワッペン）。まん中から 外へ 細かく 分けるので、曲がった 面に そう。
 * at は 紙の 上の 点（まん中が 0）→ 置く 場所。bend で 丸い 形を 変えられる（返す 数 = 半径の 倍率）。
 */
export const disc = (
  at: (x: number, y: number) => Vector3,
  [rx, ry]: P2,
  color: Paint,
  o: { round?: number; rings?: number; bend?: (a: number) => number } = {},
): BufferGeometry =>
  grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const r = (1 - v) * (o.bend?.(a) ?? 1);
      return at(Math.sin(a) * rx * r, Math.cos(a) * ry * r);
    },
    o.round ?? 18,
    o.rings ?? 3,
    { loop: true, color, flip: true },
  );
/** 形を 動かす・回す・大きさを 変える（置き場所の 行列は PartArgs の onHair などから）。 */
export const place = (g: BufferGeometry, m: Matrix4) => g.applyMatrix4(m);

/** 1つに まとめる（位置・向き・色だけ）。 */
export function join(parts: BufferGeometry[], m?: Matrix4): BufferGeometry {
  let n = 0;
  let k = 0;
  for (const p of parts) {
    n += p.getAttribute("position").count;
    k += p.index!.count;
  }
  const out = {
    position: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    color: new Float32Array(n * 3).fill(1),
  };
  const idx = new Uint16Array(k);
  let a = 0;
  let b = 0;
  for (const p of parts) {
    for (const name of ["position", "normal", "color"] as const) {
      const src = p.getAttribute(name);
      if (!src) continue;
      for (let i = 0; i < src.count; i += 1)
        out[name].set([src.getX(i), src.getY(i), src.getZ(i)], (a + i) * 3);
    }
    for (let i = 0; i < p.index!.count; i += 1) idx[b + i] = p.index!.getX(i) + a;
    a += p.getAttribute("position").count;
    b += p.index!.count;
    p.dispose();
  }
  const g = new BufferGeometry();
  for (const name of ["position", "normal", "color"] as const)
    g.setAttribute(name, new Float32BufferAttribute(out[name], 3));
  // Uint16 で 足りる（1人の 部品は どれも 65535 点より 少ない）
  // つぶれた 三角形（玉の てっぺんなど）は 描かない
  const [A, B, C] = [new Vector3(), new Vector3(), new Vector3()];
  const kept: number[] = [];
  const pos = g.getAttribute("position");
  for (let i = 0; i < k; i += 3) {
    A.fromBufferAttribute(pos, idx[i]!);
    B.fromBufferAttribute(pos, idx[i + 1]!).sub(A);
    C.fromBufferAttribute(pos, idx[i + 2]!).sub(A);
    if (B.cross(C).lengthSq() > 1e-15) kept.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);
  }
  g.setIndex(kept);
  if (m) g.applyMatrix4(m);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** 色を かける（こさ）。場所ごとの やわらかい かげに 使う。 */
export function shadeBy(g: BufferGeometry, k: (p: Vector3) => number, warm = 1): BufferGeometry {
  const pos = g.getAttribute("position");
  const col = g.getAttribute("color");
  const p = new Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    const s = k(p.fromBufferAttribute(pos, i));
    // 暗く する ときは、青から 先に 落とす（暖かい かげ）
    col.setXYZ(
      i,
      col.getX(i) * s ** (1 / warm),
      col.getY(i) * s,
      col.getZ(i) * s ** (warm > 1 ? 1.12 : 1),
    );
  }
  return g;
}
/** 左右を うつす。 */
export function mirror(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  for (let i = 0; i < pos.count; i += 1) {
    pos.setX(i, -pos.getX(i));
    nor.setX(i, -nor.getX(i));
  }
  const idx = Array.from(g.index!.array);
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  g.setIndex(idx);
  return g;
}
/** 色を 暗く（k < 1）・明るく（k > 1。色あいは そのまま、こい 色も 見分けが つく ように 少し 足す）。 */
export function tone(hex: string, k: number): string {
  const c = new Color(hex);
  if (k <= 1) c.multiplyScalar(k);
  else {
    const s = { h: 0, s: 0, l: 0 };
    c.getHSL(s, "srgb");
    c.setHSL(s.h, s.s * 0.96, Math.min(0.97, s.l + (k - 1) * (0.35 + 0.25 * s.l)), "srgb");
  }
  return `#${c.getHexString()}`;
}
