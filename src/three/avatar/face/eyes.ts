import {
  INK,
  dot,
  glow,
  hairLine,
  lerp,
  lift,
  mix,
  rgbOf,
  shapePath,
  type Ctx,
  type Shape,
} from "@/three/avatar/face/ink";
import type { AvatarConfig } from "@/lib/store";
import type { Expression } from "@/three/chibi";
import type { EyeMotif } from "@/three/face-parts";

/**
 * 目（eyes・eyeMotif）。絵は 使わず、全部 同じ 描き方で 描く: こい 黒目・下に たまる 明るい 色・大小の 光・細い ふち。
 * 性格は、目の 形・まぶた・まつげ・光の 形で 分ける（表の 1行が 目 1つ）。単位は mm、x は 外がわが ＋、y は 下。
 * まばたき・笑う・おどろくの 時も、表の かたむき・まつげ・しるしが そのまま 出る。
 */
type Pt = readonly [number, number];
/** 小さい まつげ: 場所（-1 内 〜 1 外）・長さ・向き（度。0 = 上、＋ = 外へ）。 */
type Lash = readonly [at: number, len: number, deg: number];

export interface Eye {
  /** 目の 半分の はばと 高さ。 */
  rx: number;
  ry: number;
  /** 上・下の ふちの 丸さ（2 = だ円。大きいほど 四角い）。 */
  p?: number;
  q?: number;
  /** 目 全体の かたむき（＋ = 外が 下がる。ラジアン）。 */
  turn?: number;
  /** 上の まぶたが かくす 量（0〜1）・外の 上がり（＋）・丸み。 */
  lid?: number;
  slant?: number;
  bow?: number;
  /** 下の まぶたが かくす 量。 */
  low?: number;
  /** まつげの 線: 太さ・外へ のびる 長さ・先の 上がり。 */
  line?: number;
  wing?: number;
  rise?: number;
  lash?: readonly Lash[];
  /** 下の まつげ。 */
  under?: readonly Lash[];
  /** ふたえの 線（まぶたの 線から 上へ mm）。 */
  fold?: number;
  /** 白目が 見える 目の、黒目の 大きさと 場所。 */
  iris?: { rx: number; ry: number; x?: number; y?: number };
  /** 色の のせ方: deep = 上が こく 下が 明るい・bright = 全体が 明るい・split = 2色・flat = ほとんど 黒。 */
  tone?: "deep" | "bright" | "split" | "flat" | "clear";
  pupil?: "round" | "slit" | "none";
  /** 大きい 光の 形・大きさ（rx に 対して）・場所。 */
  glint?: Shape | "round" | "window";
  glintSize?: number;
  glintAt?: Pt;
  /** 小さい 光 [x, y, 大きさ]（rx・ry に 対して）。 */
  sub?: readonly (readonly [number, number, number])[];
  /** 下の ふちの 三日月の つや。 */
  gloss?: boolean;
  /** 目 そのものの 形（ほし・ドット絵）。 */
  body?: "star" | "pixel";
  extra?: "tear" | "facets" | "swirl";
  /** 色を 選んで いない ときの 色。 */
  own?: string;
  /** いつも この 形（にこにこ・すやすや・＞＜）。 */
  lock?: "happy" | "shut" | "cross";
}

const FAN: readonly Lash[] = [
  [0.12, 15, 0],
  [0.5, 19, 24],
  [0.82, 21, 48],
];
const SUB: Eye["sub"] = [[0.36, 0.36, 0.17]];

