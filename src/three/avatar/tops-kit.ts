import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Vector3 } from "three";
import { ARM, bareArm, cuffRing, hand } from "@/three/avatar/body";
import {
  ARM_OUT,
  ARM_SIZE,
  JOINT,
  TORSO_SIZE,
  ball,
  cuts,
  curve,
  detailNow,
  fine,
  frontOf,
  grid,
  join,
  onBody,
  smoothNormals,
  tone,
  type P2,
  type P3,
  type Torso,
} from "@/three/avatar/form";
import { MARKS } from "@/three/avatar/marks";
import { both, lapDown, lapLid, soft, type Lap } from "@/three/avatar/sew";
import { on, sides, type PartArgs, type Piece } from "@/three/avatar/types";
import type { Cloth } from "@/three/avatar/tops-fabric";

/** 上着を ぬう 道具（体の まわりの 輪・うでの 輪・ふっくらした あて布・ふちどり・ぬい目）。 */
const { smoothstep, lerp } = MathUtils;
export const TAU = Math.PI * 2;
/** 角度を −π〜π に（0 = 正面・＋ = 自分の 左）。 */
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 正面が 1・うしろが 0 の なめらかな 値。w = はば。 */
export const facing = (a: number, w = 0.7) => 1 - smoothstep(Math.abs(turn(a)), 0, w);

// ── 輪（体・うで）─────────────────────────────────────

type Num = number | ((a: number) => number);
/** 1だん: 高さ（うでは 0 = 肩・1 = 手首）・浮き・色。 */
export type Ring = [y: Num, lift: Num, color?: string];
const of = (n: Num, a: number) => (typeof n === "number" ? n : n(a));

/** 着がえの 画面（close）で、まわりの 分け方を ふやす 倍率。りんかくの 角ばりが 消える。 */
const SMOOTH = 1.36;
/** まわりの 分け方。far・normal は そのまま、close は 細かく。 */
const around = (cols: number) =>
  Math.max(6, Math.round(cols * { far: 0.68, normal: 1, close: SMOOTH }[detailNow()]));
/**
 * 輪の 表の だんの 分け方（v）。だんの 高さは ぜったいに ずらさない（ふちと しまが くっきり 出る）。
 * close は、はなれた だん（step より 長い）の 間に 1本 足して、体の 丸みに そわせる。far は、色の 変わらない 所だけ へらす。
 */
function rowsOf(list: Ring[], step: number): number[] {
  const n = list.length - 1;
  const d = detailNow();
  const ys = list.map((r) => of(r[0], 0));
  const sharp = ys.some((y, i) => i > 0 && y === ys[i - 1]);
  if (d === "far" && !sharp) {
    const m = Math.max(3, Math.round(n * 0.68));
    return Array.from({ length: m + 1 }, (_, i) => i / m);
  }
  const vs = [0];
  for (let i = 0; i < n; i += 1) {
    if (d === "close" && Math.abs(ys[i + 1]! - ys[i]!) > step) vs.push((i + 0.5) / n);
    vs.push((i + 1) / n);
  }
  return vs;
}

function rings(
  list: Ring[],
  color: string,
  at: (a: number, y: number, lift: number) => Vector3,
  cols: number,
  o: { from?: number; to?: number; flip?: boolean; us?: number[]; step?: number },
) {
  const n = list.length - 1;
  const open = o.from !== undefined;
  const angle = (u: number) => (open ? lerp(o.from!, o.to!, u) : u * TAU);
  const cs = list.map((r) => new Color(r[2] ?? color));
  const span = (v: number) => {
    const x = v * n;
    const i = Math.min(n - 1, Math.floor(x + 1e-6));
    return [i, x - i] as const;
  };
  return grid(
    (u, v) => {
      const [i, k] = span(v);
      const [p, q] = [list[i]!, list[i + 1]!];
      const a = angle(u);
      return at(a, lerp(of(p[0], a), of(q[0], a), k), lerp(of(p[1], a), of(q[1], a), k));
    },
    0,
    0,
    {
      loop: !open,
      flip: o.flip,
      exact: true,
      us: o.us ?? cuts(around(cols)),
      vs: rowsOf(list, o.step ?? 0.05),
      color: (_, _u, v) => {
        const [i, k] = span(v);
        return cs[i]!.clone().lerp(cs[i + 1]!, k);
      },
    },
  );
}
/** 体の まわりの 布（下 → 上）。from・to を 書くと、前の 開いた 布。 */
export const loft = (
  t: Torso,
  list: Ring[],
  color: string,
  cols = 24,
  o: { from?: number; to?: number; flip?: boolean; us?: number[] } = {},
) => rings(list, color, (a, y, l) => onBody(t, a, y, l), cols, o);

/** すそ: 内へ まるく 折れた 厚い ふち（下 → 上）。y = いちばん 下・fat = 厚み。 */
export const hemRoll = (y: Num, lift: Num, fat = 0.006, color?: string): Ring[] => {
  const up =
    (d: number): Num =>
    (a) =>
      of(y, a) + d;
  const out =
    (d: number): Num =>
    (a) =>
      of(lift, a) + d;
  return [
    [up(fat * 1.6), out(-fat * 1.7), color && tone(color, 0.6)],
    [up(0), out(-fat * 0.3), color && tone(color, 0.82)],
    [up(fat * 0.55), out(fat * 0.9), color],
    [up(fat * 2.4), out(fat * 0.95), color],
  ];
};

/**
 * 前の 開いた 布（ジャケット・コート・はっぴ）。left・right = 自分の 左がわ・右がわの 前の はしの 横の 場所（m。右は ＋で 右へ）。
 * 前の はしも まるく 厚い。over = 左の 前を 右より 浮かせる 長さ（重なり）。seam = false なら 合わせ目を 見せない（V えりの セーター）。
 */
