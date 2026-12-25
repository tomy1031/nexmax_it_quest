import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { ShoeType, SocksStyle } from "@/lib/store";
import { HIP, legWidth } from "@/three/avatar/body";
import {
  ball,
  detailNow,
  grid,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
} from "@/three/avatar/form";
import { legMaterial, woven, type LegFabric } from "@/three/avatar/leg-fabric";
import { band } from "@/three/avatar/sew";
import { sides, type PartArgs, type PartTable, type Piece } from "@/three/avatar/types";

/** くつ・くつした。左足だけ 書く（右は うつる）。股が 原点で、ゆかは y = Y0。高さは ゆかから m。 */
const { smoothstep, lerp } = MathUtils;
const Y0 = -HIP;
const TAU = Math.PI * 2;
const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

// ── くつの 形 ───────────────────────────────────────

/** くつ 1つの 形の 数字。 */
interface Last {
  /** 上から 見た 形: 横の 半分・まん中の z・前後の 半分。 */
  w: number;
  z: number;
  l: number;
  /** 底の 上の 高さ（甲の 布が 始まる 所）。 */
  base: number;
  /** はき口: 横の 半分・まん中の z・前後の 半分・高さ [前, 横, 後ろ]。 */
  mouth: { w: number; z: number; l: number; h: P3 };
  /** はき口より 上の つつ [高さ, 横, 前, 後ろ]（ハイカット・ブーツ）。 */
  shaft?: [number, number, number, number][];
  /** かかとの はば（つま先の 何倍）。 */
  heel?: number;
  /** つま先の 丸さ（小さいほど 四角く ふくらむ）。 */
  puff?: number;
}
/** 上から 見た くつの ふち: かかとは 細く、つま先は 丸く 大きい。a = つま先から 外がわへ 回る 角度。 */
function edge(o: Last, a: number, out = 0): P2 {
  const z = Math.cos(a);
  const wide = lerp(o.heel ?? 0.87, 1.04, smoothstep(z, -0.75, 0.5));
  return [
    (o.w * wide + out) * pw(Math.sin(a), 0.9) + 0.004 * smoothstep(z, 0, 1),
    o.z + (o.l + out) * pw(z, 0.92),
  ];
}
/** はき口の 高さ。 */
const brim = ({ mouth: { h } }: Last, a: number) => {
  const c = Math.cos(a);
  return c > 0 ? lerp(h[1], h[0], c ** 1.5) : lerp(h[1], h[2], (-c) ** 1.5);
};
/** 甲の 表の 点。v: 0 = 底の きわ・1 = はき口・2, 3… = つつの 段。lift = 浮かせる 長さ。 */
function onShoe(o: Last, a: number, v: number, lift = 0): Vector3 {
  const [x, z] = edge(o, a);
  // ズボンの すそと 同じ 四角さ（角で つきぬけない）
  const [s, c] = [pw(Math.sin(a), 0.9), pw(Math.cos(a), 0.9)];
  const m = o.mouth;
  const e = o.puff ?? 0.9;
  const b = (Math.min(1, v) * Math.PI) / 2;
  const [near, up] = [1 - Math.cos(b) ** e, Math.sin(b) ** e];
  const p = new Vector3(
    lerp(x, m.w * s, near),
    Y0 + lerp(o.base, brim(o, a), up),
    lerp(z, m.z + m.l * c, near),
  );
  if (v > 1 && o.shaft) {
    const at = (i: number) => {
      if (i < 1) return p.clone();
      const [h, w, f, k] = o.shaft![Math.min(i, o.shaft!.length) - 1]!;
      return new Vector3(w * s, Y0 + h, (c > 0 ? f : k) * c);
    };
    const i = Math.floor(v - 1);
    p.lerpVectors(at(i), at(i + 1), v - 1 - i);
  }
  if (!lift) return p;
  // 足の しんから 外へ
  const n = new Vector3(p.x, v > 1 ? 0 : p.y - Y0 - 0.02, (p.z - (v > 1 ? 0 : o.z)) * 0.75);
  return p.addScaledVector(n.normalize(), lift);
}
/** 1周の 分け方（くわしさで 変える）。 */
const around = () => {
  const n = { far: 9, normal: 12, close: 18 }[detailNow()];
  return Array.from({ length: n + 1 }, (_, i) => i / n);
};
/** くつの 布。inner = はき口の 中の 色（ふちは 丸く 折れて、足に ふれる 所まで つづく）。無ければ ふちは collar で 作る。 */
function upper(o: Last, color: string, inner?: string): BufferGeometry {
  const last = 1 + (o.shaft?.length ?? 0);
  const more = (o.shaft ?? []).map((_, i) => i + 2);
  const [main, dark] = [new Color(color), new Color(inner ?? color)];
  const mid = o.shaft ? 0.001 : o.mouth.z;
  const foot = detailNow() === "close" ? [0, 0.25, 0.48, 0.68, 0.86, 1] : [0, 0.36, 0.7, 1];
  return grid(
    (u, v) => {
      const a = u * TAU;
      if (v <= last) return onShoe(o, a, v);
      const p = onShoe(o, a, last);
      // 1つ目 = ふちの 上・2つ目 = 足に ふれる 奥
      const far = v > last + 0.2;
      const k = far ? 0.6 : 0.88;
      return new Vector3(p.x * k, p.y + (far ? -0.01 : 0.003), mid + (p.z - mid) * k);
    },
    0,
    0,
    {
      loop: true,
      exact: true,
      us: around(),
      vs: [...foot, ...more, ...(inner ? [last + 0.1, last + 0.3] : [])],
      color: (_, _u, v) => (v > last + 0.2 ? dark : main),
    },
  );
}
/** はき口の 厚い ふち（ブーツの ファー・ながぐつの 線）。shape = [外への 出っぱり, はしからの 高さ] を 下から 内がわへ。 */
const collar = (o: Last, shape: P2[], color: string) => {
  const last = 1 + (o.shaft?.length ?? 0);
  return grid(
    (u, v) => {
      const [out, dy] = shape[Math.round(v * (shape.length - 1))]!;
      const p = onShoe(o, u * TAU, last, out);
      return p.setY(p.y + dy);
    },
    0,
    0,
    {
      loop: true,
      exact: true,
      us: around(),
      vs: shape.map((_, i) => i / (shape.length - 1)),
      color,
    },
  );
};
/** 底。h = 上の 高さ（z で 変えられる）・out = はみ出し・under = うらの 色。 */
function sole(
  o: Last,
  h: number | ((z: number) => number),
  out: number,
  color: string,
  under = tone(color, 0.86),
) {
  const [c, d] = [new Color(color), new Color(under)];
  return grid(
    (u, v) => {
      const k = Math.round(v * 3);
      // 上の はしは 布の 中まで 入れる（さかいが ぎざぎざに ならない）
      const [x, z] = edge(o, u * TAU, [0, out - 0.0035, out, -0.012][k]);
      const top = typeof h === "number" ? h : h(z);
      if (k === 0) return new Vector3(0, Y0, o.z);
      return new Vector3(x, Y0 + [0, 0, top * 0.86, top + 0.001][k]!, z);
    },
    0,
    0,
    {
      loop: true,
      exact: true,
      us: around(),
      vs: [0, 1 / 3, 2 / 3, 1],
      color: (_, _u, v) => (v < 0.2 ? d : c),
    },
  );
}
/** くつを 1周する 細い 線（底の 色ちがい・つつの ふち）。v が 0 なら 底の 横。 */
const ring = (o: Last, h: number, out: number, tall: number, color: string) =>
  grid(
    (u, v) => {
      const [x, z] = edge(o, u * TAU, out + 0.0012);
      return new Vector3(x, Y0 + h + tall * v, z);
    },
    0,
    0,
    { loop: true, exact: true, us: around(), vs: [0, 1], color },
  );