export const EYES: Record<AvatarConfig["eyes"], Eye> = {
  // ── つややかな 8つ
  softRound: {
    rx: 44,
    ry: 44,
    p: 2.1,
    q: 2.1,
    line: 5.5,
    wing: 4,
    glint: "window",
    glintSize: 0.4,
    glintAt: [-0.34, -0.34],
    gloss: true,
    sub: [[0.44, 0.34, 0.13]],
  },
  softSparkle: {
    rx: 34,
    ry: 45,
    p: 2,
    line: 6,
    wing: 0,
    lash: FAN,
    sub: [
      [0.36, 0.36, 0.17],
      [-0.42, 0.3, 0.1],
    ],
  },
  softDroopy: {
    rx: 41,
    ry: 41,
    turn: 0.3,
    lid: 0.2,
    bow: 1,
    line: 9,
    wing: 15,
    rise: -12,
    gloss: true,
  },
  softAlmond: {
    rx: 46,
    ry: 37,
    p: 1.9,
    q: 2,
    turn: -0.12,
    line: 8,
    wing: 9,
    rise: 5,
    iris: { rx: 28, ry: 36, y: -1 },
  },
  softCat: {
    rx: 42,
    ry: 42,
    p: 2,
    turn: -0.24,
    line: 10,
    wing: 22,
    rise: 18,
    gloss: true,
    sub: [
      [0.4, 0.3, 0.14],
      [0.12, 0.56, 0.09],
    ],
  },
  softCool: {
    rx: 38,
    ry: 45,
    lid: 0.32,
    slant: -0.03,
    bow: 0.75,
    line: 9.5,
    wing: 5,
    rise: 0,
    fold: 10,
  },
  softSmall: { rx: 23, ry: 28, p: 2.1, tone: "flat", glintSize: 0.42, sub: [] },
  softShine: {
    rx: 43,
    ry: 56,
    line: 6,
    wing: 6,
    tone: "bright",
    glintSize: 0.38,
    sub: [
      [0.38, 0.12, 0.19],
      [-0.4, 0.4, 0.16],
      [0.08, 0.6, 0.23],
      [0.5, -0.36, 0.1],
    ],
  },
  // ── かわいい
  round: { rx: 37, ry: 52 },
  bright: {
    rx: 46,
    ry: 53,
    p: 2.05,
    q: 2.05,
    line: 8,
    wing: 9,
    rise: 7,
    fold: 11,
    iris: { rx: 34, ry: 52, y: -4 },
    sub: [
      [0.38, 0.32, 0.19],
      [-0.02, 0.62, 0.1],
    ],
  },
  droopy: {
    rx: 45,
    ry: 38,
    turn: 0.36,
    p: 2,
    q: 2.4,
    glintSize: 0.34,
    glintAt: [-0.2, -0.34],
    tone: "bright",
  },
  sparkle: {
    rx: 35,
    ry: 48,
    line: 9,
    wing: 13,
    rise: 9,
    lash: [[0.66, 15, 34]],
    under: [
      [0.3, 9, 16],
      [0.62, 11, 36],
    ],
  },
  gloss: {
    rx: 41,
    ry: 48,
    p: 3.2,
    q: 3.2,
    tone: "split",
    glint: "window",
    glintSize: 0.46,
    glintAt: [-0.32, -0.36],
    sub: [[0.42, 0.44, 0.2]],
  },
  dot: {
    rx: 30,
    ry: 30,
    p: 2,
    q: 2,
    tone: "flat",
    glintSize: 0.32,
    glintAt: [-0.32, -0.36],
    sub: [],
  },
  // ── キラキラ
  twinkle: {
    rx: 37,
    ry: 51,
    glint: "spark",
    glintSize: 0.74,
    glintAt: [-0.12, -0.26],
    sub: [
      [0.44, 0.34, 0.15],
      [-0.42, 0.42, 0.1],
    ],
  },
  jewel: {
    rx: 38,
    ry: 49,
    line: 7.5,
    wing: 11,
    rise: 6,
    lash: [[0.62, 11, 30]],
    tone: "bright",
    extra: "facets",
    sub: [[0.42, 0.42, 0.13]],
  },
  heart: {
    rx: 38,
    ry: 50,
    line: 6.5,
    wing: 8,
    tone: "bright",
    pupil: "none",
    glint: "heart",
    glintSize: 0.5,
    glintAt: [0, 0.02],
    sub: [
      [-0.46, -0.5, 0.16],
      [0.46, 0.5, 0.11],
    ],
  },
  star: {
    rx: 38,
    ry: 51,
    glint: "star",
    glintSize: 0.64,
    glintAt: [0, -0.12],
    sub: [
      [0.44, 0.44, 0.16],
      [-0.46, 0.44, 0.1],
      [0.46, -0.52, 0.09],
    ],
  },
  teary: {
    rx: 40,
    ry: 52,
    line: 5.5,
    wing: 4,
    tone: "bright",
    extra: "tear",
    sub: [
      [0.38, 0.14, 0.2],
      [-0.4, 0.3, 0.13],
      [0.5, -0.36, 0.09],
    ],
  },
  // ── クール
  sharp: {
    rx: 43,
    ry: 41,
    turn: -0.12,
    lid: 0.3,
    slant: 0.18,
    bow: 0.3,
    line: 12,
    wing: 14,
    rise: 11,
  },
  cat: {
    rx: 45,
    ry: 40,
    p: 1.9,
    q: 2.1,
    turn: -0.2,
    line: 7.5,
    wing: 14,
    rise: 12,
    iris: { rx: 34, ry: 40 },
    tone: "bright",
    pupil: "slit",
    glintSize: 0.3,
    glintAt: [-0.44, -0.44],
    own: "#d9902f",
  },
  cool: {
    rx: 45,
    ry: 38,
    p: 2.6,
    q: 2,
    lid: 0.36,
    slant: 0.1,
    bow: 0.12,
    line: 9.5,
    wing: 8,
    rise: 3,
    iris: { rx: 27, ry: 34, y: 2 },
  },
  sleepy: {
    rx: 39,
    ry: 46,
    lid: 0.5,
    slant: -0.1,
    bow: 0.5,
    line: 7.5,
    wing: 8,
    rise: -5,
    fold: 10,
  },
  // ── 気分
  smile: { rx: 37, ry: 53, lock: "happy" },
  laugh: { rx: 37, ry: 53, lock: "cross" },
  wink: { rx: 37, ry: 52, line: 6.5, wing: 9, lash: [[0.68, 12, 36]] },
  peace: {
    rx: 37,
    ry: 51,
    lock: "shut",
    lash: [
      [0.3, 11, 12],
      [0.62, 12, 34],
      [0.9, 12, 56],
    ],
  },
  wide: { rx: 43, ry: 47, p: 2.05, q: 2.05, iris: { rx: 21, ry: 24 }, glintSize: 0.4, line: 4.5 },
  jito: {
    rx: 42,
    ry: 42,
    p: 2.6,
    q: 2.05,
    lid: 0.5,
    slant: -0.02,
    bow: 0.05,
    line: 9.5,
    wing: 4,
    rise: 0,
    fold: 11,
    iris: { rx: 25, ry: 30, x: -5, y: 3 },
    glintSize: 0.26,
  },
  starry: {
    rx: 54,
    ry: 57,
    body: "star",
    tone: "bright",
    pupil: "none",
    glint: "spark",
    glintSize: 0.4,
    glintAt: [-0.1, -0.06],
    sub: [[0.26, 0.24, 0.1]],
    own: "#ffb524",
  },
  // ── 保存した 人だけの 目
  small: { rx: 25, ry: 35, p: 2.05 },
  calm: { rx: 36, ry: 40, p: 2.05, turn: 0.05, lid: 0.16, bow: 0.9, line: 7.5, wing: 2, rise: -2 },
  flick: { rx: 34, ry: 44, line: 8.5, wing: 23, rise: 21 },
  egg: { rx: 40, ry: 49, p: 1.5, q: 2.9, tone: "bright", gloss: true },
  lashes: {
    rx: 35,
    ry: 47,
    p: 2,
    line: 8.5,
    wing: 14,
    rise: 8,
    lash: [
      [0.6, 14, 28],
      [0.86, 13, 48],
    ],
  },
  roly: {
    rx: 42,
    ry: 42,
    p: 2,
    q: 2,
    glintSize: 0.5,
    glintAt: [-0.26, -0.3],
    sub: [[0.36, 0.4, 0.22]],
  },
  wing: {
    rx: 37,
    ry: 46,
    turn: -0.12,
    line: 9,
    wing: 22,
    rise: 17,
    under: [
      [0.5, 9, 40],
      [0.8, 10, 60],
    ],
    glint: "heart",
    glintSize: 0.4,
    glintAt: [-0.22, -0.3],
  },
};

