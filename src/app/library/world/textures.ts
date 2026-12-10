import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  drawRuby,
  ensureFont,
  FONT_FAMILY,
  makeCanvas,
  roundRect,
  toTexture,
} from "@/factory/text-canvas";
import { BASE_URL } from "@/lib/env";
import { useSettings } from "@/lib/store";

/**
 * 3D の 図書館の 板の 絵（看板・本の 表紙・ゲーム機の 画面）。看板工場（src/factory/text-canvas.ts）で 描く。
 * ふりがなは 読み方の データから（手で 書かない）。こい 地の 上は 字も ふりがなも 白（tomy さん 2026-11-22）。
 * ゲーム機の 画面の 絵は、ゲームの 名前の 字と、ゲーム自身の ドット絵（写した もの）と、図形だけで 描く。
 */

export const DOT_FONT = `"DotGothic16", ${FONT_FAMILY}`;
/** クエストの ドットの 字（ゲームの 画面と 同じ。scripts/sync_quest.mjs が 写した もの）。 */
export const DOT_CSS = `${BASE_URL}library/quest/fonts/dot.css`;

const images = new Map<string, Promise<HTMLImageElement | null>>();
/** 絵を 読む（読めなければ null。絵が 無くても 字は 描く）。 */
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

async function ensureDotFont(text: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await document.fonts.load(`40px "DotGothic16"`, text);
  } catch {
    /* 読めなければ 丸い 字で 描く */
  }
}

/**
 * Canvas に 描いた 絵の テクスチャ。字体と 絵を 読みおえてから 描き直す。
 * ふりがなの 設定が 変わったら 描き直す。
 */
