import { Color, MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import type { NeckwearStyle } from "@/lib/store";
import {
  ball,
  curve,
  disc,
  fine,
  detailNow,
  frontOf,
  grid,
  join,
  onBody,
  place,
  spline,
  tone,
  tube,
  type P2,
  type Paint,
  type Torso,
} from "@/three/avatar/form";
import { weaveMaterial } from "@/three/avatar/materials";
import { TURN, puff, rounded, star } from "@/three/avatar/outline";
import { both } from "@/three/avatar/sew";
import {
  on,
  type HairClear,
  type PartArgs,
  type PartTable,
  type Piece,
} from "@/three/avatar/types";

/**
 * 首もと（neckwear）。体の 座標（あごの 下 y = 0.66・かた y = 0.6・むね y = 0.5）。
 * まく 物は 首の まわりの 太い 輪 + 前へ たれる はし。下げる 物は ひも + むねの 前の 物。
 * どの 服の えりよりも 外（えりの 厚みは 1.5〜2cm）を 通す。長い 髪は clear の 分だけ 外を 通る。
 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;
const OUT = (p: Vector3) => new Vector3(p.x, 0, p.z);
const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);

// ── 布 ──────────────────────────────────────────────
// 織った 布の 頂点の 色（materials.ts の weaveMaterial）: r・g = 布の 上の 場所、b = 明るさ

interface Wrap {
  /** 輪の まん中の 高さ・体からの 浮き・太さ（よこ・たて）。 */
  y: number;
  lift: number;
  r: P2;
  /** 前で 下がる 長さ・前へ 出る 長さ。 */
  drop: number;
  push?: number;
  /** ひだの 数・深さ・ねじれ（まわる 間に ひだが 進む 数）。 */
  folds: number;
  deep: number;
  twist: number;
  /** もよう 1つ分の 大きさ（m）。 */
  tile: number;
  cols?: number;
  rows?: number;
}
/** 首に まいた 布の 輪。ひだが ななめに 流れる。 */
function wrap(t: Torso, o: Wrap): BufferGeometry {
  const around = Math.round((TURN * 0.125) / o.tile);
  const up = (4.9 * (o.r[0] + o.r[1])) / 2 / o.tile;
  return grid(
    (u, v) => {
      const a = (u + 0.5) * TURN;
      const b = lerp(-2.6, 2.3, v);
      const front = smoothstep(Math.cos(a), 0.1, 1);
      const k = 1 + o.deep * Math.sin(o.folds * b + o.twist * a + 0.6);
      // 前は 布が たるんで 下がり、左右で 少し 高さが ちがう
      const slack = 1 + 0.07 * Math.sin(3 * a + 1.2);
      const p = onBody(
        t,
        a,
        o.y,
        o.lift + (o.push ?? 0) * front + Math.cos(b) * o.r[0] * k * slack,
      );
      p.y =
        o.y -
        o.drop * front +
        0.004 * Math.sin(a + 0.4) +
        Math.sin(b) * o.r[1] * k * (1 + 0.2 * front) * slack;
      return p;
    },
    o.cols ?? 25,
    o.rows ?? 9,
    {
      flip: true,
      color: (_, u, v) => {
        const a = (u + 0.5) * TURN;
        const b = lerp(-2.6, 2.3, v);
        const fold = Math.sin(o.folds * b + o.twist * a + 0.6);
        const under = smoothstep(-Math.sin(b), 0.2, 1);
        return new Color(u * around, v * up, (0.88 + 0.12 * fold) * (1 - 0.2 * under));
      },
    },
  );
}
interface Tail {
  /** 上の まん中（横・高さ）と 下の まん中。 */
  from: P2;
  to: P2;
  /** はば（上・下）の 半分。 */
  w: P2;
  lift: number;
  tile: number;
  /** ふさの 数・長さ・色（r・g = もようの 場所）。 */
  fringe?: { n: number; long: number; at: [Color, Color]; r?: number };
  /** もようの 無い 帯（上 0 → 下 1 の 場所）。 */
  bands?: P2[];
}
/** 前へ たれる 布の はし（たての ひだと 厚み・下に ふさ）。 */
function tail(t: Torso, o: Tail): BufferGeometry[] {
  const dx = o.to[0] - o.from[0];
  const dy = o.to[1] - o.from[1];
  const long = Math.hypot(dx, dy);
  const [nx, ny] = [-dy / long, dx / long];
  const at = (s: number, v: number) => {
    const w = lerp(o.w[0], o.w[1], smoothstep(v, 0, 0.55)) * s;
    const [x, y] = [o.from[0] + dx * v + nx * w, o.from[1] + dy * v + ny * w];
    // むねから 下は 体が ふくらむので、上の 出っぱりの まま まっすぐ たれる
    const p = frontOf(t, x, Math.min(y, 0.6), o.lift * (1 - 0.4 * v));
    p.y = y;
    p.z += 0.0045 * Math.cos(s * 4.4) * (0.4 + 0.6 * v) + 0.004 * (1 - s * s);
    return p;
  };
  // 帯の さかいは 線を 2本 重ねて くっきり
  const bands = o.bands ?? [];
  const vs = [
    ...(detailNow() === "far" ? [0, 0.4] : [0, 0.2, 0.42, 0.62]),
    ...bands.flatMap(([p, q]) => [p, p, q, q]),
    1,
  ];
  const on2 = vs.map((v, i) =>
    bands.some(([p, q]) => (v === p && vs[i - 1] === p) || (v === q && vs[i + 1] === q)),
  );
  let row = -1;
  const cloth = grid((u, v) => at(u * 2 - 1, v), 5, 0, {
    vs,
    exact: true,
    flip: true,
    rim: 0.009,
    rims: "u0u1v1",
    color: (_, u, v) => {
      if (u === 0) row += 1;
      return new Color(
        ((u * 2 - 1) * o.w[1]) / o.tile,
        (v * long) / o.tile,
        lerp(0.8, 1, smoothstep(v, 0, 0.25)) + (on2[row] ? 1 : 0),
      );
    },
  });
  const f = o.fringe;
  if (!f) return [cloth];
  return [
    cloth,
    ...Array.from({ length: f.n }, (_, i) => {
      const s = ((i + 0.5) / f.n) * 2 - 1;
      const top = at(s * 0.98, 0.985);
      const side = 0.004 * Math.sin(i * 2.3);
      return tube(
        (k) =>
          new Vector3(
            top.x + (dx / long) * f.long * k + side * k,
            top.y + (dy / long) * f.long * k,
            top.z - 0.003 + 0.002 * k,
          ),
        (k) => [(f.r ?? 0.0052) * lerp(0.8, 1.1, k), 0.004],
        1,
        4,
        () => new Vector3(0, 0, 1),
        { color: () => f.at[i % 2]!, exact: true },
      );
    }),
  ];
}
const WRAP: HairClear = { y: [0.55, 0.64], out: 0.056 };