/** 見本の 目: 白目の 中に、ふちの こい 丸い 黒目。まつげの 線は 細く、下は 線を 引かない。 */
const FUWA_BASE: Eye = {
  own: "#6b412a",
  rx: 36,
  ry: 41,
  p: 2.15,
  q: 2.15,
  iris: { rx: 28, ry: 42, y: -3 },
  tone: "clear",
  line: 8,
  wing: 3,
  rise: 2,
  glintSize: 0.36,
  glintAt: [-0.34, -0.38],
};
/** 見本の 登場人物の 目（りささん = 丸く 大きい・山本社長 = 切れ長で やさしい）。 */
export const FUWA_EYES: Partial<Record<string, Eye>> = {
  bright: {
    ...FUWA_BASE,
    rx: 38,
    ry: 43,
    iris: { rx: 31, ry: 45, y: -3 },
    line: 9.5,
    wing: 7,
    rise: 3,
    lash: [[0.82, 11, 40]],
  },
  softAlmond: {
    ...FUWA_BASE,
    rx: 42,
    ry: 29,
    p: 1.95,
    q: 2.1,
    turn: -0.08,
    lid: 0.12,
    iris: { rx: 26, ry: 34, y: -3 },
    line: 10,
    wing: 11,
    rise: 6,
    fold: 11,
    lash: [
      [0.62, 9, 32],
      [0.88, 11, 52],
    ],
  },
};
export const FUWA_EYE: Record<"m" | "f", Eye> = {
  m: FUWA_BASE,
  f: {
    ...FUWA_BASE,
    ry: 43,
    iris: { rx: 29, ry: 44, y: -3 },
    line: 9,
    lash: [
      [0.5, 9, 14],
      [0.82, 11, 34],
    ],
  },
};

