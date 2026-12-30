import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { HairStyle, HairTip } from "@/lib/store";
import {
  SKULL,
  atHeight,
  ball,
  cuts,
  detailNow,
  fine,
  grid,
  join,
  mirror,
  nape,
  onLump,
  spline,
  tube,
  type Lump,
  type P2,
  type P3,
} from "@/three/avatar/form";
import { BASE_SHADE, across, inLock, sheen, tall, type HairDef } from "@/three/avatar/hair/design";
import { SMOOTH } from "@/three/avatar/fuwa";
import { hairPaint } from "@/three/avatar/materials";

/**
 * 長い 髪と まとめ髪の 道具（long.ts・updo.ts）。1つの 髪型 = 部品の 列:
 * shell（頭を おおう 髪。束は from の 点に 集まる = 結び目へ 流れる）・lock（前髪や おくれ毛の 1束）・
 * bundle（結んだ 髪）・braid（三つ編み）・puff（おだんご）・curl（たてまき）・ring / bow（ゴム・リボン）。
 * 角度は 度（0 = 正面・＋ = 自分の 左）、高さは 頭の まん中から（m）。
 */
const { smoothstep, lerp, clamp } = MathUtils;
const RAD = Math.PI / 180;
const UP = new Vector3(0, 1, 0);

/** 頂点の 色: みぞと 下の 方を 暗く、つやは 束の 上だけ。two = 2つ目の 色の 量。 */
const coat = (p: Vector3, groove: number, two = 0, id = 0) =>
  inLock(
    hairPaint(
      BASE_SHADE * (1 - 0.42 * SMOOTH * groove - 0.13 * smoothstep(-p.y, 0.04, 0.34)),
      clamp(1 - groove, 0, 1),
      clamp(two, 0, 1),
    ),
    id,
  );
/** 部品の 点 → 束の 番号（となりの 束と つやの 高さが そろわない）。 */
const idOf = (p: P3 | undefined) => (p ? Math.round(Math.abs(p[0] * 7.3 + p[1] * 61)) : 0);
/** たれる 髪の 毛先の 色は、どの 束も 同じ 高さから（length = 毛先の 高さ）。 */
const dip = (y: number, length: number) => {
  const from = Math.max(0.05, 0.42 * length);
  return smoothstep(-y, from, from + 0.08);
};
/** 2つ目の 色を 入れる 所: end = 毛先が ある・mesh = 前髪の 1束。 */
type Role = "end" | "mesh" | "none";
/** 2つ目の 色の 量。t = 根もと 0 → 毛先 1、back = 内がわの 面・束（0〜1）。 */
function two(tip: HairTip, role: Role, t: number, back = 0): number {
  if (tip === "tips") return role === "none" ? 0 : smoothstep(t, 0.62, 0.92);
  if (tip === "inner") return back;
  if (tip === "mesh") return role === "mesh" ? smoothstep(t, 0.08, 0.25) : 0;
  return 0;
}
/** 左右に 同じ 物（右は うつす）。 */
export const pair = (make: () => BufferGeometry[]): BufferGeometry[] => [
  ...make(),
  ...make().map(mirror),
];
/** 部品の 列 → 髪型。more = 髪では ない 物（ゴム・リボン）。hat = ぼうしの とき この 髪型に なる。 */
export const tied = (
  make: (tip: HairTip) => BufferGeometry[],
  more: () => BufferGeometry[] = () => [],
  hat?: HairStyle,
): HairDef => ({ hat, make: (tip) => ({ hair: sheen(join(make(tip))), more: more() }) });

// ── 頭を おおう 髪 ──────────────────────────────────

