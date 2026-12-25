import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { BottomStyle } from "@/lib/store";
import { HIP } from "@/three/avatar/body";
import {
  TORSO,
  curve,
  cuts,
  detailNow,
  fine,
  fineCuts,
  grid,
  join,
  onBody,
  tone,
  tube,
  type P2,
  type Paint,
  type Torso,
} from "@/three/avatar/form";
import { legMaterial, woven, type LegFabric } from "@/three/avatar/leg-fabric";
import { lapDown, path2 } from "@/three/avatar/sew";
import { on, sides, type PartArgs, type PartTable, type Piece } from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;
const TAU = Math.PI * 2;

/** こし: 足の つけ根の あいだを うめる（ズボンには いつも 入れる）。下は 丸く、足より 前には 出さない。 */
export const hips = (t: Torso, color: string) => {
  const rows = [
    [0, 0, 0.236],
    [0.5, 0.3, 0.243],
    [0.78, 0.52, 0.268],
    [1, 0.96, 0.36],
  ] as const;
  return grid(
    (u, v) => {
      const [x, z, y] = rows[Math.round(v * 3)]!;
      const p = onBody(t, u * TAU, Math.max(0.27, y), -0.02);
      return new Vector3(p.x * x, y, p.z * z);
    },
    12,
    3,
    { loop: true, color, exact: true },
  );
};

// ── ズボン ──────────────────────────────────────────
// 足 1本も 胴と 同じ 式（Torso）で 書くので、onBody で ポケットや 線を 乗せられる。高さは ゆかから m。
// すその 太さは くつと 合わせる: ブーツ（横 .0615〜.065）より 細い 物は 中に 入り、太い 物は 上に かぶさる。

/** 足の 形: [ゆかからの 高さ, 横, 前, 後ろ] を、すそから 上へ。 */
const legForm = (rows: [number, number, number, number][]): Torso => {
  const at = (k: 1 | 2 | 3) => curve(rows.map((r) => [r[0] - HIP, r[k]] as P2));
  return { w: at(1), f: at(2), b: at(3) };
};
/** 足の つけ根の 太さ（上着の 中に かくれる）。 */
const TOP: [number, number, number, number] = [0.345, 0.064, 0.088, 0.092];
/** 足の 表の 点（a = 正面から 外がわへ 回る 角度・h = ゆかからの 高さ）。 */
const onLeg = (t: Torso, a: number, h: number, lift = 0) => onBody(t, a, h - HIP, lift);
/** 後ろの まん中・外の 横。 */
const [REAR, SIDE] = [Math.PI, Math.PI / 2];

/** 足を つつむ 布。hem = すその 高さ・lift = ひだや しわの ふくらみ。上の はしは 丸く とじる（正座で ひざに なる）。 */
function legCloth(
  t: Torso,
  hem: (a: number) => number,
  color: Paint,
  o: { lift?: (a: number, h: number) => number; cols?: number; vs?: number[] } = {},
): BufferGeometry {
  return grid(
    (u, v) => {
      const a = u * TAU;
      const h = lerp(hem(a), TOP[0], Math.min(1, v));
      const p = onLeg(t, a, h, o.lift?.(a, h));
      return v > 1 ? new Vector3(0, p.y + 0.026, 0) : p;
    },
    o.cols ?? 12,
    0,
    {
      loop: true,
      color,
      rim: 0.012,
      rims: "v0",
      exact: true,
      us: cuts(fine(o.cols ?? 12)),
      vs: [...fineCuts(o.vs ?? [0, 0.05, 0.3, 0.6, 1]), 2],
    },
  );
}
/** 足を 1周する 太い 帯（折り返し・ゴム）。 */
const legBand = (
  t: Torso,
  [h0, h1]: P2,
  lift: number,
  fat: number,
  color: Paint,
  vs = [0, 0.18, 0.82, 1],
) =>
  grid((u, v) => onLeg(t, u * TAU, lerp(h0, h1, v), lift + fat * Math.sin(v * Math.PI)), 12, 0, {
    loop: true,
    color,
    vs,
    rim: 0.012,
  });