/** もようの 目（eyeMotif）。 */
export const MOTIF_EYES: Record<EyeMotif, Eye> = {
  blossom: {
    rx: 38,
    ry: 50,
    line: 6.5,
    wing: 8,
    lash: [[0.7, 11, 38]],
    glint: "flower",
    glintSize: 0.66,
    glintAt: [0, -0.06],
    sub: [
      [0.46, 0.46, 0.15],
      [-0.48, 0.42, 0.1],
    ],
  },
  moon: {
    rx: 38,
    ry: 49,
    lid: 0.08,
    line: 7.5,
    wing: 12,
    rise: 8,
    glint: "moon",
    glintSize: 0.56,
    glintAt: [-0.06, -0.12],
    sub: [
      [0.42, -0.34, 0.1],
      [0.42, 0.42, 0.15],
      [-0.36, 0.5, 0.08],
    ],
  },
  bolt: {
    rx: 38,
    ry: 51,
    line: 6.5,
    wing: 8,
    rise: 8,
    glint: "bolt",
    glintSize: 0.7,
    glintAt: [0, -0.08],
    sub: [[0.46, 0.44, 0.15]],
  },
  spiral: {
    rx: 43,
    ry: 46,
    p: 2.05,
    q: 2.05,
    tone: "bright",
    pupil: "none",
    extra: "swirl",
    glintSize: 0.2,
    glintAt: [-0.46, -0.56],
    sub: [],
  },
  pixel: { rx: 37, ry: 47, body: "pixel" },
  crescent: {
    rx: 45,
    ry: 38,
    p: 2.4,
    q: 2,
    lid: 0.34,
    slant: 0.16,
    bow: 0.2,
    line: 9,
    wing: 12,
    rise: 8,
    iris: { rx: 28, ry: 34, y: 2 },
    tone: "bright",
  },
  fox: {
    rx: 47,
    ry: 34,
    p: 1.8,
    q: 2,
    turn: -0.26,
    line: 8,
    wing: 15,
    rise: 12,
    iris: { rx: 27, ry: 34 },
    tone: "bright",
    pupil: "slit",
    glintSize: 0.32,
    glintAt: [-0.44, -0.42],
    own: "#d9902f",
  },
  honey: {
    rx: 40,
    ry: 46,
    turn: 0.18,
    line: 7,
    wing: 10,
    rise: -4,
    tone: "bright",
    gloss: true,
    own: "#c98222",
  },
};

// ── 形 ─────────────────────────────────────────────

const N = 34;
const us = Array.from({ length: N + 1 }, (_, i) => -Math.cos((Math.PI * i) / N));
/** なめらかな 大きい 方（かどを 作らない）。 */
const softMax = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};
const arch = (u: number, p: number) => Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(u)) ** p));
/** 上の ふち（まぶたで 切った 所も）。 */
function topY(e: Eye, u: number): number {
  const top = -e.ry * arch(u, e.p ?? 2.2);
  const { lid = 0, slant = 0, bow = 0.5 } = e;
  if (!lid) return top;
  return softMax(top, -e.ry * (1 - lid) - slant * e.ry * u + lid * e.ry * bow * u * u, e.ry * 0.16);
}
function bottomY(e: Eye, u: number): number {
  const y = e.ry * arch(u, e.q ?? 2.15);
  const cut = e.ry * (1 - (e.low ?? 0) + (e.low ?? 0) * 0.5 * u * u);
  return Math.max(topY(e, u), e.low ? -softMax(-y, -cut, e.ry * 0.16) : y);
}
function outline(ctx: Ctx, e: Eye) {
  if (e.body === "star") return shapePath(ctx, "star", e.ry);
  ctx.beginPath();
  for (const u of us) ctx.lineTo(u * e.rx, topY(e, u));
  for (const u of [...us].reverse()) ctx.lineTo(u * e.rx, bottomY(e, u));
  ctx.closePath();
}

// ── 色 ─────────────────────────────────────────────

