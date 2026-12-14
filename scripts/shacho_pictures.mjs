#!/usr/bin/env node
/**
 * 社長の話の 絵（Antigravity が 作った PNG）を、アプリが 読む 場所と 名前の WebP に する。
 * 指示: docs/codex/社長の話の絵.md
 *
 *   node scripts/shacho_pictures.mjs            # antigravity_out/shacho/*.png → public/img/...
 *   node scripts/shacho_pictures.mjs --check    # どれが まだ 無いかを 出すだけ
 *
 * 本物の 絵を 置けば、仮の 絵（3D の 写真・絵文字・時計）から そのまま 替わる（データは 変えなくて よい）。
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const IN_DIR = join(ROOT, "antigravity_out", "shacho");

/** 名前 → 置く 場所と 大きさ（docs/codex/社長の話の絵.md の 表と 同じ）。 */
export const SHACHO_PICTURES = [
  ["matsui", "public/img/people/matsui.webp", 512, 512],
  ["mittsu-1", "public/img/listening/shacho/mittsu-1.webp", 800, 800],
  ["mittsu-3", "public/img/listening/shacho/mittsu-3.webp", 800, 800],
  ["mittsu-5", "public/img/listening/shacho/mittsu-5.webp", 800, 800],
  ["seki-0850", "public/img/listening/shacho/seki-0850.webp", 800, 800],
  ["neru", "public/img/listening/shacho/neru.webp", 800, 800],
  ["hashiru-0905", "public/img/listening/shacho/hashiru-0905.webp", 800, 800],
  ["tsuku-0900", "public/img/listening/shacho/tsuku-0900.webp", 800, 800],
  ["tsuku-0910", "public/img/listening/shacho/tsuku-0910.webp", 800, 800],
  ["renraku", "public/img/listening/shacho/renraku.webp", 800, 800],
  ["joho-mamoru", "public/img/listening/shacho/joho-mamoru.webp", 800, 800],
];

const check = process.argv.includes("--check");
let made = 0;
const missing = [];
for (const [name, out, w, h] of SHACHO_PICTURES) {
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
    .resize(w, h, { fit: "cover", position: name === "matsui" ? "top" : "centre" })
    .webp({ quality: 82 })
    .toFile(dest);
  console.log(`作った  ${name} → ${out}`);
  made += 1;
}
console.log(
  `作った ${made} 枚・まだ 無い ${missing.length} 枚${missing.length ? `（${missing.join("・")}）` : ""}`,
);
