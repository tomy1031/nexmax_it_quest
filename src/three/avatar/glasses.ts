import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { GlassesStyle } from "@/lib/store";
import {
  SKULL,
  atHeight,
  ball,
  curve,
  disc,
  faceZ,
  fine,
  grid,
  spline,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
} from "@/three/avatar/form";
import { castOf, type CastFace } from "@/three/avatar/cast";
import { EAR, FACE } from "@/three/avatar/head";
import { glassMaterial } from "@/three/avatar/materials";
import { TURN, heart, rounded, star, type Outline } from "@/three/avatar/outline";
import { both } from "@/three/avatar/sew";
import { on, type PartArgs, type PartTable, type Piece } from "@/three/avatar/types";

/**
 * めがね（glassesStyle）。形 = レンズの ふちの 点（自分の 左がわだけ・目が 原点）＋ わくの 太さ。
 * いちばん 大きい 目は たて ±0.055・横 ±0.041。レンズの たてを それより 大きく して、目を わくの 中に 入れる。
 * 顔の 前の 丸みに そって 少し はなして 置き、つるは 頭の 横を 通って 耳の 上に かかる。
 * わくは 頂点の 色（頭の 布と いっしょに 1回で 描く）。レンズだけ すける 材質で もう 1回。
 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;
const { eyeX: EX, eyeY: EY } = FACE;

const wrapZ = curve(Array.from({ length: 11 }, (_, i): P2 => [i * 0.02, faceZ(i * 0.02, -0.055)]));
/** めがねの 面（顔の 絵の 横・高さ → 置く 場所）。 */
const front = (x: number, y: number, lift = 0) =>
  new Vector3(x, y, wrapZ(Math.abs(x)) + 0.012 + lift);

// ── レンズの わく ───────────────────────────────────

/** ふちの 点と、外を 向く 向き。 */
function edgeOf(line: Outline) {
  const n = line.length;
  const at = (i: number) => line[((i % n) + n) % n]!;
  return (t: number): { p: P2; out: P2 } => {
    const x = t * n;
    const i = Math.floor(x);
    const f = x - i;
    const [a, b] = [at(i), at(i + 1)];
    const p: P2 = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
    const [c, d] = [at(i - 1), at(i + 1)];
    const [c2, d2] = [at(i), at(i + 2)];
    const tx = lerp(d[0] - c[0], d2[0] - c2[0], f);
    const ty = lerp(d[1] - c[1], d2[1] - c2[1], f);
    const l = Math.hypot(tx, ty) || 1;
    return { p, out: [-ty / l, tx / l] };
  };
}

interface Look {
  line: Outline;
  /** わくの 太さの 半分（正面から 見た はば。まわりの 位置 t で 変えられる）・厚み。 */
  w: number | ((t: number) => number);
  d?: number;
  color: Paint;
  /** わくの ある 所（0〜1。書かなければ ぐるっと 全部）。 */
  part?: P2;
  at?: P2;
  /** 断面の 分ける 数。 */
  sides?: number;
}
const EYE: P2 = [EX, EY];

/** わく: 前は 丸く、後ろは 顔に かくれるので 面を 作らない。 */
function rim({ line, w, d = 0.006, color, part, at = EYE, sides = 4 }: Look): BufferGeometry {
  const edge = edgeOf(line);
  const n = line.length;
  const [t0, t1] = part ?? [0, 1];
  const rows = Math.round((t1 - t0) * n);
  return grid(
    (u, v) => {
      const t = lerp(t0, t1, v);
      const { p, out } = edge(t);
      const b = lerp(-1.95, 1.95, u);
      // 部分の わくは 両はしを 丸く 細く
      const end = part ? Math.sqrt(Math.max(0.02, 1 - Math.abs(2 * v - 1) ** 7)) : 1;
      const k = (typeof w === "number" ? w : w(t)) * end;
      return front(
        at[0] + p[0] + out[0] * Math.sin(b) * k,
        at[1] + p[1] + out[1] * Math.sin(b) * k,
        Math.cos(b) * d * end,
      );
    },
    sides,
    rows,
    { color, flip: true, exact: true },
  );
}

