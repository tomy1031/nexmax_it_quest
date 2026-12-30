import type { MouthStyle } from "@/lib/store";
import type { Expression } from "@/three/chibi";
import { FUWA } from "@/three/avatar/fuwa";
import { bySkin, deepOf, dot, lipOf, type Ctx } from "@/three/avatar/face/ink";

/**
 * 口（mouth）。単位は mm・原点は 口の まん中・x は 右・y は 下。
 * 1つの 口に 3つの 形: rest = ふつう・joy = 笑う（選んだ 口らしさが のこる）・talk = 話す とき（あいた 形）。
 */
const TONGUE = "#f38a8c";
const TOOTH = "#fffdf6";
/** はだに 合わせた 口の 色と 線の 太さ（drawMouth が はじめに 決める。こい はだは 線を 暗く・太く）。 */
let pen = penOf("#fde5d0");
function penOf(skin: string) {
  return {
    line: lipOf(skin),
    fat: 1 + 0.2 * deepOf(skin),
    inside: bySkin(skin, "#8a2f30", "#76232a", "#4e1218"),
    lips: bySkin(skin, "#e8797b", "#cf5f5f", "#b04a4e"),
    lipLine: bySkin(skin, "#a83a45", "#8a2a34", "#561419"),
  };
}

/** 1本の 線の 口: 半分の はば・はしの 高さ・まん中の 深さ・太さ。 */
function line(ctx: Ctx, w: number, end: number, deep: number, thick = 6.4) {
  ctx.lineWidth = thick * pen.fat;
  ctx.beginPath();
  ctx.moveTo(-w, end);
  ctx.bezierCurveTo(-w * 0.56, deep, w * 0.56, deep, w, end);
  ctx.stroke();
}
/** 見本: 白い 歯が 見える、上品な 笑顔（くちびるの 色の ふち。下くちびるが 少し あつい）。 */
function toothSmile(ctx: Ctx, w: number, h: number) {
  const top = -h * 0.42;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-w, top - 1);
    ctx.quadraticCurveTo(0, top + h * 0.42, w, top - 1);
    ctx.bezierCurveTo(w * 0.84, h * 0.62, w * 0.42, h * 0.86, 0, h * 0.86);
    ctx.bezierCurveTo(-w * 0.42, h * 0.86, -w * 0.84, h * 0.62, -w, top - 1);
    ctx.closePath();
  };
  shape();
  ctx.fillStyle = TOOTH;
  ctx.fill();
  ctx.lineWidth = 5.4;
  ctx.strokeStyle = pen.lips;
  ctx.stroke();
  // 口の はしと 上の 線は 少し こい
  ctx.lineWidth = 3;
  ctx.strokeStyle = pen.lipLine;
  ctx.beginPath();
  ctx.moveTo(-w - 2, top - 3);
  ctx.quadraticCurveTo(0, top + h * 0.42, w + 2, top - 3);
  ctx.stroke();
}
interface Open {
  /** 上の 歯・八重歯・したを 出す・口の 上の ふちの 形。 */
  teeth?: boolean;
  fang?: boolean;
  cat?: boolean;
  /** 右の はしを 上げる。 */
  tilt?: number;
  rim?: string;
}
/** 開いた 口: 半分の はば・高さ。上は ゆるい 弓・下は 丸い。 */
function open(ctx: Ctx, w: number, h: number, o: Open = {}) {
  const top = -h * 0.36;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-w, top);
    if (o.cat) {
      ctx.bezierCurveTo(-w * 0.8, top + h * 0.34, -w * 0.12, top + h * 0.34, 0, top - h * 0.04);
      ctx.bezierCurveTo(w * 0.12, top + h * 0.34, w * 0.8, top + h * 0.34, w, top);
    } else ctx.quadraticCurveTo(0, top + h * 0.26, w, top);
    ctx.bezierCurveTo(w * 1.04, h * 0.4, w * 0.6, h, 0, h);
    ctx.bezierCurveTo(-w * 0.6, h, -w * 1.04, h * 0.4, -w, top);
    ctx.closePath();
  };
  ctx.save();
  ctx.rotate(-(o.tilt ?? 0));
  ctx.save();
  shape();
  ctx.clip();
  ctx.fillStyle = pen.inside;
  ctx.fillRect(-70, -70, 140, 140);
  // した: まん中が 少し へこんだ 丸い 山
  ctx.fillStyle = TONGUE;
  dot(ctx, -w * 0.24, h * 1.02, w * 0.46, h * 0.56);
  dot(ctx, w * 0.24, h * 1.02, w * 0.46, h * 0.56);
  ctx.fillStyle = TOOTH;
  if (o.teeth) {
    ctx.beginPath();
    ctx.roundRect(-w * 0.8, top - h * 0.2, w * 1.6, h * 0.52, h * 0.16);
    ctx.fill();
  }
  if (o.fang) tooth(ctx, w * 0.46, top + h * 0.12, 6, h * 0.36);
  ctx.restore();
  shape();
  ctx.lineWidth = 5 * pen.fat;
  if (o.rim) {
    ctx.strokeStyle = o.rim;
    ctx.lineWidth = 7.5 * pen.fat;
  }
  ctx.stroke();
  ctx.restore();
}
/** 小さい 歯（先の まるい 三角）。 */
function tooth(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x - w, y - 1);
  ctx.quadraticCurveTo(x - w * 0.5, y + h * 1.1, x, y + h);
  ctx.quadraticCurveTo(x + w * 0.6, y + h * 0.9, x + w, y - 1);
  ctx.closePath();
  ctx.fill();
}
/** ならんだ 歯の 口（にかっ）。 */
function grin(ctx: Ctx, w: number, h: number) {
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.55);
    ctx.quadraticCurveTo(0, -h * 0.02, w, -h * 0.55);
    ctx.bezierCurveTo(w * 1.02, h * 0.5, w * 0.5, h, 0, h);
    ctx.bezierCurveTo(-w * 0.5, h, -w * 1.02, h * 0.5, -w, -h * 0.55);
    ctx.closePath();
  };
  shape();
  ctx.fillStyle = TOOTH;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#d9b7ac";
  ctx.beginPath();
  ctx.moveTo(-w, h * 0.02);
  ctx.quadraticCurveTo(0, h * 0.62, w, h * 0.02);
  for (const k of [-0.5, 0, 0.5]) {
    ctx.moveTo(w * k, -h);
    ctx.lineTo(w * k * 0.92, h);
  }
  ctx.stroke();
  ctx.restore();
  shape();
  ctx.lineWidth = 5.4 * pen.fat;
  ctx.stroke();
}
/** ねこの 口。 */
function cat(ctx: Ctx, w = 15, h = 11) {
  ctx.lineWidth = 6 * pen.fat;
  ctx.beginPath();
  ctx.moveTo(-w * 1.7, -h * 0.5);
  ctx.bezierCurveTo(-w * 1.6, h * 0.9, -w * 0.2, h * 0.9, 0, -h * 0.55);
  ctx.bezierCurveTo(w * 0.2, h * 0.9, w * 1.6, h * 0.9, w * 1.7, -h * 0.5);
  ctx.stroke();
}
/** なみ: 山の 数・はば・高さ。 */
function wave(ctx: Ctx, w: number, h: number, n: number) {
  ctx.lineWidth = 6.2 * pen.fat;
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    ctx.lineTo(-w + 2 * w * t, -Math.sin(t * Math.PI * n) * h);
  }
  ctx.stroke();
}
/** 口から 出した した。 */
function tongueOut(ctx: Ctx, x: number, y: number, r: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.bezierCurveTo(-r * 1.1, r * 1.9, r * 1.1, r * 1.9, r, 0);
  ctx.closePath();
  ctx.fillStyle = TONGUE;
  ctx.fill();
  ctx.lineWidth = 4 * pen.fat;
  ctx.stroke();
  ctx.strokeStyle = "#d96a70";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.2);
  ctx.lineTo(0, r * 0.8);
  ctx.stroke();
  ctx.restore();
}
/** くちびる: 上は 小さい 山が 2つ・下は ふっくら。まん中に 笑った 線。 */
function lips(ctx: Ctx, w: number) {
  ctx.fillStyle = pen.lips;
  ctx.beginPath();
  ctx.moveTo(-w, -4);
  ctx.bezierCurveTo(-w * 0.8, -13, -w * 0.24, -15, 0, -9);
  ctx.bezierCurveTo(w * 0.24, -15, w * 0.8, -13, w, -4);
  ctx.bezierCurveTo(w * 0.86, 17, -w * 0.86, 17, -w, -4);
  ctx.fill();
  ctx.strokeStyle = pen.lipLine;
  line(ctx, w, -4.5, 3.5, 4);
  ctx.fillStyle = "rgba(255,255,255,.6)";
  dot(ctx, -w * 0.3, 6, w * 0.2, 2.4, -0.1);
}

