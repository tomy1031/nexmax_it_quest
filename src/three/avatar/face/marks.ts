import type { BeardStyle, FaceMark } from "@/lib/store";
import {
  deepOf,
  dot,
  hairLine,
  haze,
  lift,
  mix,
  shapePath,
  times,
  type Ctx,
  type Shape,
} from "@/three/avatar/face/ink";

/**
 * 顔の しるし（faceMark）と ひげ（beard）。単位は mm・原点は 頭の まん中・x は 右（見る 人から）・y は 下。
 * 目は (±86, 44)・鼻は (0, 86)・口は (0, 114)・ほおは (±138, 100)（avatar/head.ts の FACE）。
 */
/** 紙の ような 白い ふちの シール。 */
function sticker(
  ctx: Ctx,
  shape: Shape,
  x: number,
  y: number,
  r: number,
  color: string,
  turn: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.lineJoin = "round";
  shapePath(ctx, shape, r);
  ctx.save();
  ctx.translate(1.5, 3);
  ctx.strokeStyle = ctx.fillStyle = "rgba(150,70,40,.22)";
  ctx.lineWidth = r * 0.6;
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#fffdf6";
  ctx.lineWidth = r * 0.56;
  ctx.stroke();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = r * 0.12;
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.62)";
  if (shape !== "flower") dot(ctx, -r * 0.34, -r * 0.34, r * 0.2, r * 0.13, -0.6);
  ctx.restore();
}
/** ばんそうこう。 */
function plaster(ctx: Ctx, x: number, y: number, w: number, h: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = "rgba(150,70,40,.2)";
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 1, -h / 2 + 3, w, h, h * 0.46);
  ctx.fill();
  ctx.fillStyle = "#f3c398";
  ctx.strokeStyle = "#c98a5a";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.46);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff0dc";
  ctx.beginPath();
  ctx.roundRect(-w * 0.18, -h * 0.36, w * 0.36, h * 0.72, 3);
  ctx.fill();
  ctx.fillStyle = "#c98a5a";
  for (const s of [-1, 1]) for (const v of [-0.17, 0.17]) dot(ctx, s * w * 0.33, v * h, 1.7);
  ctx.restore();
}
const mole = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.fillStyle = "#4a2a20";
  dot(ctx, x, y, r);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  dot(ctx, x - r * 0.3, y - r * 0.35, r * 0.3);
};
/** 両方の ほおに 描く（x の ＋ が 外がわ）。 */
const both = (ctx: Ctx, draw: () => void) => {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    draw();
    ctx.restore();
  }
};

