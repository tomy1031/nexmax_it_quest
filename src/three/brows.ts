import type { EyebrowStyle, HairStyle } from "@/lib/store";
import { lightOf, mix, times } from "@/three/avatar/face/ink";

/**
 * まゆの 形。線を プログラムで 描く（はじめの 絵は「たれまゆ」と「きりっ」の 向きが 逆で、太さも ばらばらだった。
 * tomy さん 2026-12-22「垂れ眉が垂れていない」）。
 *
 * 点は [外がわへ, 上へ]。目の まん中の 真上が 0 で、内がわの はしが -1、外がわの はしが +1（まゆの 長さの 半分が 1）。
 * 左右の まゆは 同じ 形を 鏡に うつして 描くので、内と 外は 入れかわらない（tests/brows.test.ts）。
 */
type Point = [out: number, up: number];
interface BrowShape {
  /** curve: 内がわの はし・山・外がわの はし（2次の 曲線）。zigzag: 折れ線。 */
  kind: "curve" | "zigzag" | "block" | "dot" | "band";
  points: Point[];
  /** 線の 太さ（1 が ふつう）。 */
  weight: number;
  /** はしの 細さ（1 で 太い まま）。 */
  ends?: [inner: number, outer: number];
  /** 置く 高さの ちがい（顔の 絵の 高さに 対する わりあい。上が +）。 */
  lift?: number;
  /** すきま（内がわ 0 〜 外がわ 1 の どこから どこまで）。 */
  gap?: [from: number, to: number];
}

export const BROW_SHAPES: Record<EyebrowStyle, BrowShape> = {
  // ちょん: 内がわに よった、短い ひと筆（外が 少し 下がる）
  chon: {
    kind: "curve",
    points: [
      [-0.72, 0.1],
      [-0.36, 0.34],
      [0.02, -0.02],
    ],
    weight: 1.9,
    ends: [0.9, 0.7],
  },
  // ── ふつう ──
  // ほそい・みじかい・まるい・りりしい（太さが 外へ しぼむ）
  thin: {
    kind: "curve",
    points: [
      [-0.92, -0.2],
      [0.02, 0.7],
      [0.94, -0.24],
    ],
    weight: 0.62,
    ends: [0.7, 0.5],
  },
  short: {
    kind: "curve",
    points: [
      [-0.5, -0.02],
      [0, 0.26],
      [0.54, -0.1],
    ],
    weight: 1.75,
    ends: [0.9, 0.8],
  },
  round: {
    kind: "curve",
    points: [
      [-0.74, -0.34],
      [0, 1.04],
      [0.78, -0.4],
    ],
    weight: 1.55,
    ends: [0.92, 0.88],
  },
  strong: {
    kind: "curve",
    points: [
      [-0.94, -0.34],
      [0.3, 0.7],
      [0.98, 0.16],
    ],
    weight: 1.9,
    ends: [0.9, 0.5],
  },
  // やさしい: ひくい まるい 弓
  soft: {
    kind: "curve",
    points: [
      [-0.86, -0.14],
      [0.02, 0.62],
      [0.9, -0.2],
    ],
    weight: 1,
    ends: [0.75, 0.55],
  },
  // ふとめ: 太くて 短い 弓
  thick: {
    kind: "curve",
    points: [
      [-0.84, -0.08],
      [0, 0.42],
      [0.86, -0.14],
    ],
    weight: 2.1,
    ends: [0.86, 0.66],
  },
  // まっすぐ: 横に 1本
  straight: {
    kind: "curve",
    points: [
      [-1, 0],
      [0, 0.02],
      [1, 0],
    ],
    weight: 1.12,
    ends: [0.9, 0.8],
  },
  // たれまゆ: 内がわが 高く、外がわへ 下がる
  gentle: {
    kind: "curve",
    points: [
      [-0.9, 0.42],
      [0.22, 0.52],
      [0.98, -0.62],
    ],
    weight: 1.08,
    ends: [0.72, 0.62],
  },
  // あげまゆ: 高い 山
  arch: {
    kind: "curve",
    points: [
      [-0.9, -0.42],
      [0.12, 1.5],
      [0.92, -0.46],
    ],
    weight: 0.98,
    ends: [0.7, 0.45],
    lift: 0.008,
  },
  // きりっ: 内がわが 低く、外がわへ 上がる（怒って 見えない ゆるい 角度）
  sharp: {
    kind: "curve",
    points: [
      [-0.94, -0.32],
      [0.2, 0.22],
      [1, 0.32],
    ],
    weight: 1.18,
    ends: [0.95, 0.4],
  },

  // ── おもしろい 6つ（tomy さん 2026-12-22「もう少し個性的なものもあってもいいかも」） ──
  // つながりまゆ: 鼻の 上で つながった 1本の 太い 帯。点は [顔の まん中から, 上へ]（目の まん中が 1）
  tsunagari: {
    kind: "band",
    points: [
      [0, -0.3],
      [0.9, 0.42],
      [1.5, -0.42],
    ],
    weight: 3.5,
    ends: [0.86, 0.6],
    lift: 0.01,
  },
  // ごくぶと: 角の まるい 四角
  gokubuto: {
    kind: "block",
    points: [
      [-0.94, -0.06],
      [0.94, 0.06],
    ],
    weight: 3.5,
    lift: 0.008,
  },
  // まろまゆ: おでこの 高い 所の まるい 点
  maro: { kind: "dot", points: [[-0.06, 0]], weight: 3.4, lift: 0.02 },
  // ハの字: 大きく 下がる
  hachi: {
    kind: "curve",
    points: [
      [-0.84, 0.78],
      [0.1, 0.32],
      [1.04, -0.82],
    ],
    weight: 1.9,
    ends: [0.95, 0.65],
    lift: 0.003,
  },
  // いなずま: ぎざぎざ
  inazuma: {
    kind: "zigzag",
    points: [
      [-1, -0.34],
      [-0.26, 0.42],
      [0.02, -0.26],
      [1.06, 0.6],
    ],
    weight: 1.45,
    ends: [1, 0.4],
  },
  // きれこみ: ななめに 上がる まゆの、外がわに すきまが 1つ
  kirekomi: {
    kind: "curve",
    points: [
      [-0.98, -0.4],
      [0.1, 0.24],
      [1.04, 0.12],
    ],
    weight: 1.75,
    ends: [0.95, 0.6],
    gap: [0.56, 0.71],
  },
};

