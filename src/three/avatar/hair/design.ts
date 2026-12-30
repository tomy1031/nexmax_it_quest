import { MathUtils, Vector3, type BufferGeometry, type Color } from "three";
import type { HairStyle, HairTip } from "@/lib/store";
import {
  SKULL,
  curve,
  cuts,
  detailNow,
  dirOf,
  fine,
  grid,
  join,
  nape,
  onLump,
  reach,
  type Lump,
  type P2,
} from "@/three/avatar/form";
import { FUWA, SMOOTH } from "@/three/avatar/fuwa";
import { hairPaint } from "@/three/avatar/materials";

/**
 * 髪。1つの 髪型 = 表 1つ。
 * かぶせる 形（locks。つむじから 毛先へ 流れる）の 上に、大きい 束（clumps）か うず（curls）を かさねる。
 * 束と 束の さかいは 浅い みぞ 1本、毛先は 丸い。頭の 式（SKULL）の 上に のせるので、すき間も めりこみも 出ない。
 * 角度は 度（0 = 正面・＋ = 自分の 左 = 見る人の 右）、高さは 頭の まん中から（m）。
 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;
/** 上から 見た 角度と 高さ → 表面の 点（form.ts の atHeight と 同じ。髪には 十分な 細かさで 早く）。 */
function atHeight(l: Lump, phi: number, y: number): Vector3 {
  let a = 0.02;
  let b = Math.PI - 0.02;
  for (let i = 0; i < 15; i += 1) {
    const m = (a + b) / 2;
    if (reach(l, phi, m) * Math.cos(m) > y) a = m;
    else b = m;
  }
  return onLump(l, dirOf(phi, (a + b) / 2));
}

/** 毛の 流れ（根もと → 毛先）の 分け方。外の りんかくに なるので、近くでは 倍 近くまで 細かく する。 */
export function tall(list: number[], normal = 1): number[] {
  const n = list.length - 1;
  const m = Math.round(n * { far: 0.75, normal, close: n > 10 ? 1.25 : 1.5 }[detailNow()]);
  return Array.from({ length: m + 1 }, (_, i) => {
    const x = (i / m) * n;
    const k = Math.min(n - 1, Math.floor(x));
    return lerp(list[k]!, list[k + 1]!, x - k);
  });
}
/** よこの 分け方。みぞの 形が 出る 数で 足りるので、近くでも 増やさない（増やす 分は たてへ 回す）。 */
export const across = (n: number) => (detailNow() !== "far" ? n : n <= 2 ? 1 : fine(n));
/** 束の 番号を つやの 数字に かくす（2 × 番号）。sheen が 読んで、つやの 高さを 束ごとに ずらす。 */
const LOCKS = 9;
export const inLock = (c: Color, id: number): Color => {
  c.g += 2 * (((id % LOCKS) + LOCKS) % LOCKS);
  return c;
};
/** 仕上げの つや: 束ごとに 高さの ちがう 細い 三日月（同じ 高さで 1周 する 帯に しない）。上下は ぼける。 */
export function sheen(g: BufferGeometry): BufferGeometry {
  const [pos, nor, col] = [
    g.getAttribute("position"),
    g.getAttribute("normal"),
    g.getAttribute("color"),
  ];
  const p = new Vector3();
  const wide = { far: 0.2, normal: 0.12, close: 0.085 }[detailNow()];
  for (let i = 0; i < pos.count; i += 1) {
    const v = col.getY(i);
    const id = Math.floor(v / 2);
    const lat = 0.58 * p.fromBufferAttribute(pos, i).normalize().y + 0.42 * nor.getY(i);
    const at = 0.668 + 0.075 * (((id * 0.618) % 1) - 0.5);
    col.setY(i, 1.05 * (v - 2 * id) ** 1.6 * Math.exp(-(((lat - at) / wide) ** 2)));
  }
  return g;
}

/** 束: [はじまりの 角度, さかいの 高さ, 毛先が のびる 長さ, { 毛先の 寄り −1〜1・流れの まがり・厚み・みぞ }]。 */
export type Lock = [
  a: number,
  y: number,
  tip: number,
  o?: { lean?: number; bend?: number; th?: number; gap?: number; n?: number; sq?: number },
];
/**
 * 頭に そって のる 大きい 束（根もとが 細く、まん中が 太く、毛先が 丸い 葉の 形）: [毛先の 角度, 毛先の 高さ, はばの 半分, …]。
 * かぶせる 形（locks）の 上に かさねて、髪の 厚みと 束の かげを 作る。
 */