// レンズの 頂点の 色（materials.ts の glassMaterial）: 白い 光・こさ・2つ目の 色
const glass = (white: number, alpha: number, two = 0) => new Color(white, alpha, two);
/** レンズ 1まい。 */
function pane(
  line: Outline,
  paint: (p: Vector3, y: number) => Color,
  at: P2 = EYE,
  puff = 0,
): BufferGeometry {
  const h = Math.max(...line.map((p) => p[1]));
  const n = line.length;
  return grid(
    (u, v) => {
      const p = line[Math.round(u * n) % n]!;
      const r = 1 - v;
      return front(at[0] + p[0] * r, at[1] + p[1] * r, -0.002 + puff * (1 - r * r));
    },
    n,
    puff ? 2 : 1,
    { loop: true, flip: true, exact: true, color: (p) => paint(p, (p.y - at[1]) / h) },
  );
}
/** レンズの ななめの 光 2本（右と 左で 同じ 向き）。 */
function shine(side: number, size: P2, alpha: number, at: P2 = EYE, lift = 0): BufferGeometry[] {
  const [w, h] = size;
  const band = (x: number, wide: number, long: number) =>
    grid(
      (u, v) =>
        front(
          side * at[0] + (x + (u - 0.5) * wide + (v - 0.5) * 0.62 * long) * w,
          at[1] + (0.12 + (v - 0.5) * long) * h,
          0.0012 + lift,
        ),
      1,
      1,
      { color: () => glass(1, alpha) },
    );
  return [band(-0.42, 0.26, 1.05), band(-0.08, 0.1, 0.82)];
}
const CLEAR = "#dff1ff";
/** すきとおった レンズの 光: 上の すみに 細くて 短い 線が 1本（目に かからない）。 */
function glint(side: number, [w, h]: P2, at: P2): BufferGeometry {
  return grid(
    (u, v) => {
      const wide = 0.0052 * Math.sin(Math.PI * lerp(0.12, 0.88, v));
      return front(
        side * at[0] + lerp(-0.74, -0.44, v) * w + (u - 0.5) * wide,
        at[1] + lerp(0.36, 0.72, v) * h - (u - 0.5) * wide,
        0.0012,
      );
    },
    1,
    4,
    { color: () => glass(1, 0.8) },
  );
}
/** すきとおった レンズ（ほとんど 見えない 色と、小さい 光だけ。目と はだの 色が くもらない）。 */
const clearLens = (line: Outline, at: P2 = EYE): Piece => {
  const w = Math.max(...line.map((p) => p[0]));
  const h = Math.max(...line.map((p) => p[1]));
  return on(
    "head",
    [
      ...both(() => pane(line, () => glass(0, 0.04), at)),
      glint(1, [w, h], at),
      glint(-1, [w, h], at),
    ],
    { mat: glassMaterial(CLEAR) },
  );
};
/** 色の ついた レンズ: 上から 下へ 色と こさが 変わる。 */
function tintLens(
  line: Outline,
  [top, low]: [string, string],
  [a1, a0]: P2,
  light = 0.6,
  at: P2 = EYE,
  // 光の 大きさ（とがった 形では、わくから はみ出さない ように 小さく）
  fit = 1,
): Piece {
  const w = Math.max(...line.map((p) => p[0])) * fit;
  const h = Math.max(...line.map((p) => p[1])) * fit;
  return on(
    "head",
    [
      ...both(() =>
        pane(
          line,
          (_, y) => {
            const k = smoothstep(-y, -0.8, 0.8);
            return glass(0, lerp(a1, a0, k), k);
          },
          at,
          0.0035,
        ),
      ),
      ...shine(1, [w, h], light, at, 0.0035),
      ...shine(-1, [w, h], light, at, 0.0035),
    ],
    { mat: glassMaterial(top, low) },
  );
}

// ── つなぐ 所 ───────────────────────────────────────

/** つる: わくの 外がわ（x・y）から、頭の 横を 通って 耳の 上へ。 */
function temple(x: number, y: number, high: number, thick: number, color: Paint): BufferGeometry {
  const start = front(x, y);
  const phi = Math.atan2(start.x, start.z);
  const lift = thick + 0.002;
  const at = spline([
    front(x - 0.004, y, 0.001).toArray(),
    ...[0.2, 0.48, 0.76, 1, 1.16].map((t): P3 => {
      const p = lerp(phi, 97 * RAD, t);
      return atHeight(
        SKULL,
        p,
        lerp(y, EAR[1] + 0.041, Math.min(1, t) ** 0.8) - (t > 1 ? 0.03 : 0),
        lift + 0.004 * Math.max(0, 1 - t),
      ).toArray();
    }),
  ]);
  return tube(
    at,
    (t) => [high * lerp(1, 0.72, t), thick],
    6,
    5,
    (p) => new Vector3(p.x, 0, p.z),
    { color, square: 2.8 },
  );
}
/** 鼻の 上の つなぎ。x・y = わくの 内がわ、up = まん中の 高さ。 */
const bridge = (x: number, y: number, up: number, r: number, color: Paint, thick = r) =>
  tube(
    (t) => {
      const k = 1 - (2 * t - 1) ** 2;
      return front(lerp(-x, x, t), y + up * k, 0.001 + 0.004 * k);
    },
    () => [r, thick],
    5,
    5,
    () => new Vector3(0, 0, 1),
    { color },
  );
