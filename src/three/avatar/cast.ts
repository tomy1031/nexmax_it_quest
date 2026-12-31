import { bySkin, dot, lift, mix, rgbOf, type Ctx } from "@/three/avatar/face/ink";
import type { Expression } from "@/three/chibi";

/**
 * 登場人物の 顔。元の 絵（academy の 人物カード・山本社長の 絵）から、1人ずつ 顔の 輪かく・目・まゆ・鼻・口を 写しとる。
 * 部品の 組み合わせでは 似ない ため、ここだけは 1人に 1つの 絵を 描く。学生の アバターには 使わない。
 * 長さは、輪かく = m、顔の 絵 = mm（原点は それぞれの 目・まゆ・鼻・口の まん中。y は 下）。
 */
export type CastId = "risa" | "okuda" | "matsui" | "yamamoto" | "hendy";

interface CastEye {
  /** 目の 半分の はばと 高さ。 */
  w: number;
  h: number;
  /** 黒目の 半分の はば・高さ・ずれ。 */
  iris: [rx: number, ry: number, x: number, y: number];
  /** 外がわの 上がり（＋）・いちばん 高い 所（−1 内 〜 1 外）。 */
  tilt: number;
  peak: number;
  /** 下の ふちの 丸さ（1 = ふつう）。 */
  low: number;
  /** 上の まぶたの 線の 太さ・外へ のびる 長さ・ふたえの 線の 高さ。 */
  line: number;
  wing: number;
  fold: number;
  /** まつげ [場所 0〜1, 長さ, 向き（度）]。 */
  lash: [number, number, number][];
  /** 黒目の 色（上・まん中・下）。 */
  color: [string, string, string];
  /** 光の 大きさ（1 = ふつう）。 */
  shine?: number;
}
interface CastBrow {
  /** 内がわ → まん中 → 外がわ（mm。y は 下）と、その 所の 太さ。 */
  at: [x: number, y: number, thick: number][];
}
export interface CastFace {
  /** 輪かく: 頭の はば（ふつうの 頭 = 1）・あごの 先の 高さ・ほおから あごへの 線（高さ, 半分の はば）。 */
  head: { w: number; low: number; line: [y: number, half: number][] };
  place: {
    eyeX: number;
    eyeY: number;
    browY: number;
    noseY: number;
    mouthY: number;
    cheekX: number;
    cheekY: number;
  };
  eye: CastEye;
  brow: CastBrow;
  nose: "dot" | "nostril" | "bridge";
  mouth: { kind: "line" | "open" | "teeth"; w: number; h: number };
  blush: number;
  /** めがねの レンズの 半分の はば・高さ・わくの 太さ。 */
  glasses?: { w: number; h: number; rim: number };
}

