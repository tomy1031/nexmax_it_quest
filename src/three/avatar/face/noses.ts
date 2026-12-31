import type { NoseStyle } from "@/lib/store";
import { bySkin, deepOf, dot, lipOf, mix, times, type Ctx } from "@/three/avatar/face/ink";

/**
 * 鼻（nose）。頭には いつも 小さい ふくらみが あり（avatar/head.ts）、その 上に 描く。
 * 単位は mm・原点は 鼻の まん中・x は 右・y は 下。色は はだの 色から 作る。
 */
/** 鼻の 面: うすい はだは 少し 赤く、こい はだは 明るい はだの 色（赤い 丸に 見せない）。k = 目立たせる 量。 */
const blush = (skin: string, k: number) => {
  const deep = deepOf(skin);
  return mix(
    mix(skin, "#e8694c", k),
    mix(times(skin, 1.05 + 0.11 * deep), "#d9835c", k * 0.36),
    Math.min(1, deep * 1.7),
  );
};
/** 鼻の 線と、下の 小さい かげ。 */
const shade = (skin: string) => mix(skin, bySkin(skin, "#8a3420", "#6a2818", "#22100c"), 0.55);
/** ふちが 少し とける 丸。 */
function soft(ctx: Ctx, color: string, rx: number, ry: number, y = 0) {
  for (const [k, a] of [
    [1.14, 0.35],
    [1, 1],
  ] as const) {
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    dot(ctx, 0, y, rx * k, ry * k);
  }
  ctx.globalAlpha = 1;
}
const shine = (ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.85) => {
  ctx.fillStyle = `rgba(255,253,246,${a})`;
  dot(ctx, x, y, rx, ry, -0.3);
};

/** 鼻の 下の 小さい かげ（こい はだで 形が 分かる ように）。 */
function under(ctx: Ctx, skin: string, rx: number, y: number, thick = 2.6) {
  ctx.save();
  ctx.globalAlpha = 0.16 + 0.42 * deepOf(skin);
  ctx.strokeStyle = shade(skin);
  ctx.lineWidth = thick;
  ctx.beginPath();
  ctx.moveTo(-rx, y - rx * 0.36);
  ctx.quadraticCurveTo(0, y + rx * 0.36, rx, y - rx * 0.36);
  ctx.stroke();
  ctx.restore();
}

export const NOSES: Record<NoseStyle, (ctx: Ctx, skin: string) => void> = {
  none: () => {},
  dot: (c, skin) => {
    c.fillStyle = c.strokeStyle = mix(skin, bySkin(skin, "#e2683f", "#b4532f", "#5f2a1c"), 0.46);
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(6.5, 4.5);
    c.quadraticCurveTo(0, 8, -6.5, 4.5);
    c.closePath();
    c.stroke();
    c.fill();
  },
  // カーブ: 下がわの ふちだけの 線
  curve: (c, skin) => {
    c.strokeStyle = shade(skin);
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(-11, -1);
    c.bezierCurveTo(-8, 9, 8, 9, 11, -1);
    c.stroke();
  },
  // さんかく: 角の まるい 逆三角（子ねこの ような 鼻）
  triangle: (c, skin) => {
    // さんかくは 色で 見せる 鼻なので、こい はだでは 暗い 色に する
    c.fillStyle = c.strokeStyle = mix(blush(skin, 0.52), lipOf(skin), 0.75 * deepOf(skin));
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-8.5, -4);
    c.lineTo(8.5, -4);
    c.lineTo(0, 5);
    c.closePath();
    c.stroke();
    c.fill();
    shine(c, -4, -4.4, 3.4, 1.8, 0.6 - 0.25 * deepOf(skin));
  },
  // まる: 大きめの まるい 鼻
  button: (c, skin) => {
    soft(c, blush(skin, 0.42), 17, 14, -1);
    c.fillStyle = blush(skin, 0.24);
    dot(c, -2, -4, 11.5, 8.6);
    shine(c, -6, -7, 4, 2.6, 0.6 - 0.25 * deepOf(skin));
    under(c, skin, 11, 13, 3);
  },
  dots: (c, skin) => {
    c.fillStyle = shade(skin);
    for (const s of [-1, 1]) dot(c, s * 6.6, 2.5, 3.5, 2.9, s * 0.5);
  },
  // よこ向き: 「く」の 字の 線
  side: (c, skin) => {
    c.strokeStyle = shade(skin);
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(2, -17);
    c.quadraticCurveTo(-3, -4, -9, 2);
    c.quadraticCurveTo(-8, 8, 5, 6);
    c.stroke();
  },
  // すっと: 目の 間から 通った 鼻すじ
  long: (c, skin) => {
    const g = c.createLinearGradient(0, -52, 0, 4);
    const lit = 1 - 0.68 * deepOf(skin);
    g.addColorStop(0, "rgba(255,250,240,0)");
    g.addColorStop(0.55, `rgba(255,244,226,${0.62 * lit})`);
    g.addColorStop(1, `rgba(255,244,226,${0.1 * lit})`);
    c.strokeStyle = g;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(1, -50);
    c.lineTo(1, -4);
    c.stroke();
    c.strokeStyle = shade(skin);
    c.globalAlpha = 0.55;
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(-7, -44);
    c.quadraticCurveTo(-4.5, -20, -9, 0);
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = 4.8;
    c.beginPath();
    c.moveTo(-9, 1);
    c.bezierCurveTo(-6, 9, 6, 9, 9, 2);
    c.stroke();
  },
  // つやつや: 赤い 丸に 光
  shine: (c, skin) => {
    soft(c, bySkin(skin, "#ee8672", "#c96a4a", "#9a5038"), 13.5, 11);
    shine(c, -4.4, -4.2, 4.4, 3, 0.88 - 0.25 * deepOf(skin));
    shine(c, 5.2, 3.2, 1.8, 1.4, 0.7);
    under(c, skin, 9, 11);
  },
};