/** 甲の 上の 切りかえ（つま先・かかと・べろ）。a0〜a1 の 間を、low から high（まん中からの 位置 −1〜1）まで おおう。 */
const cover = (
  o: Last,
  [a0, a1]: P2,
  low: number | ((k: number) => number),
  high: number | ((k: number) => number),
  color: Paint,
  n = 6,
  lift = 0.0032,
) =>
  grid(
    (u, v) => {
      const k = 2 * u - 1;
      const [l, h] = [low, high].map((f) => (typeof f === "number" ? f : f(k)));
      return onShoe(o, lerp(a0, a1, u), lerp(l!, h!, v), lift + 0.0014 * Math.sin(v * Math.PI));
    },
    n,
    2,
    { color, rim: 0.004, rims: "v1" },
  );
/** 甲の 上を 横切る ひも・帯。a0〜a1 = 左右の はし・v0 → v1 = はしと まん中の 高さ。 */
const bar = (
  o: Last,
  [a0, a1]: P2,
  [v0, v1]: P2,
  [w, thick]: P2,
  color: string,
  n = 4,
  flat = false,
) =>
  band(
    // はしは 布の 中へ しずめる（うかない）
    (k, up) =>
      onShoe(
        o,
        lerp(a0, a1, k),
        lerp(v0, v1, Math.sin(k * Math.PI)),
        up + (k > 0 && k < 1 ? 0.0036 : -0.003),
      ),
    w,
    thick,
    n,
    color,
    flat,
  );
