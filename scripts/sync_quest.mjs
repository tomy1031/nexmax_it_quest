#!/usr/bin/env node
/**
 * academy の ゲーム「ウォーターフォール クエスト」を ライブラリへ 写す
 * （docs/design/11_ネクストメイクライブラリ.md § ゲーム: ウォーターフォール クエスト）。
 *
 * 使い方: node scripts/sync_quest.mjs <academy の フォルダ>
 *
 * 写すもの（中身は 変えない。直すときは academy で 直して 写し直す）:
 *   content/quests/waterfall_quest.json   → content/library/quests/waterfall_quest.json
 *   public/img/quest/**（ドット絵）        → public/library/quest/**
 *   public/fonts/dot/*.woff2（DotGothic16） → public/library/quest/fonts/
 *   src/components/quest/quest-dot-font.css → public/library/quest/fonts/dot.css（字の ファイルの 場所だけ 書きかえる）
 * 写した 版（academy の コミット）を content/library/quests/SOURCE.json に 残す。
 *
 * 止める とき（何も 書かない）:
 *   - 教材に「タイ」という 国名（カタカナの 1語）が ある（AGENTS.md 必ず守るルール7）
 *   - 絵に 写真（.jpg / .jpeg / .webp / .heic）が まざって いる（実在の 人の 写真を 入れない。ドット絵は .png だけ）
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const academy = process.argv[2];
if (!academy || !existsSync(join(academy, "content", "quests", "waterfall_quest.json"))) {
  console.error("使い方: node scripts/sync_quest.mjs <academy の フォルダ>");
  process.exit(1);
}

const QUEST_SRC = join(academy, "content", "quests", "waterfall_quest.json");
const QUEST_DST = join(ROOT, "content", "library", "quests", "waterfall_quest.json");
const IMG_SRC = join(academy, "public", "img", "quest");
const IMG_DST = join(ROOT, "public", "library", "quest");
const FONT_SRC = join(academy, "public", "fonts", "dot");
const FONT_CSS_SRC = join(academy, "src", "components", "quest", "quest-dot-font.css");
const FONT_DST = join(IMG_DST, "fonts");
const SOURCE = join(ROOT, "content", "library", "quests", "SOURCE.json");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// ── 1. 止める 条件を 先に 全部 見る（途中まで 写さない） ──
const problems = [];
const questRaw = readFileSync(QUEST_SRC, "utf8");
const quest = JSON.parse(questRaw);
if (quest.kind !== "quest" || !Array.isArray(quest.phases)) {
  problems.push("waterfall_quest.json が クエストの 形では ない");
}
const COUNTRY = /(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/;
const strings = [];
(function collect(value, where) {
  if (typeof value === "string") strings.push({ where, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => collect(v, `${where}[${i}]`));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) collect(v, `${where}.${k}`);
})(quest, "quest");
for (const { where, text } of strings) {
  if (COUNTRY.test(text)) problems.push(`${where}: 「タイ」という 国名が ある — 「${text}」`);
}

const images = walk(IMG_SRC);
for (const file of images) {
  if (!/\.png$/i.test(file))
    problems.push(`${relative(academy, file)}: .png では ない（写真かも しれない）`);
}

if (problems.length > 0) {
  for (const p of problems) console.error(`止めました  ${p}`);
  process.exit(1);
}

// ── 2. 写す ──
mkdirSync(dirname(QUEST_DST), { recursive: true });
writeFileSync(QUEST_DST, questRaw);

rmSync(IMG_DST, { recursive: true, force: true });
for (const file of images) {
  const to = join(IMG_DST, relative(IMG_SRC, file));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(file, to);
}

mkdirSync(FONT_DST, { recursive: true });
const fonts = walk(FONT_SRC).filter((f) => f.endsWith(".woff2"));
for (const file of fonts) copyFileSync(file, join(FONT_DST, relative(FONT_SRC, file)));
// 字の ファイルの 場所だけ 書きかえる（CSS と 同じ フォルダに 置くので、相対の 場所に する）
const css = readFileSync(FONT_CSS_SRC, "utf8").replaceAll("url(/fonts/dot/", "url(./");
writeFileSync(join(FONT_DST, "dot.css"), css);

// ── 3. 写した 版を 残す ──
const git = (...args) => execFileSync("git", ["-C", academy, ...args], { encoding: "utf8" }).trim();
let commit = "unknown";
let committedAt = "";
let dirty = false;
try {
  commit = git("rev-parse", "HEAD");
  committedAt = git("log", "-1", "--format=%cI");
  dirty =
    git(
      "status",
      "--porcelain",
      "--",
      "content/quests",
      "public/img/quest",
      "public/fonts/dot",
      "src/components/quest/quest-dot-font.css",
    ).length > 0;
} catch {
  // git の 外の 写しでも 写せる（版は unknown に なる）
}
const source = {
  $comment:
    "academy（tomy1031/nexmax-academy）から scripts/sync_quest.mjs で 写した 版。中身は 手で 直さない。直すときは academy で 直して 写し直す。",
  repo: "tomy1031/nexmax-academy",
  commit,
  committedAt,
  dirty,
  files: {
    "content/library/quests/waterfall_quest.json": "content/quests/waterfall_quest.json",
    "public/library/quest/": "public/img/quest/",
    "public/library/quest/fonts/*.woff2": "public/fonts/dot/",
    "public/library/quest/fonts/dot.css": "src/components/quest/quest-dot-font.css",
  },
  font: "DotGothic16（SIL Open Font License 1.1）",
};
writeFileSync(SOURCE, `${JSON.stringify(source, null, 2)}\n`);

console.log(
  `写しました: 場面 ${quest.phases.length}・読み方 ${quest.furigana?.length ?? 0}・絵 ${images.length} 枚・字 ${fonts.length} ファイル（academy ${commit.slice(0, 7)}${dirty ? "・まだ コミットして いない 変更 あり" : ""}）`,
);