export function openLoft(
  t: Torso,
  list: Ring[],
  left: (y: number) => number,
  right: (y: number) => number,
  color: string,
  cols = 22,
  o: { fat?: number; over?: number; seam?: boolean } = {},
): BufferGeometry {
  const n = list.length - 1;
  const fat = o.fat ?? 0.005;
  const cs = list.map((r) => new Color(r[2] ?? color));
  const angleOf = (x: number, y: number) => Math.atan2(x, frontOf(t, x, y, 0.004).z);
  // はしの 3本: 内がわ・ふち・ふちの 上
  const m = around(cols) - 2;
  const inner = Array.from({ length: m - 1 }, (_, i) => (i + 1) / m);
  const us = [0, 0.004, 0.014, ...inner, 0.986, 0.996, 1];
  return grid(
    (u, v) => {
      const x = v * n;
      const i = Math.min(n - 1, Math.floor(x + 1e-6));
      const k = x - i;
      const [p, q] = [list[i]!, list[i + 1]!];
      const mid = lerp(of(p[0], 0.2), of(q[0], 0.2), k);
      const a0 = angleOf(left(mid), mid);
      const a1 = TAU - angleOf(right(mid), mid);
      const side = Math.min(u, 1 - u);
      const e = Math.max(0, side - 0.004);
      const a = lerp(a0, a1, Math.min(u, 1 - u) < 0.0041 ? (u < 0.5 ? 0 : 1) : u);
      const y = lerp(of(p[0], a), of(q[0], a), k);
      const l = lerp(of(p[1], a), of(q[1], a), k);
      const roll = side < 0.002 ? -fat * 1.7 : fat * 0.35 * (1 - smoothstep(e, 0, 0.01));
      const swell = fat * 0.55 * smoothstep(e, 0, 0.01) * (1 - smoothstep(e, 0.012, 0.07));
      const lap = u < 0.5 ? (o.over ?? 0) * (1 - smoothstep(u, 0.02, 0.16)) : 0;
      return onBody(t, a, y, l + roll + swell + lap);
    },
    0,
    0,
    {
      us,
      vs: rowsOf(list, 0.05),
      exact: true,
      color: (_, u, v) => {
        const x = v * n;
        const i = Math.min(n - 1, Math.floor(x + 1e-6));
        const c = cs[i]!.clone().lerp(cs[i + 1]!, x - i);
        return Math.min(u, 1 - u) < 0.002 && o.seam !== false ? c.multiplyScalar(0.55) : c;
      },
    },
  );
}

/** ふつうの 袖の 太さ（肩から 手首）。 */
const THICK = curve([
  [0, 0.036],
  [0.3, 0.0425],
  [0.7, 0.0405],
  [1, 0.037],
]);
/** うでの 表の 点。a = 正面から 外（自分の 左）へ 回る 角度、s = 0（肩）〜1（手首）。 */
export function onArm(a: number, s: number, lift = 0): Vector3 {
  const k = Math.min(1, s);
  const c = ARM(k);
  c.y -= Math.max(0, s - 1) * 0.226;
  const d = ARM(Math.min(1, k + 0.01))
    .sub(ARM(Math.max(0, k - 0.01)))
    .normalize();
  const x = new Vector3().crossVectors(new Vector3(0, 0, 1), d).normalize();
  const z = new Vector3().crossVectors(d, x).normalize();
  const root = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, s / 0.17)) ** 2));
  const r = THICK(k) * root + lift;
  return c.addScaledVector(x, Math.sin(a) * r * 0.98).addScaledVector(z, Math.cos(a) * r * 1.06);
}
/** 体の 高さ y と ならぶ、うでの 場所（0 = 肩・1 = 手首）。胴と そでの しまを そろえる。 */
export function armAt(y: number): number {
  const want = ((y - JOINT.shoulder[1]) * TORSO_SIZE) / ARM_SIZE;
  let [a, b] = [0, 1];
  for (let i = 0; i < 20; i += 1) {
    const m = (a + b) / 2;
    const p = ARM(m);
    if (p.x * Math.sin(ARM_OUT) + p.y * Math.cos(ARM_OUT) > want) a = m;
    else b = m;
  }
  return a;
}
/** うでの まわりの 布（肩 → 手首の 順に 書く）。 */
export const limb = (list: Ring[], color: string, cols = 10) =>
  rings(list, color, onArm, cols, { flip: true, step: 0.075 });
/** 袖の 肩の 丸み（どの 袖も はじめに 入れる）。k = 太さの 足し算。 */
export const shoulder = (k = 0): Ring[] => [
  [0, 0],
  [0.03, -0.004],
  [0.1, k * 0.5 - 0.0025],
  [0.2, k],
];
/** 袖の 先: まるく 折れた 厚い ふち。 */
export const sleeveEnd = (s: number, lift: number, fat = 0.004, color?: string): Ring[] => [
  [s - fat * 5, lift + fat * 0.7, color],
  [s - fat * 0.6, lift + fat * 0.7, color],
  [s, lift - fat * 0.3, color && tone(color, 0.8)],
  [s - fat * 5, lift - fat * 1.7, color && tone(color, 0.58)],
];
/** 長い 袖の 輪: ふくらみ wide（m）・ひじの やわらかい しわ。 */
export const longSleeve = (wide = 0.002): Ring[] => [
  ...shoulder(wide),
  [0.38, wide + 0.0015],
  [0.55, wide],
  [0.65, wide + 0.0035],
  [0.78, wide],
];
/** リブの 袖口（手首）。 */
export const ribCuff = (color: string, fat = 0.0055) =>
  limb(
    [
      [0.885, -0.003, tone(color, 0.74)],
      [0.905, fat * 0.75, color],
      [1.0, fat * 0.75, color],
      [1.035, -0.001, tone(color, 0.86)],
      [1.0, -0.009, tone(color, 0.6)],
    ],
    color,
  );