/** くつひもの ちょう結び。 */
const bow = (o: Last, v: number, color: string, r = 0.0125) => {
  const p = onShoe(o, 0, v, 0.0075);
  return [1, -1].map((s) =>
    ball([p.x + s * r * 0.9, p.y - 0.001, p.z], [r, 0.0062, 0.0062], 5, 3, { color }),
  );
};
/** 横の 点に 置く 丸い しるし・ボタン。 */
const dot = (o: Last, a: number, v: number, r: number, color: string, lift = 0.002) => {
  const p = onShoe(o, a, v, lift);
  const n = new Vector3(p.x, 0, p.z * 0.3).normalize();
  const s = new Vector3(n.z, 0, -n.x);
  return grid(
    (u, k) => {
      const b = u * TAU;
      return p
        .clone()
        .addScaledVector(s, Math.sin(b) * r * k)
        .addScaledVector(n, 0.0024 * (1 - k * k))
        .setY(p.y + Math.cos(b) * r * k);
    },
    8,
    0,
    { loop: true, color, vs: [0, 1] },
  );
};

/** 明るい くつか（底・ひもの 色を かえて、白い くつでも 形が 見える ように する）。 */
const isPale = (hex: string) => {
  const c = new Color(hex);
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b > 0.5;
};
const WHITE = "#fffdf6";
const GUM = "#dcb27c";
const R = Math.PI;

const LOW: Last = {
  w: 0.052,
  z: 0.024,
  l: 0.083,
  base: 0.02,
  mouth: { w: 0.041, z: -0.012, l: 0.041, h: [0.08, 0.058, 0.064] },
};