/** 金具の 小さい 点。 */
const rivet = (x: number, y: number, r: number, color: string, lift = 0.006) => {
  const p = front(x, y, lift);
  return ball([p.x, p.y, p.z], [r, r, r * 0.6], 7, 3, { color });
};
const GOLD = "#e8b84a";

// ── めがね ──────────────────────────────────────────

/** まる: 大きい まん丸の わく。 */
function round({ color }: PartArgs): Piece[] {
  const line = rounded(0.059, 0.0585, 2, undefined, 26);
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0068, color })),
      ...both(() => temple(EX + 0.0585, EY + 0.012, 0.0055, 0.0035, color)),
      bridge(0.0305, EY + 0.012, 0.008, 0.0048, color),
    ]),
    clearLens(line),
  ];
}
/** 登場人物の 四角い 黒ぶち（よこ長・細め）。目の 場所と 大きさは その 人の 顔（cast.ts）に 合わせる。 */
function castFrame(color: string, { glasses, place, head }: CastFace): Piece[] {
  const { w, h, rim: r } = glasses!;
  const at: P2 = [place.eyeX + 0.002, place.eyeY - 0.004];
  const line = rounded(w, h, 4.6, (x, y) => [x * (1 + 0.045 * y), y - 0.04 * Math.max(0, -y) * x]);
  const thick = (t: number) => r * (1 + 0.45 * Math.max(0, Math.cos(t * TURN)));
  const edge = at[0] + w * 1.04;
  // つる: わくの はしから、細い 頭の 横を 通って 耳の 上へ
  const y = at[1] + h * 0.62;
  const slim = { ...SKULL, w: SKULL.w * head.w };
  const from = front(edge - 0.003, y, 0.001);
  const path = spline([
    from.toArray(),
    ...[62, 76, 90, 102].map((deg, i): P3 =>
      atHeight(slim, deg * RAD, lerp(y, EAR[1] + 0.041, (i + 1) / 4), 0.007 - i * 0.001).toArray(),
    ),
  ]);
  const side = tube(
    path,
    (t) => [0.0075 * lerp(1, 0.72, t), 0.004],
    8,
    5,
    (p) => new Vector3(p.x, 0, p.z),
    { color, square: 2.8 },
  );
  return [
    on("head", [
      ...both(() => rim({ line, w: thick, d: 0.0065, color, at })),
      ...both(() => side.clone()),
      bridge(at[0] - w * 1.0, at[1] + h * 0.42, 0.005, 0.0052, color, 0.005),
    ]),
    clearLens(line, at),
  ];
}
/** しかく: 太い 黒ぶち。上が 少し 太く、つるに 金具。 */
function square({ color, face }: PartArgs): Piece[] {
  const cast = castOf(face);
  if (cast?.glasses) return castFrame(color, cast);
  const line = rounded(0.0585, 0.0545, 4.4, (x, y) => [x * (1 + 0.035 * y), y]);
  const lit = tone(color, 1.35);
  const paint: Paint = (p) =>
    new Color(color).lerp(new Color(lit), smoothstep(p.y - EY, 0.03, 0.058) * 0.7);
  const w = (t: number) => 0.0092 + 0.0032 * Math.max(0, Math.cos(t * TURN));
  return [
    on("head", [
      ...both(() => rim({ line, w, d: 0.0085, color: paint })),
      ...both(() => temple(EX + 0.063, EY + 0.03, 0.0105, 0.0052, color)),
      bridge(0.026, EY + 0.018, 0.004, 0.0085, paint, 0.007),
      ...both(() => rivet(EX + 0.064, EY + 0.033, 0.0042, "#e9edf2", 0.0075)),
    ]),
    clearLens(line),
  ];
}