/** ぬい目・線: 足の 表の 点 [角度, 高さ] を なぞる 細い 布。 */
function seam(t: Torso, points: P2[], width: number, color: Paint, n = 5, lift = 0.0016) {
  const at = path2(points);
  return tube(
    (v) => onLeg(t, ...at(v), lift),
    () => [width / 2, 0.0014],
    n,
    3,
    (p) => new Vector3(p.x, 0, p.z),
    { color },
  );
}
/** 足に ぬいつけた ポケット（a = まん中の 角度・h = 上の 高さ）。w・tall = 半分の はばと 高さ・fat = ふくらみ。 */
function pocket(
  t: Torso,
  [a, h]: P2,
  [w, tall]: P2,
  fat: number,
  color: Paint,
  sag = 0,
): BufferGeometry {
  const soft = (k: number) => 1 - Math.abs(2 * k - 1) ** 5;
  return grid(
    (u, v) => {
      // 下の 角は 丸く
      const x = (2 * u - 1) * w * (1 - 0.16 * smoothstep(v, 0.7, 1));
      const y = -tall * v - sag * (1 - (2 * u - 1) ** 2) * v;
      return onLeg(t, a + x / 0.066, h + y, -0.003 + (fat + 0.003) * Math.sqrt(soft(u) * soft(v)));
    },
    0,
    0,
    { color, flip: true, us: [0, 0.08, 0.5, 0.92, 1], vs: [0, 0.07, 0.5, 0.9, 1] },
  );
}
/** すその 口を ふさぐ 布（下へ 少し 丸い。くつを ぬいで 座っても、中が 見えない）。 */
const hole = (t: Torso, h: number | ((a: number) => number), color: string) =>
  grid(
    (u, v) => {
      const a = u * TAU;
      const p = onLeg(t, a, typeof h === "number" ? h : h(a), -0.004);
      return new Vector3(p.x * v, p.y - 0.012 * (1 - v * v), p.z * v);
    },
    9,
    1,
    { loop: true, color: tone(color, 0.74) },
  );
/** すそから 見える 足首（くつしたか はだ）。 */
const ankle = (a: PartArgs) =>
  tube(
    (v) => new Vector3(0, lerp(0.12, 0.04, v) - HIP, 0.001),
    () => [0.0375, 0.0395],
    1,
    12,
    () => new Vector3(0, 0, 1),
    { color: a.socks === "none" ? a.skin : a.socksColor },
  );
/** ズボン 1本分: こしと、左右の 足（cloth = 布の 所・plain = 糸や 金具）。 */
const trousers = (
  a: PartArgs,
  kind: LegFabric,
  cloth: () => BufferGeometry[],
  plain: () => BufferGeometry[] = () => [],
): Piece[] => [
  on("body", [hips(a.t, a.color)]),
  ...sides("leg", () => [...woven(kind, cloth()), ...plain()], { mat: legMaterial() }),
];
/** くつの 甲に のる すそ: 前が 少し 高い。 */
const drape = (back: number, front: number) => (a: number) =>
  lerp(back, front, smoothstep(Math.cos(a), -0.2, 0.9));

/** スラックス: まん中の 折り目・細く なる すそ。スーツも これ。 */
function slim(a: PartArgs): Piece[] {
  const t = legForm([
    [0.03, 0.048, 0.051, 0.0535],
    [0.1, 0.051, 0.0555, 0.0585],
    [0.15, 0.0545, 0.0625, 0.0635],
    [0.25, 0.063, 0.082, 0.088],
    TOP,
  ]);
  const hem = drape(0.046, 0.066);
  const press = (b: number) => 0.0035 * Math.exp(-((Math.sin(b / 2) / 0.09) ** 2));
  return trousers(
    a,
    "plain",
    () => [legCloth(t, hem, a.color, { lift: press, cols: 14 })],
    () => [
      hole(t, (b) => hem(b) + 0.004, a.color),
      seam(
        t,
        [
          [0, 0.076],
          [0, 0.18],
          [0, 0.29],
        ],
        0.0034,
        tone(a.color, 1.28),
        3,
        0.0042,
      ),
      // ななめの ポケットの 口（遠くの 人では 見えない ので はぶく）
      ...(detailNow() === "far"
        ? []
        : [
            seam(
              t,
              [
                [0.92, 0.285],
                [1.08, 0.24],
                [1.16, 0.216],
              ],
              0.0034,
              tone(a.color, 0.62),
              3,
            ),
          ]),
    ],
  );
}