/** スニーカー: 丸い つま先の ゴム・あつい 底・べろと ちょう結びの ひも・かかとの 色ちがい。 */
function sneaker(a: PartArgs): BufferGeometry[] {
  const pale = isPale(a.color);
  const second = pale ? "#86aecd" : tone(a.color, 0.7);
  return [
    ...woven("canvas", [
      upper(LOW, a.color, tone(a.color, 0.7)),
      cover(LOW, [-0.55, 0.55], 0.36, 1, second, 4, 0.0016),
      cover(LOW, [R - 0.66, R + 0.66], 0, (k) => 1 - 0.32 * k * k, second, 4),
    ]),
    sole(LOW, 0.026, 0.005, pale ? GUM : WHITE),
    cover(LOW, [-0.98, 0.98], 0, (k) => 0.36 - 0.2 * k * k, WHITE),
    ...[0.46, 0.6].map((v) => bar(LOW, [-0.66, 0.66], [v, v], [0.0046, 0.0032], WHITE)),
    // 遠くの 人は 見えない ので 作らない
    ...(detailNow() === "far" ? [] : bow(LOW, 0.76, WHITE)),
  ];
}
/** 革ぐつ: つやの 革・つま先の 切りかえ線・細い ひも・うすい 底。 */
function leather(a: PartArgs): BufferGeometry[] {
  const o: Last = { ...LOW, w: 0.05, base: 0.012, puff: 0.94 };
  const lit = tone(a.color, 1.2);
  return [
    ...woven("leather", [
      upper(o, a.color, tone(a.color, 0.55)),
      cover(o, [-1.15, 1.15], 0, (k) => 0.44 - 0.16 * k * k, lit),
      // ひもの 下の べろ
      cover(o, [-0.42, 0.42], 0.5, 0.97, tone(a.color, 0.7), 3, 0.0016),
    ]),
    sole(o, 0.017, 0.0055, tone(a.color, 0.5)),
    ...[0.6, 0.72, 0.84].map((v) =>
      bar(o, [-0.56, 0.56], [v, v], [0.004, 0.0032], tone(a.color, 1.75)),
    ),
  ];
}
/** ローファー: 甲を まわる もり上がった ぬい目と、まん中に 切りこみの ある 帯 1本。 */
function loafer(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    ...LOW,
    w: 0.051,
    base: 0.014,
    puff: 0.86,
    mouth: { w: 0.042, z: -0.01, l: 0.043, h: [0.068, 0.054, 0.062] },
  };
  const lit = tone(a.color, 1.4);
  return [
    ...woven("leather", [
      upper(o, a.color, tone(a.color, 0.55)),
      // つま先を かこむ もり上がった 切りかえ
      cover(o, [-0.95, 0.95], (k) => 0.3 + 0.2 * k * k, 0.66, tone(a.color, 1.07), 6, 0.0026),
      // 帯（甲に ぴったり そう）
      cover(
        o,
        [-1.3, 1.3],
        (k) => 0.58 - 0.16 * k * k,
        (k) => 0.84 - 0.2 * k * k,
        lit,
        7,
        0.0036,
      ),
    ]),
    bar(o, [-0.26, 0.26], [0.7, 0.7], [0.0036, 0.0042], tone(a.color, 0.34), 3),
    sole(o, 0.018, 0.004, tone(a.color, 0.46)),
  ];
}
/** パンプス: 甲が 大きく 開いた 形・小さい リボン・低い かかと。 */
function pumps(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    w: 0.0475,
    z: 0.024,
    l: 0.082,
    base: 0.01,
    mouth: { w: 0.0415, z: 0.006, l: 0.057, h: [0.043, 0.036, 0.06] },
    puff: 0.86,
  };
  const p = onShoe(o, 0, 0.8, 0.004);
  const lit = tone(a.color, 1.5);
  return [
    ball([0.001, Y0 + 0.044, 0.012], [0.037, 0.03, 0.056], 10, 4, { color: a.legs }),
    ...woven("leather", [
      upper(o, a.color, tone(a.color, 0.6)),
      ...[1, -1].map((s) =>
        ball([p.x + s * 0.0125, p.y, p.z], [0.0125, 0.0095, 0.0055], 7, 4, {
          color: lit,
          // まん中が 細い リボン
          bend: (q) => q.setY(q.y * lerp(0.35, 1.1, smoothstep(q.x * s, -0.011, 0.007))),
        }),
      ),
      ball([p.x, p.y, p.z + 0.002], [0.0048, 0.0048, 0.0048], 5, 2, { color: lit }),
    ]),
    sole(o, 0.014, 0.004, tone(a.color, 0.55)),
  ];
}
/** ハイカット: 足首までの 布・白い つま先・ひも 4だん・横の 丸い しるし。 */
function hightop(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    ...LOW,
    z: 0.021,
    l: 0.086,
    base: 0.022,
    mouth: { w: 0.052, z: 0, l: 0.0605, h: [0.074, 0.062, 0.066] },
    shaft: [[0.1, 0.0538, 0.0605, 0.0598]],
    heel: 1,
  };
  const line = isPale(a.color) ? "#86aecd" : a.color;
  return [
    ...woven("canvas", [
      upper(o, a.color, tone(a.color, 0.55)),
      cover(o, [-0.42, 0.42], 0.4, 2, tone(a.color, 0.74), 2, 0.0016),
    ]),
    sole(o, 0.028, 0.0055, WHITE, GUM),
    ring(o, 0.0165, 0.0055, 0.0048, line),
    cover(o, [-1.0, 1.0], 0, (k) => 0.38 - 0.2 * k * k, WHITE),
    ...[0.52, 0.72, 1.2, 1.68].map((v) => bar(o, [-0.55, 0.55], [v, v], [0.0046, 0.0032], WHITE)),
    dot(o, 1.7, 1.35, 0.0165, WHITE, 0.0008),
    dot(o, 1.7, 1.35, 0.0085, line, 0.0024),
  ];
}
/** ランニングシューズ: かかとが あつい 底・横に 2本線・明るい ひも。 */
function running(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    ...LOW,
    base: 0.024,
    mouth: { w: 0.041, z: -0.014, l: 0.04, h: [0.086, 0.062, 0.074] },
    puff: 0.96,
  };
  const pop = "#ffc94d";
  const stripe = (s: number, from: number) =>
    band(
      (k, up) =>
        onShoe(
          o,
          s * lerp(from, from + 0.4, s > 0 ? k : 1 - k),
          lerp(0.1, 0.86, s > 0 ? k : 1 - k),
          0.0012 + up,
        ),
      0.0056,
      0.003,
      3,
      WHITE,
    );
  return [
    ...woven("canvas", [
      upper(o, a.color, tone(a.color, 0.6)),
      cover(o, [-0.9, 0.9], 0, (k) => 0.34 - 0.16 * k * k, tone(a.color, 0.72)),
    ]),
    sole(o, (z) => lerp(0.042, 0.029, smoothstep(z, -0.05, 0.07)), 0.0085, WHITE, pop),
    ring(o, 0.0045, 0.0065, 0.0055, pop),
    ...[1, -1].flatMap((s) => [stripe(s, 0.95), stripe(s, 1.24)]),
    ...[0.5, 0.64, 0.78].map((v) => bar(o, [-0.52, 0.52], [v, v], [0.0048, 0.0042], pop)),
    cover(o, [R - 0.36, R + 0.36], 0.5, 1.0, pop, 2, 0.003),
  ];
}
/** スリッポン: ひもなし・甲に 市松もよう・あつい 白い 底。 */
function slipon(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    ...LOW,
    base: 0.022,
    mouth: { w: 0.041, z: -0.012, l: 0.04, h: [0.078, 0.056, 0.064] },
  };
  const pale = isPale(a.color);
  const ink = pale ? "#4a5568" : "#fff3dc";
  // 市松: 1ますおきに 小さい 四角（つま先から べろへ 4だん）
  const [cols, rows] = [5, 4];
  const checks = Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols)])
    .filter(([i, j]) => (i! + j!) % 2 === 0)
    .map(([i, j]) =>
      grid(
        (u, v) => {
          const k = (j! + v) / rows;
          const b = lerp(-1, 1, (i! + u) / cols);
          return onShoe(o, b, 0.22 + 0.62 * k, 0.0034);
        },
        1,
        1,
        { color: ink },
      ),
    );
  return [
    ...woven("canvas", [
      upper(o, a.color, tone(a.color, 0.6)),
      ...[1, -1].map((s) =>
        cover(o, s > 0 ? [1.12, 1.5] : [-1.5, -1.12], 0.55, 0.96, tone(a.color, 0.62), 2, 0.002),
      ),
    ]),
    ...checks,
    sole(o, 0.031, 0.005, WHITE, GUM),
    ring(o, 0.0125, 0.005, 0.005, pale ? "#86aecd" : a.color),
  ];
}
const BOOT: Last = {
  w: 0.0545,
  z: 0.02,
  l: 0.088,
  base: 0.022,
  mouth: { w: 0.0605, z: 0.002, l: 0.064, h: [0.09, 0.07, 0.074] },
  shaft: [[0.146, 0.0655, 0.073, 0.0715]],
  heel: 1,
};
/** ブーツ: 編み上げの ひも・ぎざぎざの あつい 底・やわらかい はき口。 */
function boots(a: PartArgs): BufferGeometry[] {
  return [
    ...woven("leather", [
      upper(BOOT, a.color),
      cover(BOOT, [-1.05, 1.05], 0, (k) => 0.44 - 0.2 * k * k, tone(a.color, 1.24)),
      cover(BOOT, [-0.46, 0.46], 0.46, 1.8, tone(a.color, 0.74), 3, 0.0024),
    ]),
    ...woven("fleece", [
      collar(
        BOOT,
        [
          [0, -0.022],
          [0.0072, -0.016],
          [0.0072, -0.001],
          [-0.004, 0.0045],
          [-0.024, -0.004],
        ],
        "#f8e8cc",
      ),
    ]),
    sole(BOOT, 0.03, 0.007, "#5a4538"),
    ring(BOOT, 0.02, 0.0068, 0.0045, "#e6c48c"),
    ...[0.6, 0.86, 1.46].map((v) => bar(BOOT, [-0.56, 0.56], [v, v], [0.0046, 0.0034], "#f2d9a6")),
  ];
}
/** ながぐつ: つやつやの ゴム・上の はしに 白い 線。 */
function rainboots(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    ...BOOT,
    shaft: [[0.155, 0.068, 0.0755, 0.074]],
  };
  return woven("wet", [
    upper(o, a.color),
    collar(
      o,
      [
        [0, -0.017],
        [0.0045, -0.0155],
        [0.0045, -0.001],
        [-0.002, 0.003],
        [-0.026, -0.006],
      ],
      WHITE,
    ),
    collar(
      o,
      [
        [0.0014, -0.0295],
        [0.0018, -0.0242],
      ],
      WHITE,
    ),
    cover(o, [-1.15, 1.15], 0, (k) => 0.36 - 0.2 * k * k, tone(a.color, 1.12), 6, 0.0042),
    sole(o, 0.03, 0.007, tone(a.color, 0.72)),
  ]);
}
/** はだの 足（くつしたの 人は その 色）。y = 足の うらの 高さ。 */
const bareFoot = (a: PartArgs, y: number, [cols, rows]: P2 = [12, 6]) =>
  ball([0.001, Y0 + y + 0.024, 0.02], [0.041, 0.026, 0.066], cols, rows, {
    e: 0.85,
    color: a.socks === "none" ? a.legs : a.socksColor,
  });