const INK_IN = "#1c0e0b";
/** 黒目を ぬる（いまの 切りぬきの 中）。 */
function paintIris(ctx: Ctx, e: Eye, rx: number, ry: number, base: string, look: Pt) {
  const tone = e.tone ?? "deep";
  const bright = lift(base, 0.17, 0.06);
  const g = ctx.createLinearGradient(0, -ry, 0, ry);
  const stops: [number, string][] =
    tone === "clear"
      ? [
          [0, mix(INK, base, 0.42)],
          [0.28, mix(INK, base, 0.86)],
          [0.6, lift(base, 0.12, 0.14)],
          [1, lift(base, 0.36, 0.2)],
        ]
      : tone === "bright"
        ? [
            [0, mix(INK, base, 0.22)],
            [0.32, mix(INK, base, 0.66)],
            [0.7, base],
            [1, bright],
          ]
        : tone === "split"
          ? [
              [0, INK_IN],
              [0.5, mix(INK, base, 0.12)],
              [0.62, mix(INK, base, 0.72)],
              [1, bright],
            ]
          : tone === "flat"
            ? [
                [0, INK_IN],
                [0.6, mix(INK, base, 0.12)],
                [1, mix(INK, base, 0.85)],
              ]
            : [
                [0, INK_IN],
                [0.3, mix(INK, base, 0.34)],
                [0.62, base],
                [1, lift(base, 0.27, 0.1)],
              ];
  for (const [at, c] of stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(-rx * 1.4, -ry * 1.4, rx * 2.8, ry * 2.8);
  // 下に たまる 光
  if (tone !== "flat" && e.body !== "star") {
    const rgb = rgbOf(lift(base, 0.3, 0.12));
    glow(ctx, 0, ry * 0.86, rx * 0.92, ry * 0.52, rgb, tone === "bright" ? 0.95 : 1);
  }
  if (e.extra === "facets") facets(ctx, rx, ry, base);
  if (e.extra === "swirl") swirl(ctx, rx, ry, base);
  // まん中の 黒い 所
  if ((e.pupil ?? "round") === "none" || tone === "flat") return;
  const [px, py] = [look[0] * rx, look[1] * ry - ry * 0.04];
  if (e.pupil === "slit") {
    ctx.fillStyle = INK_IN;
    dot(ctx, px, py + ry * 0.04, rx * 0.2, ry * 0.66);
    return;
  }
  if (tone === "clear") {
    // ひとみ: まん中は 少し 明るい 色の だ円（黒い 穴に しない）
    ctx.fillStyle = `${mix(INK, base, 0.42)}b8`;
    dot(ctx, px, py + ry * 0.1, rx * 0.5, ry * 0.46);
    return;
  }
  const k = tone === "bright" ? 0.46 : 0.66;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1, tone === "split" ? 0.9 : (ry / rx) * 0.86);
  const pupil = ctx.createRadialGradient(0, 0, rx * k * 0.35, 0, 0, rx * k);
  pupil.addColorStop(0, INK_IN);
  pupil.addColorStop(0.72, `${INK_IN}e0`);
  pupil.addColorStop(1, `${INK_IN}00`);
  ctx.fillStyle = pupil;
  dot(ctx, 0, 0, rx * k);
  ctx.restore();
}
/** ほうせきの 面: 明るい 三角と 暗い 三角を ならべる。 */
function facets(ctx: Ctx, rx: number, ry: number, base: string) {
  const n = 10;
  const at = (i: number, k: number): Pt => {
    const a = (i * 2 * Math.PI) / n + 0.3;
    return [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
  };
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = i % 2 ? `${lift(base, 0.26, 0.1)}b0` : `${mix(INK, base, 0.55)}90`;
    ctx.beginPath();
    ctx.moveTo(...at(i + 0.5, 0.42));
    ctx.lineTo(...at(i, 1.1));
    ctx.lineTo(...at(i + 1, 1.1));
    ctx.fill();
  }
}
function swirl(ctx: Ctx, rx: number, ry: number, base: string) {
  // 地を 明るく して、うずの 線を はっきり 見せる
  ctx.fillStyle = `${lift(base, 0.24, 0.05)}b0`;
  dot(ctx, 0, 0, rx, ry);
  ctx.strokeStyle = INK_IN;
  ctx.lineWidth = rx * 0.17;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 60;
    const a = t * Math.PI * 4.6 + 0.6;
    ctx.lineTo(Math.cos(a) * rx * 0.94 * t, Math.sin(a) * ry * 0.94 * t);
  }
  ctx.stroke();
  ctx.fillStyle = `${lift(base, 0.3, 0.1)}55`;
  dot(ctx, -rx * 0.3, -ry * 0.4, rx * 0.5, ry * 0.4);
}

// ── 線 ─────────────────────────────────────────────

/** 上の まぶたの 線: 内がわは 細く 始まり、外がわで 目から はなれて のびる。 */
function lidLine(ctx: Ctx, e: Eye) {
  const { line = 0, wing = 0, rise = 5 } = e;
  if (!line) return;
  const leave = 0.8;
  const [x0, y0] = [leave * e.rx, topY(e, leave)];
  const slope = Math.min(1.6, (topY(e, leave) - topY(e, leave - 0.12)) / (0.12 * e.rx));
  const tip: Pt = [e.rx + wing, y0 + Math.max(0, slope) * 4 - rise + 4];
  const mid: Pt = [lerp(x0, tip[0], 0.45), y0 + slope * (tip[0] - x0) * 0.36];
  const at = (t: number): Pt => {
    if (t < 0.72) {
      const u = lerp(-0.9, leave, t / 0.72);
      return [u * e.rx, topY(e, u)];
    }
    const q = (t - 0.72) / 0.28;
    const r = 1 - q;
    return [
      r * r * x0 + 2 * r * q * mid[0] + q * q * tip[0],
      r * r * y0 + 2 * r * q * mid[1] + q * q * tip[1],
    ];
  };
  const k = 40;
  const body = (t: number) => Math.min(1, 0.28 + 1.15 * t) * Math.min(1, (1 - t) * 5) ** 0.7;
  ctx.fillStyle = INK;
  ctx.beginPath();
  for (let i = 0; i <= k; i += 1) {
    const [x, y] = at(i / k);
    ctx.lineTo(x, y - line * body(i / k));
  }
  for (let i = k; i >= 0; i -= 1) {
    const [x, y] = at(i / k);
    ctx.lineTo(x, y + 2.6 * Math.min(1, (1 - i / k) * 6));
  }
  ctx.closePath();
  ctx.fill();
}
/** 小さい まつげ。edge = その 場所の ふちの 高さ、down = 下へ のびる。 */
function lashes(
  ctx: Ctx,
  list: readonly Lash[],
  rx: number,
  edge: (u: number) => number,
  down = false,
) {
  ctx.fillStyle = INK;
  for (const [u, len, deg] of list) {
    const a = (deg * Math.PI) / 180;
    const from: Pt = [u * rx, edge(u) + (down ? -1.5 : 1.5)];
    const to: Pt = [from[0] + Math.sin(a) * len, from[1] + (down ? 1 : -1) * Math.cos(a) * len];
    hairLine(ctx, from, to, down ? 4 : 7, down ? 0 : -len * 0.16);
  }
}