/** 左右の うで: 布（もようを 貼る 所）と、その 他（袖口・手）。 */
export function arms(
  cloth: Cloth,
  skin: string,
  fabric: (side: 1 | -1) => BufferGeometry[],
  rest: (side: 1 | -1) => BufferGeometry[] = () => [],
  bare = 0,
): Piece[] {
  return [
    ...sides("arm", fabric, { print: true, mat: cloth.mat }),
    ...sides("arm", (s) => [...hand(skin), ...(bare ? [bareArm(skin, bare)] : []), ...rest(s)]),
  ];
}
/**
 * こしまでの 上着で いすに 座った 形: 前の すそは ももの 上に のって 少し 前へ 出る。
 * 横と 後ろは、すその 角が 内へ 丸く 入り、その 上が 外へ ふくらむ。
 */
export function perch(src: BufferGeometry): BufferGeometry {
  const g = src.clone();
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (y > 0.43) continue;
    const r = Math.hypot(x, z) || 1;
    const c = z / r;
    // 前: 0.392 から 下の 布を、ももの 上へ たおす
    const f = smoothstep(c, 0.3, 0.72);
    const d = Math.max(0, 0.396 - y);
    const [fy, fz] = [0.396 - 0.03 * (1 - Math.exp(-d / 0.03)), 0.036 * (1 - Math.exp(-d / 0.045))];
    // 後ろ: 0.262（いすの 面）へ 向けて 丸く 入る
    const k = MathUtils.clamp((y - 0.25) / 0.17, 0, 1);
    const out = 0.0075 * Math.sin(Math.PI * k ** 0.75) - 0.03 * (1 - smoothstep(k, 0, 0.36)) ** 1.6;
    const by = y + 0.012 * (1 - smoothstep(k, 0, 0.4));
    const s = 1 + (out * (1 - f)) / r;
    pos.setXYZ(i, x * s, lerp(by, y > 0.396 ? y : fy, f), z * s + fz * f);
  }
  smoothNormals(g);
  g.computeBoundingSphere();
  return g;
}
/** 体: 布の 所と その 他。 */
export const trunk = (cloth: Cloth, fabric: BufferGeometry[], rest: BufferGeometry[]): Piece[] => {
  const [f, r] = [soft(fabric), soft(rest)];
  return [
    on("body", [f], { print: true, mat: cloth.mat, sit: perch(f) }),
    on("body", [r], { sit: perch(r) }),
  ];
};
/** シャツの 白い 袖口（上着の 袖から のぞく）。 */
export const shirtCuff = (color: string) => cuffRing([-0.007, 0.01], 0.0345, 0.001, color);

// ── 紙を はる 場所 ────────────────────────────────────

/** 横 x・高さ y・浮き → 服の 表。 */
export type Seat = (x: number, y: number, lift: number) => Vector3;
export const front =
  (t: Torso): Seat =>
  (x, y, l) =>
    frontOf(t, x, y, l);
/** 背中（x は 後ろから 見て 右が ＋）。 */
export const rear =
  (t: Torso): Seat =>
  (x, y, l) => {
    const p = frontOf({ w: t.w, f: t.b, b: t.f }, x, y, l);
    return new Vector3(-p.x, p.y, -p.z);
  };
/** 体の まわり（x = 角度）。 */
export const round =
  (t: Torso, base = 0): Seat =>
  (a, y, l) =>
    onBody(t, a, y, base + l);
/** うで（x = 角度・y = −（0 肩〜1 手首）。上が ＋に なる ように 逆さに する）。 */
export const armSeat =
  (base = 0): Seat =>
  (a, s, l) =>
    onArm(a, -s, base + l);
/** 服の 厚みの 分だけ 浮かせる。 */
export const over =
  (at: Seat, base: number | ((y: number) => number)): Seat =>
  (x, y, l) =>
    at(x, y, l + (typeof base === "number" ? base : base(y)));

// ── あて布・ふちどり・ぬい目 ──────────────────────────────

/**
 * ふっくらした あて布（ポケット・ふた・ワッペン）。角の 丸い 四角で、ふちが 厚く、まわりに やわらかい かげが つく。
 * [x, y] = まん中・[w, h] = はばと 高さの 半分・bend = 形を 変える（−1〜1 の 紙の 上で）。
 */
export function patch(
  at: Seat,
  [x, y]: P2,
  [w, h]: P2,
  color: string,
  o: {
    fat?: number;
    corner?: number;
    cols?: number;
    bend?: (x: number, y: number) => P2;
    shade?: string;
  } = {},
): BufferGeometry {
  const fat = o.fat ?? 0.007;
  const e = 2 / (o.corner ?? 4);
  const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  // [大きさ, 浮き, 色]
  const main = new Color(color);
  const lit = new Color(tone(color, 1.05));
  const dark = new Color(o.shade ?? tone(color, 0.62));
  const far = detailNow() === "far";
  const flat = fat < 0.0028;
  const table: [number, number, Color][] = [
    [1, 0.0008, dark],
    ...(far || flat
      ? []
      : ([[1, fat * 0.45, new Color(tone(color, 0.86))]] as [number, number, Color][])),
    [0.95, fat * 0.93, lit],
    // 大きく 写る ときだけ、ふちの 内がわに もう 1だん
    ...(detailNow() === "close" && !flat ? ([[0.8, fat, main]] as [number, number, Color][]) : []),
    [0, fat, main],
  ];
  const n = table.length - 1;
  const rim = 0.0035;
  return grid(
    (u, v) => {
      const a = u * TAU;
      const k = v * n;
      const i = Math.min(n - 1, Math.floor(k + 1e-6));
      const f = k - i;
      const [p, q] = [table[i]!, table[i + 1]!];
      const r = lerp(p[0], q[0], f);
      let [px, py] = [pw(Math.sin(a)) * r, pw(Math.cos(a)) * r];
      if (o.bend) [px, py] = o.bend(px, py);
      const grow = i === 0 ? rim * (1 - f) : 0;
      return at(x + px * (w + grow), y + py * (h + grow), lerp(p[1], q[1], f));
    },
    far ? 8 : fine(o.cols ?? 14),
    n,
    {
      loop: true,
      flip: true,
      exact: true,
      color: (_, _u, v) => {
        const k = v * n;
        const i = Math.min(n - 1, Math.floor(k + 1e-6));
        return table[i]![2].clone().lerp(table[i + 1]![2], k - i);
      },
    },
  );
}