/** 表情の ときの まゆの 動き。形は 選んだ まま、高さと かたむきだけ 変える。 */
export interface BrowMove {
  /** 上へ（顔の 絵の 高さに 対する わりあい）。[見る人の 左, 右] */
  lift: [number, number];
  /** 内がわを 上げる 角度（ラジアン）。マイナスは 外がわを 上げる。 */
  innerUp: [number, number];
}

const REST: BrowMove = { lift: [0, 0], innerUp: [0, 0] };
export const BROW_MOVES: Record<string, BrowMove> = {
  happy: { lift: [0.006, 0.006], innerUp: [0, 0] },
  surprised: { lift: [0.017, 0.017], innerUp: [0, 0] },
  // 考える: 片方だけ 上げる（両方 ななめに すると 困った 顔に 見える）
  thinking: { lift: [-0.004, 0.017], innerUp: [-0.1, 0] },
  troubled: { lift: [0.004, 0.004], innerUp: [0.36, 0.36] },
  tired: { lift: [-0.002, -0.002], innerUp: [0.3, 0.3] },
  tasty: { lift: [0.008, 0.008], innerUp: [0, 0] },
};

/** まゆの 長さの 半分と、線の 太さ（顔の 絵の 高さに 対する わりあい）。 */
const HALF = 0.049;
const LINE = 0.0142;

/** 線の 上の 点。t は 0 が 内がわ、1 が 外がわ。 */
export function browPoint(style: EyebrowStyle, t: number): Point {
  const { kind, points } = BROW_SHAPES[style];
  if (kind === "curve" || kind === "band") {
    const [a, b, c] = points as [Point, Point, Point];
    const k = 1 - t;
    return [
      k * k * a[0] + 2 * k * t * b[0] + t * t * c[0],
      k * k * a[1] + 2 * k * t * b[1] + t * t * c[1],
    ];
  }
  if (points.length < 2) return points[0]!;
  // 折れ線は、横の 長さで 進む
  const first = points[0]![0];
  const x = first + (points.at(-1)![0] - first) * t;
  const i = Math.max(
    1,
    points.findIndex((p) => p[0] >= x - 1e-9),
  );
  const [p, q] = [points[i - 1]!, points[i]!];
  return [x, p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])];
}