// ── 光 ─────────────────────────────────────────────

const LIGHT = "#fffdf8";
/** 光（左右の 目で 同じ 向き。だから 裏がえしの 外で 描く）。 */
function lights(ctx: Ctx, e: Eye, look: Pt, big: number) {
  const { rx, ry } = e.iris ?? e;
  const [ix, iy] = [e.iris?.x ?? 0, e.iris?.y ?? 0];
  const size = rx * (e.glintSize ?? 0.36) * big;
  const [gx, gy] = e.glintAt ?? [-0.3, -0.42];
  const lid = Math.max(topY(e, -0.3), topY(e, 0.3));
  const motif = e.glint && e.glint !== "round" && e.glint !== "window";
  const x = (gx + look[0] * 0.5) * rx + ix * 0;
  const y = Math.max((gy + look[1] * 0.5) * ry + iy, lid + size * (motif ? 1 : 0.95));
  ctx.fillStyle = LIGHT;
  ctx.save();
  ctx.translate(x, y);
  if (e.glint === "window") {
    // 窓の 光: たて長の 丸い 四角が 少し 曲がる
    ctx.rotate(0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.86, size * 1.34, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif) {
    ctx.rotate(e.glint === "moon" ? 0 : e.glint === "spark" ? 0 : -0.1);
    shapePath(ctx, e.glint as Shape, size);
    if (e.glint !== "flower") {
      ctx.lineWidth = size * 0.12;
      ctx.strokeStyle = LIGHT;
      ctx.stroke();
    }
    ctx.fill();
    if (e.glint === "flower") {
      ctx.fillStyle = "#f58fae";
      dot(ctx, 0, 0, size * 0.2);
    }
  } else dot(ctx, 0, 0, size, size * (ry > rx * 1.2 ? 1.14 : 1.02), -0.25);
  ctx.restore();
  for (const [sx, sy, r] of e.sub ?? SUB ?? []) {
    const at = sy * ry + iy + look[1] * ry * 0.3;
    if (at - r * rx < lid + 2) continue;
    ctx.globalAlpha = 0.94;
    dot(ctx, (sx + look[0] * 0.4) * rx, at, r * rx * big, r * rx * big * 1.06);
    ctx.globalAlpha = 1;
  }
}

// ── とじた 目 ──────────────────────────────────────────

/** とじた 目（まばたき = 下へ 丸い 線・にこにこ = 上へ 丸い 線）。かたむきと まつげは ひらいた 目と 同じ。 */
function shutEye(ctx: Ctx, e: Eye, smile: boolean) {
  const w = Math.min(38, Math.max(25, Math.min(e.rx, (e.iris?.rx ?? e.rx) * 1.25)));
  const lean = (e.turn ?? 0) * w * 0.7 - (e.slant ?? 0) * w * 0.4;
  const heavy = 8.6 + Math.min(1.6, (e.line ?? 6) * 0.12);
  const [y0, y1, h] = smile ? [11 - lean, 11 + lean, -24] : [4 - lean, 4 + lean, 15];
  const at = (u: number): Pt => {
    const t = (u + 1) / 2;
    const r = 1 - t;
    const c0 = y0 + h * 1.35;
    const c1 = y1 + h * 1.35;
    return [
      -w * r ** 3 - 3 * w * 0.7 * r * r * t + 3 * w * 0.7 * r * t * t + w * t ** 3,
      y0 * r ** 3 + 3 * c0 * r * r * t + 3 * c1 * r * t * t + y1 * t ** 3,
    ];
  };
  ctx.fillStyle = INK;
  // まん中が 太く、はしが 丸く 細い 線
  const k = 30;
  for (let i = 0; i <= k; i += 1) {
    const u = -1 + (2 * i) / k;
    const [x, y] = at(u);
    dot(ctx, x, y, (heavy / 2) * (0.62 + 0.38 * Math.sqrt(1 - u * u)));
  }
  if ((e.wing ?? 0) > 5) {
    const [x, y] = at(0.96);
    const up = Math.max(-4, (e.rise ?? 3) * 0.6);
    hairLine(ctx, [x - 1, y], [x + (e.wing ?? 0) * 0.85 + 2, y - 2 - up], heavy * 0.8, -2);
  }
  for (const [u, len, deg] of e.lash ?? []) {
    const [x, y] = at(u);
    const a = (deg * Math.PI) / 180;
    const d = len * 0.8;
    hairLine(
      ctx,
      [x, y],
      [x + Math.sin(a) * d, y + (smile ? -1 : 1) * Math.cos(a) * d],
      6,
      smile ? -1.5 : 1.5,
    );
  }
}
/** ＞＜ の 目。 */
function crossEye(ctx: Ctx) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 10.5;
  ctx.beginPath();
  ctx.moveTo(27, -23);
  ctx.quadraticCurveTo(-6, -9, -23, 0);
  ctx.quadraticCurveTo(-6, 9, 27, 23);
  ctx.stroke();
}

// ── ドット絵の 目 ────────────────────────────────────────