/** 線（まん中の 道）に そう 帯。前あわせ・ふちどり・ひも・ベルト。half = はばの 半分。 */
export function band(
  at: Seat,
  path: (v: number) => P2,
  half: number | ((v: number) => number),
  color: string,
  rows: number,
  o: {
    fat?: number;
    /** 帯の 断面: flat = 平らで 厚い（はじめの 値）・round = 丸い ひも・line = うすい 線。 */
    kind?: "flat" | "round" | "line";
    /** はしを 服へ 沈める。 */
    ends?: boolean;
    /** 横の 長さの わりあい（角度で 置く 場所の とき、1ラジアン = 何 m か）。 */
    sx?: number;
  } = {},
): BufferGeometry {
  const fat = o.fat ?? 0.005;
  const kind = o.kind ?? "flat";
  const main = new Color(color);
  const lit = new Color(tone(color, 1.05));
  const dark = new Color(tone(color, 0.66));
  const prof: [number, number, Color][] =
    kind === "flat"
      ? [
          [-1.02, 0.0006, dark],
          [-1, fat * 0.7, main],
          [-0.72, fat, lit],
          [0.72, fat, lit],
          [1, fat * 0.7, main],
          [1.02, 0.0006, dark],
        ]
      : kind === "round"
        ? [
            [-1, 0.0004, dark],
            [-0.7, fat * 0.75, main],
            [0, fat, lit],
            [0.7, fat * 0.75, main],
            [1, 0.0004, dark],
          ]
        : [
            [-1, fat, main],
            [1, fat, main],
          ];
  const sx = o.sx ?? 1;
  const n = prof.length - 1;
  return grid(
    (u, v) => {
      const k = u * n;
      const i = Math.min(n - 1, Math.floor(k + 1e-6));
      const f = k - i;
      const off = lerp(prof[i]![0], prof[i + 1]![0], f);
      const lift = lerp(prof[i]![1], prof[i + 1]![1], f);
      const [x, y] = path(v);
      const [ax, ay] = path(Math.max(0, v - 0.02));
      const [bx, by] = path(Math.min(1, v + 0.02));
      const [dx, dy] = [(bx - ax) * sx, by - ay];
      const len = Math.hypot(dx, dy) || 1;
      const w = (typeof half === "number" ? half : half(v)) * off;
      const end = o.ends ? smoothstep(Math.min(v, 1 - v), 0, 0.04) : 1;
      return at(x + ((dy / len) * w) / sx, y - (dx / len) * w, lift * end);
    },
    n,
    rows,
    {
      vs: o.ends ? cuts(rows, 0.05) : undefined,
      color: (_, u) => {
        const k = u * n;
        const i = Math.min(n - 1, Math.floor(k + 1e-6));
        return prof[i]![2].clone().lerp(prof[i + 1]![2], k - i);
      },
    },
  );
}
/**
 * 2本の 線の 間の 布（ラペル・当て布・V の 中の シャツ）。fold = 左の 線が 折り山（丸く もり上がる）。
 * cap = 上の はしにも 厚みを 付ける。
 */
export function leaf(
  at: Seat,
  left: (v: number) => P2,
  right: (v: number) => P2,
  color: string,
  rows: number,
  o: { fat?: number; fold?: boolean; cap?: boolean; flip?: boolean } = {},
): BufferGeometry {
  const fat = o.fat ?? 0.007;
  const main = new Color(color);
  const lit = new Color(tone(color, 1.07));
  const dark = new Color(tone(color, 0.6));
  const prof: [number, number, number, Color][] = [
    [0, -0.001, 0.0002, dark],
    [0, 0, fat * (o.fold ? 0.9 : 0.6), main],
    ...(detailNow() === "far"
      ? []
      : ([
          [0.2, 0, fat * (o.fold ? 1.25 : 1), o.fold ? lit : main],
          [0.84, 0, fat, main],
        ] as [number, number, number, Color][])),
    [1, 0, fat * 0.72, lit],
    [1, 0.0022, 0.0004, dark],
  ];
  const n = prof.length - 1;
  const steps = cuts(detailNow() === "close" ? Math.round(rows * 1.4) : rows);
  const vs = o.cap ? [...steps, 1.0001] : steps;
  return grid(
    (u, v) => {
      const p = prof[Math.round(u * n)]!;
      const k = Math.min(1, v);
      const [ax, ay] = left(k);
      const [bx, by] = right(k);
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const m = p[0] + Math.min(p[1] / len, 0.4);
      return at(lerp(ax, bx, m), lerp(ay, by, m), v > 1 ? 0.0004 : p[2]);
    },
    n,
    rows,
    {
      vs: vs,
      us: cuts(n),
      flip: o.flip,
      exact: true,
      color: (_, u, v) => (v > 1 ? dark.clone() : prof[Math.round(u * n)]![3].clone()),
    },
  );
}
/** まっすぐな 道。 */
export const line =
  (a: P2, b: P2) =>
  (v: number): P2 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v)];