/** ボストン: 上が 広い 丸。べっこうの 色（上が こく、下が あめ色）と 金の 金具。 */
function boston({ color }: PartArgs): Piece[] {
  const line = rounded(0.0575, 0.057, 2.7, (x, y) => [x * (1 + 0.13 * y), y - 0.03 * x * x]);
  const [deep, amber] = [new Color(tone(color, 0.62)), new Color(tone(color, 1.4))];
  const paint: Paint = (p) =>
    deep.clone().lerp(
      amber,
      // 大きい まだら
      Math.min(
        1,
        0.75 * smoothstep(EY - p.y, -0.03, 0.045) +
          0.3 * Math.max(0, Math.sin(p.x * 95 + p.y * 60) * Math.sin(p.y * 105 - p.x * 40)),
      ),
    );
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0082, d: 0.0075, color: paint })),
      ...both(() => temple(EX + 0.06, EY + 0.026, 0.0068, 0.0042, tone(color, 0.8))),
      bridge(0.03, EY + 0.014, 0.012, 0.006, paint),
      ...both(() => rivet(EX + 0.0615, EY + 0.027, 0.0048, GOLD)),
    ]),
    clearLens(line),
  ];
}
/** ハーフリム: 上だけ 太い ふち。下は レンズだけで、うすい 線が 光る。 */
function halfrim({ color }: PartArgs): Piece[] {
  const line = rounded(0.0605, 0.0565, 3, (x, y) => [x * (1 + 0.05 * y), y]);
  const metal = "#d5dae2";
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0026, d: 0.003, color: metal, part: [0.24, 0.76] })),
      ...both(() =>
        rim({
          line,
          w: (t) => 0.0052 + 0.007 * Math.max(0, Math.cos(t * TURN)) ** 1.2,
          d: 0.009,
          color,
          part: [-0.29, 0.29],
        }),
      ),
      ...both(() => temple(EX + 0.063, EY + 0.03, 0.0085, 0.0045, color)),
      bridge(0.028, EY + 0.012, 0.006, 0.0036, metal),
    ]),
    clearLens(line),
  ];
}
/** 細い 金具の 四角（角が 丸い）。鼻あてつき。 */
function thin({ color }: PartArgs): Piece[] {
  const line = rounded(0.0625, 0.0565, 3.1);
  const lit = tone(color, 1.25);
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0036, d: 0.0045, color })),
      ...both(() => temple(EX + 0.064, EY + 0.018, 0.0038, 0.0028, color)),
      bridge(0.025, EY + 0.014, 0.006, 0.0032, lit),
      // つるの 根もとの 金具
      ...both(() => rivet(EX + 0.065, EY + 0.018, 0.0052, lit, 0.002)),
      // 鼻あて
      ...both(() => {
        const p = front(0.0195, EY - 0.026, -0.004);
        return ball([p.x, p.y, p.z], [0.0045, 0.008, 0.004], 6, 4, { color: "#f6e6da" });
      }),
    ]),
    clearLens(line),
  ];
}
/** よこなが: たまごを ねかせた 形。つるは 2色。 */
function oval({ color }: PartArgs): Piece[] {
  const line = rounded(0.0675, 0.0575, 2.15, undefined, 24);
  const lit = tone(color, 1.45);
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0066, d: 0.0065, color })),
      ...both(() =>
        rim({
          line: rounded(0.062, 0.052, 2.15, undefined, 24),
          w: 0.0022,
          d: 0.006,
          color: lit,
          sides: 2,
        }),
      ),
      ...both(() => temple(EX + 0.069, EY + 0.006, 0.0058, 0.0036, lit)),
      bridge(0.0205, EY + 0.006, 0.007, 0.0052, color),
    ]),
    clearLens(line),
  ];
}
/** キャットアイ: 外の 上が 羽の ように はね上がる。金の 点 2つ。 */
function catEye({ color }: PartArgs): Piece[] {
  const line = rounded(
    0.0585,
    0.0565,
    2.2,
    (x, y) => {
      // 外の 上へ はね上げる
      const k = Math.exp(-(((x - 0.76) / 0.4) ** 2 + ((y - 0.72) / 0.44) ** 2));
      return [x + 0.24 * k, y + 0.24 * k - 0.05 * Math.max(0, -x) * Math.max(0, y)];
    },
    26,
  );
  // 外の 上（t = 0.13 の あたり）が いちばん 太い
  const wing = (t: number) => Math.exp(-(((t - 0.15) / 0.09) ** 2));
  const top = (t: number) => 0.5 + 0.5 * Math.cos(t * TURN);
  return [
    on("head", [
      ...both(() =>
        rim({
          line,
          w: (t) => 0.0055 + 0.004 * top(t) + 0.0045 * wing(t),
          d: 0.0078,
          color: (p) =>
            new Color(color).lerp(
              new Color(tone(color, 1.4)),
              smoothstep(p.y - EY, 0.02, 0.07) * 0.5,
            ),
        }),
      ),
      ...both(() => temple(EX + 0.068, EY + 0.038, 0.0068, 0.0042, color)),
      bridge(0.031, EY + 0.012, 0.007, 0.006, color),
      ...both(() => rivet(EX + 0.0665, EY + 0.0565, 0.0046, GOLD, 0.0078)),
      ...both(() => rivet(EX + 0.0545, EY + 0.0585, 0.0036, GOLD, 0.0085)),
    ]),
    clearLens(line),
  ];
}
/** サングラス: 大きい 台形の 太い わく。目が 少し すける。 */
function sunglasses({ color }: PartArgs): Piece[] {
  const line = rounded(0.0625, 0.056, 3.2, (x, y) => [
    x * (1 + 0.1 * y) + 0.03 * Math.max(0, x) * Math.max(0, y),
    y + 0.06 * x * Math.max(0, y),
  ]);
  const paint: Paint = (p) =>
    new Color(color).lerp(new Color(tone(color, 1.6)), smoothstep(p.y - EY, 0.035, 0.066) * 0.6);
  return [
    on("head", [
      ...both(() =>
        rim({
          line,
          w: (t) => 0.0078 + 0.0042 * Math.max(0, Math.cos(t * TURN)),
          d: 0.0085,
          color: paint,
        }),
      ),
      ...both(() => temple(EX + 0.0665, EY + 0.03, 0.0112, 0.0052, color)),
      bridge(0.024, EY + 0.018, 0.005, 0.0085, paint, 0.007),
      ...both(() => rivet(EX + 0.068, EY + 0.036, 0.004, "#eef1f5", 0.0085)),
    ]),
    tintLens(line, ["#17181f", "#5b4a56"], [0.9, 0.66], 0.4),
  ];
}
/** パイロット: しずくの 形・細い 金の 2本ばし。レンズは 下へ うすく なる。 */
function aviator({ color }: PartArgs): Piece[] {
  // 上は まっすぐ、下は 外へ たれる しずく
  const line = rounded(
    0.0645,
    0.0635,
    2.3,
    (x, y) => {
      const low = Math.max(0, -y);
      return [
        x * (1 - 0.2 * low) + 0.24 * low * (1 - low * 0.2),
        y > 0 ? y * 0.9 + 0.05 * x : y * 0.97,
      ];
    },
    22,
  );
  const lit = tone(color, 1.35);
  return [
    on("head", [
      ...both(() => rim({ line, w: 0.0048, d: 0.0055, color })),
      ...both(() => temple(EX + 0.061, EY + 0.018, 0.0042, 0.0032, color)),
      bridge(0.031, EY + 0.004, 0.006, 0.0034, color),
      // 上の はし
      tube(
        (t) => {
          const x = lerp(-0.058, 0.058, t);
          return front(x, EY + 0.0555 - 0.004 * (2 * t - 1) ** 2, 0.005);
        },
        () => [0.0042, 0.0036],
        4,
        5,
        () => new Vector3(0, 0, 1),
        { color: lit },
      ),
    ]),
    tintLens(line, ["#5a3d1e", "#f0b468"], [0.88, 0.28], 0.5),
  ];
}
/** ほし・ハート: わくが そのまま 形に なる。うすい 色の レンズ。 */
const fancy =
  (make: () => Outline, w: number, inner: P2, lens: [string, string], arm: P2, y = 0) =>
  ({ color }: PartArgs): Piece[] => {
    const line = make();
    const at: P2 = [EX + 0.002, EY + y];
    const lit = tone(color, 1.45);
    const paint: Paint = (p) =>
      new Color(color).lerp(new Color(lit), smoothstep(p.y - EY, 0.0, 0.07) * 0.65);
    return [
      on("head", [
        ...both(() => rim({ line, w, d: 0.0095, color: paint, at })),
        ...both(() => temple(at[0] + arm[0], EY + arm[1], 0.0068, 0.0044, color)),
        bridge(inner[0], EY + inner[1], 0.005, 0.0058, color),
      ]),
      tintLens(line, lens, [0.4, 0.26], 0.62, at, 0.66),
    ];
  };