export const CAST: Record<CastId, CastFace> = {
  // りささん: 丸く 大きい 目・細く まっすぐな まゆ・大きく 開けた 笑顔・すっきりした あご
  risa: {
    head: {
      w: 0.875,
      low: -0.246,
      line: [
        [0, 0.197],
        [-0.05, 0.1975],
        [-0.09, 0.189],
        [-0.125, 0.17],
        [-0.16, 0.139],
        [-0.19, 0.103],
        [-0.215, 0.066],
        [-0.234, 0.035],
        [-0.244, 0.018],
      ],
    },
    place: {
      eyeX: 0.096,
      eyeY: -0.042,
      browY: 0.031,
      noseY: -0.096,
      mouthY: -0.13,
      cheekX: 0.142,
      cheekY: -0.104,
    },
    eye: {
      w: 46,
      h: 47,
      iris: [32, 43, -1, 2],
      tilt: 0,
      peak: -0.05,
      low: 1.02,
      line: 9.5,
      wing: 6,
      fold: 9,
      lash: [
        [0.76, 9, 30],
        [0.9, 11, 52],
      ],
      color: ["#2a1713", "#5c3528", "#b97d64"],
      shine: 1.25,
    },
    brow: {
      at: [
        [-36, 3, 5],
        [0, -6, 7.5],
        [42, 5, 2.6],
      ],
    },
    nose: "dot",
    mouth: { kind: "open", w: 35, h: 34 },
    blush: 0.36,
  },

  // 奥田さん: 太い まゆ・四角い 黒ぶち めがね・おちついた 目・横に 広い ほほえみ
  okuda: {
    head: {
      w: 0.885,
      low: -0.254,
      line: [
        [0, 0.2],
        [-0.05, 0.2],
        [-0.095, 0.192],
        [-0.135, 0.174],
        [-0.17, 0.148],
        [-0.2, 0.117],
        [-0.226, 0.083],
        [-0.243, 0.052],
        [-0.252, 0.026],
      ],
    },
    place: {
      eyeX: 0.096,
      eyeY: -0.04,
      browY: 0.036,
      noseY: -0.115,
      mouthY: -0.153,
      cheekX: 0.14,
      cheekY: -0.11,
    },
    eye: {
      w: 43,
      h: 31,
      iris: [20.5, 29, -1, 0],
      tilt: 0,
      peak: -0.1,
      low: 1,
      line: 7.5,
      wing: 5,
      fold: 9,
      lash: [],
      color: ["#2b1c18", "#4e342b", "#8a6353"],
    },
    brow: {
      at: [
        [-42, 4, 15],
        [6, -10, 19],
        [53, 7, 6],
      ],
    },
    nose: "nostril",
    mouth: { kind: "line", w: 45, h: 9 },
    blush: 0.1,
    glasses: { w: 0.066, h: 0.049, rim: 0.0054 },
  },
  // 松井社長: 少し 角ばった やわらかい あご・細く やさしい 目・まっすぐな 太い まゆ・鼻すじ・とじた ほほえみ
  matsui: {
    head: {
      w: 0.89,
      low: -0.258,
      line: [
        [0, 0.201],
        [-0.05, 0.202],
        [-0.1, 0.198],
        [-0.145, 0.184],
        [-0.18, 0.162],
        [-0.21, 0.131],
        [-0.235, 0.094],
        [-0.25, 0.058],
        [-0.257, 0.028],
      ],
    },
    place: {
      eyeX: 0.09,
      eyeY: -0.036,
      browY: 0.026,
      noseY: -0.115,
      mouthY: -0.162,
      cheekX: 0.142,
      cheekY: -0.12,
    },
    eye: {
      w: 41,
      h: 23,
      iris: [18.5, 24, -1, -1],
      tilt: -2,
      peak: -0.15,
      low: 0.85,
      line: 7.5,
      wing: 6,
      fold: 9,
      lash: [],
      color: ["#241815", "#443029", "#83634f"],
    },
    brow: {
      at: [
        [-42, -1, 16],
        [6, -8, 18],
        [54, 11, 7],
      ],
    },
    nose: "bridge",
    mouth: { kind: "line", w: 50, h: 9 },
    blush: 0,
  },
  // 山本社長: 切れ長の 目・山の ある まゆ・歯の 見える 笑顔・卵形
  yamamoto: {
    head: {
      w: 0.875,
      low: -0.254,
      line: [
        [0, 0.197],
        [-0.05, 0.196],
        [-0.095, 0.186],
        [-0.135, 0.165],
        [-0.17, 0.137],
        [-0.2, 0.105],
        [-0.225, 0.071],
        [-0.242, 0.04],
        [-0.252, 0.018],
      ],
    },
    place: {
      eyeX: 0.088,
      eyeY: -0.036,
      browY: 0.034,
      noseY: -0.108,
      mouthY: -0.152,
      cheekX: 0.14,
      cheekY: -0.108,
    },
    eye: {
      w: 42,
      h: 28,
      iris: [21, 28, -1, -1],
      tilt: 5,
      peak: 0.05,
      low: 0.9,
      line: 9,
      wing: 12,
      fold: 10,
      lash: [
        [0.82, 9, 42],
        [0.95, 11, 62],
      ],
      color: ["#2e1a12", "#6b3f26", "#b98256"],
    },
    brow: {
      at: [
        [-40, 3, 9],
        [14, -11, 12],
        [53, 8, 4],
      ],
    },
    nose: "nostril",
    mouth: { kind: "teeth", w: 42, h: 23 },
    blush: 0.22,
  },
  // ヘンディさん: 太く まっすぐな まゆ・切れ長の 目・すっと した 鼻・ほそい あご
  hendy: {
    head: {
      w: 0.875,
      low: -0.258,
      line: [
        [0, 0.198],
        [-0.05, 0.197],
        [-0.1, 0.189],
        [-0.145, 0.171],
        [-0.18, 0.147],
        [-0.21, 0.117],
        [-0.236, 0.082],
        [-0.25, 0.05],
        [-0.257, 0.025],
      ],
    },
    place: {
      eyeX: 0.09,
      eyeY: -0.036,
      browY: 0.018,
      noseY: -0.115,
      mouthY: -0.158,
      cheekX: 0.14,
      cheekY: -0.11,
    },
    eye: {
      w: 42,
      h: 25,
      iris: [19.5, 26, -1, -1],
      tilt: 3,
      peak: 0,
      low: 0.85,
      line: 8,
      wing: 7,
      fold: 9,
      lash: [],
      color: ["#241713", "#4a3026", "#8a6047"],
    },
    brow: {
      at: [
        [-43, 4, 15],
        [8, -6, 19],
        [55, 7, 6],
      ],
    },
    nose: "bridge",
    mouth: { kind: "line", w: 40, h: 10 },
    blush: 0,
  },
};
export const castOf = (id: unknown): CastFace | undefined =>
  typeof id === "string" && id in CAST ? CAST[id as CastId] : undefined;