export type Clump = [
  a: number,
  y: number,
  w: number,
  o?: {
    /** 根もと（角度・高さ）。書かなければ つむじ。 */
    from?: P2;
    /** 流れの まがり・毛先の まがり（度）。 */
    bend?: number;
    curl?: number;
    /** まん中が 下がる 量（おでこへ 丸く 流れる 前髪）。 */
    sag?: number;
    /** 頭の 表からの 高さ（かぶせる 形の 厚みも 入れて。ふつう 0.034）・ふちの 高さ。 */
    t?: number;
    edge?: number;
    /** 毛先が 頭から はなれる 長さと、はなれ方（小さいほど 根もとから）。 */
    out?: number;
    pow?: number;
    /** 根もとの 細さ・毛先の とがり（1 = 丸い）・いちばん 太い 所（0〜1）。 */
    root?: number;
    sharp?: number;
    fat?: number;
    /** ゆれる 波: [はば（度）, 波の 数]。 */
    wig?: [deg: number, n: number];
    /** 毛先へ 向かって うすく なる 量（0〜1）。 */
    fall?: number;
    /** メッシュの 色が 入る 束・インナーカラーの 色が 入る 束。 */
    mesh?: boolean;
    under?: boolean;
    rows?: number;
  },
];
/** うず（大きい カール）: [角度, 高さ, 半径, 厚み, { 巻きの 数（− は 逆）・回した 角度・浮き }]。 */
export type Curl = [
  a: number,
  y: number,
  r: number,
  t: number,
  o?: { turns?: number; at?: number; lift?: number },
];
export interface HairDesign {
  base?: Partial<Lump>;
  crown?: P2;
  locks: Lock[];
  clumps?: Clump[];
  curls?: Curl[];
  /** かぶせる 形の たての 分け方（束を 上に かさねる ときは 6〜7 で 足りる）。 */
  rows?: number;
  /** すその まるまり: 高さ from から to までで、外へ out（− は 内がわ）。 */
  hem?: { from: number; to: number; out: number };
  /** 毛先を 頭の 方へ すぼめる（1 = 頭に つくまで）。 */
  tuck?: number;
  /** 小さい まるい でこぼこ（アフロ）: [数, 高さ]。 */
  bumps?: [n: number, h: number];
  /** 横と えりあしを かり上げる（明るさの 倍率。つやを 消す）。 */
  fade?: number;
  /** ぜんぶ みじかく かった 髪（つや なし・はえぎわへ 行くほど うすい 色）。 */
  shaved?: boolean;
  /** 下に もう 1まい かぶせる 形（かり上げ・えりあし）。 */
  under?: Omit<HairDesign, "under">;
  /** そのほかの 髪の 形（色は hairPaint で ぬる）。 */
  extra?: (tip: HairTip) => BufferGeometry[];
  /** 厚み: つむじ・毛先。 */
  top?: number;
  edge?: number;
  /** 束の 丸み。 */
  relief?: number;
  /** 頭から はなれて たれる 髪（内がわの 面も 作る）。 */
  hang?: number;
  wave?: number;
  /** 髪では ない 物（ゴム・リボン・カチューシャ）。色は 頂点に ぬる。 */
  more?: () => BufferGeometry[];
  /** ぼうしを かぶると、この 髪型に なる（頭の 上に 高い 物が ある 髪型だけ）。 */
  hat?: HairStyle;
}
/** 同じ 設定の 束を ならべる。 */
export const lay = (o: NonNullable<Clump[3]>, ...list: Clump[]): Clump[] =>
  list.map(([a, y, w, p]) => [a, y, w, { ...o, ...p }]);
/** 自分の 左がわの 束を、右がわにも うつす。 */
export const both = (list: Clump[]): Clump[] => [
  ...list,
  ...list.map(([a, y, w, o = {}]): Clump => [
    -a,
    y,
    w,
    {
      ...o,
      from: o.from && [-o.from[0], o.from[1]],
      bend: -(o.bend ?? 0),
      curl: -(o.curl ?? 0),
    },
  ]),
];
/** 髪型 1つ。hair = 髪の 材質で 描く 形、more = 布の 材質で 描く 形。 */
export interface HairDef {
  make: (tip: HairTip) => { hair: BufferGeometry; more: BufferGeometry[] };
  hat?: HairStyle;
}
/** 表 → 髪型。 */
/** 見本: ほかの 髪も ひとまわり ふくらませる（顔の 前は 少しだけ）。 */
const fluff = (g: BufferGeometry, on: boolean): BufferGeometry => {
  if (!on) return g;
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    pos.setXYZ(i, x * 1.025, y * 1.01, z * 1.01);
  }
  return g;
};
export const hair = (d: HairDesign & { own?: boolean }): HairDef => ({
  hat: d.hat,
  make: (tip) => ({
    hair: fluff(
      sheen(
        join([
          ...(d.locks.length ? [cap(d, tip)] : []),
          ...(d.under ? [cap(d.under, tip, true)] : []),
          ...(d.extra?.(tip) ?? []),
          ...(d.clumps ?? []).map((c, i) => clump(c, d, tip, 3 * i + 1)),
          ...(d.curls ?? []).map((c, i, all) =>
            curl(
              c,
              d,
              tip,
              tip === "mesh" && i === all.findIndex(([a, y]) => a > 8 && a < 62 && y < 0.14),
            ),
          ),
        ]),
      ),
      FUWA && !d.own,
    ),
    more: d.more?.() ?? [],
  }),
});