// ── ゴーグル・マスク ─────────────────────────────────

/** 髪の 上を 通る ベルト。from → to（度）、y は 角度ごとの 高さ。髪の でこぼこは ならす。 */
function strap(
  a: PartArgs,
  [from, to]: P2,
  y: (deg: number) => number,
  [high, thick]: P2,
  color: Paint,
): BufferGeometry {
  const N = 24;
  const deg = (i: number) => lerp(from, to, i / N);
  const pts = Array.from({ length: N + 1 }, (_, i) =>
    new Vector3().setFromMatrixPosition(a.onHair(deg(i), y(deg(i)))),
  );
  const far = pts.map((p) => p.length());
  const most = far.map((_, i) => Math.max(...far.slice(Math.max(0, i - 1), i + 2)));
  const line = pts.map((p, i) => {
    const near = most.slice(Math.max(0, i - 1), i + 2);
    return p.setLength(near.reduce((s, r) => s + r, 0) / near.length + thick * 0.4).toArray();
  });
  return tube(
    spline(line),
    () => [high, thick],
    14,
    6,
    (p) => new Vector3(p.x, 0, p.z),
    {
      color,
      square: 3.4,
    },
  );
}

/** 前へ ふくらんだ 箱を 輪切りで 作る。rows = [大きさの 倍率, 前への 高さ]。 */
function loft(line: Outline, rows: P2[], color: Paint, at: P2, up = 0): BufferGeometry {
  const n = line.length;
  return grid(
    (u, v) => {
      const p = line[Math.round(u * n) % n]!;
      const [k, z] = rows[Math.round(v * (rows.length - 1))]!;
      const q = front(at[0] + p[0] * k, at[1] + p[1] * k, z);
      // まん中ほど 前へ（画面の 丸み）
      q.z += up * (1 - Math.min(1, k)) * (1 - (p[1] * k) ** 2 * 60);
      return q;
    },
    n,
    rows.length - 1,
    { loop: true, flip: true, exact: true, color },
  );
}
/**
 * VR ゴーグル（この 教材の 主役の 道具）: 白い 丸い 体・黒い ガラスの 画面・水色に 光る 線。
 * 顔に そって 曲がり、横は 耳の 前の 丸い スピーカーへ、後ろは 髪の 上の ベルトへ つながる。
 */
