import { Color, SRGBColorSpace } from "three";

/** 顔の 絵で みんなが 使う 線と 形（単位は mm・y は 下）。 */
export type Ctx = CanvasRenderingContext2D;
/** 目の ふち・まつげの 線の 色。 */
export const INK = "#2a1510";
/** うすい はだの 口の 線の 色。 */
const LIP = "#6e2f28";

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const parts = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const toHex = (v: readonly number[]) =>
  `#${v
    .map((x) =>
      Math.round(Math.min(255, Math.max(0, x)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
/** 色を まぜる（見た目の 値の まま）。 */
export const mix = (a: string, b: string, k: number) => {
  const [p, q] = [parts(a), parts(b)];
  return toHex(p.map((v, i) => lerp(v, q[i]!, k)));
};
/** 同じ 色あいの まま 明るく する（目の 下の 光・つや）。 */
export function lift(hex: string, light: number, sat = 0): string {
  const c = new Color(hex);
  const h = c.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  // 茶色や 赤は、明るい ほど 少し 黄色へ（はちみつの ような 色）
  const warm = h.h < 0.12 ? Math.min(0.12, h.h + light * 0.07) : h.h;
  c.setHSL(warm, Math.min(1, h.s * (1 + sat)), Math.min(0.92, h.l + light), SRGBColorSpace);
  return `#${c.getHexString()}`;
}
export const rgbOf = (hex: string) => parts(hex).join(",");
/** 明るさの かけ算（1 より 大きいと 明るい）。 */
export const times = (hex: string, k: number) => toHex(parts(hex).map((v) => v * k));