export function useDrawnTexture(
  width: number,
  height: number,
  draw: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    imgs: (HTMLImageElement | null)[],
  ) => void,
  opts: { fontText?: string; dotText?: string; images?: string[]; deps?: unknown[] } = {},
): THREE.CanvasTexture {
  const [canvas, ctx] = useMemo(() => makeCanvas(width, height), [width, height]);
  const texture = useMemo(() => toTexture(canvas), [canvas]);
  const furigana = useSettings((s) => s.furigana);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const imageKey = (opts.images ?? []).join("|");
  useEffect(() => {
    let alive = true;
    const paint = (imgs: (HTMLImageElement | null)[]) => {
      ctx.clearRect(0, 0, width, height);
      drawRef.current(ctx, width, height, imgs);
      texture.needsUpdate = true;
    };
    paint((opts.images ?? []).map(() => null));
    void Promise.all([
      ensureFont(opts.fontText ?? ""),
      opts.dotText ? ensureDotFont(opts.dotText) : Promise.resolve(),
      Promise.all((opts.images ?? []).map(loadImage)),
    ]).then(([, , imgs]) => alive && paint(imgs));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctx,
    width,
    height,
    texture,
    furigana,
    opts.fontText,
    opts.dotText,
    imageKey,
    ...(opts.deps ?? []),
  ]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function font(size: number, weight = 800, family = FONT_FAMILY) {
  return `${weight} ${size}px ${family}`;
}

/** 分かち書きの 空白で 区切って、幅に 入る ように 行を 分ける。 */
export function wrapWords(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  size: number,
): string[] {
  ctx.font = font(size);
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** 字を 幅に おさまる 大きさに する（最大 size）。 */
function fitSize(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number): number {
  ctx.font = font(size);
  const w = ctx.measureText(text).width;
  return w > maxW ? Math.floor((size * maxW) / w) : size;
}

/** こげ茶の 木の 看板（たなの 上）。字と ふりがなは 白。 */
export function drawWoodSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  accent: string,
) {
  const r = h * 0.22;
  roundRect(ctx, 4, 4, w - 8, h - 8, r);
  ctx.fillStyle = "#6b4630";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#8c6146";
  ctx.stroke();
  // 木目の すじ
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgba(255, 228, 196, 0.08)";
  ctx.lineWidth = 3;
  for (let y = 20; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3);
    ctx.stroke();
  }
  ctx.restore();
  // 左右の 色の 丸（たなの 色の しるし）
  for (const x of [h * 0.42, w - h * 0.42]) {
    ctx.beginPath();
    ctx.arc(x, h / 2, h * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }
  const size = fitSize(ctx, text, w - h * 1.6, h * 0.44);
  drawRuby(ctx, text, w / 2, h * 0.5 + size * 0.5, {
    size,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });
}

/** ゲームコーナーの 看板（nanobanana 3 の 看板わくが あれば 貼り、中に 白い 字と ふりがなを 描く）。 */
export function drawNeonSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  sub: string,
  frame?: HTMLImageElement | null,
) {
  if (frame) {
    ctx.drawImage(frame, 0, 0, w, h);
  } else {
    roundRect(ctx, 6, 6, w - 12, h - 12, h * 0.2);
    ctx.fillStyle = "#24224a";
    ctx.fill();
    ctx.shadowColor = "#ff7ad9";
    ctx.shadowBlur = 18;
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#ff8fe0";
    ctx.stroke();
    ctx.shadowBlur = 0;
    roundRect(ctx, 20, 20, w - 40, h - 40, h * 0.15);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#7ff6ff";
    ctx.stroke();
  }
  const size = fitSize(ctx, text, w * 0.72, h * 0.31);
  drawRuby(ctx, text, w / 2, h * 0.54, {
    size,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
    shadow: "#ff7ad9",
  });
  const s2 = fitSize(ctx, sub, w * 0.72, h * 0.12);
  drawRuby(ctx, sub, w / 2, h * 0.78, {
    size: s2,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });
}

/**
 * 本の 表紙（nanobanana 3 で 作った 表紙の 絵を 全面に 描き、上 1/3 の 静かな 地に 色の 帯と 白い 題を 重ねる）。
 * 絵が 読みこめる までは 色の 地に 題だけ 描く。読みおえた 本には 緑の「読んだ」。
 */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  color: string,
  kind: "manga" | "reading",
  readLabel: string | null,
  art?: HTMLImageElement | null,
) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  if (art && art.width > 0 && art.height > 0) {
    // 縦横比を 保って 表紙 いっぱいに 描く（object-cover）
    const scale = Math.max(w / art.width, h / art.height);
    const dw = art.width * scale;
    const dh = art.height * scale;
    ctx.drawImage(art, (w - dw) / 2, (h - dh) / 2, dw, dh);
    // 上 1/3 の 静かな 地に こい 半透明の 帯（こい 地の上は 白い 字・白い ふりがな）
    const band = ctx.createLinearGradient(0, 0, 0, h * 0.44);
    band.addColorStop(0, "rgba(38, 28, 52, 0.88)");
    band.addColorStop(0.7, "rgba(38, 28, 52, 0.76)");
    band.addColorStop(1, "rgba(38, 28, 52, 0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h * 0.44);
  } else {
    const shine = ctx.createLinearGradient(0, 0, w, h);
    shine.addColorStop(0, "rgba(255, 255, 255, 0.22)");
    shine.addColorStop(1, "rgba(0, 0, 0, 0.12)");
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, w, h);
  }
  // 背の 帯（左）と、内側の 細い わく
  ctx.fillStyle = kind === "manga" ? "rgba(0, 0, 0, 0.22)" : "rgba(255, 255, 255, 0.3)";
  ctx.fillRect(0, 0, w * 0.055, h);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 4;
  ctx.strokeRect(w * 0.09, h * 0.04, w * 0.86, h * 0.92);
  const size = Math.round(w * 0.115);
  const lines = wrapWords(ctx, title, w * 0.74, size).slice(0, 3);
  const lh = size * 1.8;
  const top = art ? h * 0.1 + size * 1.15 : (h - lines.length * lh) / 2 + size * 1.4;
  lines.forEach((line, i) => {
    drawRuby(ctx, line, w * 0.53, top + i * lh, {
      size: fitSize(ctx, line, w * 0.74, size),
      color: "#ffffff",
      rubyColor: "#ffffff",
      align: "center",
    });
  });
  if (readLabel) {
    const r = w * 0.14;
    const cx = w - r - 12;
    const cy = h - r - 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#2f8f5b";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    const rs = fitSize(ctx, readLabel, r * 1.6, r * 0.5);
    drawRuby(ctx, readLabel, cx, cy + rs * 0.62, {
      size: rs,
      color: "#ffffff",
      rubyColor: "#ffffff",
      align: "center",
    });
  }
}

/** 札（ゲーム機の 記録・ログインの 決まり）。こい 地に 白い 字。 */
export function drawPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  bg: string,
) {
  roundRect(ctx, 3, 3, w - 6, h - 6, h * 0.3);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.stroke();
  const size = fitSize(ctx, text, w * 0.88, h * 0.4);
  drawRuby(ctx, text, w / 2, h * 0.5 + size * 0.55, {
    size,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });
}

/** 案内の 板（明るい コルクの 地に、こい 色の 紙）。 */
export function drawBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  sub: string,
  art: HTMLImageElement | null,
) {
  roundRect(ctx, 4, 4, w - 8, h - 8, 26);
  ctx.fillStyle = "#2f6f8f";
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#c89a6a";
  ctx.stroke();
  const ts = fitSize(ctx, title, w * 0.84, h * 0.13);
  drawRuby(ctx, title, w / 2, h * 0.23, {
    size: ts,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });
  // 本の アイコン（3さつ）
  const colors = ["#ffb3c7", "#ffe08a", "#a6e3ff"];
  colors.forEach((c, i) => {
    const bw = w * 0.1;
    const x = w * 0.18 + i * bw * 1.15;
    roundRect(ctx, x, h * 0.34, bw, h * 0.3, 8);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x + bw * 0.15, h * 0.4, bw * 0.7, 6);
  });
  if (art) {
    const s = h * 0.38;
    ctx.drawImage(art, w * 0.6, h * 0.3, s, s);
  }
  const ss = Math.round(h * 0.075);
  const lines = wrapWords(ctx, sub, w * 0.84, ss);
  lines.slice(0, 2).forEach((line, i) => {
    drawRuby(ctx, line, w / 2, h * 0.79 + i * ss * 1.8, {
      size: fitSize(ctx, line, w * 0.86, ss),
      color: "#ffffff",
      rubyColor: "#ffffff",
      align: "center",
    });
  });
}