function visor(a: PartArgs): Piece[] {
  const { color } = a;
  const at: P2 = [0, EY - 0.001];
  // 鼻の 所だけ へこむ
  const line = rounded(
    0.157,
    0.064,
    3.5,
    (x, y) => [x, y + (y < 0 ? 0.32 * Math.exp(-((x / 0.17) ** 2)) : 0)],
    27,
  );
  const deep = tone(color, 0.8);
  const side = tone(color, 0.9);
  const paint: Paint = (p) => new Color(deep).lerp(new Color(color), smoothstep(p.y, -0.1, -0.03));
  const glow = "#35e0ff";
  return [
    on("head", [
      loft(
        line,
        [
          [1, -0.012],
          [1.05, 0.012],
          [1.015, 0.033],
          [0.945, 0.037],
        ],
        paint,
        at,
      ),
      // 横の うで（髪が かぶる 所は、髪の 上を 通る）
      ...[1, -1].map((s) => {
        // まわりの いちばん 高い 束の 上（束が ひもを つきぬけない）
        const p = (deg: number, lift: number) => {
          const seat = (d: number, h: number) =>
            new Vector3().setFromMatrixPosition(a.onHair(s * (deg + d), EY + 0.004 + h));
          const far = [-8, -4, 0, 4, 8].flatMap((d) => [seat(d, 0.016), seat(d, -0.016)]);
          return seat(0, 0)
            .setLength(Math.max(...far.map((q) => q.length())) + lift)
            .toArray();
        };
        const from = front(s * 0.15, EY + 0.002, 0.012).toArray();
        return tube(
          spline([from, p(50, 0.006), p(62, 0.006), p(76, 0.006), p(90, 0.006)]),
          (t) => [lerp(0.024, 0.015, t), 0.0085],
          6,
          6,
          (q) => new Vector3(q.x, 0, q.z),
          { color: side, square: 3 },
        );
      }),
      strap(
        a,
        [84, 276],
        (d) => EY + 0.012 + 0.03 * Math.sin((d - 84) * (Math.PI / 192)),
        [0.018, 0.006],
        "#3a4152",
      ),
      // 耳の 前の 丸い スピーカー
      ...[1, -1].flatMap((s) => {
        const p = (lift: number) =>
          new Vector3().setFromMatrixPosition(a.onHair(s * 90, EY + 0.004, lift)).toArray();
        return [
          ball(p(0.012), [0.017, 0.029, 0.029], 10, 5, { color, e: 0.8 }),
          ball(p(0.024), [0.009, 0.017, 0.017], 8, 3, { color: glow }),
        ];
      }),
    ]),
    on(
      "head",
      [
        // 光る ふち
        loft(
          line,
          [
            [0.95, 0.0355],
            [0.925, 0.0395],
            [0.9, 0.0355],
          ],
          () => glass(0, 1, 1),
          at,
        ),
        // 画面: 上は 夜の 紺、下は 青い 光
        loft(
          line,
          [
            [0.905, 0.036],
            [0.86, 0.0405],
            [0.45, 0.0425],
            [0, 0.0425],
          ],
          (p) =>
            glass(
              0.05 * smoothstep(p.y, -0.03, 0.01),
              1,
              0.42 * smoothstep(EY - p.y, -0.012, 0.055),
            ),
          at,
          0.004,
        ),
        // 画面の 中の けしき: 光る 地平線と 星
        grid(
          (u, v) => {
            const x = lerp(-0.129, 0.129, u);
            const w = 0.0036 * (1 - (2 * u - 1) ** 4);
            return front(x, at[1] + 0.008 - 1.35 * x * x + (v * 2 - 1) * w, 0.0478);
          },
          12,
          1,
          { color: () => glass(0.55, 1, 1) },
        ),
        ...(
          [
            [0.036, 0.033, 0.0056],
            [0.088, 0.024, 0.0044],
            [0.064, 0.044, 0.0034],
          ] as const
        ).map(([x, y, r]) =>
          disc(
            (p, q) => front(x + p, at[1] + y + q, 0.0475),
            [r, r],
            () => glass(0.85, 1, 1),
            {
              round: 7,
              rings: 1,
            },
          ),
        ),
        // ガラスの ななめの 光
        ...[0.026, 0.012].map((w, i) =>
          grid(
            (u, v) =>
              front(
                -0.088 + i * 0.026 + (u - 0.5) * w + (v - 0.5) * 0.034,
                at[1] + 0.006 + (v - 0.5) * 0.074,
                0.0452,
              ),
            1,
            1,
            { color: () => glass(1, 0.24) },
          ),
        ),
      ],
      { mat: glassMaterial("#141b33", glow, 1.1) },
    ),
  ];
}