/** まゆの 色。髪の 色を 少し こくする。明るい 髪は、はだを 暗くした 色を まぜて、いつも はだより 暗く する（白い 髪・こい はだでも 見える）。
 * 髪の 色が ない 古い 保存でも、顔が 描けなく ならない ように こげ茶に する。 */
export function browColor(hair: string | undefined, skin = "#fde5d0"): string {
  const own = hair ?? "#4a3326";
  const light = Math.min(1, Math.max(0, (lightOf(own) / 255 - 0.45) / 0.35));
  const base = times(own, 0.85 - 0.3 * light);
  const dark = times(skin, 0.36);
  // はだの 明るさの 56% より 暗く なるまで まぜる
  const over = (lightOf(base) - lightOf(skin) * 0.56) / (lightOf(base) - lightOf(dark));
  return mix(base, dark, lightOf(base) > lightOf(dark) ? Math.max(0.3 * light, over) : 0);
}

/**
 * 前髪が まゆの 半分を かくす 髪では、まゆを 目の 方へ 下げて 内へ よせる（[下へ, 内へ] mm）。
 * 内がわの 短い はしだけが 残ると、こまった 顔に 見える。髪の 形を 変えたら はかり直す（前髪と まゆの 重なりが 1割より 少なく なる 量）。
 */
export const BROW_TUCK: Partial<Record<HairStyle, readonly [down: number, inward: number]>> = {
  side: [5, 0],
  center: [13, 3],
  pixie: [12, 9],
  bowl: [9, 0],
  wavy: [11, 0],
  curtain: [12, 9],
  shaggy: [10, 0],
  catbuns: [13, 3],
  hime: [10, 0],
  osage: [11, 0],
};

interface Dot {
  x: number;
  y: number;
  r: number;
}

/** まるい はしの、太さが なめらかに 変わる 線。skip（0〜1）の 所は 描かず、まっすぐ 切る。 */
function strokeDots(ctx: CanvasRenderingContext2D, dots: Dot[], skip?: [number, number]) {
  const last = dots.length - 1;
  const cap = (p: Dot) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  };
  /** 点 k の 所の 線の ふち。向きは i から j へ 進む 線に 直角。 */
  const edge = (k: number, i: number, j: number, side: number) => {
    const [at, p, q] = [dots[k]!, dots[i]!, dots[j]!];
    const w = (at.r * side) / (Math.hypot(q.x - p.x, q.y - p.y) || 1);
    return [at.x - (q.y - p.y) * w, at.y + (q.x - p.x) * w] as const;
  };
  if (skip) {
    // すきまの 左右を、それぞれ 1つの 形で ぬる（つなぎの 線が 見えない）
    const near = (k: number, side: number) =>
      edge(k, Math.max(0, k - 1), Math.min(last, k + 1), side);
    const a = Math.floor(skip[0] * last);
    const b = Math.ceil(skip[1] * last);
    for (const [from, to] of [
      [0, a],
      [b, last],
    ] as const) {
      ctx.beginPath();
      for (let k = from; k <= to; k++) ctx.lineTo(...near(k, 1));
      for (let k = to; k >= from; k--) ctx.lineTo(...near(k, -1));
      ctx.closePath();
      ctx.fill();
    }
    cap(dots[0]!);
    cap(dots[last]!);
    return;
  }
  for (let k = 0; k < last; k++) {
    ctx.beginPath();
    ctx.moveTo(...edge(k, k, k + 1, 1));
    ctx.lineTo(...edge(k + 1, k, k + 1, 1));
    ctx.lineTo(...edge(k + 1, k, k + 1, -1));
    ctx.lineTo(...edge(k, k, k + 1, -1));
    ctx.closePath();
    ctx.fill();
  }
  dots.forEach(cap);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * 左右の まゆを 描く（3D の 顔と、選ぶ ボタンの 両方が これを 使う）。
 * cx は 顔の まん中、y は まゆの 高さ、gap は まん中から 目までの 長さ、H は 顔の 絵の 高さ。
 */