// ── 目 ─────────────────────────────────────────────

const INK = "#241613";
type Pt = [number, number];
const bez = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => {
  const r = 1 - t;
  const f = (i: 0 | 1) =>
    r ** 3 * a[i] + 3 * r * r * t * b[i] + 3 * r * t * t * c[i] + t ** 3 * d[i];
  return [f(0), f(1)];
};
/** 目の ふち（x は 外がわが ＋）: 上の 線と 下の 線。 */
function rimOf(e: CastEye) {
  const { w, h, tilt, peak, low } = e;
  const inn: Pt = [-w, h * 0.34];
  const out: Pt = [w, -tilt + h * 0.02];
  const top: [Pt, Pt] = [
    [-w * 0.72 + peak * w * 0.5, -h * 1.12],
    [w * 0.5 + peak * w * 0.5, -h * 1.32 - tilt],
  ];
  const bot: [Pt, Pt] = [
    [w * 0.78, h * 1.12 * low],
    [-w * 0.5, h * 1.34 * low],
  ];
  return {
    upper: (t: number) => bez(inn, top[0], top[1], out, t),
    lower: (t: number) => bez(out, bot[0], bot[1], inn, t),
  };
}
/** 太さの 変わる 線（はしは 丸い）。 */
function brush(ctx: Ctx, n: number, at: (t: number) => Pt, r: (t: number) => number) {
  const pts = Array.from({ length: n + 1 }, (_, i) => ({ p: at(i / n), r: r(i / n) }));
  const side = (i: number, s: number): Pt => {
    const a = pts[Math.max(0, i - 1)]!.p;
    const b = pts[Math.min(n, i + 1)]!.p;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const q = pts[i]!;
    return [q.p[0] - ((b[1] - a[1]) / l) * q.r * s, q.p[1] + ((b[0] - a[0]) / l) * q.r * s];
  };
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) ctx.lineTo(...side(i, 1));
  for (let i = n; i >= 0; i -= 1) ctx.lineTo(...side(i, -1));
  ctx.closePath();
  ctx.fill();
  for (const q of [pts[0]!, pts[n]!]) dot(ctx, q.p[0], q.p[1], q.r);
}