/** ゴーグル: おでこの 上に 上げて かける。1まいの 大きい レンズと 髪に そう ベルト。 */
function goggles(a: PartArgs): Piece[] {
  const { color } = a;
  // 髪の 上に そう 面: 正面の 角度と 高さから
  const Y = 0.098;
  // 頭の 丸みは そのまま、いちばん 高い 束まで 全体を 持ち上げる（分け目で 曲がらない）
  const skull = curve(
    [0, 15, 30, 45, 60].map((d): P2 => [d, atHeight(SKULL, d * RAD, Y).length()]),
  );
  const lift = Math.max(
    ...[-52, -39, -26, -13, 0, 13, 26, 39, 52].map(
      (d) => new Vector3().setFromMatrixPosition(a.onHair(d, Y)).length() - skull(Math.abs(d)),
    ),
  );
  const far = (d: number) => skull(Math.abs(d)) + lift;
  const mid = atHeight(SKULL, 0, Y).normalize();
  const tilt = Math.atan2(mid.y, mid.z);
  // 横 x（m）・たて y（m）・前へ z → 頭の 上の 点
  const seat = (x: number, y: number, z: number) => {
    const deg = (x / 0.235) * 57.3;
    const r = far(deg) + z;
    const k = tilt - 0.06 + y / 0.24;
    const flat = r * Math.cos(k);
    return new Vector3(Math.sin(deg * RAD) * flat, r * Math.sin(k), Math.cos(deg * RAD) * flat);
  };
  const line = rounded(
    0.128,
    0.05,
    3,
    (x, y) => [x, y * (1 - 0.1 * Math.abs(x)) + (y < 0 ? 0.36 * Math.exp(-((x / 0.2) ** 2)) : 0)],
    27,
  );
  const ring = (rows: P2[], paint: Paint) =>
    grid(
      (u, v) => {
        const p = line[Math.round(u * line.length) % line.length]!;
        const [k, z] = rows[Math.round(v * (rows.length - 1))]!;
        // 小さい 所でも ふちの はばが そろう ように、内へは 同じ 長さだけ よせる
        const y = p[1] * (k < 0.999 && k > 0.5 ? 1 - (1 - k) * 1.9 : k);
        return seat(p[0] * k, y, z);
      },
      line.length,
      rows.length - 1,
      { loop: true, flip: true, exact: true, color: paint },
    );
  const lit = tone(color, 1.3);
  return [
    on("head", [
      ring(
        [
          [1.02, -0.012],
          [1.07, 0.01],
          [1.01, 0.027],
          [0.93, 0.024],
          [0.91, 0.012],
        ],
        (p) => new Color(color).lerp(new Color(lit), smoothstep(p.y, 0.09, 0.15) * 0.6),
      ),
      strap(
        a,
        [36, 324],
        (d) => Y + 0.012 - 0.075 * Math.sin((d - 36) * (Math.PI / 288)),
        [0.02, 0.006],
        "#3b3f4c",
      ),
      // ベルトの 金具
      ...both(() => {
        const p = seat(0.139, 0, 0.007);
        return ball([p.x, p.y, p.z], [0.012, 0.024, 0.014], 8, 4, { color: "#e9edf2", e: 0.7 });
      }),
    ]),
    on(
      "head",
      [
        ring(
          [
            [0.94, 0.017],
            [0.6, 0.024],
            [0, 0.026],
          ],
          (p) => glass(0, 0.96, smoothstep(p.y, 0.075, 0.13)),
        ),
        ...[0.03, 0.012].map((w, i) =>
          grid(
            (u, v) =>
              seat(
                -0.062 + i * 0.03 + (u - 0.5) * w + (v - 0.5) * 0.03,
                0.008 + (v - 0.5) * 0.05,
                0.028,
              ),
            1,
            1,
            { color: () => glass(1, 0.5) },
          ),
        ),
      ],
      { mat: glassMaterial("#ff9d5c", "#5b7fe0", 0.25) },
    ),
  ];
}
/** マスク: 鼻と 口を おおう 白い 布。よこの ひだ 3本と、耳に かかる ひも。 */
function mask({ color }: PartArgs): Piece[] {
  const W = 0.15;
  const top = curve([
    [0, -0.064],
    [0.03, -0.074],
    [0.07, -0.093],
    [0.11, -0.097],
    [W, -0.09],
  ]);
  const low = curve([
    [0, -0.194],
    [0.05, -0.19],
    [0.1, -0.174],
    [W, -0.152],
  ]);
  const shade = new Color(tone(color, 0.8)).lerp(new Color("#b9cfe6"), 0.35);
  const base = new Color(color);
  const FOLDS = 3;
  const at = (x: number, k: number, lift: number) => {
    const y = lerp(low(Math.abs(x)), top(Math.abs(x)), k);
    return new Vector3(x, y, faceZ(x, y) + lift);
  };
  // ひだの 中（0 = 折り目の 下・1 = 上）。上下 1割は 平らな ふち
  const fold = (v: number) => {
    const f = MathUtils.clamp((v - 0.16) / 0.68, 0, 0.9999) * FOLDS;
    return f - Math.floor(f);
  };
  const vs = [
    0,
    0.05,
    0.15,
    ...[0, 1, 2].flatMap((i) => [0.02, 0.5, 0.98].map((f) => 0.16 + ((i + f) / FOLDS) * 0.68)),
    0.86,
    0.95,
    1,
  ];
  const cloth = grid(
    (u, v) => {
      const x = (u * 2 - 1) * W;
      const c = 1 - Math.abs(u * 2 - 1) ** 2.4;
      const edge = Math.min(1, Math.min(v, 1 - v) / 0.05);
      const pleat = v > 0.16 && v < 0.84 ? 0.0065 * (1 - fold(v)) : 0;
      return at(x, v, 0.0035 + 0.0035 * edge + 0.0125 * c * smoothstep(v, -0.1, 0.35) + pleat);
    },
    fine(12),
    0,
    {
      vs,
      exact: true,
      rim: 0.007,
      color: (_, u, v) => {
        const inFold = v > 0.16 && v < 0.84 ? smoothstep(fold(v), 0.55, 1) : 0;
        const side = Math.abs(u * 2 - 1);
        return base.clone().lerp(shade, 0.7 * inFold + 0.25 * smoothstep(side, 0.7, 1));
      },
    },
  );
  const string = (k: number, ear: P2) => {
    const s = at(W - 0.006, k, 0.007);
    const phi = Math.atan2(s.x, s.z);
    return tube(
      (t) =>
        t < 0.02
          ? s.clone()
          : atHeight(
              SKULL,
              lerp(phi, ear[1] * RAD, t),
              lerp(s.y, ear[0], t) + 0.006 * Math.sin(t * Math.PI),
              0.006 + 0.004 * t,
            ),
      () => [0.0046, 0.0034],
      5,
      4,
      (p) => new Vector3(p.x, 0, p.z),
      { color: tone(color, 0.95) },
    );
  };
  return [
    on("head", [
      cloth,
      ...both(() => string(0.93, [EAR[1] + 0.034, 96])),
      ...both(() => string(0.07, [EAR[1] - 0.036, 94])),
    ]),
  ];
}

export const GLASSES: PartTable<GlassesStyle> = {
  round: { make: round },
  square: { make: square },
  boston: { make: boston },
  halfrim: { make: halfrim },
  thin: { make: thin },
  oval: { make: oval },
  catEye: { make: catEye },
  sunglasses: { make: sunglasses },
  aviator: { make: aviator },
  star: {
    make: fancy(
      () => star(0.0795, 0.56),
      0.0088,
      [0.03, 0.012],
      ["#ffd9e6", "#ffe9a0"],
      [0.062, 0.022],
      -0.002,
    ),
  },
  heart: {
    make: fancy(
      () => heart(0.068),
      0.0092,
      [0.024, 0.016],
      ["#ffb3cf", "#ffd2e2"],
      [0.063, 0.026],
      -0.002,
    ),
  },
  visor: { make: visor },
  goggles: { make: goggles },
  mask: { make: mask },
};