/** クロマー（カンボジアの 格子の 布）: 首に ふんわり まいて、はしを 2本 前へ。先は 赤と 白の ふさ。 */
function krama(a: PartArgs): Piece[] {
  const { t } = a;
  const tile = 0.0262;
  const [red, white] = [new Color(0, 0, 1), new Color(0.5, 0.5, 1)];
  const bands: P2[] = [
    [0.8, 0.84],
    [0.89, 0.965],
  ];
  const fringe = {
    n: detailNow() === "far" ? 3 : 6,
    long: 0.026,
    at: [red, white] as [Color, Color],
  };
  return [
    on(
      "body",
      [
        wrap(t, {
          y: 0.618,
          lift: 0.027,
          r: [0.027, 0.032],
          drop: 0.019,
          push: 0.015,
          folds: 2,
          deep: 0.2,
          twist: 2,
          tile,
          cols: 21,
          rows: 7,
        }),
        ...tail(t, {
          from: [0.03, 0.6],
          to: [0.066, 0.452],
          w: [0.026, 0.042],
          lift: 0.03,
          tile,
          fringe,
          bands,
        }),
        ...tail(t, {
          from: [0.012, 0.6],
          to: [-0.018, 0.424],
          w: [0.026, 0.043],
          lift: 0.037,
          tile,
          fringe,
          bands,
        }),
      ],
      { mat: weaveMaterial("krama", a.color) },
    ),
  ];
}
/** マフラー: 太い 編み目の 布を ぐるっと 1回。はしは 1本（白い 帯と ふさ）。 */
function scarf(a: PartArgs): Piece[] {
  const { t } = a;
  const tile = 0.0205;
  const lit = new Color(0.2, 0.0, 1.08);
  return [
    on(
      "body",
      [
        wrap(t, {
          y: 0.617,
          lift: 0.031,
          r: [0.031, 0.035],
          drop: 0.01,
          push: 0.01,
          folds: 2,
          deep: 0.09,
          twist: 1,
          tile,
        }),
        ...tail(t, {
          from: [0.034, 0.6],
          to: [0.05, 0.43],
          w: [0.034, 0.043],
          lift: 0.034,
          tile,
          bands: [
            [0.66, 0.74],
            [0.82, 0.9],
          ],
          fringe: { n: 6, long: 0.03, at: [lit, lit], r: 0.0062 },
        }),
      ],
      { mat: weaveMaterial("knit", a.color) },
    ),
  ];
}

/**
 * ストール: 首の 後ろから むねまで つながる 1まいの 布。左の 前から せなかを 回り、右の かたから むねを 横ぎって、
 * 左の かたの 前で 上に 重なる。ふさは 布の はしに ならぶ。
 */
