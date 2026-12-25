/**
 * まだ 絵の 無い ことば・料理・「日本の なぜ？」を 一覧に する（Codex で 作る 絵の 残り）。
 * 使い方: npx tsx scripts/list_missing_pictures.ts > docs/codex/絵の残り.md
 * 絵は ローカルの 親ブランチで Codex（image-gen-2）で 作る（tomy さん 2026-12-09）。
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";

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

const tips = list<Why>("content/tips.json", "tips").filter(
  (w) => !w.image || w.image.includes("/nexmax/") || !existsSync(`public${w.image}`),
);

const out: string[] = [];
out.push("# Codex で作る絵の残り");
out.push("");
out.push(
  "`npx tsx scripts/list_missing_pictures.ts > docs/codex/絵の残り.md` で作り直す（手で書きかえない）。",
);
out.push(
  "絵はローカルの親ブランチで Codex（image-gen-2）で作る（tomy さん 2026-12-09）。まとめて作る手順は `docs/codex/まとめて作る.md`、絵柄は `docs/codex/word_pictures.md`。",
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
out.push(`## 豆知識（${tips.length}）— public/img/tips/`);
out.push("");
out.push(
  "今は ネクマックスの 共通の 絵が 出て いる。頼み方は `docs/codex/豆知識の絵.md`（場面は `tools/tip_pictures/scenes.json`）。",
);
out.push("");
out.push("| id | 題 | ファイル |");
out.push("| --- | --- | --- |");
for (const w of tips) out.push(`| ${w.id} | ${cell(w.title)} | ${w.id}.webp |`);
out.push("");
// 地球儀の 看板（docs/design/14_地球儀の配置.md §6）。今の 絵が 仮の 画像と 同じなら「まだ」。
type Sign = { file: string; w: number; h: number; text: string };
const signs = (
  JSON.parse(readFileSync("tools/globe_signs/signs.json", "utf8")) as { signs: Sign[] }
).signs;
const ph = (
  JSON.parse(readFileSync("tools/globe_signs/placeholder-sha256.json", "utf8")) as {
    sha256: Record<string, string>;
  }
).sha256;
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const signsLeft = signs.filter(
  (s) =>
    !existsSync(`public/img/globe/${s.file}`) || ph[s.file] === sha(`public/img/globe/${s.file}`),
);
out.push(`## 地球儀の 看板（${signsLeft.length}）— public/img/globe/`);
out.push("");
out.push(
  "今は 仮の 画像（単色＋字）。`node scripts/make_word_pictures.mjs --globe` で 作る（頼み方は `tools/globe_signs/signs.json`）。",
);
out.push("");
out.push("| ファイル | 大きさ | 絵に 入れる 字 |");
out.push("| --- | --- | --- |");
for (const s of signsLeft) out.push(`| ${s.file} | ${s.w}×${s.h} | ${cell(s.text)} |`);
out.push("");
// エリアの 札と 背景（src/app/stage-order.ts の AREA_DEFS・src/app/StageSelect.tsx の AREA_BG_IMG）。
// 札の 絵は 地球儀の 建物と 同じ 形から 描いた district-<形>.webp（src/three/planet/facades.ts の districtLookOf）。
// 2026-12-16 に 8つの 形を 10の エリアに 割りあてた とき、ほかの エリアと 同じ 形を 借りた エリアが ある。
// 専用の 絵が 置かれたら 一覧から 消える（建物の 形と 札の 道は 手で 書きかえる）。
const areaPics: { file: string; what: string }[] = [
  {
    file: "district-request.webp",
    what: "たのまれた 仕事: 今は はじめての チケットと 同じ 高い ビル。メモ帳と 時計の 看板の ある 事務所",
  },
  {
    file: "district-aoba.webp",
    what: "受託 Aoba: 今は 入社の 日と 同じ ビル。お茶の 葉の 看板の ある 小さい 会社",
  },
  {
    file: "district-deliver.webp",
    what: "作って とどける: 今は 会社の データを 守ると 同じ 塔の ある ビル。箱を 運ぶ 出入り口の ある 建物",
  },
  {
    file: "bg-area-ses.webp",
    what: "SES ネオンモール: モールの 高い 階の 明るい オフィスと 窓の 景色（背景）",
  },
  { file: "bg-area-aoba.webp", what: "受託 Aoba: お客さまの 小さい 会社の ある 通り（背景）" },
  {
    file: "district-ido.webp",
    what: "自社開発 IDO: 今は 週末の 町2と 同じ 建物。お城の 屋根と スマホの 看板の ある 観光の 案内所",
  },
  {
    file: "bg-area-request.webp",
    what: "たのまれた 仕事: 今は はじめての チケットと 同じ 背景。雨上がりの オフィス街と 駅（背景。docs/codex/エリアの背景.md）",
  },
  {
    file: "bg-area-deliver.webp",
    what: "作って とどける: 今は はじめての チケットと 同じ 背景。夕方の 川の 港と 倉庫（背景。docs/codex/エリアの背景.md）",
  },
  {
    file: "bg-area-town3.webp",
    what: "町の 生活3: 今は 町の 生活1と 同じ 背景。秋の 公園と 商店街（背景。docs/codex/エリアの背景.md）",
  },
  { file: "bg-area-ido.webp", what: "自社開発 IDO: お城の 石垣と 門の 前の 広場（背景）" },
  {
    file: "district-marine.webp",
    what: "受託 %client%: 今は たのまれた 仕事と 同じ 高い ビル。夜も 窓に 明かりの ある 紺色の 事務所の ビル",
  },
  {
    file: "bg-area-marine.webp",
    what: "受託 %client%: 夜の 事務所の ある 通り（背景。今は 仕事の 背景を 借りて いる）",
  },
  {
    file: "district-town5.webp",
    what: "季節の 行事: 今は 町の 生活3と 同じ 建物。提灯と 小さい 屋台と 門松の ある、明るい 祭りの 建物",
  },
  {
    file: "bg-area-town5.webp",
    what: "季節の 行事: 川の そばの 祭りの 広場。提灯の 列と 夕方の 空（背景。今は ほかの 町の 背景を 借りて いる）",
  },
];
const areaLeft = areaPics.filter((a) => !existsSync(`public/img/ui/${a.file}`));
out.push(`## エリアの 札と 背景（${areaLeft.length}）— public/img/ui/`);
out.push("");
out.push(
  "札の 絵は 地球儀の 建物から 描く（`public/img/ui/district-*.webp` と 同じ 絵柄。建物も src/three/planet/facades.ts に 足す）。背景は 今の `public/img/ui/bg-area-*.webp` に そろえる。今は ほかの エリアの 絵を 借りて いる（docs/design/13_週ごとの並び.md §14）。",
);
out.push("");
out.push("| ファイル | 絵に 入れる 物 |");
out.push("| --- | --- |");
for (const a of areaLeft) out.push(`| ${a.file} | ${cell(a.what)} |`);
out.push("");
// 聞く 練習の 絵（docs/design/16_社長の話.md §12）。今は 絵文字の 組み合わせで 出して いる もの。
type Pic = { id: string; label?: string; icons?: string[] };
type Listen = {
  id: string;
  place?: unknown;
  script: { text: string }[];
  lines?: { questions: { question: string; picture: { options: Pic[] } }[] };
};
const listens = readdirSync("content/listenings")
  .filter((n) => n.endsWith(".json"))
  .map((n) => JSON.parse(readFileSync(`content/listenings/${n}`, "utf8")) as Listen)
  .filter((f) => f.place && f.lines);
const listenLeft = listens.flatMap((f) =>
  f.lines!.questions.flatMap((q) =>
    q.picture.options.filter((o) => o.icons?.length).map((o) => ({ f: f.id, line: q.question, o })),
  ),
);
// 同じ 話の 中の 同じ 絵は 1枚（2つの 問題で 使う ことが ある）
const listenFiles = [...new Map(listenLeft.map((x) => [`${x.f}-${x.o.id}`, x])).values()];
out.push(`## 聞く 練習の 絵（${listenFiles.length}）— public/img/listening/`);
out.push("");
out.push(
  "今は 絵文字の 組み合わせで 出て いる（無くても 遊べる）。1枚に 1つの 場面。字は 入れない。3つの 絵を 見くらべて ちがいが 分かる ように かく。",
);
out.push("");
out.push("| ファイル | 絵に かく 物 | 問題 |");
out.push("| --- | --- | --- |");
for (const { f, line, o } of listenFiles)
  out.push(`| ${f}-${o.id}.webp | ${cell(o.label ?? o.id)} | ${cell(line)} |`);
out.push("");
process.stdout.write(out.join("\n"));