/** 1つの 目。side = 1 が 見る人の 右。光は 左右で 同じ 向き。 */
export function castEye(ctx: Ctx, base: CastEye, side: number, mood: Expression) {
  const e: CastEye =
    mood === "surprised"
      ? {
          ...base,
          h: base.h * 1.3,
          iris: [base.iris[0] * 0.92, base.iris[1] * 0.95, base.iris[2], 0],
        }
      : mood === "tired"
        ? { ...base, h: base.h * 0.62 }
        : base;
  const { upper, lower } = rimOf(e);
  const [ix0, iy0] = [e.iris[2], e.iris[3]];
  const [ix, iy] = mood === "thinking" ? [ix0 + 7 * side, iy0 - 5] : [ix0, iy0];
  ctx.save();
  ctx.scale(side, 1);
  // 白目
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) ctx.lineTo(...upper(i / 24));
  for (let i = 0; i <= 24; i += 1) ctx.lineTo(...lower(i / 24));
  ctx.closePath();
  ctx.fillStyle = "#fffdf9";
  ctx.fill();
  ctx.clip();
  // 黒目
  const [rx, ry] = e.iris;
  const g = ctx.createLinearGradient(0, iy - ry, 0, iy + ry);
  g.addColorStop(0, e.color[0]);
  g.addColorStop(0.42, e.color[1]);
  g.addColorStop(1, e.color[2]);
  ctx.fillStyle = e.color[0];
  dot(ctx, ix, iy, rx, ry);
  ctx.fillStyle = g;
  dot(ctx, ix, iy + 0.6, rx - 2.4, ry - 2.4);
  // ひとみと、下の 三日月の 光
  ctx.fillStyle = `${INK}e6`;
  dot(ctx, ix, iy - ry * 0.04, rx * 0.46, ry * 0.46);
  ctx.strokeStyle = `rgba(${rgbOf(lift(e.color[2], 0.22, 0))},.75)`;
  ctx.lineWidth = rx * 0.17;
  ctx.beginPath();
  ctx.ellipse(ix, iy, rx * 0.66, ry * 0.68, 0, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();
  // まぶたの かげ
  const s = ctx.createLinearGradient(0, -e.h * 1.05, 0, -e.h * 0.2);
  s.addColorStop(0, "rgba(60,30,30,.42)");
  s.addColorStop(1, "rgba(60,30,30,0)");
  ctx.fillStyle = s;
  ctx.fillRect(-e.w * 1.2, -e.h * 1.4, e.w * 2.4, e.h * 1.3);
  // 光（左右で 同じ 向き）
  ctx.fillStyle = "#fffefb";
  const k = e.shine ?? 1;
  dot(ctx, ix - rx * 0.34 * side, iy - ry * 0.36, rx * 0.27 * k, ry * 0.23 * k);
  dot(ctx, ix + rx * 0.36 * side, iy + ry * 0.4, rx * 0.13 * k, ry * 0.1 * k);
  ctx.restore();
  // 下の ふち: 外がわだけ うすく
  ctx.fillStyle = "rgba(74,42,34,.62)";
  brush(
    ctx,
    14,
    (t) => lower(0.04 + t * 0.56),
    (t) => 1.6 * (1 - 0.8 * t),
  );
  // 上の まぶたの 線
  ctx.fillStyle = INK;
  const end = upper(1);
  const run = (t: number): Pt =>
    t < 0.84
      ? upper(t / 0.84)
      : [
          end[0] + ((t - 0.84) / 0.16) * e.wing,
          end[1] + ((t - 0.84) / 0.16) * (2 - e.tilt * 0.9) - 0.5,
        ];
  brush(ctx, 36, run, (t) => {
    const body = Math.min(1, 0.34 + 1.05 * t);
    return (e.line / 2) * body * (t > 0.84 ? Math.max(0.1, 1 - (t - 0.84) / 0.17) : 1);
  });
  for (const [at, len, deg] of e.lash) {
    const a = (deg * Math.PI) / 180;
    const p = upper(at);
    brush(
      ctx,
      6,
      (t) => [p[0] + Math.sin(a) * len * t, p[1] - Math.cos(a) * len * t - 2 * t * t],
      (t) => 2.8 * (1 - 0.85 * t),
    );
  }
  // ふたえ
  if (e.fold && mood !== "surprised") {
    ctx.fillStyle = "rgba(120,66,46,.55)";
    brush(
      ctx,
      18,
      (t) => {
        const p = upper(0.14 + t * 0.78);
        return [p[0] * 1.02, p[1] - e.fold * (0.6 + 0.4 * Math.sin(Math.PI * t))];
      },
      (t) => 1.5 * Math.sin(Math.PI * (0.12 + 0.8 * t)),
    );
  }
  ctx.restore();
}
/** とじた 目・笑った 目。 */
export function castShut(ctx: Ctx, e: CastEye, side: number, smile: boolean) {
  ctx.save();
  ctx.scale(side, 1);
  ctx.fillStyle = INK;
  const w = e.w * 0.94;
  const at = (t: number): Pt =>
    smile
      ? bez([-w, 9], [-w * 0.55, -17], [w * 0.5, -19], [w + 2, 7], t)
      : bez([-w, -1], [-w * 0.5, 15], [w * 0.5, 16], [w + 2, 0], t);
  brush(ctx, 24, at, (t) => (0.5 + 0.5 * Math.sin(Math.PI * t)) * (e.line * 0.5 + 0.4));
  for (const [p, len, deg] of e.lash) {
    const q = at(p);
    const a = (deg * Math.PI) / 180;
    brush(
      ctx,
      6,
      (t) => [q[0] + Math.sin(a) * len * t, q[1] - (smile ? 1 : -1) * Math.cos(a) * len * t],
      (t) => 2.6 * (1 - 0.85 * t),
    );
  }
  ctx.restore();
}