function stole(a: PartArgs): Piece[] {
  const { t } = a;
  const tile = 0.052;
  // 下に 入る はじめの 角度・上に 重なる 終わりの 角度（下へ 行くほど 左へ）
  const from = 0.12;
  const to = (v: number) => TURN + lerp(0.12, 0.66, v ** 0.8);
  // フードの ある 服では、せなかの 布を フードの 上に かける
  const hood = a.over(Math.PI, 0.59) > 0.0255;
  const bag = curve([
    [0.47, 0.022],
    [0.505, 0.056],
    [0.59, 0.073],
    [0.655, 0.07],
  ]);
  const back = (turn: number, y: number) => {
    const q = onBody(t, turn, y, bag(y) * smoothstep(-Math.cos(turn), 0.1, 0.85));
    return Math.hypot(q.x, q.z);
  };
  const at = (u: number, v: number) => {
    const turn = lerp(from, to(v), u);
    const c = Math.cos(turn);
    const front = smoothstep(c, -0.1, 0.9);
    const over = 0.014 * smoothstep(turn, TURN - 1.4, TURN - 0.1);
    const low = lerp(0.524, c > 0 ? 0.44 : 0.462, Math.abs(c) ** 1.2) + 0.008 * Math.sin(turn);
    // えりの 所は 折り返して 太く
    const y = v < 0.06 ? 0.64 : lerp(0.646, low, v);
    const down = smoothstep(0.652 - y, 0, 0.088);
    const neck = onBody(t, turn, Math.max(0.614, y), (v < 0.06 ? 0.008 : 0.026) + over * 0.7);
    const e = 2.6;
    const deep = c > 0 ? 0.142 : 0.134;
    const wide = ((Math.abs(Math.sin(turn)) / 0.19) ** e + (Math.abs(c) / deep) ** e) ** (-1 / e);
    const p = neck.lerp(
      new Vector3(Math.sin(turn) * (wide + over), 0, c * (wide + over)),
      down ** 0.85,
    );
    const l = Math.hypot(p.x, p.z);
    // かたから ななめに 流れる ひだ
    const wave = 0.0075 * Math.sin(turn * 7 + v * 3.4) * smoothstep(v, 0.15, 0.8);
    p.multiplyScalar((l + wave) / l);
    if (hood && v >= 0.06) {
      const most = back(turn, y);
      if (l < most) p.multiplyScalar(most / Math.hypot(p.x, p.z));
    }
    p.y = y - 0.012 * front * smoothstep(v, 0, 0.3) * (1 - v);
    return p;
  };
  const cloth = grid(at, 36, 0, {
    vs: [0, 0.07, 0.16, 0.3, 0.46, 0.64, 0.82, 1],
    flip: true,
    rim: 0.009,
    rims: "u1v1",
    color: (p, u, v) =>
      new Color(
        (lerp(from, to(v), u) * 0.137) / tile,
        (v * 0.2) / tile + 0.2,
        (0.93 + 0.07 * Math.sin(lerp(from, to(v), u) * 7 + v * 3.4 + 0.4)) *
          (1 - 0.14 * smoothstep(p.y, 0.625, 0.655)),
      ),
  });
  // ふさ: 布と 同じ 色で、太く 短く
  const n = detailNow() === "far" ? 4 : 8;
  const fringe = Array.from({ length: n }, (_, i) => {
    const v = lerp(0.26, 0.985, i / (n - 1));
    const p = at(1, v);
    const out = p.clone().sub(at(0.985, v)).setY(0).normalize();
    return tube(
      (k) =>
        p
          .clone()
          .addScaledVector(out, -0.003 + 0.032 * k)
          .setY(p.y - 0.012 * k),
      (k) => [lerp(0.0052, 0.0072, k), 0.005],
      1,
      5,
      (q) => OUT(q),
      { color: () => new Color(0.4, 0.4, i % 2 ? 1 : 0.86), exact: true },
    );
  });
  return [on("body", [cloth, ...fringe], { mat: weaveMaterial("plaid", a.color, "#fff4dc") })];
}
/** バンダナ: 前で 三角。水玉と 白い ふち、うしろで 小さく 結ぶ。 */
function bandana(a: PartArgs): Piece[] {
  const { t } = a;
  const tile = 0.0235;
  const tri = (edge: boolean) =>
    grid(
      (u, v) => {
        const s = u * 2 - 1;
        const ang = s * 1.42 * (1 - 0.35 * v);
        // 下の ふちは まん中が とがる 三角
        const low = lerp(0.497, 0.602, Math.abs(s) ** 0.92);
        const [v0, v1] = edge ? [0.93, 1] : [0, 0.93];
        const k = lerp(v0, v1, v);
        const y = lerp(0.634, low, k);
        const x = Math.sin(ang) * lerp(0.095, 0.072, k);
        const h = Math.min(0.62, y);
        const flat = frontOf(t, x, h, 0);
        const cloth = above(a, Math.atan2(flat.x, flat.z), h, 0.02, { gap: 0.008 });
        const p = frontOf(t, x, h, cloth + 0.006 * Math.sin(k * Math.PI));
        p.y = y;
        p.z +=
          0.005 * Math.cos(s * 9) * k * (1 - Math.abs(s)) - 0.01 * smoothstep(Math.abs(s), 0.7, 1);
        return p;
      },
      14,
      edge ? 1 : 5,
      {
        flip: true,
        rim: edge ? 0.006 : 0,
        rims: "v1",
        color: (p) =>
          edge
            ? new Color(p.x / tile, 0, 2)
            : new Color(p.x / tile, p.y / tile, 1 - 0.1 * smoothstep(p.y, 0.61, 0.64)),
      },
    );
  const knot = onBody(t, Math.PI, 0.622, 0.024);
  return [
    on(
      "body",
      [
        // 首を まわる 巻いた 布
        tube(
          (v) => {
            const ang = v * TURN;
            const p = onBody(t, ang, 0.63, 0.013 + 0.005 * Math.max(0, Math.cos(ang)));
            p.y = 0.634 - 0.006 * Math.cos(ang);
            return p;
          },
          () => [0.0145, 0.012],
          20,
          6,
          OUT,
          {
            color: (p, u, v) =>
              new Color(
                (v * 0.62) / tile,
                (u * 0.085) / tile,
                0.9 + 0.1 * smoothstep(p.y, 0.62, 0.645),
              ),
          },
        ),
        tri(false),
        tri(true),
        ball(knot.toArray(), [0.017, 0.015, 0.012], 8, 6, { color: () => new Color(0, 0, 0.9) }),
        ...both(() =>
          tube(
            spline([
              [0.004, knot.y, knot.z],
              [0.026, knot.y - 0.016, knot.z - 0.008],
              [0.043, knot.y - 0.046, knot.z - 0.004],
            ]),
            (k) => [lerp(0.007, 0.0145, k), 0.004],
            3,
            5,
            OUT,
            { color: (p) => new Color(p.x / tile, p.y / tile, 0.95) },
          ),
        ),
      ],
      { mat: weaveMaterial("dots", a.color) },
    ),
  ];
}
/** ちょうネクタイ: ふっくら した サテン。まわりに 細い 帯。 */
function bowtie(a: PartArgs): Piece[] {
  const { t, color } = a;
  const [dark, lit] = [tone(color, 0.7), tone(color, 1.35)];
  const at = frontOf(t, 0, 0.604, 0.026);
  const m = new Matrix4().makeRotationX(-0.12).setPosition(0, 0.604, at.z);
  const loops = both(() =>
    ball([0.032, 0, 0], [0.033, 0.0295, 0.0165], 12, 8, {
      e: 0.82,
      bend: (p) => {
        const k = (p.x / 0.033 + 1) / 2;
        const f = 1 + 0.16 * Math.cos((p.y / 0.0295) * 7) * (1 - k);
        return new Vector3(p.x, p.y * lerp(0.36, 1.04, smoothstep(k, 0, 0.85)), p.z * f);
      },
      color: (p) =>
        mix(dark, color, smoothstep(p.x, 0.008, 0.03)).lerp(
          new Color(lit),
          0.55 * smoothstep(p.y, 0.002, 0.024) * smoothstep(p.x, 0.012, 0.034),
        ),
    }),
  );
  // スーツ（wear.ts が ネクタイを シャツの 色に して、前立てに 見せる）: 首の 帯は えりの 下・ボタン 2つ
  const suit = a.tie === a.shirt;
  const studs = [0.553, 0.517].map((y) => {
    const p = frontOf(t, 0, y, a.over(0, y) + 0.001);
    return ball([0, y, p.z], [0.0062, 0.0062, 0.003], 8, 3, { color: tone(a.shirt, 0.8) });
  });
  return [
    on("body", [
      ...[
        ...loops,
        ball([0, 0, 0.006], [0.0125, 0.0165, 0.0145], 9, 6, {
          e: 0.8,
          color: (p) => mix(dark, lit, smoothstep(p.y, -0.014, 0.016)),
        }),
      ].map((g) => place(g.scale(1.28, 1.24, 1.2), m)),
      ...(suit
        ? studs
        : [
            tube(
              (v) => {
                const p = onBody(t, v * TURN, 0.628, 0.011);
                p.y = 0.632 - 0.018 * smoothstep(Math.cos(v * TURN), 0.1, 1);
                return p;
              },
              () => [0.007, 0.0035],
              16,
              5,
              OUT,
              { color: dark },
            ),
          ]),
    ]),
  ];
}

