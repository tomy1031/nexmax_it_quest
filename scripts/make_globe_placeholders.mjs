#!/usr/bin/env node
/**
 * ステージ選択の 地球儀に 貼る 看板の 仮の 画像（①〜⑦）を 作る（docs/design/14_地球儀の配置.md §6）。
 * 単色の 地に、かなの 大きな 字。So さんが 本物を 用意したら、同じ 名前で 上書きする（このスクリプトは もう 使わない）。
 * 実在の ロゴ・店名・商標は 使わない。字は かなだけ（漢字を 使わないので、ふりがなは 要らない）。
 * 濃い 地の 上の 字は 白（docs/constraints.md 2026-11-22）。
 *
 *   node scripts/make_globe_placeholders.mjs          # 無い ものだけ 作る
 *   node scripts/make_globe_placeholders.mjs --force  # 全部 作り直す
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public/img/globe");
const FORCE = process.argv.includes("--force");
const FONT = "IPAGothic, 'Noto Sans JP', 'WenQuanYi Zen Hei', sans-serif";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** 1つの 札（x,y,w,h の 中に 色と 字）。vertical なら 1字ずつ たてに ならべる。 */
function panel({ x, y, w, h, bg, text, size, color = "#ffffff", vertical = false, border }) {
  const parts = [];
  if (bg) parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"/>`);
  if (border) {
    const b = border.width;
    parts.push(
      `<rect x="${x + b / 2}" y="${y + b / 2}" width="${w - b}" height="${h - b}" fill="none" stroke="${border.color}" stroke-width="${b}"/>`,
    );
  }
  const style = `font-family="${FONT}" font-weight="bold" font-size="${size}" fill="${color}" text-anchor="middle"`;
  if (vertical) {
    const chars = [...text];
    const step = h / (chars.length + 0.6);
    chars.forEach((c, i) => {
      const cy = y + step * (i + 0.8) + size * 0.35;
      parts.push(`<text x="${x + w / 2}" y="${cy}" ${style}>${esc(c)}</text>`);
    });
  } else {
    const lines = text.split("\n");
    const lh = size * 1.15;
    lines.forEach((line, i) => {
      const cy = y + h / 2 + (i - (lines.length - 1) / 2) * lh + size * 0.35;
      parts.push(`<text x="${x + w / 2}" y="${cy}" ${style}>${esc(line)}</text>`);
    });
  }
  return parts.join("");
}

const DOTONBORI = [
  ["#d6283c", "たこやき"],
  ["#1f5fbf", "うどん"],
  ["#e07a10", "くしかつ"],
  ["#2f8f4e", "おこの\nみやき"],
  ["#7a3fc0", "らーめん"],
  ["#c4007a", "カフェ"],
  ["#b8860b", "すし"],
  ["#3b4c7a", "ぎょうざ"],
];

const IMAGES = [
  {
    file: "runner-sign.webp",
    w: 768,
    h: 1024,
    svg: (w, h) =>
      panel({
        x: 0,
        y: 0,
        w,
        h,
        bg: "#2a6fd6",
        text: "はしる\nひと",
        size: 190,
        border: { color: "#1f4fa8", width: 40 },
      }),
  },
  {
    file: "dotonbori-signs.webp",
    w: 1024,
    h: 512,
    svg: () =>
      DOTONBORI.map(([bg, text], i) =>
        panel({
          x: (i % 4) * 256,
          y: Math.floor(i / 4) * 256,
          w: 256,
          h: 256,
          bg,
          text,
          size: text.includes("\n") ? 62 : [...text].length > 3 ? 54 : 72,
          border: { color: "#ffffff", width: 10 },
        }),
      ).join(""),
  },
  {
    file: "tsutenkaku-sign.webp",
    w: 256,
    h: 1024,
    svg: (w, h) =>
      panel({ x: 0, y: 0, w, h, bg: "#1f3f8f", text: "しんせかい", size: 150, vertical: true }),
  },
  {
    file: "shotengai-banner.webp",
    w: 1024,
    h: 256,
    svg: (w, h) =>
      panel({
        x: 0,
        y: 0,
        w,
        h,
        bg: "#c8462c",
        text: "しょうてんがい",
        size: 130,
        border: { color: "#f5c542", width: 14 },
      }),
  },
  {
    file: "takoyaki-noren.webp",
    w: 512,
    h: 256,
    svg: (w, h) => panel({ x: 0, y: 0, w, h, bg: "#d6283c", text: "たこやき", size: 110 }),
  },
  {
    file: "osaka-station-sign.webp",
    w: 512,
    h: 256,
    svg: (w, h) =>
      panel({
        x: 0,
        y: 0,
        w,
        h,
        bg: "#24407a",
        text: "おおさか",
        size: 110,
        border: { color: "#ffffff", width: 10 },
      }),
  },
  {
    file: "neonmall-logo.webp",
    w: 1024,
    h: 256,
    // 白い 字・背景は 透明（夜は 光る 看板として そのまま 出す）
    svg: (w, h) => panel({ x: 0, y: 0, w, h, bg: null, text: "ネオンモール", size: 150 }),
  },
];

mkdirSync(OUT, { recursive: true });
let total = 0;
for (const img of IMAGES) {
  const path = join(OUT, img.file);
  if (existsSync(path) && !FORCE) {
    console.log(`あり  ${img.file}`);
    continue;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${img.w}" height="${img.h}" viewBox="0 0 ${img.w} ${img.h}">${img.svg(img.w, img.h)}</svg>`;
  const info = await sharp(Buffer.from(svg)).webp({ quality: 82, alphaQuality: 90 }).toFile(path);
  total += info.size;
  console.log(`作った ${img.file} ${img.w}×${img.h} ${(info.size / 1024).toFixed(1)} KB`);
}
console.log(`合計 ${(total / 1024).toFixed(1)} KB（上限 400 KB）`);