/**
 * 足の 甲を またぐ 線の 点（b = -π/2 右の 底 → 0 上 → π/2 左の 底・z = 前後・y = 足の うらの 高さ）。
 * はしは いつも 底の 中で 終わる。
 */
const over = (y: number, b: number, z: number, lift: number) => {
  // bareFoot と 同じ 形の 前後の 細り
  const s = Math.max(0.06, 1 - Math.abs((z - 0.02) / 0.066) ** (2 / 0.85)) ** (0.85 / 2);
  return new Vector3(
    0.001 + pw(Math.sin(b), 0.9) * (0.041 * s + 0.0015 + lift),
    Y0 + y - 0.003 + pw(Math.max(0, Math.cos(b)), 0.8) * (0.027 + 0.026 * s + lift),
    z,
  );
};
/** 足の 上を またぐ 帯。z = 前後の 場所・w = はばの 半分。 */
const strap = (y: number, z: number, w: number, color: string) =>
  band(
    (k, up) => {
      const b = lerp(-Math.PI / 2, Math.PI / 2, k);
      // はしは うすくして、底の 中に 入れる
      const thin = lerp(1, 0.2, Math.abs(Math.sin(b)) ** 5);
      return over(y, b, z - 0.007 * Math.sin(k * Math.PI), (up + 0.001) * thin);
    },
    w,
    0.0065,
    12,
    color,
    true,
  );