// ── 下げる 物 ───────────────────────────────────────

/** 服の 上に 乗る 浮き: 薄い 服では base、厚い えりでは その 上。under = フードなど とても 厚い 所は、下へ かくれる。 */
const above = (
  { over }: PartArgs,
  ang: number,
  y: number,
  base: number,
  { gap = 0.0035, under = false } = {},
) => {
  const cloth = over(ang, y);
  const deep = cloth > 0.0255;
  return deep && under ? 0.006 : Math.max(base, cloth + gap + (deep ? 0.006 : 0));
};
/** 首の 後ろから、えりの 外を 通って、むねの 前の 点（横・高さ）まで（左だけ）。 */
function strapLine(a: PartArgs, [x, y]: P2, lift: number): (v: number) => Vector3 {
  const { t } = a;
  const side = (ang: number, h: number, base: number) =>
    onBody(t, ang, h, above(a, ang, h, base, { under: ang > 1.5 })).toArray();
  const chestAt = (k: number, up: number) => {
    const [px, py] = [lerp(x, 0.066, k), lerp(y, 0.6, k ** 0.95)];
    const flat = frontOf(t, px, py, 0);
    return frontOf(t, px, py, above(a, Math.atan2(flat.x, flat.z), py, lift + up)).toArray();
  };
  return spline([
    side(Math.PI, 0.642, 0.018),
    side(2.35, 0.643, 0.019),
    side(1.6, 0.643, 0.022),
    side(1.32, 0.637, 0.024),
    side(1.02, 0.628, lift + 0.004),
    chestAt(0.75, 0.0045),
    chestAt(0.38, 0.002),
    frontOf(t, x, y, lift).toArray(),
  ]);
}
/** 平たい ひも（左右）。 */
const straps = (a: PartArgs, to: P2, lift: number, wide: number, color: Paint, thick = 0.0024) =>
  both(() =>
    tube(
      strapLine(a, to, lift),
      () => [wide, thick],
      10,
      4,
      (p) => new Vector3(p.x * 0.8, 0.02, p.z),
      { color, square: 3 },
    ),
  );