/** k こい・m なか・b 明るい・w 光。1ます 9.5mm。 */
const PIXELS = {
  open: [
    "..kkkk..",
    ".kwwkkk.",
    "kkwwkkkk",
    "kkkkkkkk",
    "kkkkkkkk",
    "kmmkkmmk",
    "kmmmmwmk",
    "kbbbbbbk",
    ".kbbbbk.",
    "..kkkk..",
  ],
  happy: ["..kkkk..", ".kkkkkk.", "kk....kk", "kk....kk"],
  shut: ["kk....kk", ".kkkkkk.", "..kkkk.."],
};
function pixelEye(ctx: Ctx, base: string, kind: keyof typeof PIXELS, hide: number) {
  const rows = PIXELS[kind];
  const s = 9.5;
  const color: Record<string, string> = {
    k: INK_IN,
    m: mix(INK, base, 0.8),
    b: lift(base, 0.2, 0.1),
    w: LIGHT,
  };
  rows.forEach((row, j) => {
    if (kind === "open" && j < hide) return;
    [...row].forEach((c, i) => {
      if (c === ".") return;
      ctx.fillStyle = kind === "open" && j === hide && hide ? INK_IN : color[c]!;
      ctx.fillRect((i - 4) * s - 0.3, (j - rows.length / 2) * s - 0.3, s + 0.6, s + 0.6);
    });
  });
}

// ── 1つの 目 ──────────────────────────────────────────

/** 表情で まぶたと 黒目を 動かす（形は 選んだ まま）。 */
function moodEye(e: Eye, mood: Expression): Eye {
  if (mood === "surprised")
    return {
      ...e,
      lid: (e.lid ?? 0) * 0.25,
      fold: undefined,
      iris: e.iris && { ...e.iris, rx: e.iris.rx * 0.88, ry: e.iris.ry * 0.88, x: 0 },
    };
  if (mood === "tired") {
    const lid = Math.max(0.46, (e.lid ?? 0) + 0.06);
    return {
      ...e,
      lid,
      slant: -0.07,
      bow: 0.5,
      line: Math.max(7, e.line ?? 0),
      wing: e.wing ?? 4,
      fold: 10,
    };
  }
  if (mood === "troubled")
    return {
      ...e,
      lid: Math.max(0.12, e.lid ?? 0),
      slant: -0.14,
      bow: 0.6,
      line: Math.max(5.5, e.line ?? 0),
    };
  return e;
}
/** 笑った 目の 外がわに 出る 小さい しるし（ハート・ほし・さくら・月・ピカッの 目）。 */
const SPARK_COLOR: Partial<Record<Shape, string>> = {
  heart: "#f2657f",
  star: "#ffb72e",
  flower: "#f58fae",
  moon: "#f5b83d",
  bolt: "#ffb72e",
  spark: "#ffb72e",
};