/** 小さい かざり（遠くの 人では はぶく）。 */
export const small = (make: () => BufferGeometry[]): BufferGeometry[] =>
  detailNow() === "far" ? [] : make();

/** ぬい目の 点線（遠くの 人では はぶく）。n = 目の 数・sx = 横の 1 が 何 m か（角度で 置く 場所）。 */
export function stitch(
  at: Seat,
  path: (v: number) => P2,
  n: number,
  color: string,
  o: { w?: number; lift?: number; sx?: number; fill?: number } = {},
): BufferGeometry[] {
  if (detailNow() === "far") return [];
  const lift = o.lift ?? 0.0028;
  const sx = o.sx ?? 1;
  const half = (o.w ?? 0.0024) / 2;
  const fill = o.fill ?? 0.6;
  const c = new Color(color);
  const [pos, nor, col, idx]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [path((i + 0.5 - fill / 2) / n), path((i + 0.5 + fill / 2) / n)];
    const [dx, dy] = [(b[0] - a[0]) * sx, b[1] - a[1]];
    const len = Math.hypot(dx, dy) || 1;
    const [ox, oy] = [((dy / len) * half) / sx, (-dx / len) * half];
    const q = [
      at(a[0] - ox, a[1] - oy, lift),
      at(b[0] - ox, b[1] - oy, lift),
      at(b[0] + ox, b[1] + oy, lift),
      at(a[0] + ox, a[1] + oy, lift),
    ] as const;
    const up = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize().negate();
    const k = pos.length / 3;
    for (const p of q) {
      pos.push(p.x, p.y, p.z);
      nor.push(up.x, up.y, up.z);
      col.push(c.r, c.g, c.b);
    }
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return [g];
}

/** ボタン: ふちが 高く、まん中が くぼんだ 丸。 */
export function disk(
  at: Seat,
  [x, y]: P2,
  r: number,
  color: string,
  h = r * 0.55,
  cols = detailNow() === "far" ? 6 : fine(9),
) {
  const dark = new Color(tone(color, 0.7));
  const main = new Color(color);
  const table: [number, number, Color][] =
    detailNow() === "far"
      ? [
          [1.04, 0, dark],
          [0.9, h, main],
          [0, h, main],
        ]
      : [
          [1.04, 0, dark],
          [0.93, h * 0.95, new Color(tone(color, 1.05))],
          [0.6, h * 0.68, new Color(tone(color, 0.84))],
          [0, h * 0.68, new Color(tone(color, 0.9))],
        ];
  const n = table.length - 1;
  return grid(
    (u, v) => {
      const a = u * TAU;
      const i = Math.min(n, Math.round(v * n));
      const [k, l] = table[i]!;
      return at(x + Math.sin(a) * r * k, y + Math.cos(a) * r * k, l);
    },
    cols,
    n,
    {
      loop: true,
      flip: true,
      exact: true,
      color: (_, _u, v) => table[Math.min(n, Math.round(v * n))]![2].clone(),
    },
  );
}
/** 小さい 玉ボタン。 */
export const bead = (at: Seat, [x, y]: P2, r: number, color: string, lift = 0.003) => {
  const p = at(x, y, lift);
  return detailNow() === "far"
    ? disk(at, [x, y], r, color, lift + r * 0.5, 5)
    : ball([p.x, p.y, p.z], [r, r, r * 0.62], 8, 3, { color });
};

// ── えりもと ─────────────────────────────────────────

/** 首と むねもとの はだ（えりの 開いた 服で 見える）。 */
export const throat = (t: Torso, skin: string, low = 0.6) =>
  loft(
    t,
    [
      [low, -0.006],
      [0.632, -0.007],
      [0.658, -0.008, tone(skin, 0.96)],
      // あごの 下の かげ
      [0.7, -0.008, tone(skin, 0.86)],
    ],
    skin,
    12,
  );
/** 丸い えりぐりの 高さ（前だけ 下がる）。 */
export const scoop =
  (y: number, drop: number, w = 1.5) =>
  (a: number) =>
    y - drop * facing(a, w);
/** えりぐりの 太い リブ（丸首）。y = えりぐりの 線・r = 太さ。 */
export function crew(t: Torso, y: Num, color: string, r = 0.0085, cols = 20): BufferGeometry {
  const up = (d: number) => (a: number) => of(y, a) + d;
  return loft(
    t,
    [
      [up(-r * 1.0), 0.0012, tone(color, 0.72)],
      [up(-r * 0.75), r * 0.55, color],
      [up(0), r * 0.85, tone(color, 1.04)],
      [up(r * 0.9), r * 0.5, color],
      [up(r * 1.15), -r * 0.4, tone(color, 0.9)],
    ],
    color,
    cols,
  );
}

/** えりの 1か所: 場所（0 = 前の はし・1 = うしろの まん中）・折り山 [角度, 高さ, 浮き]・外の ふち [角度, 高さ, 浮き]。 */
export type CollarKey = [u: number, top: P3, low: P3];
/** 先の 丸い えりの、分ける 所（前の はし → うしろの まん中）。 */
const WING = [0, 0.06, 0.14, 0.24, 0.36, 0.5, 0.66, 0.82, 1];
/** くわしさごとの 分ける 所（先の 丸い 所を 細かく）。 */
const WING_AT = {
  far: [0.12, 0.3, 0.6, 1],
  normal: [0.06, 0.14, 0.24, 0.42, 0.68, 1],
  close: [0.03, 0.065, 0.105, 0.15, 0.2, 0.28, 0.38, 0.5, 0.64, 0.82, 1],
};
/** 先の 丸い えりの 形。top = 折り山・low = 外の ふち（9つずつ。WING の 場所）。 */
export const wing = (top: P3[], low: P3[]): CollarKey[] =>
  WING.map((u, i) => [u, top[i]!, low[i]!]);