/** 首から 下げる ひもだけ（入館証。カードは 場面が 絵つきで 出す）。to = ひもの 先、lift = その 浮き。 */
export const neckStraps = (
  t: Torso,
  over: PartArgs["over"],
  to: P2,
  lift: number,
  color: string,
): BufferGeometry[] => straps({ t, over } as PartArgs, to, lift, 0.0075, color);
/** むねの 前の 物を 置く 行列（まん中の 高さ・浮き）。体の 丸みに 合わせて 少し 上を 向く。 */
const chest = (t: Torso, y: number, lift: number, tilt = 0) =>
  new Matrix4()
    .makeRotationZ(tilt)
    .premultiply(new Matrix4().makeRotationX(-0.05))
    .setPosition(0, y, frontOf(t, 0, y, lift).z);
/** 角の 丸い 板（前へ high）。 */
const slab = (
  w: number,
  h: number,
  n: number,
  high: number,
  color: Paint,
  back = 0.004,
  sides = 18,
) =>
  grid(
    (() => {
      const line = rounded(w, h, n, undefined, sides);
      const rows: P2[] = [
        [0.96, -back],
        [1, -back * 0.4],
        [1, high * 0.7],
        [0.955, high],
        [0, high],
      ];
      return (u: number, v: number) => {
        const p = line[Math.round(u * line.length) % line.length]!;
        const [k, z] = rows[Math.round(v * 4)]!;
        return new Vector3(p[0] * k, p[1] * k, z);
      };
    })(),
    rounded(w, h, n, undefined, sides).length,
    4,
    { loop: true, flip: true, exact: true, color },
  );
/** 平たい 丸の 印（板の 上に はる）。 */
const dot = (x: number, y: number, w: number, h: number, z: number, color: string) =>
  disc((p, q) => new Vector3(x + p, y + q, z), [w, h], color, { round: 9, rings: 1 });
/** 平たい 四角の 印（板の 上に はる）。 */
const label = (x: number, y: number, w: number, h: number, z: number, color: string) =>
  grid((u, v) => new Vector3(x + (u * 2 - 1) * w, y + (v * 2 - 1) * h, z), 1, 1, { color });