/** 束: [はじまりの 角度, さかいの 高さ, 毛先が のびる 長さ, …]。over = 次の 束まで 頭の 上を まっすぐ 通る（分け目）。 */
export type Edge = [
  a: number,
  y: number,
  tip: number,
  o?: {
    lean?: number;
    bend?: number;
    th?: number;
    gap?: number;
    n?: number;
    sq?: number;
    over?: boolean;
    mesh?: boolean;
  },
];
export interface Shell {
  base?: Partial<Lump>;
  /** 束が 集まる 点（つむじ・結び目）の 角度と 高さ。 */
  from: P2;
  /** 分け目: この 点から from まで 線が 通り、左右へ 分かれて 落ちる（束は その線から はじまる）。 */
  seam?: P2;
  locks: Edge[];
  /** 束が 上へ まわって 流れる 強さ（ひくい 結び目へ 引く とき。0 = まっすぐ）。 */
  arch?: number;
  /** 前髪だけ など、輪に ならない 形（最後の 束は 終わりの 印）。両はしは 下の 髪へ しずむ。 */
  open?: boolean;
  /** 下の 髪から 浮かせる 長さ・集まる 所と 毛先の 厚み・束の 丸み。 */
  lift?: number;
  root?: number;
  edge?: number;
  relief?: number;
  /** 毛先の 方の 束の 丸み（1束ずつ 太く 分かれて 見える）。 */
  plump?: number;
  /** 頭から はなれて たれる（内がわの 面も 作る。内がわまでの 厚み）。 */
  hang?: number;
  rows?: number[];
  role?: Role;
  /** 仕上げに 点を 動かす（波・かたに そわせる）。 */
  form?: (p: Vector3, t: number, lock: number) => void;
}
interface Column {
  at: (t: number) => Vector3;
  len: number;
  th: number;
  groove: number;
  /** 束の 番号・束の どこか（番号 + 0〜1）。 */
  id: number;
  at01: number;
  side: number;
  /** 分け目（こい 線に する）。 */
  part: boolean;
  role: Role;
}
/** C から E へ、かたまりの 表を 通る 線（長さで ひとしく 分ける）。arch = 上へ まわる 強さ。 */
function track(
  base: Lump,
  C: Vector3,
  E: Vector3,
  bend: number,
  arch: number,
): [(t: number) => Vector3, number] {
  const ang = Math.acos(clamp(C.dot(E), -1, 1)) || 1e-4;
  const up = arch * smoothstep(ang, 0.5, 2.6);
  const M = detailNow() === "close" ? 34 : 24;
  const path: Vector3[] = [];
  const sum = [0];
  for (let k = 0; k <= M; k += 1) {
    const t = k / M;
    const dir = C.clone()
      .multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang))
      .addScaledVector(E, Math.sin(t * ang) / Math.sin(ang))
      .applyAxisAngle(UP, bend * Math.sin(Math.PI * t) * smoothstep(t, 0, 0.4))
      .addScaledVector(UP, up * Math.sin(Math.PI * t))
      .normalize();
    path.push(onLump(base, dir));
    if (k) sum.push(sum[k - 1]! + path[k]!.distanceTo(path[k - 1]!));
  }
  const len = sum[M]!;
  return [
    (t) => {
      const want = Math.min(1, t) * len;
      let k = 1;
      while (k < M && sum[k]! < want) k += 1;
      const [a, b] = [path[k - 1]!, path[k]!];
      const l = sum[k]! - sum[k - 1]!;
      const p = a.clone().lerp(b, l ? (want - sum[k - 1]!) / l : 0);
      if (t > 1) p.addScaledVector(b.clone().sub(a).normalize(), (t - 1) * len);
      return p;
    },
    len,
  ];
}
export function shell(tip: HairTip, d: Shell): BufferGeometry {
  const base: Lump = { ...SKULL, ...d.base };
  const dir = (a: number, y: number) => atHeight(base, a * RAD, y).normalize();
  const C = dir(...d.from);
  const front = d.seam && dir(...d.seam);
  const relief = (d.relief ?? 0.0105) * SMOOTH;
  const role = d.role ?? (d.hang || d.open ? "end" : "none");
  const L = d.locks;
  const n = L.length;
  const far = detailNow() === "far";
  const cols: Column[] = [];
  const add = (j: number, u: number) => {
    const [a0, y0, end, o = {}] = L[j]!;
    const [a1r, y1, , o1 = {}] = L[(j + 1) % n]!;
    const a1 = a1r < a0 ? a1r + 360 : a1r;
    const lean = o.lean ?? 0;
    const q = lean >= 0 ? u ** (1 + lean) : 1 - (1 - u) ** (1 - lean);
    // 長い 毛先ほど はばを 広く 残す（先が とがらない）
    const wide = Math.max(o.sq ?? 0, smoothstep(end, 0.045, 0.12));
    const lobe =
      Math.max(0, 1 - Math.abs(2 * q - 1) ** lerp(2.1, 3.6, wide)) ** lerp(0.72, 0.56, wide);
    let E: Vector3;
    if (o.over) {
      const [p, r] = [dir(a0, y0), dir(a1r, y1)];
      const w = p.angleTo(r) || 1e-4;
      E = p
        .multiplyScalar(Math.sin((1 - u) * w))
        .addScaledVector(r, Math.sin(u * w))
        .normalize();
    } else E = dir(lerp(a0, a1, u), lerp(y0, y1, smoothstep(u, 0, 1)) - end * lobe);
    const face = lerp(a0, a1, u);
    // 分け目: 前髪は 線の 前から、横と 後ろの 束は つむじから
    const away = Math.abs(((face + 180) % 360) - 180);
    const start = front
      ? front
          .clone()
          .lerp(C, smoothstep(away, 18, 60))
          .normalize()
      : C;
    const [at, len] = track(base, start, E, lerp(o.bend ?? 0, o1.bend ?? 0, u) * RAD, d.arch ?? 0);
    cols.push({
      at,
      len,
      th: lerp(o.th ?? d.edge ?? 0.02, o1.th ?? d.edge ?? 0.02, u),
      groove:
        (1 - Math.sqrt(1 - 0.97 * (2 * u - 1) ** 2)) * 1.2 * ((u < 0.5 ? o.gap : o1.gap) ?? 1),
      id: j,
      at01: j + u,
      side: d.open ? Math.min(1, 4 * (j + u), 4 * (n - 1 - j - u)) : 1,
      part: !!o.over,
      // たれる 髪の メッシュは、顔の 横（自分の 左）の 1すじを 分け目から 毛先まで（frame の 束と つながる）
      role: tip === "mesh" && (o.mesh || (d.hang && face > 53 && face < 76)) ? "mesh" : role,
    });
  };
  for (let j = 0; j < n - (d.open ? 1 : 0); j += 1) {
    const [, , end, o = {}] = L[j]!;
    // 大きい 束は 細かく、小さい 束は 少ない 面で。みぞの 近くを つめる
    const m = o.n ?? (end > 0.02 ? 8 : 5);
    const per = far ? Math.max(2, Math.round(m * 0.6)) : across(m);
    for (let i = 0; i < per; i += 1)
      add(j, lerp(i / per, 0.5 - 0.5 * Math.cos((Math.PI * i) / per), 0.6));
  }
  if (d.open) add(n - 2, 1);
  const N = cols.length;
  const inner = d.hang ?? 0.03;
  const length = -Math.min(...L.map(([, y, end]) => y - end));
  const outer = tall(d.rows ?? [0, 0.13, 0.27, 0.41, 0.55, 0.69, 0.82, 0.93, 1], d.rows ? 1 : 1.1);
  const lining = outer.filter((t) => t > 0.7 && t < 1).reverse();
  const rows: { t: number; k: number; in: number }[] = [
    ...outer.map((t) => ({ t, k: 1, in: 0 })),
    // 毛先を 丸く 折りこむ
    ...(far ? [] : [{ t: 1, k: 0.62, in: 0 }]),
    { t: 1, k: 0, in: d.hang ? 0.3 : 0.15 },
    ...(d.hang
      ? [
          // 裏の 面は 表と 同じ 高さで 分ける（かばんの 所で せなかへ よせても、表へ 出ない）
          ...(far ? [0.93] : lining).map((t) => ({
            t,
            k: 0,
            in: 1.3 - 0.3 * smoothstep(t, 0.75, 1),
          })),
          { t: 0.6, k: 0, in: 1.3 },
        ]
      : []),
  ];
  const R = rows.length;
  const U = d.open ? N - 1 : N;
  const pick = (uu: number, vv: number) =>
    [cols[Math.round(uu * U) % N]!, rows[Math.round(vv * (R - 1))]!] as const;
  return grid(
    (uu, vv) => {
      const [c, r] = pick(uu, vv);
      const round = r.k === 0.62 ? 0.3 : 0;
      const p = c.at(r.t + (round * c.th) / c.len);
      const th = lerp(d.root ?? 0.02, c.th, smoothstep(r.t, 0, 0.7));
      const deep = lerp(relief, d.plump ?? relief, smoothstep(r.t, 0.4, 0.8));
      const bump =
        deep * smoothstep(r.t, 0.02, 0.4) * (0.45 - c.groove) -
        (front ? 0.009 * (1 - smoothstep(r.t, 0, 0.1)) : 0);
      const lift = (d.lift ?? 0) + (th + bump) * Math.max(r.k, r.in ? 1 : 0);
      p.addScaledVector(p.clone().normalize(), lerp(-0.012, lift, c.side));
      // 裏の 面は まっすぐ よこへ 下げる
      const flat = Math.hypot(p.x, p.z) || 1;
      p.x *= 1 - (r.in * inner) / flat;
      p.z *= 1 - (r.in * inner) / flat;
      d.form?.(p, r.t, c.at01);
      return d.hang ? p : nape(p);
    },
    U,
    R - 1,
    {
      loop: !d.open,
      flip: true,
      exact: true,
      color: (p, uu, vv) => {
        const [c, r] = pick(uu, vv);
        const mix = d.hang && tip === "tips" ? dip(p.y, length) : two(tip, c.role, r.t);
        if (r.k < 0.5) return hairPaint(0.62, 0, tip === "inner" ? 1 : mix);
        const dark = Math.max(
          c.part ? 0.9 * smoothstep(r.t, 0.94, 1) : 0,
          front ? 0.8 * (1 - smoothstep(r.t, 0, 0.06)) : 0,
          c.groove * smoothstep(r.t, 0.02, 0.35),
        );
        return coat(p, dark, mix, c.id);
      },
    },
  );
}

