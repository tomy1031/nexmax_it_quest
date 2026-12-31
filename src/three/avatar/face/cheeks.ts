import type { CheekStyle } from "@/lib/store";
import {
  bySkin,
  deepOf,
  dot,
  flushOf,
  haze,
  mix,
  shapePath,
  type Ctx,
} from "@/three/avatar/face/ink";

/**
 * ほっぺ（cheek）。片方だけを 描く（反対は うつる）。単位は mm・原点は ほおの まん中・x は 顔の 外がわ・y は 下。
 * k = こさ（おいしい 顔で 1.5）・skin = はだの 色。顔の まん中は x = -MID。
 * 赤みの 色は はだごとに 変える（flushOf。白は まぜない）。
 */
const MID = 137.5;
/** 顔の まん中より こちら だけに 描く（左右が かさならない）。 */
const half = (ctx: Ctx, draw: () => void) => {
  ctx.save();
  ctx.beginPath();
  ctx.rect(-MID, -90, 260, 180);
  ctx.clip();
  draw();
  ctx.restore();
};

/** 赤みの 上の 線や 点の 色。 */
const lineOf = (skin: string) => bySkin(skin, "#e0524e", "#b23c30", "#6f1f1a");

export const CHEEKS: Partial<Record<CheekStyle, (ctx: Ctx, k: number, skin: string) => void>> = {
  // まる: ころんと した 赤み
  round: (c, k, skin) =>
    haze(c, 2, 0, 44, 30, bySkin(skin, "#ff8a62", "#d8603c", "#a5443a"), 0.34 * k),
  // ふわっ: 目の 下まで 広がる うすい 色
  oval: (c, k, skin) => {
    haze(c, 2, -3, 76, 42, flushOf(skin), (0.4 - 0.1 * deepOf(skin)) * k);
  },
  // てれ: 赤みと、ななめの 線 3本
  lines: (c, k, skin) => {
    haze(c, 0, 0, 52, 36, flushOf(skin), 0.46 * k);
    c.strokeStyle = lineOf(skin);
    c.globalAlpha = 0.78;
    c.lineWidth = 4.8;
    c.beginPath();
    for (const x of [-15, 0, 15]) {
      c.moveTo(x + 4, -9);
      c.lineTo(x - 4, 9);
    }
    c.stroke();
    c.globalAlpha = 1;
  },
  freckles: (c, k, skin) => {
    haze(c, -4, 0, 50, 32, flushOf(skin), 0.22 * k);
    c.fillStyle = mix(skin, bySkin(skin, "#a2491f", "#7a3216", "#34130a"), 0.58);
    for (const [x, y, r] of [
      [-30, -6, 3.6],
      [-15, 4, 4.4],
      [-14, -13, 3],
      [2, -6, 4],
      [8, 9, 3.2],
      [18, -10, 3.4],
      [-31, 11, 2.8],
    ] as const)
      dot(c, x, y, r, r * 0.88);
  },
  // つやつや: もちもちの 丸と、光
  gloss: (c, k, skin) => {
    haze(c, 0, 0, 44, 35, flushOf(skin), 0.5 * k);
    c.fillStyle = flushOf(skin);
    c.globalAlpha = Math.min(1, 0.34 * k);
    dot(c, 0, 1, 26, 20);
    c.globalAlpha = 1;
    c.fillStyle = `rgba(255,250,240,${0.88 - 0.4 * deepOf(skin)})`;
    dot(c, -10, -8, 7.5, 4.4, -0.35);
    dot(c, 3, -11.5, 2.6, 2);
  },
  heart: (c, _k, skin) => {
    c.save();
    c.rotate(0.12);
    c.fillStyle = bySkin(skin, "#f9768a", "#e65a6c", "#c8485a");
    c.globalAlpha = 0.86;
    shapePath(c, "heart", 20);
    c.fill();
    c.fillStyle = "rgba(255,255,255,.6)";
    dot(c, -9, -9, 4.6, 3, -0.5);
    c.restore();
  },
  // よこなが: 鼻の 上まで つながる 帯
  wide: (c, k, skin) =>
    half(c, () => {
      haze(c, -MID + 10, -20, 140, 34, flushOf(skin), 0.32 * k);
      haze(c, -6, -5, 76, 38, flushOf(skin), 0.42 * k);
    }),
  dots: (c, k, skin) => {
    haze(c, 0, 0, 50, 36, flushOf(skin), 0.24 * k);
    c.fillStyle = bySkin(skin, "#f07a76", "#cf5548", "#a83c36");
    for (const [x, y] of [
      [-13, 6],
      [13, 6],
      [0, -9],
    ] as const)
      dot(c, x, y, 6.4);
  },
  // さくら: 赤みの 上に 花びらが 2まい
  petal: (c, k, skin) => {
    haze(c, 0, 2, 52, 36, flushOf(skin), 0.36 * k);
    for (const [x, y, r, s] of [
      [-10, 3, -0.7, 1],
      [15, -8, 0.6, 0.78],
    ] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(r);
      c.scale(s, s);
      c.fillStyle = bySkin(skin, "#f98fae", "#f28aa6", "#e67f9a");
      c.beginPath();
      c.moveTo(0, 15);
      c.bezierCurveTo(-17, 4, -13, -14, -4, -15);
      c.lineTo(0, -9);
      c.lineTo(4, -15);
      c.bezierCurveTo(13, -14, 17, 4, 0, 15);
      c.fill();
      c.strokeStyle = "rgba(255,240,244,.8)";
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(0, 9);
      c.lineTo(0, -4);
      c.stroke();
      c.restore();
    }
  },
  // ひやけ: ほおの 高い 所と 鼻の 上が 赤く、はだより 少し 明るい かわいた 線
  sunburn: (c, k, skin) =>
    half(c, () => {
      const tan = bySkin(skin, "#f4735a", "#d4553a", "#a33d2c");
      haze(c, -4, -3, 66, 38, tan, 0.44 * k);
      haze(c, -MID, -24, 48, 28, tan, 0.42 * k);
      c.strokeStyle = mix(skin, "#fff0dc", 0.42 - 0.12 * deepOf(skin));
      c.globalAlpha = 0.8;
      c.lineWidth = 3.4;
      c.beginPath();
      for (const x of [-16, -3, 10]) {
        c.moveTo(x, -8);
        c.lineTo(x + 6, 2);
      }
      c.stroke();
      c.globalAlpha = 1;
    }),
};