/** ジーンズ: オレンジの ぬい目・うすい 色の 折り返し・後ろの ポケット。くるぶしが 見える 長さ。 */
function jeans(a: PartArgs): Piece[] {
  const t = legForm([
    [0.07, 0.052, 0.0565, 0.056],
    [0.15, 0.0565, 0.065, 0.066],
    [0.25, 0.064, 0.084, 0.089],
    TOP,
  ]);
  const thread = "#f2b562";
  const base = new Color(a.color);
  const worn = new Color(tone(a.color, 1.4));
  /** ひざの 色おち。 */
  const fade = (p: Vector3) => {
    const d = Math.hypot(p.x / 0.045, (p.y + HIP - 0.16) / 0.066);
    return base.clone().lerp(worn, p.z > 0 ? 0.5 * (1 - smoothstep(d, 0.1, 1)) : 0);
  };
  return trousers(
    a,
    "denim",
    () => [
      legCloth(t, () => 0.082, fade, { vs: [0, 0.22, 0.42, 0.66, 1] }),
      legBand(t, [0.068, 0.103], 0.0045, 0.003, tone(a.color, 1.75)),
      pocket(t, [REAR - 0.1, 0.262], [0.031, 0.052], 0.0055, tone(a.color, 1.14), 0.01),
    ],
    () => [
      hole(t, 0.076, a.color),
      ankle(a),
      seam(
        t,
        [
          [1.62, 0.1],
          [1.6, 0.18],
          [1.58, 0.3],
        ],
        0.0042,
        thread,
      ),
      // 前の ポケットの 口
      seam(
        t,
        [
          [0.12, 0.275],
          [0.36, 0.243],
          [0.86, 0.226],
          [1.5, 0.222],
        ],
        0.0042,
        thread,
        6,
      ),
      // 後ろの ポケットの 山形
      seam(
        t,
        [
          [2.7, 0.25],
          [REAR - 0.1, 0.236],
          [3.38, 0.25],
        ],
        0.0042,
        thread,
        4,
        0.0062,
      ),
    ],
  );
}

/** ふとい ズボン: 深い タック 2本・すとんと 落ちる 広い すそ。 */
function wide(a: PartArgs): Piece[] {
  const t = legForm([
    [0.012, 0.0805, 0.0905, 0.0885],
    [0.15, 0.0775, 0.0885, 0.0885],
    [0.25, 0.066, 0.086, 0.092],
    TOP,
  ]);
  const dark = tone(a.color, 0.72);
  /** たての ひだ: 下へ 行くほど 深い。 */
  const lift = (b: number, h: number) => 0.0052 * Math.cos(4 * b) * (1 - smoothstep(h, 0.03, 0.27));
  const [lit, low, seamed] = [1.05, 0.82, 0.68].map((k) => new Color(tone(a.color, k))) as [
    Color,
    Color,
    Color,
  ];
  return trousers(
    a,
    "canvas",
    () => [
      legCloth(
        t,
        drape(0.016, 0.034),
        (p, u, v) => {
          // すその ぬい目
          if (v > 0.062 && v < 0.076) return seamed.clone();
          const k = (0.5 - 0.5 * Math.cos(4 * u * TAU)) * (1 - smoothstep(p.y + HIP, 0.05, 0.27));
          return lit.clone().lerp(low, 0.75 * k);
        },
        { lift, cols: 16, vs: [0, 0.061, 0.063, 0.075, 0.077, 0.36, 0.66, 1] },
      ),
    ],
    () => [
      hole(t, 0.04, a.color),
      // タック
      ...[0.14, 0.72].map((b) =>
        seam(
          t,
          [
            [b, 0.29],
            [b, 0.24],
            [b * 0.98, 0.19],
          ],
          0.005,
          dark,
          2,
          0.0018,
        ),
      ),
    ],
  );
}