// ── 1束 ─────────────────────────────────────────────

export interface Lock {
  /** 頭の 上の 点（角度・高さ・浮き）。つづけて to = 頭から はなれた 点（x・y・z）。 */
  at?: P3[];
  to?: P3[];
  /** はばの 半分・厚みの 半分。 */
  w: number;
  t: number;
  /** 根もとの 太さ・いちばん 太い 所（0〜1）・毛先の 丸さ（1 = 丸い・小さいほど 細く とがる）。 */
  root?: number;
  belly?: number;
  blunt?: number;
  rows?: number;
  sides?: number;
  role?: Role;
  /** のせる 頭の 形（細い 顔の 人）。 */
  base?: Partial<Lump>;
  /** たれる 髪の 1束: 髪の 長さ（m）。毛先の 色を 頭の 髪と 同じ 高さから 始める。 */
  length?: number;
}
/** 点の 列（頭の 上 + 空中）を 通る なめらかな 線。 */
const line = (at: P3[] = [], to: P3[] = [], base: Lump = SKULL) =>
  spline([
    ...at.map(([a, y, lift]): P3 =>
      atHeight(base, a * RAD, Math.min(y, base.top - 0.004), lift).toArray(),
    ),
    ...to,
  ]);
export function lock(tip: HairTip, s: Lock): BufferGeometry {
  const { w, t: thick, root = 0.6, belly = 0.38, blunt = 1, role = "end" } = s;
  const id = idOf(s.at?.at(-1) ?? s.to?.at(-1));
  // ひたいに かかる みじかい 束は そめない
  const short = !!s.at && !s.to && s.at.at(-1)![1] > -0.05;
  const dye = (p: Vector3, v: number) => {
    if (tip !== "tips") return two(tip, role, v);
    if (role === "none" || short) return 0;
    return s.length ? dip(p.y, s.length) : two(tip, role, v);
  };
  const size = (t: number) =>
    lerp(root, 1, smoothstep(t, 0, belly)) *
    Math.max(0.02, 1 - Math.max(0, (t - belly) / (1 - belly)) ** 2.2) ** (0.5 / blunt);
  return tube(
    line(s.at, s.to, { ...SKULL, ...s.base }),
    (t) => [w * size(t), thick * size(t)],
    0,
    { far: 4, normal: s.sides ?? 6, close: (s.sides ?? 6) + 1 }[detailNow()],
    (p) => (s.at ? p : new Vector3(p.x, 0, p.z)),
    {
      exact: true,
      vs: tall(
        s.rows
          ? [...cuts(s.rows).slice(0, -1), 1 - 0.3 / s.rows, 1]
          : [0, 0.22, 0.44, 0.66, 0.84, 0.95, 1],
      ),
      color: (p, u, v) =>
        coat(p, 0.5 * smoothstep(-Math.sin(u * Math.PI * 2), -0.2, 0.6), dye(p, v), id),
    },
  );
}