/** 左右 同じ 髪型: 右半分（0〜180）だけ 書く。 */
export function twin(half: Lock[]): Lock[] {
  const out: Lock[] = [...half];
  // 束 i は half[i] から half[i+1] まで。うつすと はじまりが 入れかわる
  for (let i = half.length - 1; i >= 0; i -= 1) {
    const [a, , tip, o] = half[i]!;
    const end = half[i + 1] ?? [180, half[i]![1], 0];
    out.push([
      360 - end[0]!,
      end[1]!,
      tip,
      { ...o, lean: -(o?.lean ?? 0), bend: -(o?.bend ?? 0), gap: half[i + 1]?.[3]?.gap },
    ]);
    if (a === 0) break;
  }
  return out;
}
/** 束の 下に かくれる おでこの はえぎわ（-60〜60度）。 */
export const HAIRLINE: Lock[] = [
  [-60, 0.054, 0, { n: 3 }],
  [-36, 0.112, 0, { n: 4 }],
  [0, 0.122, 0, { n: 4 }],
  [36, 0.112, 0, { n: 3 }],
];
/** 耳を 出す 髪の 横（もみあげ・耳の 上・耳の 後ろ）。 */
export const EAR_L: Lock[] = [
  [60, 0.054, 0.05, { lean: 0.1, n: 5, sq: 1 }],
  [84, 0.02, 0.008, { th: 0.016, n: 4 }],
  [106, -0.006, 0.026, { th: 0.014, n: 4, lean: 0.4 }],
];
export const EAR_R: Lock[] = [
  [254, -0.006, 0.008, { th: 0.014, n: 4 }],
  [276, 0.02, 0.05, { lean: -0.1, n: 5, sq: 1 }],
];
const napeOf = (o: NonNullable<Lock[3]>, list: P2[], tips: number[]): Lock[] =>
  list.map(([a, y], i) => [a, y, tips[i % tips.length]!, { th: 0.014, n: 4, gap: 0.5, ...o }]);