/** カーゴ: 横に ふくらんだ 大きい ポケット・ひざの 切りかえ・ひもで しぼった すそ。 */
function cargo(a: PartArgs): Piece[] {
  const t = legForm([
    [0.05, 0.05, 0.054, 0.054],
    [0.072, 0.063, 0.068, 0.07],
    [0.115, 0.0725, 0.081, 0.082],
    [0.155, 0.0755, 0.086, 0.087],
    [0.25, 0.066, 0.086, 0.092],
    TOP,
  ]);
  const [lit, dark] = [tone(a.color, 1.18), tone(a.color, 0.66)];
  return trousers(
    a,
    "canvas",
    () => [
      legCloth(t, () => 0.052, a.color, {
        vs: [0, 0.06, 0.2, 0.42, 0.68, 1],
        lift: (b, h) => 0.003 * Math.cos(6 * b) * (1 - smoothstep(h, 0.06, 0.1)),
      }),
      legBand(t, [0.043, 0.057], 0.0016, 0.002, dark, [0, 0.5, 1]),
      pocket(t, [SIDE + 0.06, 0.2], [0.036, 0.074], 0.0165, tone(a.color, 1.06)),
      pocket(t, [SIDE + 0.06, 0.207], [0.039, 0.03], 0.0215, lit, 0.004),
    ],
    () => [
      hole(t, 0.05, a.color),
      // ふたの ボタン・ひざの 線・すその ひも
      button(t, SIDE + 0.06, 0.187, 0.0062, "#e9d2a0", 0.022),
      seam(
        t,
        [
          [-1.3, 0.128],
          [-0.4, 0.119],
          [0.4, 0.119],
          [1.02, 0.128],
        ],
        0.0036,
        dark,
        6,
      ),
      seam(
        t,
        [
          [-1.2, 0.182],
          [-0.4, 0.176],
          [0.4, 0.176],
          [1.0, 0.182],
        ],
        0.0036,
        dark,
        6,
      ),
      seam(
        t,
        [
          [0.62, 0.05],
          [0.7, 0.036],
          [0.64, 0.022],
        ],
        0.0046,
        "#f3e6c8",
        3,
        0.006,
      ),
      seam(
        t,
        [
          [0.8, 0.05],
          [0.98, 0.04],
          [0.98, 0.028],
        ],
        0.0046,
        "#f3e6c8",
        3,
        0.006,
      ),
    ],
  );
}
/** 足の 上の 丸い ボタン。 */
const button = (t: Torso, a: number, h: number, r: number, color: string, lift: number) => {
  const c = onLeg(t, a, h, lift);
  const n = new Vector3(c.x, 0, c.z).normalize();
  const s = new Vector3(n.z, 0, -n.x);
  return grid(
    (u, v) => {
      const b = u * TAU;
      return c
        .clone()
        .addScaledVector(s, Math.sin(b) * r * v)
        .addScaledVector(n, r * 0.5 * Math.sqrt(1 - v * v * 0.96))
        .setY(c.y + Math.cos(b) * r * v);
    },
    7,
    0,
    { loop: true, color, vs: [0, 0.72, 1] },
  );
};