/**
 * 前髪の 1束: つむじの 近くから a0（はえぎわの 角度）を 通って、毛先 [a1, y] へ。
 * lift = 毛先の 浮き。根もとは 下の 髪に しずめる。
 */
export const bang = (
  tip: HairTip,
  a0: number,
  [a1, y]: P2,
  w: number,
  o: Partial<Lock> & { lift?: number } = {},
) =>
  lock(tip, {
    at: [
      [a0 * 0.5, 0.211, -0.008],
      [a0, 0.176, 0.007],
      [lerp(a0, a1, 0.42), lerp(0.176, y, 0.42), 0.031],
      [a1, y, o.lift ?? 0.022],
    ],
    w,
    t: 0.021,
    root: 0.85,
    belly: 0.32,
    blunt: 0.85,
    ...o,
  });
/**
 * 長い 髪の 顔の 横: 太・中・細の 3本（1まいの 板に しない）。ほおで 外へ ふくらみ、あごの 下で 内へ もどる。
 * s = 1 が 自分の 左。y = 太い 束の 毛先の 高さ・out = 頭の 上の 髪の 厚み。
 */
export const frame = (
  tip: HairTip,
  s: 1 | -1,
  y: number,
  length: number,
  out = 0,
): BufferGeometry[] => {
  const role: Role = s === 1 ? "mesh" : "end";
  const list = [
    lock(tip, {
      at: [
        [44 * s, 0.17, 0],
        [62 * s, 0.08, 0.03 + out],
        [71 * s, -0.03, 0.043 + out],
        [73 * s, -0.12, 0.05 + out],
      ],
      to: [
        [s * (0.247 + out), lerp(-0.14, y, 0.5), 0.09],
        [s * (0.216 + out), y, 0.112],
      ],
      w: 0.034,
      t: 0.024,
      blunt: 0.9,
      rows: 7,
      role,
      length,
    }),
    lock(tip, {
      at: [
        [38 * s, 0.165, 0],
        [55 * s, 0.075, 0.028 + out],
        [62.5 * s, -0.02, 0.038 + out],
        [64 * s, -0.1, 0.046 + out],
        [60 * s, -0.165, 0.062 + out],
      ],
      w: 0.021,
      t: 0.017,
      blunt: 0.8,
      sides: 5,
      role,
      length,
    }),
    lock(tip, {
      at: [
        [33 * s, 0.16, 0],
        [49 * s, 0.075, 0.026 + out],
        [54 * s, 0.0, 0.032 + out],
        [57 * s, -0.06, 0.038 + out],
      ],
      w: 0.013,
      t: 0.012,
      blunt: 0.7,
      sides: 5,
      role,
      length,
    }),
  ];
  // 細い 束は、近くで 見る ときだけ
  return detailNow() === "close" ? list : list.slice(0, 2);
};
/** 顔の 横の おくれ毛: こめかみ（角度 a）から ほおの 横へ、細く 1回 うねる。 */
export const wisp = (tip: HairTip, a: number, y: number, w = 0.016) =>
  lock(tip, {
    at: [
      [a - 12, 0.12, 0.004],
      [a - 1, 0.045, 0.027],
      [a + 4, lerp(0.045, y, 0.55), 0.022],
      [a - 3, y, 0.03],
    ],
    w,
    t: 0.014,
    blunt: 0.75,
    rows: 7,
    sides: 5,
  });

