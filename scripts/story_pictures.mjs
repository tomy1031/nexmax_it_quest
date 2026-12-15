#!/usr/bin/env node
/**
 * オープニングの ストーリーの 絵（Antigravity が 作った PNG）を、アプリが 読む 場所と 名前の WebP に する。
 * 指示: docs/codex/オープニングの絵.md
 *
 *   node scripts/story_pictures.mjs            # antigravity_out/story/*.png → public/img/story/...
 *   node scripts/story_pictures.mjs --check    # どれが まだ 無いかを 出すだけ
 *
 * 本物の 絵を 置けば、仮の 絵（地球儀の 3D の 写真・ことばの 絵）から そのまま 替わる（src/app/story/story-data.ts は 変えなくて よい）。
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const IN_DIR = join(ROOT, "antigravity_out", "story");

/** 名前 → 置く 場所と 大きさ（docs/codex/オープニングの絵.md の 表と 同じ）。横長 16:9。 */
export const STORY_PICTURES = [
  ["world", "public/img/story/world.webp", 1280, 720],
  ["itquest", "public/img/story/itquest.webp", 1280, 720],
  ["work-1", "public/img/story/work-1.webp", 1280, 720],
  ["work-2", "public/img/story/work-2.webp", 1280, 720],
  ["work-3", "public/img/story/work-3.webp", 1280, 720],
  ["work-4", "public/img/story/work-4.webp", 1280, 720],
];

const check = process.argv.includes("--check");
let made = 0;
const missing = [];
for (const [name, out, w, h] of STORY_PICTURES) {
  const src = join(IN_DIR, `${name}.png`);
  const dest = join(ROOT, out);
  if (check || !existsSync(src)) {
    if (!existsSync(dest)) missing.push(name);
    continue;
  }
  mkdirSync(dirname(dest), { recursive: true });
  // sharp は npm install で 入る（make_word_pictures.mjs と 同じ）
  const sharp = (await import("sharp")).default;
  await sharp(src)
    .resize(w, h, { fit: "cover", position: "centre" })
    .webp({ quality: 82 })
    .toFile(dest);
  console.log(`作った  ${name} → ${out}`);
  made += 1;
}
console.log(
  `作った ${made} 枚・まだ 無い ${missing.length} 枚${missing.length ? `（${missing.join("・")}）` : ""}`,
);