/** ジョガー: ぷっくり たまった 布と 足首の 太い ゴム・横に 2本線。 */
function jogger(a: PartArgs): Piece[] {
  const t = legForm([
    [0.045, 0.044, 0.0465, 0.0465],
    [0.08, 0.046, 0.049, 0.049],
    [0.096, 0.0602, 0.0668, 0.067],
    [0.122, 0.0606, 0.0675, 0.068],
    [0.17, 0.0598, 0.069, 0.071],
    [0.25, 0.064, 0.083, 0.089],
    TOP,
  ]);
  const line = "#fff7e6";
  return trousers(
    a,
    "sweat",
    () => [legCloth(t, () => 0.078, a.color, { vs: [0, 0.055, 0.14, 0.32, 0.62, 1] })],
    () => [
      hole(t, 0.05, a.color),
      ...woven("cord", [legBand(t, [0.048, 0.084], 0.001, 0.003, tone(a.color, 1.14))]),
      ...[-0.13, 0.13].map((d) =>
        seam(
          t,
          [
            [SIDE + d, 0.09],
            [SIDE + d, 0.12],
            [SIDE + d, 0.2],
            [SIDE + d, 0.3],
          ],
          0.0085,
          line,
          6,
        ),
      ),
    ],
  );
}

/** 短パン: 折り返した すそ・ひざ上。 */
function shorts(a: PartArgs): Piece[] {
  const t = legForm([[0.15, 0.0725, 0.0795, 0.081], [0.25, 0.067, 0.087, 0.093], TOP]);
  const dark = tone(a.color, 0.7);
  return trousers(
    a,
    "canvas",
    () => [
      legCloth(t, () => 0.158, a.color, { vs: [0, 0.4, 1] }),
      legBand(t, [0.147, 0.176], 0.0035, 0.0026, tone(a.color, 1.12)),
      pocket(t, [REAR - 0.1, 0.262], [0.031, 0.05], 0.0055, tone(a.color, 1.06)),
    ],
    () => [
      hole(t, 0.156, a.color),
      seam(
        t,
        [
          [0.98, 0.29],
          [1.22, 0.25],
          [1.42, 0.214],
        ],
        0.0042,
        dark,
        3,
      ),
      button(t, REAR - 0.1, 0.246, 0.0055, "#f6e7c6", 0.005),
    ],
  );
}

// ── スカート ────────────────────────────────────────