/** 後ろすがた（えりあし）の 4つの 形。みぞは 浅く、毛先は 小さく 丸く、大きさは ふぞろい。 */
export const BACK = {
  /** つむじから ぐるりと 回る 流れ。 */
  whorl: napeOf(
    { bend: 34, n: 3 },
    [
      [127, -0.058],
      [143, -0.08],
      [161, -0.095],
      [176, -0.1],
      [196, -0.098],
      [211, -0.086],
      [230, -0.06],
    ],
    [0.026, 0.016, 0.03, 0.02],
  ),
  /** 丸く 切りそろえた えりあし。 */
  round: napeOf(
    { gap: 0.34, th: 0.021, n: 5 },
    [
      [127, -0.07],
      [153, -0.104],
      [180, -0.112],
      [207, -0.104],
      [233, -0.07],
    ],
    [0.003],
  ),
  /** 後ろへ なでつけて、首の まん中へ 集まる 流れ。 */
  slick: napeOf(
    { gap: 0.4 },
    [
      [127, -0.056],
      [146, -0.086],
      [164, -0.112],
      [196, -0.112],
      [214, -0.086],
      [233, -0.056],
    ],
    [0.008, 0.01, 0.018, 0.01],
  ),
  /** 毛先が ばらばらに はねる（とがった 小さい 毛先）。 */
  flick: napeOf(
    { gap: 0.6, bend: -10, n: 3 },
    [
      [127, -0.05],
      [139, -0.074],
      [156, -0.086],
      [168, -0.098],
      [186, -0.09],
      [200, -0.1],
      [217, -0.076],
      [231, -0.054],
    ],
    [0.034, 0.02, 0.038, 0.026],
  ),
};
/** 頭 1周の 土台: おでこ・横・えりあし（上に 束を かさねる）。 */
export const around = (back: keyof typeof BACK): Lock[] => [
  ...HAIRLINE,
  ...EAR_L,
  ...BACK[back],
  ...EAR_R,
];
/** みじかく かった 頭の はえぎわ。ひたい → もみあげ → 耳の 上 → えりあしが 1本の なめらかな 線（束は 作らない）。 */
const EDGE_LINE = curve([
  [0, 0.12],
  [28, 0.116],
  [44, 0.098],
  [56, 0.054],
  [66, 0.004],
  [74, -0.018],
  [81, -0.008],
  [89, 0.012],
  [100, 0.012],
  [112, -0.022],
  [127, -0.064],
  [150, -0.096],
  [180, -0.106],
]);
const TURNS = [
  0, 14, 27, 36, 43, 50, 56, 62, 68, 74, 80, 86, 93, 100, 107, 115, 124, 134, 145, 157, 169,
];
export const SHORN: Lock[] = [
  ...TURNS,
  180,
  ...TURNS.slice(1)
    .reverse()
    .map((a) => 360 - a),
].map((a) => [a, EDGE_LINE(Math.min(a, 360 - a)), 0, { n: 1, gap: 0 }]);
/** かり上げ（上の 髪の 下から 見える 所）。 */
export const FADE: Omit<HairDesign, "under"> = {
  locks: SHORN,
  rows: 5,
  relief: 0,
  top: 0.003,
  edge: 0.006,
  fade: 1.42,
  shaved: true,
};
/**
 * 顔の 横の 髪: 太・中・細の 3本（1まいの 板に しない）。ほおに そって 内へ 丸まり、毛先は ずれる。
 * a = 太い 束の 角度・y = いちばん 下の 毛先・from = 根もとの 角度。細い 束ほど 前で 短い。
 */
export const cheek = (
  a: number,
  y: number,
  from: number,
  o: NonNullable<Clump[3]> = {},
): Clump[] => {
  const s = Math.sign(a);
  return lay(
    { rows: 7, sharp: 0.95, ...o },
    [a, y, 0.038, { from: [from, 0.2], t: 0.04, curl: -5 * s }],
    [
      a - 13 * s,
      y * 0.72 + 0.006,
      0.027,
      { from: [from - 5 * s, 0.186], curl: -7 * s, bend: 5 * s },
    ],
    [a - 23 * s, y * 0.32 + 0.01, 0.017, { from: [from - 9 * s, 0.17], curl: 7 * s, t: 0.03 }],
  );
};

/** 髪の 明るさの もと（黒い 髪が 灰色に うかない ように、少し 下げて ある）。 */
export const BASE_SHADE = 0.9;
/** 頂点の 色（materials.ts の hairPaint）: みぞと 下の 方を 暗く、つやは 束の 上だけ。 */
const coat = (p: Vector3, groove: number, tip = 0, id = 0) =>
  inLock(
    hairPaint(
      BASE_SHADE * (1 - 0.3 * SMOOTH * groove - 0.14 * smoothstep(-p.y, 0.02, 0.3)),
      Math.max(0, 1 - groove),
      tip,
    ),
    id,
  );
/**
 * 毛先の 2つ目の 色。みじかい 髪は 束の 先だけ、たれる 髪は どの 束も 同じ 高さから
 * （ほほより 下。前髪は そめない）。t = 根もと 0 → 毛先 1。
 */
function dip(tip: HairTip, t: number, p: Vector3, d: HairDesign): number {
  const { hang, locks } = d;
  // 上に 長い 髪が ある かり上げには、毛先の 色を つけない
  if (tip !== "tips" || (d.shaved && (d.extra || d === FADE))) return 0;
  if (!hang) return 0.9 * smoothstep(t, 0.66, 0.96);
  const low = Math.min(...locks.map(([, y, end]) => y - end));
  if (low > -0.06) return 0.9 * smoothstep(t, 0.66, 0.96);
  const from = Math.max(0.03, -0.42 * low);
  return smoothstep(-p.y, from, from + 0.07);
}