/** 折り返した えり（シャツ・ジャケット・コート・丸えり）。左右とも 作る。fat = 布の 厚み・edge = ふちの 線の 色・us = 分ける 所（丸い えりで 細かく する）。 */
export function collar(
  t: Torso,
  keys: CollarKey[],
  color: string,
  o: { fat?: number; edge?: string; us?: number[] } = {},
): BufferGeometry[] {
  const fat = o.fat ?? 0.006;
  const part = (j: 1 | 2, i: number) => curve(keys.map((k) => [k[0], k[j][i]!] as P2));
  const [ta, ty, tl, la, ly, ll] = [
    part(1, 0),
    part(1, 1),
    part(1, 2),
    part(2, 0),
    part(2, 1),
    part(2, 2),
  ];
  const main = new Color(color);
  const lit = new Color(tone(color, 1.06));
  const dark = new Color(tone(color, 0.6));
  const edge = new Color(o.edge ?? tone(color, 1.06));
  // [折り山 → ふち, 高さの 足し算, 浮き, 色]
  const prof: [number, number, number, Color][] = [
    [0, -0.014, -0.006, dark],
    ...(detailNow() === "far" ? [] : ([[0, 0, 0, main]] as [number, number, number, Color][])),
    [0.12, 0.0015, fat, lit],
    [0.55, 0, fat * 1.35, main],
    ...(o.edge
      ? ([
          [0.8, 0, fat * 1.1, main],
          [0.81, 0, fat * 1.12, edge],
        ] as [number, number, number, Color][])
      : []),
    [0.96, 0, fat, edge],
    [1, 0, 0.0005, o.edge ? edge : dark],
  ];
  const n = prof.length - 1;
  const list = keys.map((k) => k[0]);
  const us = [
    0,
    0.0001,
    ...(keys.length === WING.length
      ? WING_AT[detailNow()]
      : detailNow() !== "far" && o.us
        ? o.us
        : list.slice(1)),
  ];
  return both(() =>
    grid(
      (u, v) => {
        const [k, dy, lift] = prof[Math.round(v * n)]!;
        const s = u < 0.00005 ? 0 : u;
        const l = u < 0.00005 ? Math.min(lift, 0.0005) : lift;
        return onBody(
          t,
          lerp(ta(s), la(s), k),
          lerp(ty(s), ly(s), k) + dy,
          lerp(tl(s), ll(s), k) + l,
        );
      },
      us.length - 1,
      n,
      { us, exact: true, flip: true, color: (_, _u, v) => prof[Math.round(v * n)]![3].clone() },
    ),
  );
}

// ── リブ・フード・むすび ───────────────────────────────────

/** すその 太い リブ（ゴム）。y0〜y1 = 高さ。 */
export const ribHem = (t: Torso, y0: number, y1: number, color: string, lift = 0.001) =>
  loft(
    t,
    [
      [y0 + 0.012, lift - 0.008, tone(color, 0.58)],
      [y0, lift - 0.001, tone(color, 0.82)],
      [y0 + 0.006, lift + 0.005, color],
      [y1 - 0.004, lift + 0.005, color],
      [y1 + 0.006, lift - 0.002, tone(color, 0.7)],
    ],
    color,
  );