/** ひだ 1つの 形（0〜1 → 外へ ＋1・内へ −1）と、点を 置く 場所。 */
interface Fold {
  n: number;
  at: number[];
  shape: (k: number) => number;
}
/** ふんわり: 外へ 丸く ふくらみ、細く くぼむ。 */
const gather = (n: number): Fold => ({
  n,
  at: detailNow() === "far" ? [0, 0.5] : [0, 0.25, 0.5, 0.75],
  shape: (k) => 2 * Math.sqrt(Math.abs(Math.cos(k * Math.PI))) - 1,
});
/** プリーツ: 平らな 面が 重なる。 */
const knife = (n: number): Fold => ({
  n,
  at: detailNow() === "far" ? [0, 0.72] : [0, 0.64, 0.8],
  shape: (k) => (k < 0.8 ? 1 - 2 * (k / 0.8) ** 2.2 : lerp(-1, 1, (k - 0.8) / 0.2)),
});
/** スカートの 布 1段。out = 高さごとの 広がり・deep = ひだの 深さ・hem = すその 高さ。 */
interface Cloth {
  hem: (a: number) => number;
  top: number;
  out: (y: number) => number;
  deep: (y: number) => number;
  fold: Fold;
  vs: number[];
  color: string;
  /** すその 線 [すそからの 高さ, 太さ, 色]（vs に 境い目を 入れて おく）。 */
  line?: [number, number, string];
  /** ひだの 谷の 暗さ。 */
  shade?: number;
  /** 下へ 行くほど 横へ 流れる 角度（ゆれて 見える）。 */
  turn?: number;
}
const foldsOf = ({ fold: { n, at } }: Cloth) => [
  ...Array.from({ length: n }, (_, i) => at.map((k) => (i + k) / n)).flat(),
  1,
];
/** 布の 点（u = まわり・y = 高さ）。 */
function drop(o: Cloth, u: number, y: number, inner = 0): Vector3 {
  const a = u * TAU + (o.turn ?? 0) * (1 - (y - o.hem(0)) / (o.top - o.hem(0)));
  const s = o.fold.shape((u * o.fold.n) % 1);
  return onBody(TORSO.f, a, Math.max(0.262, y), o.out(y) + o.deep(y) * s - inner).setY(y);
}
function cloth(o: Cloth): BufferGeometry {
  const [lit, dark] = [new Color(tone(o.color, 1.06)), new Color(tone(o.color, o.shade ?? 0.72))];
  const line = o.line && new Color(o.line[2]);
  return grid((u, v) => drop(o, u, lerp(o.hem(u * TAU), o.top, v)), 0, 0, {
    loop: true,
    exact: true,
    us: foldsOf(o),
    vs: o.vs,
    color: (p, u, v) => {
      const d = v * (o.top - o.hem(0));
      if (line && d > o.line![0] && d < o.line![0] + o.line![1]) return line;
      const s = 0.5 - 0.5 * o.fold.shape((u * o.fold.n) % 1);
      return lit.clone().lerp(dark, s * smoothstep(o.deep(p.y), 0, 0.006));
    },
  });
}
/** 前の 布の うら（すそから こしまで。どの 段の 布よりも 内がわ・暗い 色）。 */
function lining(layers: Cloth[]): BufferGeometry {
  const o = layers.at(-1)!;
  return grid(
    (u, v) => {
      const a = (u + 0.5) * TAU;
      const y = lerp(o.hem(a), 0.3, v);
      if (!v) return drop(o, u + 0.5, y, 0.0025);
      const out = Math.min(...layers.map((l) => l.out(y) - l.deep(y))) - 0.004;
      return onBody(TORSO.f, a, Math.max(0.262, y), out).setY(y);
    },
    0,
    0,
    {
      exact: true,
      flip: true,
      us: foldsOf(o).filter((u) => u > 0.22 && u < 0.78),
      vs: [0, 0.45, 1],
      color: tone(o.color, 0.6),
    },
  );
}
/** 座った ときの すその 口を ふさぐ うち布（表より 少し 暗い 同じ 色）。 */
const lid = (g: BufferGeometry, n: number, color: string) => {
  const pos = g.getAttribute("position");
  // 布の 1段目の 点が すそ
  return grid(
    (u, v) => {
      const p = new Vector3().fromBufferAttribute(pos, Math.round(u * n) % n);
      return new Vector3(p.x * v, p.y + 0.006, lerp(0.02, p.z, v));
    },
    0,
    0,
    { loop: true, exact: true, us: cuts(n), vs: [0, 0.985], color: tone(color, 0.8) },
  );
};
/** 座った ときの ひざの 先の z と、横の 半分。 */
type Knee = P2;
/** 立った 形と、いすに 座った 形を いっしょに 作る。座ると、布が ももの 上に かぶさって ひざの 先で たれる。 */
function dress(
  { room, t }: PartArgs,
  cloths: Cloth[],
  [knee, side]: Knee,
  more: BufferGeometry[] = [],
): Piece[] {
  // 長い コートの 下では、広がりと ひだを コートの 内がわに おさえる
  const fit = (o: Cloth, lim: (y: number) => number): Cloth => {
    const deep = (y: number) => Math.min(o.deep(y), Math.max(0.002, lim(y) * 0.2));
    return { ...o, deep, out: (y) => Math.min(o.out(y), lim(y) - deep(y)) };
  };
  const layers = room ? cloths.map((o) => fit(o, room)) : cloths;
  // すその 下の フリルは、おさえた 表の 布の 谷より 内がわに 入れる（布の 間から 切れ切れに 出ない）
  const face = layers[0]!;
  const h0 = face.hem(0);
  if (room)
    cloths.forEach((o, i) => {
      if (i && o.out(h0) < cloths[0]!.out(h0))
        layers[i] = fit(o, (y) => {
          const h = Math.max(y, h0);
          return face.out(h) - face.deep(h) - 0.0015 + 0.35 * (h - y);
        });
    });
  const made = layers.map(cloth);
  const hem = Math.min(...layers.map((o) => o.hem(0)));
  // コートの 中では、ひざの 上も コートの 内がわに おさめる
  const [far, wide] = room ? [Math.min(knee, 0.186), Math.min(side, 0.182)] : [knee, side];
  const lap = { top: 0.36, hem, knee: far, side: wide };
  // 座っても、段と 段の 前後は 立った ときと 同じ（フリルは 内がわ・2段目は 外がわ）
  const edge = (o: Cloth) => o.out(h0 + 0.004);
  const under = room ? 0.018 : 0;
  /** tuck = 外に かさなる 段の 上の はしを、上の 段に つける（正座）。 */
  const seat = (tuck: number) => {
    const sat = made.map((g, i) => {
      const o = layers[i]!;
      const out = (y: number) => o.out(y) + (edge(o) > edge(face) && y > o.top - 0.004 ? tuck : 0);
      return lapDown(g, t, { ...lap, out, inner: under + edge(face) - edge(o) });
    });
    const low = layers.length - 1;
    return join([
      ...sat,
      ...more.map((g) => lapDown(g, t, { ...lap, out: face.out })),
      lid(sat[low]!, foldsOf(layers[low]!).length - 1, face.color),
    ]);
  };
  const sit = seat(0);
  sit.userData.seiza = () => seat(0.016);
  // おじぎを 後ろから 見ると、前の 布の うらが 見える
  const back = detailNow() === "far" ? [] : [lining(layers)];
  return [on("body", [join([...made, ...more, ...back])], { sit })];
}
const WAIST = -0.009;