function cap(d: HairDesign, tip: HairTip, lower = false): BufferGeometry {
  const base: Lump = { ...SKULL, ...d.base };
  const [ca, cy] = d.crown ?? [0, 0.19];
  const C = atHeight(base, (ca + 180) * RAD, cy).normalize();
  const relief = (d.relief ?? 0.0085) * SMOOTH;
  // かり上げは、遠くでは 分け方を 半分に する
  const L = d.shaved && detailNow() === "far" ? d.locks.filter((_, i) => i % 2 === 0) : d.locks;
  const n = L.length;
  interface Column {
    path: Vector3[];
    len: number;
    th: number;
    u: number;
    groove: number;
    /** 束の 番号。 */
    id: number;
    /** 2つ目の 色（毛先・内がわ・メッシュ）の 入り方（0〜1）。 */
    two: (t: number, p: Vector3) => number;
  }
  const cols: Column[] = [];
  const over = !!(d.clumps || d.curls);
  for (let j = 0; j < n; j += 1) {
    const [a0, y0, end, o = {}] = L[j]!;
    const [a1r, y1, , o1 = {}] = L[(j + 1) % n]!;
    const a1 = a1r <= a0 ? a1r + 360 : a1r;
    // 大きい 束は 細かく、小さい 束は 少ない 面で
    const per = across(o.n ?? (end > 0.02 ? 8 : 5));
    for (let i = 0; i < per; i += 1) {
      const u = lerp(i / per, 0.5 - 0.5 * Math.cos((Math.PI * i) / per), 0.6);
      const lean = o.lean ?? 0;
      const q = lean >= 0 ? u ** (1 + lean) : 1 - (1 - u) ** (1 - lean);
      // 長い 毛先ほど はばを 広く 残す（先が とがらない）
      const wide = Math.max(o.sq ?? 0, smoothstep(end, 0.045, 0.12));
      const lobe =
        Math.max(0, 1 - Math.abs(2 * q - 1) ** lerp(2.1, 3.6, wide)) ** lerp(0.72, 0.56, wide);
      const phi = lerp(a0, a1, u);
      const y = lerp(y0, y1, smoothstep(u, 0, 1)) - end * lobe;
      const E = atHeight(base, phi * RAD, y).normalize();
      const bend = lerp(o.bend ?? 0, o1.bend ?? 0, u) * RAD;
      const ang = Math.acos(MathUtils.clamp(C.dot(E), -1, 1));
      const path: Vector3[] = [];
      let len = 0;
      const M = { far: 12, normal: 20, close: 30 }[detailNow()];
      for (let k = 0; k <= M; k += 1) {
        const t = k / M;
        const dir = C.clone()
          .multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang))
          .addScaledVector(E, Math.sin(t * ang) / Math.sin(ang))
          .applyAxisAngle(UP, bend * Math.sin(Math.PI * t) * smoothstep(t, 0, 0.4));
        const p = onLump(base, dir);
        if (k) len += p.distanceTo(path[k - 1]!);
        path.push(p);
      }
      const g0 = o.gap ?? 1;
      const g1 = o1.gap ?? 1;
      cols.push({
        path,
        len,
        th: lerp(o.th ?? d.edge ?? 0.02, o1.th ?? d.edge ?? 0.02, u),
        id: j,
        u,
        groove: Math.abs(2 * u - 1) ** 2.6 * (u < 0.5 ? g0 : g1),
        two: (t, p) => {
          // 正面からの 角度
          const side = Math.abs(((((phi + 180) % 360) + 360) % 360) - 180);
          // 束の 下に かくれる はえぎわは 1色（束の すき間に 色が 出ない）
          if (tip === "tips") return over && end === 0 && side < 60 ? 0 : dip(tip, t, p, d);
          if (tip === "mesh")
            return over
              ? 0
              : smoothstep(t, 0.12, 0.3) * (1 - smoothstep(Math.abs(phi - 30), 8, 12));
          if (tip !== "inner") return 0;
          // 内がわ: えりあしと 耳の まわりだけ のぞく（t > 1 = 裏の 面）
          return smoothstep(side, 56, 70) * (t > 1 ? 1 : d.hang ? 0 : smoothstep(t, 0.7, 0.86));
        },
      });
    }
  }
  // 長さが ひとしく なる ように、path を 引きなおす
  const along = (c: Column, t: number): Vector3 => {
    const want = Math.min(1, t) * c.len;
    let s = 0;
    for (let k = 1; k < c.path.length; k += 1) {
      const a = c.path[k - 1]!;
      const b = c.path[k]!;
      const l = a.distanceTo(b);
      if (s + l >= want || k === c.path.length - 1) {
        const p = a.clone().lerp(b, l ? Math.min(1, (want - s) / l) : 0);
        if (t > 1) p.addScaledVector(b.clone().sub(a).normalize(), (t - 1) * c.len);
        return p;
      }
      s += l;
    }
    return c.path.at(-1)!.clone();
  };
  const ts = tall(
    d.rows
      ? [
          ...cuts(d.rows)
            .slice(0, -1)
            .map((v) => v ** 0.9),
          0.94,
          1,
        ]
      : d.wave
        ? [0, 0.15, 0.31, 0.45, 0.57, 0.68, 0.78, 0.87, 0.95, 1]
        : [0, 0.12, 0.23, 0.34, 0.46, 0.58, 0.7, 0.82, 0.93, 1],
    1.15,
  );
  const N = cols.length;
  const rows: { t: number; k: number; inner?: number }[] = [
    ...ts.map((t) => ({ t, k: 1 })),
    // 毛先を 丸く 折りこむ（遠くでは 見えないので はぶく）
    ...(detailNow() === "far" ? [] : [{ t: 1, k: 0.62 }]),
    { t: 1, k: 0, inner: d.hang ? 0.3 : 0.15 },
    ...(d.hang
      ? [
          { t: 0.93, k: 0, inner: 1 },
          { t: 0.62, k: 0, inner: 1.3 },
        ]
      : []),
  ];
  const R = rows.length;
  // 下の 1まいは、インナーカラーで ぜんぶ 2つ目の 色
  const below = lower && tip === "inner";
  const bump = d.bumps && bumps(...d.bumps);
  return grid(
    (uu, vv) => {
      const c = cols[Math.round(uu * N) % N]!;
      const r = rows[Math.round(vv * (R - 1))]!;
      const fade = smoothstep(r.t, 0.1, 0.55);
      const th = lerp(d.top ?? 0.02, c.th, r.t);
      const round = r.k === 0.62 ? 0.3 : 0;
      const p = along(c, r.t + (r.t === 1 ? (round * c.th) / c.len : 0));
      const out = p.clone().normalize();
      const lift =
        (th + relief * fade * (0.45 - c.groove)) * r.k - (r.inner ?? 0) * (d.hang ?? 0.03);
      p.addScaledVector(out, lift + (bump && r.k === 1 ? bump(out)[0] : 0));
      if (d.tuck) p.lerp(onLump(SKULL, out), d.tuck * smoothstep(r.t, 0.72, 1) ** 1.6);
      if (d.wave && p.y < 0.02) {
        const k = d.wave * smoothstep(-p.y, 0, 0.16);
        const w = Math.sin(p.y * 24 + 2.2);
        // 毛先は 内がわへ 丸く 巻く
        const curl = 1 - 0.16 * smoothstep(-p.y, 0.25, 0.37);
        p.x *= (1 + 0.1 * k * w) * curl;
        p.z *= (1 + 0.07 * k * w) * curl;
      }
      curlHem(p, d);
      return d.hang ? p : nape(p);
    },
    N,
    R - 1,
    {
      loop: true,
      flip: true,
      exact: true,
      color: (p, uu, vv) => {
        const c = cols[Math.round(uu * N) % N]!;
        const r = rows[Math.round(vv * (R - 1))]!;
        if (r.k < 0.5) return hairPaint(0.62, 0, below ? 1 : c.two(tip === "inner" ? 2 : r.t, p));
        const two = below ? 1 : c.two(tip === "inner" && d.hang && r.k < 1 ? 2 : r.t, p);
        const col = coat(
          p,
          bump ? bump(p.clone().normalize())[1] : c.groove * smoothstep(r.t, 0.12, 0.5),
          two,
          c.id,
        );
        if (d.fade) {
          // かり上げ: 毛先（はえぎわ）へ 行くほど うすい
          const k = d.shaved ? smoothstep(r.t, 0.25, 1) : 1 - smoothstep(p.y, 0.03, 0.12);
          // みじかい 毛の 手ざわり（小さい むら）
          const grain = d.shaved
            ? 0.1 *
              smoothstep(r.t, 0.15, 0.5) *
              ((Math.sin(p.x * 911 + p.y * 677 + p.z * 389) * 4375) % 1)
            : 0;
          col.r *= lerp(1, d.fade, k) + grain;
          col.g = d.shaved ? 0 : c.id * 2 + (col.g % 2) * (1 - k);
        }
        return col;
      },
    },
  );
}
const UP = new Vector3(0, 1, 0);