export function drawBrowPair(
  ctx: CanvasRenderingContext2D,
  style: EyebrowStyle,
  color: string,
  cx: number,
  y: number,
  gap: number,
  H: number,
  expr = "normal",
) {
  const id: EyebrowStyle = style in BROW_SHAPES ? style : "soft";
  const shape = BROW_SHAPES[id];
  const move = BROW_MOVES[expr] ?? REST;
  const half = H * HALF;
  const line = (H * LINE * shape.weight) / 2;
  const [inner, outer] = shape.ends ?? [1, 1];
  const width = (t: number) => {
    const end = t < 0.5 ? inner : outer;
    return line * (end + (1 - end) * Math.sin(t * Math.PI));
  };
  const base = y - H * (shape.lift ?? 0);
  ctx.save();
  ctx.fillStyle = color;

  if (shape.kind === "band") {
    // 左の はしから 右の はしまで、まん中を またいで 1回で 描く（つなぎ目を 作らない）
    const steps = 48;
    const reach = shape.points[2]![0];
    const dots = Array.from({ length: steps + 1 }, (_, k) => {
      const u = -reach + (2 * reach * k) / steps;
      // まん中の 近くも なめらかに（|u| の 角を まるくする）
      const a = Math.sqrt(u * u + 0.02);
      const right = smooth(-0.6, 0.6, u);
      const lift = move.lift[0] + (move.lift[1] - move.lift[0]) * right;
      const tilt = move.innerUp[0] + (move.innerUp[1] - move.innerUp[0]) * right;
      const t = Math.min(1, a / reach);
      const up = browPoint(id, bandT(shape.points, t))[1] * half;
      return {
        x: cx + u * gap,
        y: base - up - H * lift - Math.tan(tilt) * (1 - a) * gap,
        r: width(0.5 + t / 2) * (1 - (1 - inner) * Math.exp(-((u / 0.3) ** 2))),
      };
    });
    strokeDots(ctx, dots);
    ctx.restore();
    return;
  }

  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    ctx.save();
    ctx.translate(cx + side * gap, base - H * move.lift[i]);
    // ここから 先は、x の プラスが いつも 外がわ
    ctx.scale(side, 1);
    ctx.rotate(move.innerUp[i]);
    if (shape.kind === "dot") {
      ctx.beginPath();
      ctx.ellipse(shape.points[0]![0] * half, 0, line * 1.16, line, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape.kind === "block") {
      const [a, b] = shape.points as [Point, Point];
      ctx.rotate(-Math.atan2(b[1] - a[1], b[0] - a[0]));
      ctx.beginPath();
      ctx.roundRect(a[0] * half, -line, (b[0] - a[0]) * half, line * 2, line * 0.62);
      ctx.fill();
    } else {
      const steps = shape.gap ? 40 : 24;
      const ts = Array.from({ length: steps + 1 }, (_, k) => k / steps);
      // 折れ線は 角の 点だけを つなぐ（角が まるく ならない）
      const at =
        shape.kind === "zigzag"
          ? shape.points.map(
              (p) => (p[0] - shape.points[0]![0]) / (shape.points.at(-1)![0] - shape.points[0]![0]),
            )
          : ts;
      strokeDots(
        ctx,
        at.map((t) => {
          const [u, v] = browPoint(id, t);
          return { x: u * half, y: -v * half, r: width(t) };
        }),
        shape.gap,
      );
    }
    ctx.restore();
  }
  ctx.restore();
}

/** 帯の 曲線で、横の 位置（0〜1）に 当たる t を さがす。 */
function bandT(points: Point[], x: number): number {
  const [a, b, c] = points as [Point, Point, Point];
  const want = x * c[0];
  const qa = a[0] - 2 * b[0] + c[0];
  const qb = 2 * (b[0] - a[0]);
  if (Math.abs(qa) < 1e-6) return want / qb;
  return Math.min(1, Math.max(0, (-qb + Math.sqrt(qb * qb + 4 * qa * (want - a[0]))) / (2 * qa)));
}