// ── 結んだ 髪 ───────────────────────────────────────

interface Frame {
  p: Vector3;
  /** 進む 向き・横・外（厚み）。 */
  d: Vector3;
  s: Vector3;
  n: Vector3;
}
/** 線に そう 向きを、はじめから 終わりまで ねじれない ように はこぶ。t は 0〜1（n こに 分ける）。 */
function frames(points: P3[], n: number, out?: P3): (t: number) => Frame {
  const at = spline(points);
  const side = new Vector3();
  const list = Array.from({ length: n + 1 }, (_, i): Frame => {
    const t = i / n;
    const p = at(t);
    const d = at(Math.min(1, t + 0.01))
      .sub(at(Math.max(0, t - 0.01)))
      .normalize();
    if (!i) {
      side.crossVectors(d, out ? new Vector3(...out) : new Vector3(p.x, 0, p.z));
      if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
    }
    side.addScaledVector(d, -side.dot(d)).normalize();
    const s = side.clone();
    return { p, d, s, n: s.clone().cross(d).normalize() };
  });
  return (t) => list[Math.round(clamp(t, 0, 1) * n)]!;
}
export interface Bundle {
  /** 結び目から 毛先までの 点（x・y・z）。 */
  at: P3[];
  w: number;
  t: number;
  /** 束の 数・ねじれ（度）・束の 丸み。 */
  n?: number;
  twist?: number;
  relief?: number;
  /** 太さ: 結び目・毛先（まん中 = 1）・いちばん 太い 所。 */
  root?: number;
  end?: number;
  belly?: number;
  /** 毛先の 束が 分かれる 長さ。 */
  fork?: number;
  rows?: number;
  role?: Role;
  /** 断面の 厚みの 向き（結び目で。書かなければ 頭の 外）。 */
  out?: P3;
}
/** 結んだ 髪: 断面が 花びらの 形の 管。束の みぞが 毛先まで 続き、先は 束ごとに 丸く 分かれる。 */
export function bundle(tip: HairTip, b: Bundle): BufferGeometry {
  const { n = 4, twist = 60, relief = 0.26, root = 0.42, end = 0.3, belly = 0.42 } = b;
  const at = frames(b.at, 120, b.out);
  const rows = b.rows ?? 10;
  const id = idOf(b.at[1]);
  const ts = [...tall(cuts(rows)).slice(0, -1), 0.975, 1];
  const R = ts.length - 1;
  const cell = { far: 2, normal: 3, close: 4 }[detailNow()];
  const U = n * cell;
  const crest = (i: number) => (i % cell === 0 ? 0 : cell === 4 && i % 4 !== 2 ? 0.86 : 1);
  return grid(
    (u, v) => {
      const i = Math.round(u * U) % U;
      const j = Math.round(v * R);
      const t = ts[j]!;
      const { p, s, n: out, d } = at(t);
      // 毛先: 細く して、丸く とじる
      const close = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2));
      const k =
        close *
        (t < belly
          ? lerp(root, 1, Math.sin((Math.PI / 2) * smoothstep(t, 0.07, belly) ** 0.7))
          : lerp(end, 1, (1 - ((t - belly) / (1 - belly)) ** 2) ** 0.8));
      const c = crest(i);
      const a = (i / U) * Math.PI * 2 + twist * RAD * t;
      const r = k * (1 - relief * (1 - c) * smoothstep(t, 0, 0.2));
      const which = Math.floor(i / cell);
      const more =
        (b.fork ?? 0.03) *
        smoothstep(t, 0.7, 1) *
        (j === R ? 0.5 : c ? 0.4 + 0.6 * ((which * 0.618) % 1) : -0.1);
      return p
        .clone()
        .addScaledVector(s, Math.cos(a) * b.w * r)
        .addScaledVector(out, Math.sin(a) * b.t * r)
        .addScaledVector(d, more);
    },
    U,
    R,
    {
      loop: true,
      flip: true,
      exact: true,
      color: (p, u, v) => {
        const i = Math.round(u * U) % U;
        const t = ts[Math.round(v * R)]!;
        const inside = smoothstep(-Math.sin((i / U) * Math.PI * 2 + twist * RAD * t), 0, 0.5);
        return coat(
          p,
          1 - crest(i),
          two(tip, b.role ?? "end", t, inside),
          id + Math.floor(i / cell),
        );
      },
    },
  );
}