/** 頭 いっぱいの 小さい 山: 向き → [高さ, みぞの 深さ]。 */
function bumps(n: number, h: number) {
  const at = Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  const R = Math.sqrt(4 / n) * 1.05;
  return (d: Vector3): [number, number] => {
    let near = 9;
    for (const p of at) near = Math.min(near, p.distanceToSquared(d));
    const k = Math.min(1, near / (R * R));
    return [h * Math.sqrt(1 - k * 0.98), k ** 1.6];
  };
}
/** すそを 外・内へ 丸める。 */
function curlHem(p: Vector3, { hem }: HairDesign): Vector3 {
  if (!hem || p.y > hem.from) return p;
  const k = hem.out * ((hem.from - p.y) / (hem.from - hem.to)) ** 2;
  const r = Math.hypot(p.x, p.z) || 1;
  p.x *= 1 + k / r;
  p.z *= 1 + k / r;
  return p;
}
/** 表の 点 → 根もとの 向き。 */
const toward = (base: Lump, a: number, y: number) =>
  atHeight(base, a * RAD, Math.min(y, base.top - 0.004)).normalize();

function clump([a, y, w, o = {}]: Clump, d: HairDesign, tip: HairTip, id: number): BufferGeometry {
  const base: Lump = { ...SKULL, ...d.base };
  const [ca, cy] = d.crown ?? [0, 0.19];
  const C = o.from ? toward(base, ...o.from) : toward(base, ca + 180, cy);
  const E = toward(base, a, y);
  const ang = Math.acos(MathUtils.clamp(C.dot(E), -1, 1));
  const dirAt = (t: number) =>
    C.clone()
      .multiplyScalar(Math.sin((1 - t) * ang))
      .addScaledVector(E, Math.sin(t * ang))
      .normalize()
      .addScaledVector(UP, -(o.sag ?? 0) * 4 * t * (1 - t))
      .normalize()
      .applyAxisAngle(
        UP,
        ((o.bend ?? 0) * Math.sin(Math.PI * t) +
          (o.curl ?? 0) * t ** 4 +
          (o.wig ? o.wig[0] * Math.sin(2 * Math.PI * o.wig[1] * t) * smoothstep(t, 0.1, 0.5) : 0)) *
          RAD,
      );
  const [H, edge, out, pow] = [
    (o.t ?? 0.034) * (FUWA ? 0.86 : 1),
    o.edge ?? 0.004,
    o.out ?? 0,
    o.pow ?? 3,
  ];
  const mid = (t: number) => curlHem(onLump(base, dirAt(t), out * t ** pow), d);
  const fat = o.fat ?? 0.55;
  const stout = (o.root ?? 0) >= 0.7;
  // 根もとの 太い 束の はじまりの 丸み（四角い 切り口に しない）
  const start = (t: number, by: number) => Math.sqrt(1 - (1 - Math.min(1, t / by)) ** 2);
  const width = (t: number) =>
    (stout ? lerp(0.45, 1, start(t, 0.16)) : 1) *
    lerp(o.root ?? 0.35, 1, smoothstep(t, 0, fat)) *
    Math.max(0, 1 - Math.max(0, (t - fat) / (1 - fat)) ** 2.2) ** (0.56 * (o.sharp ?? 1));
  // 根もとが 太い 束は、根もとも 丸く もり上がる
  const rise = (t: number) => (stout ? start(t, 0.2) : lerp(0.55, 1, smoothstep(t, 0, 0.3)));
  const thin = (t: number) => 1 - (o.fall ?? 0) * smoothstep(t, 0.3, 1);
  const closed = out > 0.012 && detailNow() !== "far";
  // よこの 分け方: 上は ふっくら、下（毛先が はなれる 束だけ）は 平ら
  const us =
    detailNow() === "far"
      ? [-1, -0.7, 0, 0.7, 1]
      : w < 0.036
        ? [-1, -0.72, 0, 0.72, 1]
        : [-1, -0.84, -0.42, 0, 0.42, 0.84, 1];
  const all: [u: number, under: boolean][] = us.map((u) => [u, false]);
  if (closed) all.push([0.6, true], [-0.6, true]);
  const body = o.rows
    ? [...cuts(o.rows).slice(0, -1), 0.97, 1]
    : [0, 0.2, 0.4, 0.58, 0.75, 0.88, 0.97, 1];
  // 根もとから 太い 束は、立ち上がりを 細かく（切り口が 四角く 見えない）
  const head = !stout || detailNow() === "far" ? [] : o.rows ? [0] : [0, 0.02, 0.07];
  const vs = [...head, ...tall(head.length ? body.map((v) => 0.13 + 0.87 * v) : body)];
  const frames = vs.map((t) => {
    const p = mid(t);
    const T = mid(Math.min(1, t + 0.02))
      .sub(mid(Math.max(0, t - 0.02)))
      .normalize();
    const D = p.clone().normalize();
    const S = T.clone().cross(D).normalize();
    return { p, D, S, N: S.clone().cross(T).normalize(), w: Math.max(0.004, width(t)) };
  });
  const n = all.length;
  const dye = (t: number, p: Vector3) => {
    if (tip === "mesh") return o.mesh ? smoothstep(t, 0.05, 0.2) : 0;
    if (tip === "inner") return o.under ? 1 : 0;
    return dip(tip, t, p, d);
  };
  return grid(
    (uu, vv) => {
      const [u, under] = all[Math.round(uu * (closed ? n : n - 1)) % n]!;
      const j = Math.round(vv * (vs.length - 1));
      const t = vs[j]!;
      const { p, D, S, N, w: k } = frames[j]!;
      // 頭の 丸みに そって よこへ ずらす
      const at = p.clone().addScaledVector(S, u * w * k);
      const Q = at.clone().normalize();
      const q = curlHem(onLump(base, Q, out * t ** pow), d);
      const arch = Math.max(0, 1 - Math.abs(u) ** 2.4) ** 0.58;
      const h = under
        ? edge - 0.004
        : lerp(edge, Math.max(edge, H * Math.sqrt(k) * rise(t) * thin(t)), arch);
      return q.addScaledVector(N.clone().add(Q).sub(D).normalize(), h);
    },
    closed ? n : n - 1,
    vs.length - 1,
    {
      loop: closed,
      exact: true,
      color: (p, uu, vv) => {
        const [u, under] = all[Math.round(uu * (closed ? n : n - 1)) % n]!;
        const t = vs[Math.round(vv * (vs.length - 1))]!;
        if (under) return hairPaint(0.62, 0, tip === "inner" ? 1 : dye(t, p));
        return coat(p, 0.95 * Math.abs(u) ** 3 * smoothstep(t, 0, 0.25), dye(t, p), id);
      },
    },
  );
}