// ── まゆ・鼻・口 ──────────────────────────────────────

/** まゆ: 内がわ → まん中 → 外がわの 3点を 通る、太さの 変わる 1筆。 */
export function castBrow(ctx: Ctx, b: CastBrow, side: number, color: string) {
  const [p, q, r] = b.at;
  ctx.save();
  ctx.scale(side, 1);
  ctx.fillStyle = color;
  const mid = (a: number, m: number, c: number) => 2 * m - (a + c) / 2;
  const c: Pt = [mid(p![0], q![0], r![0]), mid(p![1], q![1], r![1])];
  brush(
    ctx,
    26,
    (t) => {
      const k = 1 - t;
      return [
        k * k * p![0] + 2 * k * t * c[0] + t * t * r![0],
        k * k * p![1] + 2 * k * t * c[1] + t * t * r![1],
      ];
    },
    (t) =>
      0.5 *
      (t < 0.45
        ? p![2] + (q![2] - p![2]) * (t / 0.45)
        : q![2] + (r![2] - q![2]) * ((t - 0.45) / 0.55)),
  );
  ctx.restore();
}

const shade = (skin: string, k: number) =>
  mix(skin, bySkin(skin, "#a4502f", "#7c3a20", "#2c120c"), k);
export function castNose(ctx: Ctx, kind: CastFace["nose"], skin: string) {
  ctx.lineCap = "round";
  if (kind === "dot") {
    ctx.fillStyle = shade(skin, 0.42);
    dot(ctx, 0, 0, 5.4, 3.6);
    return;
  }
  ctx.strokeStyle = ctx.fillStyle = shade(skin, 0.6);
  if (kind === "nostril") {
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      brush(
        ctx,
        8,
        (t) => bez([4, 3], [6, 0.5], [9, 0.5], [11, 4], t),
        (t) => 0.8 + 1.4 * Math.sin(Math.PI * t),
      );
      ctx.restore();
    }
    ctx.globalAlpha = 0.45;
    brush(
      ctx,
      8,
      (t) => [-2 - 1.2 * t, -26 + 13 * t],
      (t) => 1.4 * Math.sin(Math.PI * (0.1 + 0.8 * t)),
    );
    ctx.globalAlpha = 1;
    return;
  }
  // 鼻すじ: 見る人の 左の 線と、下の 丸み
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.moveTo(-7, -50);
  ctx.quadraticCurveTo(-9, -18, -20, 0);
  ctx.quadraticCurveTo(-10, 8, 0, 7);
  ctx.quadraticCurveTo(-4, -20, -7, -50);
  ctx.fill();
  ctx.globalAlpha = 1;
  brush(
    ctx,
    26,
    (t) =>
      t < 0.5
        ? bez([-8, -34], [-9, -18], [-13, -10], [-18, -2], t * 2)
        : bez([-18, -2], [-19, 6], [-9, 6], [0, 8], t * 2 - 1),
    (t) => 0.6 + 1.7 * Math.sin(Math.PI * Math.min(1, 0.05 + t)) ** 0.8,
  );
  brush(
    ctx,
    10,
    (t) => bez([2, 8], [9, 6], [15, 6], [16, -1], t),
    (t) => 1.8 * (1 - 0.55 * t),
  );
}