/** ゲーム機の 上の 光る 看板（ゲームの 名前）。 */
export function drawMarquee(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  game: "kuuki" | "quest",
) {
  if (game === "kuuki") {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "#d93a3a");
    g.addColorStop(1, "#ff6f61");
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1b2a6b");
    g.addColorStop(1, "#0a1033");
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = game === "kuuki" ? "#ffe1dc" : "#ffd84a";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  const size = fitSize(ctx, title, w * 0.88, h * 0.4);
  drawRuby(ctx, title, w / 2, h * 0.5 + size * 0.55, {
    size,
    color: game === "kuuki" ? "#ffffff" : "#ffd84a",
    rubyColor: "#ffffff",
    align: "center",
  });
}

/**
 * 空気読みの 画面（タイトルの 画面に 似せた 白い 地。赤い「あなた」と 灰色の 人の 図形。字は 題だけ）。
 * blink は 下の「PRESS START」を 出すか。
 */
export function drawKuukiAttract(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  sub: string,
  blink: boolean,
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  // 床の 線
  ctx.strokeStyle = "#e6e6e6";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.8);
  ctx.lineTo(w, h * 0.8);
  ctx.stroke();
  // 人の 図形（灰色が ならび、ひとりだけ 赤）
  const person = (x: number, color: string, s: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, h * 0.8 - s * 1.55, s * 0.32, 0, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, x - s * 0.3, h * 0.8 - s * 1.15, s * 0.6, s * 1.15, s * 0.22);
    ctx.fill();
  };
  const s = h * 0.2;
  [0.16, 0.3, 0.44, 0.72, 0.86].forEach((p) => person(w * p, "#c9ccd3", s));
  person(w * 0.58, "#e03b3b", s * 1.08);
  // 題（こい 字。明るい 地なので ふりがなは 青）
  const size = fitSize(ctx, title, w * 0.86, h * 0.17);
  drawRuby(ctx, title, w / 2, h * 0.3, {
    size,
    color: "#222222",
    rubyColor: "#2f6fb0",
    align: "center",
  });
  const s2 = fitSize(ctx, sub, w * 0.7, h * 0.08);
  ctx.font = font(s2, 800);
  ctx.fillStyle = "#e03b3b";
  ctx.textAlign = "center";
  ctx.fillText(sub, w / 2, h * 0.4);
  ctx.textAlign = "left";
  if (blink) {
    ctx.font = font(Math.round(h * 0.065), 900);
    ctx.fillStyle = "#e03b3b";
    ctx.textAlign = "center";
    ctx.fillText("PRESS START", w / 2, h * 0.93);
    ctx.textAlign = "left";
  }
}

/** クエストの 画面（黒い 地・滝の ドット絵・黄色い ドットの 題）。 */
export function drawQuestAttract(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  sub: string,
  waterfall: HTMLImageElement | null,
  hero: HTMLImageElement | null,
  blink: boolean,
) {
  ctx.fillStyle = "#04050b";
  ctx.fillRect(0, 0, w, h);
  // 星
  ctx.fillStyle = "#3b4470";
  for (let i = 0; i < 40; i += 1) {
    const x = (i * 97) % w;
    const y = (i * 53) % (h * 0.6);
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.imageSmoothingEnabled = false;
  if (waterfall) {
    const wh = h * 0.86;
    const ww = (wh * waterfall.width) / waterfall.height;
    ctx.drawImage(waterfall, w * 0.05, h * 0.1, ww, wh);
  }
  if (hero) {
    const s = h * 0.34;
    ctx.drawImage(hero, w * 0.72, h * 0.56, s, s);
  }
  ctx.imageSmoothingEnabled = true;
  // 題（ドットの 字。黄色。こい 地なので ふりがなは 白）
  const words = title.split(" ");
  const size = Math.round(h * 0.12);
  words.forEach((word, i) => {
    ctx.font = font(size, 400, DOT_FONT);
    ctx.fillStyle = "#ffd84a";
    ctx.textAlign = "center";
    ctx.fillText(word, w * 0.66, h * 0.22 + i * size * 1.25);
  });
  ctx.font = font(Math.round(h * 0.06), 400, DOT_FONT);
  ctx.fillStyle = "#8ccdff";
  ctx.fillText(sub, w * 0.66, h * 0.22 + words.length * size * 1.25 + 4);
  if (blink) {
    ctx.font = font(Math.round(h * 0.065), 400, DOT_FONT);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("PRESS START", w * 0.52, h * 0.94);
  }
  ctx.textAlign = "left";
}
