#!/usr/bin/env node
/**
 * 自己紹介の カードの 絵（Antigravity が 作った PNG）を、アプリが 読む 場所と 名前の WebP に する。
 * 指示: docs/codex/自己紹介の絵.md
 *
 *   node scripts/jiko_pictures.mjs            # antigravity_out/jiko/*.png → public/img/jiko/*.webp
 *   node scripts/jiko_pictures.mjs --check    # どれが まだ 無いかを 出すだけ
 *
 * 名前と 置く 場所は content/jiko.json の cards から 読む（image の 名前と 同じ）。
 * 本物の 絵を 置けば、仮の 絵（今 ある 食べ物の 絵・絵文字）から そのまま 替わる。
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const IN_DIR = join(ROOT, "antigravity_out", "jiko");
const SIZE = 512;

const jiko = JSON.parse(readFileSync(join(ROOT, "content", "jiko.json"), "utf8"));
/** [名前, 置く 場所] 例: ["food-sushi", "public/img/jiko/food-sushi.webp"] */
const pictures = Object.values(jiko.cards)
  .flat()
  .map((c) => [c.image.replace(/^img\/jiko\//, "").replace(/\.webp$/, ""), `public/${c.image}`]);

const check = process.argv.includes("--check");
let made = 0;
const missing = [];
for (const [name, out] of pictures) {
  const src = join(IN_DIR, `${name}.png`);
  const dest = join(ROOT, out);
  if (check || !existsSync(src)) {
    if (!existsSync(dest)) missing.push(name);
    continue;
  }
  mkdirSync(dirname(dest), { recursive: true });
  const sharp = (await import("sharp")).default;
  await sharp(src).resize(SIZE, SIZE, { fit: "cover" }).webp({ quality: 82 }).toFile(dest);
  console.log(`作った  ${name} → ${out}`);
  made += 1;
}
console.log(
  `全部 ${pictures.length} 枚・作った ${made} 枚・まだ 無い ${missing.length} 枚${missing.length ? `（${missing.join("・")}）` : ""}`,
);