/** リブの 上に ふくらんで のる 胴（下 → 上）。puff = ふくらみ。 */
export const blouson = (from: number, top: Num, lift = 0.003, puff = 0.009): Ring[] => [
  [from - 0.002, lift - 0.004],
  [from + 0.01, lift + puff * 0.85],
  [from + 0.045, lift + puff],
  [0.4, lift + puff * 0.45],
  [0.49, lift],
  [0.56, lift + 0.002],
  [0.602, lift + 0.0045],
  [top, 0.0015],
];
/** 肩へ たらした フード（首の まわりの 厚い 布と、せなかの 袋）。lining = うらの 色・big = 袋の 長さ。 */
export function hood(
  t: Torso,
  color: string,
  lining: string,
  o: { big?: number; front?: number; base?: number } = {},
): BufferGeometry {
  const base = o.base ?? 0.004;
  const bag = o.big ?? 0.13;
  const low = o.front ?? 0.6;
  const [main, lit, dark, inn, deep] = [
    new Color(color),
    new Color(tone(color, 1.06)),
    new Color(tone(color, 0.62)),
    new Color(tone(lining, 0.94)),
    new Color(tone(lining, 0.66)),
  ];
  const cs = [deep, inn, lit, lit, main, main, dark];
  const n = cs.length - 1;
  return grid(
    (u, v) => {
      const a = u * TAU;
      const f = facing(a, 0.95);
      const b = facing(a - Math.PI, 1.35);
      const crest = lerp(lerp(0.655, low + 0.022, f), 0.671, b);
      const out = lerp(lerp(0.017, 0.006, f), 0.03, b);
      const foot = lerp(lerp(0.6, low - 0.012, f), 0.612 - bag, b ** 1.6);
      const fat = lerp(lerp(0.024, 0.01, f), 0.042, b);
      const keys: P2[] = [
        [crest - 0.036, -0.004],
        [crest - 0.016, out * 0.35],
        [crest, out],
        [crest - 0.012, out + fat * 0.42],
        [lerp(crest, foot, 0.42), fat + out * 0.35],
        [lerp(crest, foot, 0.86), fat * 0.78],
        [foot, -0.001],
      ];
      const x = v * n;
      const i = Math.min(n - 1, Math.floor(x + 1e-6));
      const k = x - i;
      const [p, q] = [keys[i]!, keys[i + 1]!];
      return onBody(t, a, lerp(p[0], q[0], k), base + lerp(p[1], q[1], k));
    },
    22,
    n,
    {
      loop: true,
      flip: true,
      color: (_, _u, v) => {
        const x = v * n;
        const i = Math.min(n - 1, Math.floor(x + 1e-6));
        return cs[i]!.clone().lerp(cs[i + 1]!, x - i);
      },
    },
  );
}
/** ちょうむすびの リボン（ふっくらした 輪 2つ・結び目・たれた はし）。r = 輪の 大きさ。 */
export function ribbon(
  at: Seat,
  [x, y]: P2,
  r: number,
  color: string,
  o: { tail?: number; lift?: number; droop?: number } = {},
): BufferGeometry[] {
  const lift = o.lift ?? 0.006;
  const tail = o.tail ?? r * 1.5;
  const wing = (s: 1 | -1) => {
    const p = at(x + s * r * 0.62, y + r * 0.02, lift + r * 0.2);
    const q = at(x, y, lift + r * 0.2);
    const dir = p.clone().sub(q).normalize();
    const out = new Vector3(p.x, 0, p.z).normalize();
    const up = new Vector3(0, 1, 0);
    const main = new Color(color);
    const dark = new Color(tone(color, 0.62));
    return grid(
      (u, v) => {
        const a = u * TAU;
        const k = v;
        // 結び目で 細く、先で 丸く ふくらむ
        const w = Math.sin(Math.min(1, k * 1.12) * Math.PI * 0.5) ** 0.8;
        const end = Math.sqrt(Math.max(0, 1 - smoothstep(k, 0.72, 1) ** 2 * 0.999));
        const h = r * (0.16 + 0.5 * w) * end;
        const d = r * (0.1 + 0.2 * w) * end;
        return q
          .clone()
          .addScaledVector(dir, k * r * 1.18)
          .addScaledVector(up, Math.cos(a) * h - k * k * r * (o.droop ?? 0.12))
          .addScaledVector(out, Math.sin(a) * d * s);
      },
      detailNow() === "close" ? 8 : 7,
      detailNow() === "close" ? 5 : 4,
      {
        loop: true,
        flip: true,
        color: (_, _u, v) => dark.clone().lerp(main, smoothstep(v, 0.02, 0.4)),
      },
    );
  };
  const k = at(x, y, lift + r * 0.26);
  const ends =
    tail > 0 && detailNow() !== "far"
      ? ([1, -1] as const).map((s) =>
          leaf(
            at,
            (v) => [
              x + s * lerp(r * 0.5, r * 0.02, v) - r * lerp(0.24, 0.1, v),
              y - tail * (1 - v),
            ],
            (v) => [
              x + s * lerp(r * 0.5, r * 0.02, v) + r * lerp(0.24, 0.1, v),
              y - tail * (1 - v),
            ],
            tone(color, 0.96),
            3,
            { fat: lift + 0.004 },
          ),
        )
      : [];
  return [
    ...ends,
    wing(1),
    wing(-1),
    ...small(() => [
      ball([k.x, k.y, k.z], [r * 0.24, r * 0.27, r * 0.22], 8, 4, { color: tone(color, 1.08) }),
    ]),
  ];
}

/** 正面から 見た 横 x の 所の 角度。 */
export const angleAt = (t: Torso, x: number, y: number) => Math.atan2(x, frontOf(t, x, y, 0.004).z);

/**
 * 体に はりつく 1まい（むね当て・エプロン・切りかえの 布）。edge = 高さごとの 左右の はしの 角度・mid = まん中の 角度。
 * 左右の はしは 服へ 沈んで 厚く 見える。上下の ふちは 輪（list）で 書く。sink = 左右の はしの 浮き。
 * inner = まわりの 分け方（下の 布の 点と そろえて、すき間なく つなぐ とき）。
 */
export function panel(
  t: Torso,
  list: Ring[],
  edge: (y: number) => number,
  color: string,
  cols = 10,
  o: { mid?: number; sink?: number; inner?: number[] } = {},
): BufferGeometry {
  const n = list.length - 1;
  const mid = o.mid ?? 0;
  const cs = list.map((r) => new Color(r[2] ?? color));
  const m = around(cols) - 2;
  const inner = o.inner ?? [
    0.03,
    ...Array.from({ length: m - 1 }, (_, i) => 0.03 + (0.94 * (i + 1)) / m),
    0.97,
  ];
  return grid(
    (u, v) => {
      const x = v * n;
      const i = Math.min(n - 1, Math.floor(x + 1e-6));
      const k = x - i;
      const [p, q] = [list[i]!, list[i + 1]!];
      const y0 = lerp(of(p[0], mid), of(q[0], mid), k);
      const e = edge(y0);
      const side = Math.min(u, 1 - u);
      const a = mid + lerp(-e, e, side < 0.0025 ? (u < 0.5 ? 0 : 1) : u);
      const y = lerp(of(p[0], a), of(q[0], a), k);
      const l = lerp(of(p[1], a), of(q[1], a), k);
      return onBody(
        t,
        a,
        y,
        side < 0.0015 ? Math.min(l, o.sink ?? 0.0005) : side < 0.01 ? l - 0.0015 : l,
      );
    },
    0,
    0,
    {
      us: [0, 0.002, ...inner, 0.998, 1],
      vs: rowsOf(list, 0.05),
      exact: true,
      color: (_, u, v) => {
        const x = v * n;
        const i = Math.min(n - 1, Math.floor(x + 1e-6));
        const c = cs[i]!.clone().lerp(cs[i + 1]!, x - i);
        return Math.min(u, 1 - u) < 0.0015 ? c.multiplyScalar(0.58) : c;
      },
    },
  );
}

