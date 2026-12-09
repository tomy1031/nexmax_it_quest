/**
 * まだ 絵の 無い ことば・料理・「日本の なぜ？」を 一覧に する（Codex で 作る 絵の 残り）。
 * 使い方: npx tsx scripts/list_missing_pictures.ts > docs/codex/絵の残り.md
 * 絵は ローカルの 親ブランチで Codex（image-gen-2）で 作る（tomy さん 2026-12-09）。
 */
import { existsSync, readFileSync } from "node:fs";

type Word = { id: string; word: string; en: string; img?: string; kind?: string };
type Food = { id: string; name: string; en: string; img?: string };
type Why = { id: string; title: string; en: string; image?: string };

function list<T>(path: string, key: string): T[] {
  const d = JSON.parse(readFileSync(path, "utf8")) as Record<string, T[]> | T[];
  return Array.isArray(d) ? d : (d[key] ?? []);
}

const has = (dir: string, img?: string) => Boolean(img) && existsSync(`public/img/${dir}/${img}`);
const cell = (s: string) => s.replace(/\|/g, "／");

const words = list<Word>("content/words.json", "words").filter((w) => !has("words", w.img));
const foods = list<Food>("content/foods.json", "foods").filter((f) => !has("foods", f.img));
const whys = list<Why>("content/whys.json", "whys").filter(
  (w) => !w.image || w.image.includes("/nexmax/") || !existsSync(`public${w.image}`),
);

const out: string[] = [];
out.push("# Codex で作る絵の残り");
out.push("");
out.push(
  "`npx tsx scripts/list_missing_pictures.ts > docs/codex/絵の残り.md` で作り直す（手で書きかえない）。",
);
out.push(
  "絵はローカルの親ブランチで Codex（image-gen-2）で作る（tomy さん 2026-12-09）。頼み方と絵柄は `docs/codex/word_pictures.md`。",
);
out.push(
  "「タイ」という国名・ゲームや作品の名前を指示に書かない。読める文字を絵に入れない。できた絵は下のファイル名で置き、データの `img` を書く。",
);
out.push("");
out.push(`## ことば（${words.length}）— public/img/words/`);
out.push("");
out.push("| id | ことば | 英語 | ファイル |");
out.push("| --- | --- | --- | --- |");
for (const w of words) out.push(`| ${w.id} | ${cell(w.word)} | ${cell(w.en)} | ${w.id}.webp |`);
out.push("");
out.push(`## 料理（${foods.length}）— public/img/foods/`);
out.push("");
out.push("| id | 料理 | 英語 | ファイル |");
out.push("| --- | --- | --- | --- |");
for (const f of foods) out.push(`| ${f.id} | ${cell(f.name)} | ${cell(f.en)} | ${f.id}.webp |`);
out.push("");
out.push(`## 日本の なぜ？（${whys.length}）— public/img/tips/`);
out.push("");
out.push(
  "3D の物を撮れるものは `npm run shots`（`src/app/why-shots.tsx`）で撮る。撮れないものだけ Codex。",
);
out.push("");
out.push("| id | 題 | ファイル |");
out.push("| --- | --- | --- |");
for (const w of whys) out.push(`| ${w.id} | ${cell(w.title)} | why-${w.id}.webp |`);
out.push("");
process.stdout.write(out.join("\n"));