export interface Braid {
  at: P3[];
  w: number;
  t: number;
  /** ふしの 数（1つ = 左と 右の 房 1つずつ）。 */
  n: number;
  /** 毛先の 太さ（根もと = 1）。 */
  end?: number;
  sides?: number;
  out?: P3;
  role?: Role;
}
/** 三つ編み: 左と 右の 太い 房が、半分ずつ ずれて V の 形に かさなる。 */
export function braid(tip: HairTip, b: Braid): BufferGeometry {
  const far = detailNow() === "far";
  const U = far ? 6 : (b.sides ?? 12);
  const S = far ? 2 : 4;
  const id = idOf(b.at[1]);
  const R = b.n * S + S / 2;
  const at = frames(b.at, 4 * R, b.out);
  const wave = (u: number, j: number) => {
    // 前と 後ろの まん中（u = .25・.75）が、房の 入れかわる 所
    const half = Math.cos(u * Math.PI * 2) >= -1e-6 ? 0 : 0.5;
    const f = (j / S + half) % 1;
    return Math.sin(Math.PI * f) ** 0.7;
  };
  return grid(
    (u, v) => {
      const j = Math.round(v * R);
      const a = u * Math.PI * 2;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      // 房は 外の 上から、まん中の 下へ ななめに 入る
      const slant = (0.62 / b.n) * (Math.abs(y) - 0.45);
      const t = clamp(j / R + slant * smoothstep(Math.min(j, R - j), 0, S / 2), 0, 1);
      const { p, s, n } = at(t);
      const bump = wave(u, j);
      const close = j === 0 || j === R ? 0.35 : 1;
      const k = lerp(1, b.end ?? 0.7, t) * close;
      const seam = 1 - 0.16 * smoothstep(Math.abs(y), 0.8, 1);
      return p
        .clone()
        .addScaledVector(s, x * b.w * k * (0.7 + 0.42 * bump))
        .addScaledVector(n, y * b.t * k * (0.74 + 0.36 * bump) * seam);
    },
    U,
    R,
    {
      loop: true,
      flip: true,
      exact: true,
      color: (p, u, v) => {
        const j = Math.round(v * R);
        const seam = 0.45 * smoothstep(Math.abs(Math.sin(u * Math.PI * 2)), 0.85, 1);
        return coat(
          p,
          Math.min(1, 1.15 * (1 - wave(u, j)) + seam),
          two(tip, b.role ?? "end", v, Math.cos(u * Math.PI * 2) < -0.1 ? 1 : 0),
          id + Math.floor(j / S),
        );
      },
    },
  );
}