/** 開けた 口: 上の 線は 横に まっすぐ、下は 丸い。上の 歯と したが 見える。 */
function openMouth(ctx: Ctx, w: number, h: number, skin: string) {
  const top = -h * 0.42;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-w, top - 2);
    ctx.quadraticCurveTo(0, top + h * 0.2, w, top - 2);
    ctx.bezierCurveTo(w * 0.94, h * 0.34, w * 0.52, h * 0.62, 0, h * 0.62);
    ctx.bezierCurveTo(-w * 0.52, h * 0.62, -w * 0.94, h * 0.34, -w, top - 2);
    ctx.closePath();
  };
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = bySkin(skin, "#b4483f", "#9c3a34", "#6e2222");
  ctx.fillRect(-w * 1.2, -h, w * 2.4, h * 2);
  ctx.fillStyle = "#f3988c";
  dot(ctx, 0, h * 0.66, w * 0.72, h * 0.5);
  ctx.fillStyle = "#fffdf8";
  ctx.beginPath();
  ctx.moveTo(-w, top - 6);
  ctx.lineTo(w, top - 6);
  ctx.lineTo(w * 0.82, top + h * 0.2);
  ctx.quadraticCurveTo(0, top + h * 0.42, -w * 0.82, top + h * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  path();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = bySkin(skin, "#7a2f2a", "#6a2420", "#3e1210");
  ctx.lineWidth = 3.4;
  ctx.stroke();
}
export function castMouth(
  ctx: Ctx,
  m: CastFace["mouth"],
  skin: string,
  how: "rest" | "joy" | "talk",
) {
  if (how === "joy") return openMouth(ctx, m.kind === "line" ? m.w * 0.98 : m.w * 1.06, 40, skin);
  if (how === "talk") return openMouth(ctx, m.w * 0.72, 26, skin);
  if (m.kind === "open") return openMouth(ctx, m.w, m.h, skin);
  const line = bySkin(skin, "#8c3b2e", "#6e2a20", "#3e1510");
  if (m.kind === "line") {
    ctx.fillStyle = line;
    brush(
      ctx,
      30,
      (t) =>
        bez(
          [-m.w, -m.h * 0.72],
          [-m.w * 0.5, m.h * 0.86],
          [m.w * 0.5, m.h * 0.86],
          [m.w, -m.h * 0.72],
          t,
        ),
      (t) => 1.5 + 1.3 * Math.sin(Math.PI * t),
    );
    // 口の はしの くぼみと、下くちびるの かげ
    for (const s of [-1, 1])
      brush(
        ctx,
        6,
        (t) => [s * (m.w - 2 + 3.5 * t), -m.h * 0.72 - 6 + 9 * t],
        (t) => 1.6 * Math.sin(Math.PI * (0.15 + 0.7 * t)),
      );
    ctx.fillStyle = shade(skin, 0.3);
    brush(
      ctx,
      10,
      (t) => bez([-13, 17], [-5, 20], [5, 20], [13, 17], t),
      (t) => 2 * Math.sin(Math.PI * (0.1 + 0.8 * t)),
    );
    return;
  }
  // 歯の 見える 笑顔（くちびるの 色の ふち）
  const { w, h } = m;
  const top = -h * 0.44;
  const lip = bySkin(skin, "#e07a72", "#cb6058", "#a8494a");
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-w, top - 2);
  ctx.quadraticCurveTo(0, top + h * 0.5, w, top - 2);
  ctx.bezierCurveTo(w * 0.8, h * 0.5, w * 0.42, h * 0.78, 0, h * 0.78);
  ctx.bezierCurveTo(-w * 0.42, h * 0.78, -w * 0.8, h * 0.5, -w, top - 2);
  ctx.closePath();
  ctx.fillStyle = "#fffdf8";
  ctx.fill();
  ctx.strokeStyle = lip;
  ctx.lineWidth = 5;
  ctx.stroke();
  // 下くちびる
  ctx.fillStyle = lip;
  brush(
    ctx,
    16,
    (t) =>
      bez(
        [-w * 0.62, h * 0.56],
        [-w * 0.3, h * 0.98],
        [w * 0.3, h * 0.98],
        [w * 0.62, h * 0.56],
        t,
      ),
    (t) => 1 + 3.6 * Math.sin(Math.PI * t),
  );
  ctx.fillStyle = line;
  brush(
    ctx,
    24,
    (t) =>
      bez(
        [-w - 4, top - 5],
        [-w * 0.4, top + h * 0.38],
        [w * 0.4, top + h * 0.38],
        [w + 4, top - 5],
        t,
      ),
    (t) => 1.1 + 0.7 * Math.sin(Math.PI * t),
  );
}