export interface Gather {
  hem: number;
  top: number;
  wide: number;
  folds: number;
  amp: number;
  base?: number;
  rows?: number;
}
/** ひだの 山の 浮き（ポケットなどを 上に 置く とき）。 */
export const gatherLift = (o: Gather) => (y: number) => {
  const v = (y - o.hem) / (o.top - o.hem);
  return (
    (o.base ?? 0.004) +
    (1 - v) ** 0.8 * (o.wide + o.amp) +
    0.008 * Math.sin(Math.min(1, (1 - v) * 3) * Math.PI)
  );
};
/** ひだの ある すそ（ワンピース・ジャンパースカート）。wide = すその 広がり・folds = ひだの 数・amp = ひだの 深さ。 */
export function gather(t: Torso, o: Gather, color: string): BufferGeometry {
  const light = new Color(color);
  const base = o.base ?? 0.004;
  const cols = o.folds * (detailNow() === "far" ? 2 : 4);
  return grid(
    (u, v) => {
      const a = u * TAU;
      const y = lerp(o.hem, o.top, v);
      const open = (1 - v) ** 0.8;
      const wave = Math.cos(o.folds * a);
      const puff = 0.008 * Math.sin(Math.min(1, (1 - v) * 3) * Math.PI);
      const p = onBody(t, a, y, base + open * (o.wide + o.amp * wave) + puff);
      p.y += 0.004 * open * wave;
      return p;
    },
    cols,
    detailNow() === "far" ? 2 : (o.rows ?? 4),
    {
      loop: true,
      exact: true,
      rim: 0.008,
      rims: "v0",
      color: (_, u, v) => {
        const w = 0.5 + 0.5 * Math.cos(o.folds * u * TAU);
        const k = lerp(1, lerp(0.76, 1.03, w), 1 - 0.75 * v) * lerp(1, 0.8, smoothstep(v, 0.86, 1));
        // 谷は 暖かい かげに
        return light.clone().multiply(new Color(k ** 0.8, k, k ** 1.12));
      },
    },
  );
}
/** 座った ときの すその 横と 後ろを、いすの 面へ 向けて 丸く 内へ 入れる（箱の 角を 作らない）。 */
const tucked = (g: BufferGeometry): BufferGeometry => {
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = 1 - 0.105 * smoothstep(0.312 - y, 0, 0.066) ** 1.6 * (1 - smoothstep(z, 0, 0.12));
    pos.setX(i, x * k);
    if (z < 0) pos.setZ(i, z * k);
  }
  smoothNormals(g);
  return g;
};
/** ひざ上まで ある 服の 体（座ると、こしから 下が 足と いっしょに 前へ 曲がる）。 */
export function trunkLong(
  t: Torso,
  cloth: Cloth,
  fabric: BufferGeometry[],
  rest: BufferGeometry[],
  hem: { y: number; lift: number; color: string },
): Piece[] {
  const [f, r] = [soft(fabric), soft(rest)];
  const lap: Lap = {
    top: 0.36,
    hem: Math.min(f.boundingBox!.min.y, r.boundingBox!.min.y),
    knee: 0.186,
    side: 0.186,
    out: (y) => lerp(hem.lift, 0.008, smoothstep(y, hem.y, 0.35)),
  };
  return [
    on("body", [f], { print: true, mat: cloth.mat, sit: tucked(lapDown(f, t, lap)) }),
    on("body", [r], {
      sit: tucked(join([lapDown(r, t, lap), lapLid(t, lap, tone(hem.color, 0.8))])),
    }),
  ];
}
/** 服の 上の しるし（topMark）を、好きな 場所・大きさに 置く（せなか・むね当て）。 */
export function badge(a: PartArgs, at: Seat, [x, y]: P2, size: number): BufferGeometry[] {
  if (a.mark === "none") return [];
  const make = MARKS[a.mark] ?? MARKS.heart!;
  return make((px, py, layer = 0) => at(x + px * size, y + py * size, 0.0025 + 0.0022 * layer));
}

/** 輪の 表（list）の、正面の 高さ → 浮き。ファスナー・ポケット・ぬい目を 服の 表に そわせる。 */
export const surface = (list: Ring[]) => {
  const at = list
    .map((r) => [of(r[0], 0), of(r[1], 0)] as P2)
    .filter((p, i, all) => all.slice(0, i).every((q) => q[0] < p[0] - 1e-5));
  return (y: number) => {
    const i = Math.max(
      1,
      at.findIndex((p) => p[0] >= y),
    );
    const [p, q] = [at[i - 1]!, at[i] ?? at[at.length - 1]!];
    return y >= at[at.length - 1]![0]
      ? at[at.length - 1]![1]
      : lerp(p[1], q[1], MathUtils.clamp((y - p[0]) / (q[0] - p[0] || 1), 0, 1));
  };
};

/** ファスナー: 布の 帯と 金具・引き手。x は いつも まん中。 */
export function zipper(
  at: Seat,
  y0: number,
  y1: number,
  tape: string,
  pull: string,
): BufferGeometry[] {
  return [
    band(at, line([0, y0], [0, y1]), 0.0105, tape, 6, { fat: 0.0035 }),
    band(over(at, 0.0035), line([0, y0], [0, y1]), 0.004, "#dcd8cc", 6, {
      kind: "round",
      fat: 0.003,
    }),
    ...small(() => [
      patch(over(at, 0.006), [0, y1 - 0.016], [0.0058, 0.0125], pull, {
        fat: 0.004,
        corner: 3,
        cols: 8,
      }),
    ]),
  ];
}