/** おだんごの 向き: 頭の まん中から at へ まっすぐ 外（axis で かえられる）。 */
function seat(at: P3, axis?: P3) {
  const y = new Vector3(...(axis ?? at)).normalize();
  const x = new Vector3(0, 0, 1).cross(y).normalize();
  const z = new Vector3().crossVectors(x, y);
  return (a: number, r: number, h: number) =>
    new Vector3(...at)
      .addScaledVector(x, Math.sin(a) * r)
      .addScaledVector(z, Math.cos(a) * r)
      .addScaledVector(y, h);
}
/**
 * おだんご: 何本か（arms）の 太い 束が、まん中から 外へ うずを まいて 下りる。
 * turn = まく 角度（大きいほど、ぐるぐる まき上げた 形）。
 */
export function puff(
  tip: HairTip,
  at: P3,
  r: number,
  o: {
    arms?: number;
    turn?: number;
    tall?: number;
    axis?: P3;
    relief?: number;
    rows?: number;
  } = {},
): BufferGeometry {
  const { arms = 3, turn = 290, tall = 0.84, relief = 0.14, rows = 10 } = o;
  const put = seat(at, o.axis);
  const cell = arms > 3 ? fine(4) : fine(5);
  const U = arms * cell;
  const g = (u: number) => (Math.round(u * U) % cell === 0 ? 1 : 0);
  return grid(
    (u, v) => {
      const b = lerp(-0.55, 1, 1 - v) * (Math.PI / 2);
      const k =
        1 -
        relief * g(u) * Math.sin(Math.PI * clamp(v * 1.05, 0, 1)) ** 0.5 -
        0.1 * (1 - smoothstep(v, 0, 0.2));
      const a = u * Math.PI * 2 + turn * RAD * v ** 0.8;
      return put(a, Math.cos(b) * r * k, Math.sin(b) * r * tall * k);
    },
    U,
    fine(rows),
    {
      loop: true,
      exact: true,
      flip: true,
      color: (p, u, v) =>
        coat(
          p,
          0.9 * g(u) * smoothstep(v, 0.02, 0.2),
          two(tip, "none", v, u > 0.01 && u < 0.99 / arms ? 1 : 0),
          Math.floor(u * arms) + 2,
        ),
    },
  );
}
/** たてまき: 平たい 束が、線の まわりを らせんに まわる。 */
export function curl(
  tip: HairTip,
  c: {
    at: P3[];
    r: number;
    w: number;
    t: number;
    turns: number;
    start?: number;
    end?: number;
    role?: Role;
    rows?: number;
  },
): BufferGeometry {
  const at = frames(c.at, 200);
  const spin = (t: number) => ((c.start ?? 0) + c.turns * 360 * t) * RAD;
  const wide = (t: number) => c.r * lerp(1, c.end ?? 0.7, t) * smoothstep(t, -0.12, 0.14);
  const side = (t: number) => {
    const { s, n } = at(t);
    return s
      .clone()
      .multiplyScalar(Math.cos(spin(t)))
      .addScaledVector(n, Math.sin(spin(t)));
  };
  const size = (t: number) =>
    lerp(0.7, 1, smoothstep(t, 0, 0.12)) *
    lerp(1, 0.82, t) *
    Math.max(0.05, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2) ** 0.5;
  return tube(
    (t) => at(t).p.clone().addScaledVector(side(t), wide(t)),
    (t) => [c.w * size(t), c.t * size(t)],
    c.rows ?? Math.round(c.turns * 7.5),
    6,
    (_, t) => side(t),
    {
      color: (p, u, v) =>
        coat(
          p,
          0.9 * smoothstep(-Math.sin(u * Math.PI * 2), 0, 0.8),
          two(tip, c.role ?? "end", v, smoothstep(-Math.sin(u * Math.PI * 2), 0, 0.5)),
        ),
    },
  );
}

/** おだんごの 根もと: 頭の 髪の 表に ゴムの 太い 輪を 出し、その 上に おだんごを のせる。at = おだんごの 向き。 */
export function budOn(at: P3, r: number, axis: P3 = at, lift = 0.024): { ring: P3; ball: P3 } {
  const base = nape(onLump(SKULL, new Vector3(...at), lift));
  const y = new Vector3(...axis).normalize();
  return {
    ring: base.toArray(),
    ball: base.addScaledVector(y, r * 0.66).toArray(),
  };
}

// ── ゴム・リボン（布の 材質）──────────────────────────