/** うず 1つ: 丸い もり上がりに、まん中へ 巻く みぞ。 */
function curl(
  [a, y, r, t, o = {}]: Curl,
  d: HairDesign,
  tip: HairTip,
  mesh: boolean,
): BufferGeometry {
  // 毛先 = 下の 方の うず、インナー = えりあしの うず
  const dye = (p: Vector3) => {
    if (tip === "tips") return 1 - smoothstep(p.y, -0.06, 0.13);
    if (tip === "inner") return y < -0.03 && Math.abs(a) > 60 ? 1 : 0;
    return mesh ? 1 : 0;
  };
  const base: Lump = { ...SKULL, ...d.base };
  const c = atHeight(base, a * RAD, Math.min(y, base.top - 0.002));
  const D = c.clone().normalize();
  const S = (Math.abs(D.y) > 0.96 ? new Vector3(1, 0, 0) : UP.clone().cross(D)).normalize();
  const U = D.clone().cross(S);
  const turns = o.turns ?? 1.35;
  const at0 = (o.at ?? 0) * RAD;
  // みぞの 深さ（0〜1）
  const cut = (v: number, k: number) => {
    const x = ((((v / (2 * Math.PI) - turns * k) % 1) + 1) % 1) * 2 - 1;
    if (!turns) return 0;
    return Math.abs(x) ** 3 * smoothstep(k, 0.06, 0.32) * (1 - 0.6 * smoothstep(k, 0.7, 1));
  };
  return grid(
    (u, v) => {
      const g = u * Math.PI * 2;
      const k = 1 - v;
      const q = c
        .clone()
        .addScaledVector(S, Math.sin(g + at0) * r * k)
        .addScaledVector(U, Math.cos(g + at0) * r * k);
      const dome = turns ? (1 - k ** 2.6) ** 0.6 : 1 - k ** 2.2;
      const h = (o.lift ?? 0.004) + t * dome * (1 - 0.34 * cut(g, k));
      return onLump(base, q, h);
    },
    { far: 7, normal: 10, close: 12 }[detailNow()],
    5,
    {
      loop: true,
      flip: true,
      exact: true,
      vs: {
        far: [0, 0.22, 0.6, 1],
        normal: [0, 0.14, 0.42, 0.74, 1],
        close: [0, 0.1, 0.3, 0.55, 0.8, 1],
      }[detailNow()],
      color: (p, u, v) => {
        const k = 1 - v;
        return coat(
          p,
          Math.max(cut(u * Math.PI * 2, k), (turns ? 0.9 : 0.6) * k ** 5),
          dye(p),
          Math.round(a + 40 * y),
        );
      },
    },
  );
}