interface MouthDef {
  rest: (ctx: Ctx) => void;
  joy?: (ctx: Ctx) => void;
  talk?: (ctx: Ctx) => void;
}
export const MOUTHS: Record<MouthStyle, MouthDef> = {
  smile: { rest: (c) => line(c, 23, -6, 11) },
  soft: {
    rest: (c) => {
      line(c, 29, -3, 6, 5.8);
      c.globalAlpha = 0.28;
      line(c, 9, 12, 15, 4);
      c.globalAlpha = 1;
    },
    joy: (c) => open(c, 32, 23),
  },
  open: { rest: (c) => open(c, 28, 26), joy: (c) => open(c, 34, 32) },
  happy: {
    rest: (c) => open(c, 39, 34, { teeth: true }),
    joy: (c) => open(c, 42, 38, { teeth: true }),
  },
  grin: { rest: (c) => grin(c, 38, 20), joy: (c) => grin(c, 43, 25) },
  cat: {
    rest: (c) => cat(c),
    joy: (c) => open(c, 27, 25, { cat: true }),
    talk: (c) => open(c, 21, 17, { cat: true }),
  },
  flat: { rest: (c) => line(c, 17, 0, 0.6), joy: (c) => open(c, 27, 19) },
  pout: {
    rest: (c) => {
      line(c, 18, 6, -10);
      c.globalAlpha = 0.3;
      line(c, 7, 15, 17, 4);
      c.globalAlpha = 1;
    },
    joy: (c) => open(c, 24, 20),
  },
  tiny: {
    rest: (c) => line(c, 10, -3, 6, 6.2),
    joy: (c) => open(c, 18, 19),
    talk: (c) => open(c, 12, 12),
  },
  side: {
    rest: (c) => {
      c.lineWidth = 6.4 * pen.fat;
      c.beginPath();
      c.moveTo(-20, 1);
      c.bezierCurveTo(-6, 10, 14, 8, 27, -11);
      c.stroke();
      // 上がった はしの えくぼ
      c.lineWidth = 4.6 * pen.fat;
      c.beginPath();
      c.moveTo(21, -15);
      c.quadraticCurveTo(29, -13, 32, -6);
      c.stroke();
    },
    joy: (c) => open(c, 33, 27, { teeth: true, tilt: 0.2 }),
    talk: (c) => open(c, 24, 17, { tilt: 0.18 }),
  },
  tongue: {
    rest: (c) => {
      tongueOut(c, 8, 3, 12.5, -0.12);
      line(c, 25, -6, 11);
    },
    joy: (c) => {
      open(c, 33, 26);
      tongueOut(c, 4, 20, 12, -0.05);
    },
  },
  tooth: {
    rest: (c) => {
      c.fillStyle = TOOTH;
      tooth(c, 12, 5, 7.5, 15);
      c.lineWidth = 3.6 * pen.fat;
      c.stroke();
      line(c, 26, -6, 11);
    },
    joy: (c) => open(c, 35, 31, { fang: true }),
    talk: (c) => open(c, 25, 19, { fang: true }),
  },
  ohh: {
    rest: (c) => oh(c, 14, 16),
    joy: (c) => open(c, 26, 28),
    talk: (c) => oh(c, 11, 11),
  },
  wavy: { rest: (c) => wave(c, 27, 5, 3), joy: (c) => open(c, 30, 22) },
  lips: {
    // 見本: 歯が 少し 見える、上品な 笑顔
    rest: (c) => (FUWA ? toothSmile(c, 35, 21) : lips(c, 21)),
    joy: (c) => open(c, 31, 27, { teeth: true, rim: pen.lips }),
    talk: (c) => open(c, 21, 16, { rim: pen.lips }),
  },
};
/** 丸く あいた 口。 */
function oh(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = pen.inside;
  dot(ctx, 0, 3, w, h);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = TONGUE;
  dot(ctx, 0, 3 + h * 0.95, w * 0.8, h * 0.6);
  ctx.restore();
  ctx.lineWidth = 5 * pen.fat;
  ctx.beginPath();
  ctx.ellipse(0, 3, w, h, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/** 表情の 口（笑うは 選んだ 口の joy）。 */
const MOOD: Partial<Record<Expression, (ctx: Ctx) => void>> = {
  surprised: (c) => oh(c, 15, 19),
  // 考える: 片方へ 寄った 小さい 口
  thinking: (c) => {
    c.lineWidth = 6.2 * pen.fat;
    c.beginPath();
    c.moveTo(-6, 2);
    c.quadraticCurveTo(8, 3, 23, -4);
    c.stroke();
  },
  // おいしい: とじた 大きい 笑いと、口の はしの した
  tasty: (c) => {
    tongueOut(c, 20, 2, 8, -0.5);
    line(c, 28, -7, 15, 6.6);
  },
  tired: (c) => wave(c, 20, 4, 3),
  troubled: (c) => {
    c.lineWidth = 6.2 * pen.fat;
    c.beginPath();
    c.moveTo(-18, 8);
    c.bezierCurveTo(-12, -9, -2, -5, 2, -3);
    c.bezierCurveTo(8, 0, 13, -4, 18, 6);
    c.stroke();
  },
};

/** 表情の まま 話す 口（ふつうの 絵と 入れかわって、動いて 見える 形）。うれしい 顔は 選んだ 口の 笑いを 少し とじる。 */
const MOOD_TALK: Partial<Record<Expression, (ctx: Ctx) => void>> = {
  surprised: (c) => oh(c, 11, 10),
  thinking: (c) => {
    c.translate(9, 0);
    oh(c, 9, 7);
  },
  tired: (c) => oh(c, 13, 7),
  // こまる: 上が 丸く、はしの 下がった 小さい 口
  troubled: (c) => {
    c.beginPath();
    c.moveTo(-17, 10);
    c.bezierCurveTo(-16, -13, 16, -13, 17, 10);
    c.quadraticCurveTo(0, 4, -17, 10);
    c.closePath();
    c.fillStyle = pen.inside;
    c.fill();
    c.lineWidth = 5 * pen.fat;
    c.stroke();
  },
};

/** 口を 描く。talk = 話して いる 間の、あいた 形。 */
export function drawMouth(
  ctx: Ctx,
  own: MouthStyle,
  x: number,
  y: number,
  mood: Expression,
  skin: string,
  talk = false,
) {
  pen = penOf(skin);
  const m = MOUTHS[own];
  const normal = (c: Ctx) => open(c, 24, 18);
  const wide = (c: Ctx) => open(c, 37, 33);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = pen.line;
  if (mood === "happy") {
    if (talk) {
      ctx.translate(0, -3);
      ctx.scale(0.86, 0.52);
    }
    (m.joy ?? wide)(ctx);
  } else if (talk) (MOOD_TALK[mood] ?? m.talk ?? normal)(ctx);
  else (MOOD[mood] ?? m.rest)(ctx);
  ctx.restore();
}