/** 見た目の 明るさ（0〜255）。 */
export const lightOf = (hex: string) => {
  const [r, g, b] = parts(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};
/** はだの こさ: 0 = いちばん うすい 〜 1 = いちばん こい（#6d4631）。口・鼻・ほっぺ・ひげの 色を ここから 決める。 */
export const deepOf = (skin: string) =>
  Math.min(1, Math.max(0, (222 - lightOf(skin)) / (222 - 80)));
/** はだの こさで 3つの 色を つなぐ（うすい・中・こい）。 */
export const bySkin = (skin: string, light: string, mid: string, dark: string) => {
  const k = deepOf(skin) * 2;
  return k < 1 ? mix(light, mid, k) : mix(mid, dark, k - 1);
};
/** 口の 線・鼻の 線の 色。はだが こいほど 暗い。 */
export const lipOf = (skin: string) => bySkin(skin, LIP, "#54231c", "#2a100e");
/** ほおの 赤み（耳の 中も 同じ）。こい はだは ベリー色。 */
export const flushOf = (skin: string) => bySkin(skin, "#ff8d80", "#d8604c", "#a5443a");

export function dot(ctx: Ctx, x: number, y: number, rx: number, ry = rx, turn = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}
/** ふちが とける 丸（赤み・光）。k = まん中の こさ。 */
export function glow(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rgb: string,
  k: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${k})`);
  g.addColorStop(0.5, `rgba(${rgb},${k * 0.68})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** ふちが どこか 分からない 赤み（ほっぺ・ひげの 地）。glow より ゆっくり うすく なる。 */
export function haze(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  k: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  const rgb = rgbOf(color);
  for (let i = 0; i <= 8; i += 1) {
    const t = i / 8;
    g.addColorStop(
      t,
      `rgba(${rgb},${(k * (0.5 + 0.5 * Math.cos(Math.PI * t)) ** 0.9).toFixed(4)})`,
    );
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 根もとが 太く、先が 細い 線（まつげ・ひげ）。曲がりは bend（＋ で 右に ふくらむ）。 */
export function hairLine(
  ctx: Ctx,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  width: number,
  bend = 0,
) {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const n = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / n, dx / n];
  const [cx, cy] = [x0 + dx * 0.5 - nx * bend, y0 + dy * 0.5 - ny * bend];
  const w = width / 2;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * w, y0 + ny * w);
  ctx.quadraticCurveTo(cx + nx * w * 0.8, cy + ny * w * 0.8, x1, y1);
  ctx.quadraticCurveTo(cx - nx * w * 0.8, cy - ny * w * 0.8, x0 - nx * w, y0 - ny * w);
  ctx.arc(x0, y0, w, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  ctx.closePath();
  ctx.fill();
}

/** 小さい しるしの 形（目の 光・ほおの しるしが 使う）。まん中が 原点・半分の 大きさが r。道だけ 作る。 */
export type Shape = "spark" | "star" | "heart" | "flower" | "moon" | "bolt";
export function shapePath(ctx: Ctx, shape: Shape, r: number) {
  ctx.beginPath();
  if (shape === "spark") {
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      const b = a + Math.PI / 4;
      const p = [Math.cos(a) * r, Math.sin(a) * r * 1.12] as const;
      const c = [Math.cos(b) * r * 0.2, Math.sin(b) * r * 0.2] as const;
      const e = [Math.cos(a + Math.PI / 2) * r, Math.sin(a + Math.PI / 2) * r * 1.12] as const;
      if (!i) ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo(c[0], c[1], e[0], e[1]);
    }
  } else if (shape === "star") {
    // 角の まるい ほし
    const at = (i: number) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 ? r * 0.56 : r;
      return [Math.cos(a) * k, Math.sin(a) * k] as const;
    };
    for (let i = 0; i < 10; i += 1) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
      const t = (i + 1) % 2 ? 0.86 : 0.7;
      const from = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] as const;
      const to = [lerp(c[0], b[0], t), lerp(c[1], b[1], t)] as const;
      if (!i) ctx.moveTo(from[0], from[1]);
      else ctx.lineTo(from[0], from[1]);
      ctx.quadraticCurveTo(b[0], b[1], to[0], to[1]);
    }
  } else if (shape === "heart") {
    ctx.moveTo(0, r * 0.92);
    ctx.bezierCurveTo(-r * 0.5, r * 0.5, -r * 1.12, r * 0.1, -r * 1.02, -r * 0.42);
    ctx.bezierCurveTo(-r * 0.92, -r * 0.98, -r * 0.2, -r * 1.02, 0, -r * 0.42);
    ctx.bezierCurveTo(r * 0.2, -r * 1.02, r * 0.92, -r * 0.98, r * 1.02, -r * 0.42);
    ctx.bezierCurveTo(r * 1.12, r * 0.1, r * 0.5, r * 0.5, 0, r * 0.92);
  } else if (shape === "flower") {
    // さくら: 先が 少し われた 丸い 花びら 5まい
    const at = (a: number, k: number) => [Math.cos(a) * r * k, Math.sin(a) * r * k] as const;
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const n = Math.PI / 5;
      if (!i) ctx.moveTo(...at(a - n, 0.3));
      ctx.bezierCurveTo(...at(a - n * 0.98, 0.8), ...at(a - n * 0.62, 1.12), ...at(a - 0.13, 1.04));
      ctx.lineTo(...at(a, 0.86));
      ctx.lineTo(...at(a + 0.13, 1.04));
      ctx.bezierCurveTo(...at(a + n * 0.62, 1.12), ...at(a + n * 0.98, 0.8), ...at(a + n, 0.3));
    }
  } else if (shape === "moon") {
    ctx.arc(0, 0, r, Math.PI * 0.32, Math.PI * 1.62);
    ctx.bezierCurveTo(-r * 0.36, -r * 0.62, -r * 0.42, r * 0.5, r * 0.53, r * 0.85);
  } else {
    // ピカッ: 太い いなずま
    for (const [x, y] of [
      [0.18, -1],
      [-0.66, 0.16],
      [-0.08, 0.16],
      [-0.3, 1],
      [0.66, -0.26],
      [0.08, -0.26],
      [0.52, -1],
    ] as const)
      ctx.lineTo(x * r, y * r);
  }
  ctx.closePath();
}