/** 社員証: 首ひも・金具・白い カード（写真の 形と 線だけ。文字は 入れない）。 */
function lanyard(a: PartArgs): Piece[] {
  const { t, color } = a;
  const m = chest(t, 0.4225, 0.0235, 0.05);
  const card = [
    slab(0.0375, 0.0495, 7, 0.0055, "#dfe9f2"),
    slab(0.0342, 0.0462, 8, 0.0068, "#ffffff", 0, 12),
    // 上の 帯は ひもと 同じ 色
    label(0, 0.0335, 0.0318, 0.0085, 0.0074, color),
    // 写真: 水色の 地・髪・顔・服
    label(-0.0115, 0.005, 0.0165, 0.0165, 0.0074, "#bfe3f5"),
    dot(-0.0115, 0.0098, 0.0082, 0.0088, 0.0078, "#5a4033"),
    dot(-0.0115, 0.0072, 0.0068, 0.0066, 0.0084, "#f6cda4"),
    label(-0.0115, -0.0078, 0.0105, 0.0037, 0.008, "#3d5878"),
    // 名前の 所の 線
    label(0.0195, 0.0125, 0.0095, 0.0026, 0.0074, "#8b98a8"),
    label(0.018, 0.0035, 0.008, 0.0019, 0.0074, "#c3ccd6"),
    label(0.0195, -0.0045, 0.0095, 0.0019, 0.0074, "#c3ccd6"),
    label(-0.002, -0.0215, 0.026, 0.0024, 0.0074, "#c3ccd6"),
    label(-0.008, -0.031, 0.02, 0.0024, 0.0074, "#c3ccd6"),
    // 金具
    place(
      slab(0.0075, 0.0105, 4, 0.005, "#c9d2dc", 0.004, 8),
      new Matrix4().makeTranslation(0, 0.0545, 0.002),
    ),
    ball([0, 0.0685, 0.003], [0.0085, 0.0085, 0.0065], 7, 4, { color: "#e4eaf0" }),
  ].map((g) => place(g, m));
  return [on("body", [...straps(a, [0.0035, 0.492], 0.023, 0.0082, color), ...card])];
}
/** ネックレス: 大きい 玉が ならぶ。まん中に しずくの 宝石。 */
function necklace(a: PartArgs): Piece[] {
  const { t, color } = a;
  const N = 13;
  const lit = tone(color, 1.2);
  const beads = Array.from({ length: N }, (_, i) => {
    const s = (i / (N - 1)) * 2 - 1;
    const ang = s * 1.95;
    const y = lerp(0.566, 0.644, Math.abs(s) ** 1.5);
    const p = onBody(
      t,
      ang,
      Math.min(y, 0.628),
      above(a, ang, y, 0.0135, { gap: 0.006, under: Math.abs(ang) > 1.5 }),
    );
    const r = lerp(0.0142, 0.0104, Math.abs(s));
    return ball([p.x, y, p.z], [r, r, r], 6, 4, {
      color: (q) => mix(tone(color, 0.86), lit, smoothstep(q.y, -r, r * 0.6)),
    });
  });
  const m = chest(t, 0.539, 0.0215);
  const drop = (k: number) =>
    rounded(0.0165 * k, 0.0205 * k, 2, (x, y) => [x * (1 - 0.34 * Math.max(0, y)), y * 1.05], 13);
  return [
    on("body", [
      ...beads,
      place(puff(drop(1.28), 0.0075, "#edb93c", { rows: 2 }), m),
      place(
        puff(drop(0.95), 0.0085, (p) => mix("#1f9fb0", "#8ff0e4", smoothstep(p.y, -0.016, 0.016)), {
          rows: 2,
        }),
        m.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.004)),
      ),
      ball([0, 0.5665, m.elements[14]! + 0.001], [0.0068, 0.0068, 0.005], 6, 4, {
        color: "#edb93c",
      }),
    ]),
  ];
}
/** 首の ヘッドホン: うしろを 回る 帯と、かたの 前に 向かい合う 大きい 耳あて。 */
function neckHeadphones(a: PartArgs): Piece[] {
  const { t, color } = a;
  const pad = "#3c3f4a";
  const cup = () => {
    const p = onBody(t, 38 * RAD, 0.6, 0.05);
    p.y = 0.596;
    // 耳あての 向き（内がわの 前へ）
    const m = new Matrix4()
      .makeRotationY(-0.62)
      .premultiply(new Matrix4().makeRotationX(-0.3))
      .setPosition(p);
    // rows = [大きさの 倍率, 前への 高さ]（重なって 見えない 面は 作らない）
    const turned = (r: number, rows: P2[], paint: Paint) =>
      place(
        grid(
          (u, v) => {
            const [k, z] = rows[Math.round(v * (rows.length - 1))]!;
            return new Vector3(Math.sin(u * TURN) * r * k, Math.cos(u * TURN) * r * 1.12 * k, z);
          },
          fine(11),
          rows.length - 1,
          { loop: true, flip: true, exact: true, color: paint },
        ),
        m,
      );
    return [
      turned(
        0.041,
        [
          [0.78, -0.029],
          [1, -0.022],
          [1, -0.012],
          [0.85, -0.006],
        ],
        pad,
      ),
      turned(
        0.0395,
        [
          [0.86, -0.0085],
          [1, -0.002],
          [0.97, 0.009],
          [0.78, 0.0145],
          [0.5, 0.0155],
        ],
        (q) => mix(tone(color, 0.86), color, smoothstep(q.y, 0.565, 0.615)),
      ),
      turned(
        0.0255,
        [
          [1, 0.012],
          [0.92, 0.0185],
          [0.6, 0.019],
        ],
        "#ff8a5c",
      ),
      turned(
        0.017,
        [
          [1, 0.017],
          [0.85, 0.0215],
          [0, 0.022],
        ],
        color,
      ),
    ];
  };
  return [
    on("body", [
      ...both(() => join(cup())),
      tube(
        (v) => {
          const ang = lerp(40, 320, v) * RAD;
          const back = 0.5 - 0.5 * Math.cos(ang);
          const p = onBody(t, ang, 0.612, 0.037 + 0.004 * back);
          p.y = 0.61 + 0.03 * back;
          return p;
        },
        (v) => {
          const mid = 1 - (2 * v - 1) ** 2;
          return [lerp(0.0085, 0.0155, mid), lerp(0.005, 0.009, mid)];
        },
        14,
        6,
        OUT,
        {
          color: (_, u, v) =>
            Math.abs(2 * v - 1) > 0.72 ? new Color("#b9c2cc") : mix(tone(color, 0.9), color, u),
          square: 2.6,
        },
      ),
    ]),
  ];
}
/** カメラ: 革の ひもと、銀と こい 色の 2色の 体。大きい レンズ。 */
function camera(a: PartArgs): Piece[] {
  const { t, color } = a;
  const m = chest(t, 0.432, 0.034);
  const at = (g: BufferGeometry, x: number, y: number, z: number) =>
    place(g, m.clone().multiply(new Matrix4().makeTranslation(x, y, z)));
  const silver: Paint = (p) => mix("#b7c0ca", "#f4f7fa", smoothstep(p.y, -0.03, 0.03));
  const barrel = (r: number, z0: number, z1: number, color2: Paint, inner = 0.78) =>
    grid(
      (u, v) => {
        const rows: P2[] = [
          [1, z0],
          [1, z1 - 0.002],
          [0.95, z1],
          [inner, z1],
          [inner, z1 - 0.004],
        ];
        const [k, z] = rows[Math.round(v * 4)]!;
        return new Vector3(Math.sin(u * TURN) * r * k, Math.cos(u * TURN) * r * k, z);
      },
      fine(11),
      4,
      { loop: true, flip: true, exact: true, color: color2 },
    );
  return [
    on("body", [
      ...straps(a, [0.047, 0.466], 0.026, 0.0058, "#a8683c"),
      at(slab(0.0565, 0.0365, 6, 0.017, silver, 0.017, 10), 0, 0, 0),
      at(slab(0.058, 0.0215, 9, 0.0182, color, 0.0165, 10), 0, -0.004, 0),
      // のぞく 窓の 出っぱり・ボタン・ダイヤル
      at(slab(0.019, 0.011, 5, 0.0145, silver, 0.012, 8), 0, 0.038, 0),
      at(
        ball([0, 0, 0], [0.0085, 0.006, 0.0085], 8, 4, { color: "#f0603f" }),
        0.038,
        0.0385,
        0.002,
      ),
      at(
        ball([0, 0, 0], [0.0105, 0.0055, 0.0105], 7, 3, { color: "#8d97a3", e: 0.5 }),
        -0.036,
        0.038,
        0.002,
      ),
      at(label(0, 0, 0.0062, 0.0042, 0.002, "#ffe9a8"), -0.038, 0.0285, 0.0172),
      // レンズの 筒
      at(barrel(0.0285, 0.012, 0.027, silver, 0.86), 0, -0.003, 0),
      at(barrel(0.0245, 0.02, 0.0345, "#34363f"), 0, -0.003, 0),
      at(
        ball([0, 0, 0], [0.0195, 0.0195, 0.0075], 9, 4, {
          color: (p) => mix("#1c2c54", "#5aa6e8", smoothstep(p.y - p.x, -0.012, 0.024)),
        }),
        0,
        -0.003,
        0.0285,
      ),
      at(dot(0, 0, 0.0052, 0.0042, 0, "#ffffff"), -0.0075, 0.0055, 0.0358),
    ]),
  ];
}
/** 旅行の まくら: 首を つつむ U の 字。やわらかく 太く、前を ベルトで とめる。 */
function pillow(a: PartArgs): Piece[] {
  const { t, color } = a;
  const lit = tone(color, 1.5);
  const open = 15 * RAD;
  // 切り口の 角度。外がわの まん中に、ふちどりの 帯（色の さかいは 点を 2つ 重ねる）
  const n = fine(9);
  const cut = [
    0.13,
    ...Array.from({ length: n + 1 }, (_, i) => lerp(0.13, TURN - 0.13, i / n)),
    TURN - 0.13,
    TURN + 0.13,
  ];
  const at = (ang: number, b: number, fat: number) => {
    // 前の 両はしは 少し 下がる
    const back = 0.5 - 0.5 * Math.cos(ang);
    const p = onBody(t, ang, 0.61, 0.043 + Math.cos(b) * fat * 0.94);
    p.y = 0.598 + 0.021 * smoothstep(back, 0, 0.6) + Math.sin(b) * fat;
    return p;
  };
  const rows = fine(23);
  const strap = (s: number) => at(s * (open + 0.13), 0.1, 0.0475);
  const [p, q] = [strap(-1), strap(1)];
  return [
    on("body", [
      grid(
        (u, v) => {
          const s = 2 * v - 1;
          const ang = Math.PI + s * (Math.PI - open);
          // 両はしは 玉の ように 丸く
          const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(s) - 0.87) / 0.13) ** 2.3));
          const b = cut[Math.round(u * (cut.length - 1))]!;
          const line = Math.round(u * (cut.length - 1)) > n + 1 ? 1.035 : 1;
          return at(ang, b, 0.0475 * end * line);
        },
        cut.length - 1,
        0,
        {
          flip: true,
          exact: true,
          // 両はしの 玉は 細かく
          vs: Array.from({ length: rows + 1 }, (_, i) => {
            const x = (2 * i) / rows - 1;
            return 0.5 + 0.5 * Math.sign(x) * (1 - (1 - Math.abs(x)) ** 1.7);
          }),
          color: (_, u) => {
            const i = Math.round(u * (cut.length - 1));
            return i > n + 1
              ? new Color(lit)
              : new Color(color).multiplyScalar(1 - 0.12 * smoothstep(-Math.sin(cut[i]!), 0.1, 1));
          },
        },
      ),
      // 前の ベルトと 留め具
      tube(
        (v) =>
          p
            .clone()
            .lerp(q, v)
            .add(new Vector3(0, 0, 0.012 * (1 - (2 * v - 1) ** 2))),
        () => [0.0105, 0.0036],
        4,
        5,
        () => new Vector3(0, 0, 1),
        { color: tone(color, 0.62), square: 3 },
      ),
      ball([0, p.y, p.z + 0.013], [0.0165, 0.0125, 0.0075], 9, 5, { color: "#ffd45e", e: 0.75 }),
    ]),
  ];
}
/** 金メダル: 太い リボン（まん中に 白い 線）と、星の うき出た 大きい メダル。 */
function medal(a: PartArgs): Piece[] {
  const { t, color } = a;
  const m = chest(t, 0.44, 0.024);
  const r = 0.0395;
  const at = (g: BufferGeometry, y: number, z: number) =>
    place(g, m.clone().multiply(new Matrix4().makeTranslation(0, y, z)));
  // ひもの まん中の 白い 線（表だけ）
  const line = strapLine(a, [0.0095, 0.497], 0.0225);
  const ribbon = both(() =>
    grid(
      (u, v) => {
        const p = line(v);
        const d = line(Math.min(1, v + 0.01)).sub(line(Math.max(0, v - 0.01)));
        const n = new Vector3(p.x * 0.8, 0.02, p.z).normalize();
        const s = new Vector3().crossVectors(d, n).normalize();
        n.crossVectors(s, d).normalize();
        return p.addScaledVector(s, (u * 2 - 1) * 0.0042).addScaledVector(n, 0.0029);
      },
      1,
      12,
      { color: "#fff8ec" },
    ),
  );
  const gold: Paint = (p) => mix("#d9921f", "#ffdc63", smoothstep(p.y + p.x * 0.4, -0.03, 0.03));
  return [
    on("body", [
      ...straps(a, [0.0095, 0.497], 0.0225, 0.0135, color, 0.0022),
      ...ribbon,
      at(slab(0.0165, 0.0072, 5, 0.0065, gold, 0.004, 10), 0.0445, 0),
      // ふちの 高い 円ばん
      place(
        grid(
          (u, v) => {
            const rows: P2[] = [
              [0.97, -0.004],
              [1, 0.004],
              [0.95, 0.0095],
              [0.86, 0.0095],
              [0.81, 0.0062],
              [0, 0.0062],
            ];
            const [k, z] = rows[Math.round(v * 5)]!;
            return new Vector3(Math.sin(u * TURN) * r * k, Math.cos(u * TURN) * r * k, z);
          },
          fine(20),
          5,
          { loop: true, flip: true, color: gold, exact: true },
        ),
        m,
      ),
      at(
        puff(
          star(0.0255, 0.54),
          0.0068,
          (p) => mix("#f0ab2c", "#fff0a0", smoothstep(p.y, -0.018, 0.02)),
          { rows: 2 },
        ),
        0,
        0.0058,
      ),
    ]),
  ];
}
/** ふえ: ひもと、丸い 体の ホイッスル。 */
function whistle(a: PartArgs): Piece[] {
  const { t, color } = a;
  const m = chest(t, 0.452, 0.036, -0.22).scale(new Vector3(1.35, 1.35, 1.15));
  const at = (g: BufferGeometry, x: number, y: number, z: number) =>
    place(g, m.clone().multiply(new Matrix4().makeTranslation(x, y, z)));
  const body: Paint = (p) => mix("#f08a1c", "#ffd34d", smoothstep(p.y, -0.022, 0.02));
  // 横から 見た 形: 丸い 体と、左へ のびる 口
  const line = rounded(
    1,
    1,
    2,
    (x, y) => {
      const k = Math.max(0, -x);
      return y > 0
        ? [x * 0.0235 - 0.036 * k ** 1.6, y * 0.0225 + (0.0225 * k ** 2 - 0.0225 * k * y) * 0.92]
        : [x * 0.0235 - 0.036 * k ** 3.2, y * 0.0225 * (1 - 0.0 * k) + 0.012 * k ** 3.2];
    },
    24,
  );
  return [
    on("body", [
      ...straps(a, [0.0035, 0.516], 0.0245, 0.0058, color, 0.0042),
      ball([0, 0.5065, m.elements[14]! - 0.004], [0.0085, 0.0085, 0.0065], 7, 5, {
        color: "#d6dde5",
      }),
      at(puff(line, 0.0165, body, { back: 0.014, rows: 3 }), 0.004, 0, 0),
      // 音の 出る 穴と、横の 丸い かざり
      at(slab(0.0115, 0.0045, 4, 0.0015, "#7a3d12", 0, 10), -0.021, 0.0125, 0.0135),
      at(
        puff(rounded(0.0125, 0.0125, 2, undefined, 14), 0.0035, "#fff3cf", { rows: 2 }),
        0.005,
        -0.001,
        0.0145,
      ),
      at(
        ball([0, 0, 0], [0.0055, 0.0085, 0.0045], 7, 4, { color: "#d6dde5" }),
        0.004,
        0.027,
        0.002,
      ),
    ]),
  ];
}

export const NECKWEAR: PartTable<NeckwearStyle> = {
  krama: { make: krama, clear: WRAP },
  scarf: { make: scarf, clear: { ...WRAP, out: 0.064 } },
  stole: { make: stole, clear: { y: [0.46, 0.64], out: 0.064 } },
  bandana: { make: bandana, clear: { y: [0.6, 0.64], out: 0.03 } },
  bowtie: { make: bowtie },
  lanyard: { make: lanyard },
  necklace: { make: necklace },
  neckHeadphones: { make: neckHeadphones, clear: { y: [0.57, 0.64], out: 0.062 } },
  camera: { make: camera },
  pillow: { make: pillow, clear: { y: [0.56, 0.64], out: 0.084 } },
  medal: { make: medal },
  whistle: { make: whistle },
};
