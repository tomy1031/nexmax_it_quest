import { makeCanvas } from "@/factory/text-canvas";

/** 動画の 大きさ。どの 筆も この 座標（左上が 0,0）で 描く。 */
export const W = 1600;
export const H = 900;
/** 光の にじみは この 分だけ 小さい 絵に 描いて ぼかす（速い）。 */
const GLOW_DIV = 4;

/** 動く 絵の 色（絵本風の あたたかい 色）。 */
export const INK = {
  /** 光の まん中・まわり */
  core: "#fff6dd",
  gold: "#ffc45c",
  white: "#ffffff",
  cream: "#fffbf0",
  ink: "#47352b",
  /** 札の 地の 色（上に 白い 字を のせられる 濃さ） */
  coral: "#d9566b",
  green: "#2a9f70",
  amber: "#c2730f",
  teal: "#1f7a86",
  brown: "#7a5b46",
  navy: "#235d6e",
} as const;
/** はじける 点・紙ふぶきの 4色。 */
export const WARM = ["#ff8f7a", "#ffc45c", "#7fd0a8", "#ffb7d5"] as const;

type Ctx = CanvasRenderingContext2D;
export type Tools = {
  /** 動画の 頭からの 秒 */
  t: number;
  /** ふつうに 重ねる 絵（draw の ctx と 同じ） */
  ctx: Ctx;
  /** 光（黒地に 足す）。まん中の 明るい 所を 描く */
  light: Ctx;
  /** 光の まわりの にじみ。同じ 座標で 描くと、あとで 自動で ぼける */
  glow: Ctx;
  /** public の 絵（例 "img/story/title-city.webp"）。読み終わる までは null（コマは 読み終えてから 描き直す） */
  img: (path: string) => HTMLImageElement | null;
};
/** 動く 絵の 部品。from〜to 秒の 間だけ draw が よばれる。同じ 秒なら いつも 同じ 絵に する（Math.random を 使わない）。 */
export type Part = { from: number; to: number; draw: (ctx: Ctx, t: number, g: Tools) => void };

/** 種つきの 乱数。同じ 種なら いつも 同じ 並び。 */
export function rng(seed: string | number): () => number {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
/** なめらかに ゆれる 数（0〜1）。x が 1 進むと 別の 値に なる。 */
export function noise(seed: string | number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const k = f * f * (3 - 2 * f);
  return rng(`${seed}:${i}`)() * (1 - k) + rng(`${seed}:${i + 1}`)() * k;
}

const BASE = import.meta.env.BASE_URL;
const images = new Map<string, HTMLImageElement>();
const fonts = new Set<string>();
const waiting = new Set<Promise<unknown>>();
const wait = (p: Promise<unknown>) => {
  waiting.add(p);
  void p.finally(() => waiting.delete(p));
};
function img(path: string): HTMLImageElement | null {
  const got = images.get(path);
  if (got) return got.complete && got.naturalWidth > 0 ? got : null;
  const el = new Image();
  images.set(path, el);
  el.src = BASE + path;
  wait(
    el.decode().catch(() => {
      throw new Error(`image not found: ${path}`);
    }),
  );
  return null;
}
/** 描いた 字を 覚えて、まだ 読んで いない 字体を 読む。 */
function watchText(ctx: Ctx) {
  for (const name of ["fillText", "strokeText", "measureText"] as const) {
    const run = ctx[name].bind(ctx) as (...a: unknown[]) => unknown;
    (ctx as unknown as Record<string, unknown>)[name] = (text: string, ...rest: unknown[]) => {
      for (const c of new Set(text)) {
        const key = `${/\d+ /.exec(ctx.font)?.[0] ?? ""}${c}`;
        if (fonts.has(key)) continue;
        fonts.add(key);
        wait(document.fonts.load(ctx.font, c));
      }
      return run(text, ...rest);
    };
  }
}

export type Drawn = { over: HTMLCanvasElement | null; light: HTMLCanvasElement | null };
/** 1コマを 描く 台。scale 1 で 1600×900。 */
export function makeEasel(scale: number) {
  const w = Math.round(W * scale);
  const h = Math.round(H * scale);
  const [over, ctx] = makeCanvas(w, h);
  const [lightC, light] = makeCanvas(w, h);
  const [glowC, glow] = makeCanvas(Math.ceil(w / GLOW_DIV), Math.ceil(h / GLOW_DIV));
  const [softC, soft] = makeCanvas(glowC.width, glowC.height);
  const [outC, out] = makeCanvas(w, h);
  const [oneC, one] = makeCanvas(w, h);
  const [sumC, sum] = makeCanvas(w, h);
  const tiny = makeCanvas(160, 90)[1];
  watchText(ctx);
  const all = [ctx, light, glow];
  const g: Tools = { t: 0, ctx, light, glow, img };
  const blank = (c: HTMLCanvasElement) => {
    tiny.globalCompositeOperation = "copy";
    tiny.drawImage(c, 0, 0, 160, 90);
    return !tiny.getImageData(0, 0, 160, 90).data.some((v, i) => i % 4 === 3 && v > 0);
  };
  const paint = (parts: Part[], t: number) => {
    for (const c of all) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      const s = c === glow ? scale / GLOW_DIV : scale;
      c.setTransform(s, 0, 0, s, 0, 0);
    }
    g.t = t;
    for (const p of parts) {
      for (const c of all) c.save();
      light.globalCompositeOperation = "lighter";
      glow.globalCompositeOperation = "lighter";
      try {
        p.draw(ctx, t, g);
      } finally {
        for (const c of all) c.restore();
      }
    }
  };
  /** samples 回、少しずつ 時間を ずらして 描いて 重ねる（動きの ぶれ）。 */
  return async (parts: Part[], t: number, samples: number, shutter: number): Promise<Drawn> => {
    const on = parts.filter((p) => t >= p.from && t < p.to);
    if (!on.length) return { over: null, light: null };
    // 字体と 絵が そろう まで 描き直す
    do {
      await Promise.all(waiting);
      paint(on, t);
    } while (waiting.size);
    sum.clearRect(0, 0, w, h);
    out.globalCompositeOperation = "copy";
    out.fillStyle = "#000";
    out.fillRect(0, 0, w, h);
    out.globalCompositeOperation = "source-over";
    sum.globalCompositeOperation = "lighter";
    let lit = false;
    for (let i = 0; i < samples; i += 1) {
      if (i) paint(on, t + (shutter * i) / samples);
      sum.globalAlpha = 1 / samples;
      sum.drawImage(over, 0, 0);
      const dark = blank(glowC) && blank(lightC);
      if (dark && !lit) continue;
      lit = true;
      soft.globalCompositeOperation = "copy";
      soft.filter = `blur(${3.2 * scale}px)`;
      soft.drawImage(glowC, 0, 0);
      soft.globalCompositeOperation = "lighter";
      soft.filter = `blur(${11 * scale}px)`;
      soft.globalAlpha = 0.75;
      soft.drawImage(glowC, 0, 0);
      soft.globalAlpha = 1;
      soft.filter = "none";
      one.globalCompositeOperation = "copy";
      one.fillStyle = "#000";
      one.fillRect(0, 0, w, h);
      one.globalCompositeOperation = "lighter";
      one.drawImage(softC, 0, 0, w, h);
      one.drawImage(lightC, 0, 0);
      // 今までの 平均に 1枚ずつ まぜる（1/回数 ずつ 足すと、弱い 光が 丸められて しまに なる）
      out.globalAlpha = 1 / (i + 1);
      out.drawImage(oneC, 0, 0);
    }
    return { over: blank(sumC) ? null : sumC, light: lit ? outC : null };
  };
}