/** ふんわり スカート: つりがねの 形に ふくらみ、すそから 白い フリルが のぞく。 */
function flare(a: PartArgs): Piece[] {
  const out = curve([
    [0.15, 0.052],
    [0.19, 0.047],
    [0.235, 0.03],
    [0.268, 0.008],
    [0.3, WAIST],
  ]);
  const skirt: Cloth = {
    hem: (b) => 0.176 + 0.003 * Math.cos(9 * b),
    top: 0.36,
    out,
    deep: (y) => 0.0085 * (1 - smoothstep(y, 0.17, 0.3)),
    fold: gather(9),
    vs: [0, 0.1, 0.32, 0.58, 1],
    color: a.color,
  };
  const frill: Cloth = {
    hem: () => 0.156,
    top: 0.184,
    out: () => 0.033,
    deep: (y) => 0.006 * (1 - smoothstep(y, 0.155, 0.186)),
    fold: { ...gather(18), at: [0, 0.5] },
    vs: [0, 1],
    color: "#fffaf0",
    shade: 0.86,
  };
  return dress(a, [skirt, frill], [0.182, 0.18]);
}
/** プリーツスカート: 平らな ひだが そろって 重なる。すその 近くに 1本線。 */
function pleat(a: PartArgs): Piece[] {
  const [hem, top] = [0.162, 0.36];
  const line: [number, number, string] = [0.0125, 0.0085, "#fff3dc"];
  const e = 0.0004;
  return dress(
    a,
    [
      {
        hem: () => hem,
        top,
        out: (y) => lerp(0.034, WAIST, smoothstep(y, 0.12, 0.3)),
        deep: (y) => 0.0085 * (1 - 0.7 * smoothstep(y, 0.16, 0.3)),
        fold: knife(14),
        vs: [0, line[0] - e, line[0] + e, line[0] + line[1] - e, line[0] + line[1] + e]
          .map((d) => d / (top - hem))
          .concat(0.45, 0.68, 1),
        color: a.color,
        line,
        shade: 0.5,
      },
    ],
    [0.182, 0.178],
  );
}
/** タイトスカート: すそへ 少し 細く なる 1まいの 布。前に こしの ぬい目 2本・後ろの まん中に 小さい 切りこみ。 */
function tight(a: PartArgs): Piece[] {
  const hem = 0.156;
  const body: Cloth = {
    hem: () => hem,
    top: 0.36,
    out: (y) => lerp(-0.0165, WAIST + 0.003, smoothstep(y, hem - 0.03, 0.275)),
    deep: () => 0,
    fold: { n: { far: 16, normal: 26, close: 36 }[detailNow()], at: [0], shape: () => 0 },
    // 2つ目〜5つ目は すその ぬい目の 境い目
    vs: [0, 0.042, 0.044, 0.053, 0.055, 0.32, 0.62, 1],
    color: a.color,
    line: [0.0088, 0.0022, tone(a.color, 0.76)],
  };
  const at = (b: number, y: number) => drop(body, b / TAU, y, -0.0014);
  const dark = tone(a.color, 0.62);
  /** こしの ぬい目: 上から 下へ 細く 消える。 */
  const dart = (b: number) =>
    grid((u, v) => at(b + (2 * u - 1) * 0.0135 * (1 - v) ** 0.6, lerp(0.3, 0.236, v)), 0, 0, {
      exact: true,
      flip: true,
      us: [0, 1],
      vs: [0, 0.35, 0.7, 1],
      color: dark,
    });
  /** 後ろの 切りこみ（高さ 3cm）と、その 上の ぬい目。 */
  const slit = grid(
    (u, v) => {
      const y =
        v < 0.4 ? lerp(hem - 0.001, hem + 0.03, v / 0.4) : lerp(hem + 0.03, 0.3, (v - 0.4) / 0.6);
      return at(Math.PI + (2 * u - 1) * (v < 0.4 ? lerp(0.05, 0.011, v / 0.4) : 0.011), y);
    },
    0,
    0,
    { exact: true, us: [0, 1], vs: [0, 0.2, 0.4, 0.7, 1], color: tone(a.color, 0.5) },
  );
  return dress(a, [body], [0.186, 0.182], [dart(-0.5), dart(0.5), slit]);
}
/** ロングスカート: 2段の 布。下の 段は たっぷり 寄せて、すそが 横へ 流れて ゆれる。 */
function long(a: PartArgs): Piece[] {
  const step = 0.15;
  const upper: Cloth = {
    hem: () => step - 0.006,
    top: 0.36,
    out: (y) => lerp(0.031, WAIST, smoothstep(y, 0.1, 0.3)),
    deep: (y) => 0.006 * (1 - smoothstep(y, 0.14, 0.29)),
    fold: { ...gather(9), at: [0, 0.5] },
    vs: [0, 0.3, 0.6, 1],
    color: a.color,
    shade: 0.74,
    turn: 0.12,
  };
  // 下の 段の 上の はしは、上の 段の 外に かぶさる（寄せた ふち）
  const lower: Cloth = {
    hem: (b) => 0.055 + 0.009 * Math.cos(2 * b + 0.6),
    top: step + 0.014,
    out: (y) => (y > step + 0.012 ? 0.016 : lerp(0.064, 0.036, smoothstep(y, 0.03, step + 0.004))),
    deep: (y) => lerp(0.0135, 0.0045, smoothstep(y, 0.05, step)),
    fold: gather(9),
    vs: [0, 0.18, 0.62, 0.9, 1],
    color: tone(a.color, 1.06),
    shade: 0.58,
    turn: 0.22,
  };
  return dress(a, [upper, lower], [0.236, 0.19]);
}

/** 下の 服（bottomStyle）。bare = 足が 見える（はだの 足・タイツ・くつしたは 土台が 足す）。 */
export const BOTTOMS: PartTable<BottomStyle> = {
  slim: { make: slim },
  jeans: { make: jeans },
  wide: { make: wide },
  cargo: { make: cargo },
  jogger: { make: jogger },
  shorts: { make: shorts, bare: true },
  flare: { make: flare, bare: true },
  pleat: { make: pleat, bare: true },
  tight: { make: tight, bare: true },
  long: { make: long, bare: true },
};