export function drawEye(
  ctx: Ctx,
  spec: Eye,
  x: number,
  y: number,
  side: number,
  o: { iris?: string; mood: Expression; open: boolean; wink?: boolean },
) {
  const { mood } = o;
  const base = o.iris ?? spec.own ?? "#8f4f27";
  const joy = mood === "happy" || mood === "tasty";
  const lock = mood === "surprised" ? undefined : spec.lock;
  const winking = o.wink && side > 0 && (mood === "normal" || mood === "thinking");
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (!o.open || joy || lock || winking) {
    ctx.scale(side, 1);
    const smile = joy ? spec.lock !== "shut" || o.open : o.open && (lock === "happy" || !!winking);
    if (spec.lock === "cross" && o.open) crossEye(ctx);
    else if (spec.body === "pixel") pixelEye(ctx, base, o.open ? "happy" : "shut", 0);
    else shutEye(ctx, spec, smile && o.open);
    const motif = spec.glint && SPARK_COLOR[spec.glint as Shape];
    if (motif && joy && o.open) {
      ctx.translate(spec.rx + 10, -25);
      ctx.fillStyle = spec.body === "star" || spec.glint === "spark" ? base : motif;
      if (spec.glint === "spark") ctx.fillStyle = motif;
      ctx.scale(side, 1);
      shapePath(ctx, spec.body === "star" ? "star" : (spec.glint as Shape), 11);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const e = moodEye(spec, mood);
  const big = mood === "surprised" ? 1.07 : 1;
  // 考える ときは ななめ上を 見る（左右 同じ 向き）
  const look: Pt = mood === "thinking" ? [0.24, -0.24] : [0, 0];
  ctx.scale(big, big);
  if (e.body === "pixel") {
    pixelEye(ctx, base, "open", mood === "tired" ? 4 : 0);
    ctx.restore();
    return;
  }
  const turn = (e.turn ?? 0) * side;
  ctx.save();
  ctx.scale(side, 1);
  ctx.rotate(e.turn ?? 0);
  ctx.save();
  outline(ctx, e);
  ctx.clip();
  const [ix, iy] = [
    (e.iris?.x ?? 0) + (e.iris ? look[0] * side * 26 : 0),
    (e.iris?.y ?? 0) + (e.iris ? look[1] * 26 : 0),
  ];
  if (e.iris) {
    ctx.fillStyle = "#fffaf3";
    ctx.fillRect(-80, -80, 160, 160);
    ctx.translate(ix, iy);
    ctx.beginPath();
    ctx.ellipse(0, 0, e.iris.rx, e.iris.ry, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    paintIris(ctx, e, e.iris.rx, e.iris.ry, base, [0, 0]);
    ctx.restore();
    ctx.lineWidth = e.tone === "clear" ? 4 : 3;
    ctx.strokeStyle = e.tone === "clear" ? mix(INK, base, 0.5) : INK;
    ctx.stroke();
    ctx.translate(-ix, -iy);
    // まぶたの かげ
    ctx.strokeStyle = "rgba(120,66,60,.2)";
    ctx.lineWidth = 16;
    ctx.beginPath();
    for (const u of us) if (Math.abs(u) < 0.9) ctx.lineTo(u * e.rx, topY(e, u));
    ctx.stroke();
  } else {
    paintIris(ctx, e, e.rx, e.ry, base, [look[0] * side, look[1]]);
    if (e.gloss) {
      ctx.strokeStyle = `${lift(base, 0.42, 0.1)}b8`;
      ctx.lineWidth = e.ry * 0.085;
      ctx.beginPath();
      ctx.ellipse(0, 0, e.rx * 0.76, e.ry * 0.8, 0, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
  }
  if (e.extra === "tear") {
    // 下に たまった なみだ
    ctx.fillStyle = "rgba(196,234,255,.8)";
    ctx.beginPath();
    ctx.moveTo(-60, e.ry * 0.7);
    ctx.quadraticCurveTo(-e.rx * 0.5, e.ry * 0.5, 0, e.ry * 0.68);
    ctx.quadraticCurveTo(e.rx * 0.5, e.ry * 0.84, 60, e.ry * 0.62);
    ctx.lineTo(60, 80);
    ctx.lineTo(-60, 80);
    ctx.fill();
  }
  if (e.tone === "clear") {
    // 下の ふちは 線を 引かない（白い ふちが そのまま はだへ つながる）
    ctx.beginPath();
    ctx.rect(-90, -90, 180, 90 + e.ry * 0.12);
    ctx.clip();
  }
  outline(ctx, e);
  ctx.lineWidth = e.body === "star" ? 9 : e.iris ? 5 : e.ry * 0.09;
  ctx.strokeStyle = e.body === "star" ? mix(INK, base, 0.36) : e.iris ? "#2a1510b0" : "#2a1510d0";
  ctx.stroke();
  ctx.restore();
  if (e.body === "star") {
    if (mood === "tired") tiredStar(ctx, e);
  } else {
    lidLine(ctx, e);
    lashes(ctx, e.lash ?? [], e.rx, (u) => topY(e, u));
    lashes(ctx, e.under ?? [], e.rx, (u) => bottomY(e, u), true);
    if (e.fold) {
      ctx.strokeStyle = "rgba(122,62,44,.55)";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      for (let u = -0.62; u <= 0.86; u += 0.04)
        ctx.lineTo(u * e.rx * 1.04, topY(e, u) - (e.line ?? 0) * 0.8 - e.fold * (1 - 0.35 * u * u));
      ctx.stroke();
    }
  }
  if (e.extra === "tear") {
    // 目の はしの なみだの つぶ
    ctx.translate(e.rx * 0.74, e.ry * 0.82);
    ctx.fillStyle = "#bfe6fb";
    ctx.beginPath();
    ctx.moveTo(1, -13);
    ctx.bezierCurveTo(10, -1, 10, 11, 0, 11);
    ctx.bezierCurveTo(-10, 11, -9, -1, 1, -13);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    dot(ctx, -2.5, 3, 2.6, 3.4);
  }
  ctx.restore();
  // 光（かたむけた 目でも、光は 左上）
  ctx.save();
  outline2(ctx, e, side, turn);
  ctx.clip();
  if (e.iris) ctx.translate(ix * side, 0);
  lights(ctx, e, e.iris ? [0, look[1] * 0.4] : look, mood === "surprised" ? 1.08 : 1);
  ctx.restore();
  ctx.restore();
}
/** 光を 目の 中だけに 出す ための 切りぬき（裏がえしと かたむきを 先に 計算する）。 */
function outline2(ctx: Ctx, e: Eye, side: number, turn: number) {
  if (e.body === "star") return shapePath(ctx, "star", e.ry);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const put = (u: number, v: number) => {
    const [px, py] = [u * e.rx * side, v];
    ctx.lineTo(px * c - py * s, px * s + py * c);
  };
  ctx.beginPath();
  for (const u of us) put(u, topY(e, u));
  for (const u of [...us].reverse()) put(u, bottomY(e, u));
  ctx.closePath();
}
/** つかれた ほしの 目: 上半分を まぶたの 線で 切る。 */
function tiredStar(ctx: Ctx, e: Eye) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-e.rx * 0.8, -e.ry * 0.06);
  ctx.quadraticCurveTo(0, -e.ry * 0.3, e.rx * 0.84, e.ry * 0.04);
  ctx.stroke();
}