const OPEN: Last = { ...LOW, w: 0.0525, l: 0.084 };
/** サンダル: コルクの 底・太い 帯 2本と 金具。 */
function sandal(a: PartArgs): BufferGeometry[] {
  return [
    bareFoot(a, 0.022),
    sole(OPEN, 0.028, 0.003, "#dcbd8e", tone(a.color, 0.8)),
    // 底の 上の 面
    grid(
      (u, v) => {
        const [x, z] = edge(OPEN, u * TAU);
        return new Vector3(x * 0.97 * v, Y0 + 0.0265, OPEN.z + (z - OPEN.z) * 0.97 * v);
      },
      0,
      0,
      { loop: true, exact: true, flip: true, us: around(), vs: [0, 1], color: "#e6cb9e" },
    ),
    ring(OPEN, 0.001, 0.0024, 0.0085, tone(a.color, 0.86)),
    ...woven("leather", [
      strap(0.022, 0.056, 0.0135, a.color),
      strap(0.022, 0.011, 0.0145, a.color),
    ]),
    // 金具
    ...[0.052, 0.007].map((z) => {
      const p = over(0.022, 0.95, z, 0.0085);
      return ball([p.x, p.y, p.z], [0.004, 0.0068, 0.0076], 6, 3, { color: "#ead3a0" });
    }),
  ];
}
/** げた: 木の 台に 歯が 2本。親指の 間から 赤い 鼻緒が V の 形に 分かれる。 */
function geta(a: PartArgs): BufferGeometry[] {
  const wood = new Color(a.color);
  const grain = new Color(tone(a.color, 0.8));
  const top = 0.04;
  const plank = (y0: number, y1: number, half: number, long: number, z: number, n: number) =>
    grid(
      (u, v) => {
        const b = (u + 0.5 / n) * TAU;
        const [k, y] = [
          [0, y0],
          [1, y0],
          [1, y1 - 0.003],
          [0.94, y1],
          [0, y1],
        ][Math.round(v * 4)] as P2;
        const e = n > 6 ? 0.55 : 1;
        const m = n > 6 ? 1 : Math.SQRT2;
        return new Vector3(
          half * m * pw(Math.sin(b), e) * k,
          Y0 + y,
          z + long * m * pw(Math.cos(b), e) * k,
        );
      },
      0,
      0,
      {
        loop: true,
        exact: true,
        us: Array.from({ length: n + 1 }, (_, i) => i / n),
        vs: [0, 0.25, 0.5, 0.75, 1],
        color: (p) => wood.clone().lerp(grain, 0.5 + 0.5 * Math.sin(p.x * 420 + 1)),
      },
    );
  const RED = "#d2404a";
  const y = top - 0.004;
  /** 親指と となりの 指の 間（親指は 内がわ）と、鼻緒の 前の 結び目。 */
  const [gap, tie] = [-0.011, 0.058];
  const from = -0.3;
  const cord = (s: 1 | -1) =>
    tube(
      (v) => over(y, lerp(from, (s * Math.PI) / 2, v ** 1.15), lerp(tie, -0.012, v), 0.0065),
      (v) => [lerp(0.0058, 0.0078, v), lerp(0.0055, 0.0066, v)],
      8,
      5,
      (p) => new Vector3(p.x, 0.04, 0),
      { color: RED },
    );
  const knot = over(y, from, tie, 0.0055);
  /** 指の 分かれ目。 */
  const toes = tube(
    (v) => {
      const b = lerp(0.75, 1.9, v);
      return new Vector3(
        gap,
        Y0 + y + 0.024 + 0.0263 * pw(Math.cos(b), 0.85),
        0.02 + 0.0663 * pw(Math.sin(b), 0.85),
      );
    },
    () => [0.0022, 0.0012],
    5,
    3,
    () => new Vector3(0, 0.4, 1),
    { color: tone(a.socks === "none" ? a.legs : a.socksColor, 0.66) },
  );
  return [
    plank(0.024, top, 0.0485, 0.083, 0.022, 12),
    ...[0.056, -0.016].map((z) => plank(0, 0.026, 0.0435, 0.0095, z, 4)),
    bareFoot(a, y),
    toes,
    cord(1),
    cord(-1),
    ball([knot.x, knot.y, knot.z], [0.0088, 0.0088, 0.0092], 7, 4, { color: RED }),
  ];
}
/** もこもこスリッパ: 毛布の 甲・ふわふわの ふち・かかとは 開いて いる。 */
function fluffy(a: PartArgs): BufferGeometry[] {
  const o: Last = {
    w: 0.057,
    z: 0.022,
    l: 0.086,
    base: 0.016,
    mouth: { w: 0.048, z: -0.004, l: 0.061, h: [0.062, 0.036, 0.022] },
    puff: 0.78,
  };
  const n = detailNow() === "far" ? 9 : 13;
  const at = (v: number, lift: number) => onShoe(o, lerp(-1.75, 1.75, v), 0.97, lift);
  return [
    bareFoot(a, 0.016, [8, 4]),
    ...woven("fleece", [
      upper(o, a.color, tone(a.color, 0.8)),
      // はき口を まわる もこもこ
      tube(
        (v) => at(v, 0.003),
        (v) => {
          const r =
            (0.0125 + 0.0026 * Math.cos(v * (n - 1) * R)) * Math.min(1, 0.3 + 9 * v * (1 - v));
          return [r, r * 0.9];
        },
        0,
        5,
        (_, v) => at(v, 1).sub(at(v, 0)),
        { color: "#fffaf0", exact: true, vs: Array.from({ length: n }, (_, i) => i / (n - 1)) },
      ),
    ]),
    sole(o, 0.02, 0.001, tone(a.color, 0.82)),
  ];
}