const hue = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), clamp(k, 0, 1));
/** 髪の 線 at の t（0〜1）の 所に はまる 輪。 */
export function ringOn(at: P3[], t: number, r: number, fat: number, color: string, wave = 0) {
  const line = spline(at);
  const d = line(t + 0.03).sub(line(Math.max(0, t - 0.03)));
  return ring(line(t).toArray(), d.toArray(), r, fat, color, wave);
}
/** 結び目の 輪。dir = 髪が のびる 向き。wave = シュシュの ひだの 数。 */
export function ring(
  at: P3,
  dir: P3,
  r: number,
  fat: number,
  color: string,
  wave = 0,
): BufferGeometry {
  const put = seat(at, dir);
  // シュシュは 丸い ひだ、ゴムは 丸い 断面の 太い 輪
  const U = wave
    ? wave * { far: 2, normal: 3, close: 4 }[detailNow()]
    : { far: 8, normal: 14, close: 16 }[detailNow()];
  return grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 2;
      const k = wave ? 1.02 + 0.15 * Math.cos(a * wave) : 1;
      return put(a, r + Math.cos(b) * fat * k, Math.sin(b) * fat * (wave ? k : 1.1));
    },
    U,
    { far: 4, normal: 5, close: 5 }[detailNow()],
    { loop: true, exact: true, color },
  );
}
/** ちょう結びの リボン。at = 結び目・out = 前に なる 向き・size = 片方の 輪の 長さ。 */
export function bow(
  at: P3,
  out: P3,
  size: number,
  color: string,
  dark: string,
  tilt = 0,
): BufferGeometry {
  const z = new Vector3(...out).normalize();
  const x = new Vector3()
    .crossVectors(UP, z)
    .normalize()
    .applyAxisAngle(z, tilt * RAD);
  const y = new Vector3().crossVectors(z, x);
  const o = new Vector3(...at);
  const put = (a: number, b: number, c: number) =>
    o.clone().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c);
  // 輪: 外へ 広がる ふくらんだ しずく形。まん中へ しわが 寄る
  const wing = (s: 1 | -1) =>
    grid(
      (u, v) => {
        const a = u * Math.PI * 2;
        const wide = 0.2 + 0.64 * Math.sin((Math.PI / 2) * Math.min(1, v * 1.25)) ** 1.2;
        const round = v > 0.8 ? Math.sqrt(Math.max(0, 1 - ((v - 0.8) / 0.2) ** 2)) : 1;
        const h = size * wide * round;
        return put(
          s * size * (0.08 + 1.02 * v),
          Math.sin(a) * h * 0.88 + size * 0.12 * v,
          Math.cos(a) * h * 0.6 + size * 0.14,
        );
      },
      { far: 5, normal: 7, close: 8 }[detailNow()],
      0,
      {
        loop: true,
        exact: true,
        flip: s === 1,
        vs:
          detailNow() === "close" ? [0, 0.22, 0.46, 0.7, 0.88, 0.97, 1] : [0, 0.34, 0.68, 0.92, 1],
        color: (_, u, v) =>
          hue(
            color,
            dark,
            (1 - smoothstep(v, 0.05, 0.4)) * 0.8 + 0.25 * Math.max(0, -Math.sin(u * Math.PI * 2)),
          ),
      },
    );
  const tail = (s: 1 | -1) =>
    grid(
      (u, v) => {
        const w = size * lerp(0.15, 0.31, v) * (u * 2 - 1);
        const notch = v === 1 ? 0.16 * size * (1 - Math.abs(u * 2 - 1)) : 0;
        return put(
          s * size * (0.12 + 0.45 * v) + w,
          -size * 1.12 * v + notch - Math.abs(w) * 0.1,
          size * (0.1 - 0.1 * v + 0.12 * Math.sin(Math.PI * v)),
        );
      },
      2,
      2,
      { exact: true, flip: true, rim: size * 0.14, color: dark },
    );
  const wings = [wing(1), wing(-1)];
  return join(
    detailNow() === "far" ? wings : [...wings, tail(1), tail(-1), knotBall(put, size, color)],
  );
}
const knotBall = (
  put: (a: number, b: number, c: number) => Vector3,
  size: number,
  color: string,
) => {
  const g = ball([0, 0, 0], [size * 0.21, size * 0.26, size * 0.2], 6, 4, { color });
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const zero = put(0, 0, 0);
  for (let i = 0; i < pos.count; i += 1) {
    const p = put(pos.getX(i), pos.getY(i), pos.getZ(i) + size * 0.12);
    const q = put(nor.getX(i), nor.getY(i), nor.getZ(i)).sub(zero);
    pos.setXYZ(i, p.x, p.y, p.z);
    nor.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
};