export const FACE_MARKS: Partial<Record<FaceMark, (ctx: Ctx) => void>> = {
  bandaid: (c) => plaster(c, 140, 108, 60, 25, -0.38),
  star: (c) => sticker(c, "star", 143, 106, 21, "#ffc02e", 0.18),
  mole: (c) => mole(c, 42, 124, 4.8),
  tearMole: (c) => mole(c, 123, 92, 4.6),
  heart: (c) => sticker(c, "heart", 143, 106, 18, "#ee4f63", 0.2),
  sakura: (c) => {
    sticker(c, "flower", 141, 104, 21, "#f994b4", 0.2);
    c.fillStyle = "#e0527c";
    dot(c, 141, 104, 4.6);
  },
  // ペイント: 運動会の 応援の ような 太い 線
  paint: (c) =>
    both(c, () => {
      c.lineCap = "round";
      c.lineWidth = 9;
      for (const [y, color] of [
        [94, "#ff7043"],
        [110, "#2f9fd6"],
      ] as const) {
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(122, y + 4);
        c.quadraticCurveTo(142, y + 1, 162, y - 7);
        c.stroke();
      }
    }),
  glitter: (c) =>
    both(c, () => {
      for (const [x, y, r, color, shape] of [
        [92, 112, 6.5, "#ff9fb8", "spark"],
        [114, 104, 10, "#ffc23a", "star"],
        [136, 90, 8.5, "#7fd0ee", "spark"],
        [151, 74, 5.5, "#ffc23a", "spark"],
      ] as const) {
        c.save();
        c.translate(x, y);
        c.lineJoin = "round";
        c.strokeStyle = "rgba(255,253,246,.95)";
        c.lineWidth = 4;
        shapePath(c, shape, r);
        c.stroke();
        c.fillStyle = color;
        c.fill();
        c.restore();
      }
    }),
  noseBandaid: (c) => plaster(c, 0, 79, 66, 24, -0.06),
  onigiri: (c) => {
    c.save();
    c.translate(39, 107);
    c.rotate(-0.55);
    c.fillStyle = "rgba(140,80,50,.28)";
    dot(c, 1, 4, 13.5, 9);
    c.fillStyle = "#fffef8";
    c.strokeStyle = "#c9ad8c";
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(0, 0, 13, 8.4, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  },
};

/** ひげの 色（髪より 少し こい）と、毛の 明るい 線の 色。 */
const furOf = (hair: string) => [mix(hair, "#1d120e", 0.16), `${lift(hair, 0.15)}88`] as const;
/** 口ひげ（y = 鼻の 下の 高さ）。 */
function mustache(c: Ctx, hair: string, w = 44) {
  const [fur, light] = furOf(hair);
  both(c, () => {
    c.fillStyle = fur;
    c.beginPath();
    c.moveTo(0, 94);
    c.bezierCurveTo(w * 0.2, 86, w * 0.56, 89, w * 0.76, 97);
    c.bezierCurveTo(w * 0.88, 101, w, 100, w * 1.08, 94);
    c.bezierCurveTo(w * 1.12, 108, w * 0.8, 113, w * 0.54, 108);
    c.bezierCurveTo(w * 0.32, 104, w * 0.16, 102, 0, 102);
    c.fill();
    c.fillStyle = light;
    hairLine(c, [w * 0.16, 94], [w * 0.74, 102], 4, -3);
  });
}
/** ひげ。hair = 髪の 色（口の 下に 描き、口は 上に 重なる）。 */
export const BEARDS: Partial<Record<BeardStyle, (ctx: Ctx, hair: string, skin: string) => void>> = {
  mustache: (c, hair) => mustache(c, hair),
  // あごひげ: あごの 線に そった、よこに 広い 丸い ひげ（上の ふちだけ はだに とける）
  goatee: (c, hair) => {
    const fur = mix(hair, lift(hair, 0.12), 0.5);
    c.save();
    c.translate(0, 212);
    c.scale(1.24, 1);
    const g = c.createRadialGradient(0, 0, 26, 0, 0, 41);
    g.addColorStop(0, fur);
    g.addColorStop(0.55, `${fur}f0`);
    g.addColorStop(0.82, `${fur}98`);
    g.addColorStop(1, `${fur}00`);
    c.fillStyle = g;
    dot(c, 0, 0, 41);
    c.restore();
    // 毛先: ふちに そって ねた 太い ふさ
    c.fillStyle = fur;
    for (const s of [-1, 1])
      for (const [x0, y0, x1, y1] of [
        [44, 208, 34, 184],
        [30, 196, 17, 177],
        [12, 192, 2, 175],
      ] as const)
        hairLine(c, [s * x0, y0], [s * x1, y1], 15, s * 4);
  },
  // うすい ひげ: はだを 少し 暗くした かげが あごと 鼻の 下に とけ、短い 毛が まばらに ある
  stubble: (c, hair, skin) => {
    const shade = times(mix(skin, hair, 0.05), 0.86);
    haze(c, 0, 196, 178, 78, shade, 0.62);
    haze(c, 0, 101, 66, 18, shade, 0.42);
    const rand = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
    c.fillStyle = `${mix(mix(hair, "#1d120e", 0.5 * deepOf(skin)), skin, 0.3)}90`;
    const hairAt = (x: number, y: number, n: number) =>
      hairLine(c, [x, y], [x + (rand(n + 40) - 0.5) * 3 + x * 0.012, y + 4.6], 2.8);
    // あごの 線に そって まばらに・口の 上に 左右 3本ずつ
    for (let i = 0; i < 26; i += 1) {
      const x = (i - 12.5) * 9.4 + (rand(i) - 0.5) * 8;
      hairAt(x, 199 - (((i * 7) % 5) / 4) * 34 - (x / 120) ** 2 * 18, i);
    }
    for (let i = 0; i < 6; i += 1)
      hairAt((i % 2 ? 1 : -1) * (11 + Math.floor(i / 2) * 11), 96 + rand(i + 7) * 7, i);
  },
  // もじゃもじゃ: もみあげから あごまで つながる、ふわふわの たば（耳の 手前で 終わる）
  full: (c, hair) => {
    const [fur, light] = furOf(hair);
    const edge = (x: number) => {
      const a = Math.abs(x) / 210;
      const side = Math.max(0, Math.abs(x) - 190) / 14;
      return (
        138 - 17 * Math.exp(-(((Math.abs(x) - 62) / 34) ** 2)) - 74 * a ** 2.2 - 62 * side ** 1.4
      );
    };
    c.fillStyle = fur;
    for (let i = -6; i <= 6; i += 1) dot(c, i * 32, edge(i * 32) + 14, 22, 19);
    c.beginPath();
    for (let x = -216; x <= 216; x += 6) c.lineTo(x, edge(x) + 12);
    c.lineTo(216, 240);
    c.lineTo(-216, 240);
    c.fill();
    mustache(c, hair, 50);
    // ふさの 丸い 線（少しだけ。上の 段は 大きく、下の 段は 小さい）
    c.strokeStyle = light;
    c.lineWidth = 6;
    for (const [x, y, r] of TUFTS)
      both(c, () => {
        c.beginPath();
        c.arc(x, y, r, 0.2 * Math.PI, 0.8 * Math.PI);
        c.stroke();
      });
  },
};
/** もじゃもじゃの ふさ: 横・高さ・大きさ（左右 同じ）。 */
const TUFTS = [
  [0, 160, 17],
  [52, 152, 18],
  [106, 144, 18],
  [156, 118, 17],
  [27, 182, 13],
  [80, 176, 14],
  [132, 160, 13],
] as const;