/** 着ぐるみの ふかふかの 足。 */
export const plush = (color: string) => {
  const o: Last = {
    w: 0.056,
    z: 0.018,
    l: 0.086,
    base: 0.012,
    mouth: { w: 0.03, z: -0.01, l: 0.034, h: [0.084, 0.074, 0.072] },
    puff: 0.82,
  };
  return [upper(o, color, color), sole(o, 0.014, 0, tone(color, 0.92))];
};

/** くつは off（座敷で ぬぐ 物）を 付ける。 */
const shoe = (make: (a: PartArgs) => BufferGeometry[]) => ({
  make: (a: PartArgs): Piece[] => sides("leg", () => make(a), { off: true, mat: legMaterial() }),
});
/** くつ（shoeType）。ブーツは、足首より 上も この 形の 中に 作る。 */
export const SHOES: PartTable<ShoeType> = {
  leather: shoe(leather),
  loafer: shoe(loafer),
  pumps: shoe(pumps),
  sneaker: shoe(sneaker),
  hightop: shoe(hightop),
  running: shoe(running),
  slipon: shoe(slipon),
  boots: shoe(boots),
  rainboots: shoe(rainboots),
  sandal: shoe(sandal),
  geta: shoe(geta),
  fluffy: shoe(fluffy),
};

// ── くつした ────────────────────────────────────────

/** くつした: 足首から 高さ top（ゆかから m）まで。上の はしは 太い ゴム。lines = 白い 線 [上から m, 太さ]。 */
const sock =
  (top: number, lines: P2[] = [], kind: LegFabric = "sweat") =>
  (a: PartArgs): Piece[] => {
    const [c, white] = [new Color(a.socksColor), new Color("#fffdf6")];
    const accent = isPale(a.socksColor) ? new Color("#6f9ac4") : white;
    const low = 0.045;
    // 線の 境い目に 点を 2つずつ 置くと、色が にじまない
    const e = 0.0004;
    const ds = [
      0,
      0.004,
      ...lines.flatMap(([d, w]) => [d - e, d + e, d + w - e, d + w + e]),
      top - low,
    ];
    const inLine = (d: number) => lines.some(([at, w]) => d > at && d < at + w);
    return sides(
      "leg",
      () => {
        const at = (u: number, h: number, more: number) => {
          const [b, r] = [u * TAU, legWidth(Math.max(0.05, h)) + more];
          return new Vector3(Math.sin(b) * r - 0.001, Y0 + h, Math.cos(b) * r * 1.06 + 0.002);
        };
        return woven(kind, [
          grid((u, d) => at(u, top - d * (top - low), 0.0036 - (d ? 0 : 0.003)), 0, 0, {
            loop: true,
            exact: true,
            flip: true,
            us: around(),
            vs: ds.map((d) => d / (top - low)),
            color: (_, _u, d) => (inLine(d * (top - low)) ? accent : c),
          }),
          ...(lines.length
            ? []
            : woven("cord", [
                grid(
                  (u, v) =>
                    at(u, lerp(top - 0.02, top + 0.002, v), 0.005 + 0.002 * Math.sin(v * R)),
                  12,
                  2,
                  { loop: true, color: tone(a.socksColor, 0.93), rim: 0.006 },
                ),
              ])),
        ]);
      },
      { mat: legMaterial() },
    );
  };
/** くつした（socks）。 */
export const SOCKS: PartTable<SocksStyle> = {
  plain: { make: sock(0.112) },
  knee: { make: sock(0.158) },
  line: {
    make: sock(0.13, [
      [0.009, 0.0075],
      [0.024, 0.0075],
    ]),
  },
  border: {
    make: sock(
      0.146,
      [0, 1, 2].map((i): P2 => [0.012 + i * 0.03, 0.015]),
    ),
  },
};
