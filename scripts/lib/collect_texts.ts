/**
 * content/ 配下の「学生が読む文」を 1か所で 漏れなく 集める 共通モジュール。
 *
 * lint_content.ts・audit_furigana.ts・audit_speech.ts・suggest_furigana.ts が
 * すべて ここを 使うことで、新しい ステージや 教材が 増えても 検査漏れを 防ぐ。
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FuriganaEntry } from "../../src/lib/text/furigana";

export interface CollectedText {
  readonly where: string;
  readonly file: string;
  readonly text: string;
  readonly kind: "main" | "library" | "quest";
  readonly ownFurigana?: readonly FuriganaEntry[];
}

export interface CollectResult {
  readonly texts: CollectedText[];
  readonly unhandledFiles: string[];
}

/** 学生の目に入らない値のキー（id・ファイルの場所・英語など）。 */
export const DEFAULT_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "image",
  "icon",
  "en",
  "color",
  "scene",
  "spawn",
  "target",
  "event",
  "to",
  "item",
  "numbers",
  "letter",
  "pose",
  "who",
  "from",
  "time",
  "label",
  "t",
  "station",
  "line",
  "prev",
  "next",
  "side",
  "tone",
  "arrow",
  "lines",
  "stations",
  "look",
  "persona",
  "voice",
  "partner",
  "kind",
  "km",
  // 料理の 注文の 声の 判定に 使う 言い方（学生は 読まない）
  "heard",
  // 会話の 声の 判定キーワード（学生は 読まない）
  "check",
  // 料理の 絵の ファイル名・検索 ID など
  "img",
  "research",
  "tags",
  "category",
  "jlpt",
  "minna",
  "stage",
  "section",
  "forms",
]);

/** talks.json は check（音声判定の配列）をスキップ。 */
export const TALKS_SKIP_KEYS = new Set([...DEFAULT_SKIP_KEYS, "check", "must", "anyOf"]);

/** ミーティング（content/meetings/）では label も学生が読む。 */
export const MEETING_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "icon",
  "en",
  "voice",
  "persona",
  "keywords",
  "markers",
  "replyMarkers",
  "deepMarkers",
  "tests",
  "who",
  "tip",
]);

export const BUG_TASKS_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "site",
  "note",
  "hendyPersona",
  "hendyVoice",
  "requiredCount",
]);

export const REPORTS_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "who",
  "memo",
  "context",
  "keywords",
  "need",
  "check",
]);

export const MAILS_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "context",
  "check",
  "min",
  "must",
  "good",
  "address",
  "from",
]);

export const DENGON_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "context",
  "check",
  "must",
  "good",
  "digits",
  "nums",
  "time",
  "anyOf",
  "persona",
  "voice",
  "callerNo",
]);

export const SHITSUMON_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "repo",
  "base",
  "cmd",
  "out",
  "rerun",
  "anyOf",
  "context",
  "check",
  "time",
  "unless",
  "core",
  "field",
]);

export const NITTEI_SKIP_KEYS = new Set([
  "$comment",
  "weekChars",
  "id",
  "weekAfter",
  "start",
  "end",
  "color",
  "address",
  "casual",
  "why",
  "subject",
  "from",
]);

export const LISTENING_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "image",
  "icon",
  "en",
  "speaker",
  "voice",
  "kind",
  "line",
  "sounds",
]);

export const QUEST_SKIP_KEYS = new Set(["kind", "id", "type", "art", "speaker", "furigana"]);

export const LIBRARY_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "kind",
  "format",
  "speaker",
  "size",
  "image",
  "images",
  "src",
  "cover",
  "furigana",
  "reading",
  "en",
  "url",
  "to",
  "tone",
  "panels",
]);

/** テキスト収集の対象外（読み辞書・メタデータ・レイアウト設定など学生が直接読まないファイル）。 */
const NON_TEXT_FILES = new Set([
  "content/furigana.json",
  "content/furigana-audit-ok.json",
  "content/speak.json",
  "content/library/SOURCE.json",
  "content/library/direction.json",
  "content/library/frames.json",
  "content/library/frames-fix.json",
  "content/library/index.json",
  "content/library/quests/SOURCE.json",
]);

/** メイン教材ファイルごとのスキップキー設定。 */
const MAIN_FILE_SKIP: Record<string, Set<string>> = {
  "content/ui.json": DEFAULT_SKIP_KEYS,
  "content/tips.json": DEFAULT_SKIP_KEYS,
  "content/whys.json": DEFAULT_SKIP_KEYS,
  "content/nmchat.json": DEFAULT_SKIP_KEYS,
  "content/metro.json": DEFAULT_SKIP_KEYS,
  "content/places.json": DEFAULT_SKIP_KEYS,
  "content/characters.json": DEFAULT_SKIP_KEYS,
  "content/talks.json": TALKS_SKIP_KEYS,
  "content/words.json": DEFAULT_SKIP_KEYS,
  "content/grammar.json": DEFAULT_SKIP_KEYS,
  "content/foods.json": DEFAULT_SKIP_KEYS,
  "content/research.json": DEFAULT_SKIP_KEYS,
  "content/tickets.json": DEFAULT_SKIP_KEYS,
  "content/pullreqs.json": DEFAULT_SKIP_KEYS,
  "content/my-pulls.json": DEFAULT_SKIP_KEYS,
  "content/incidents.json": DEFAULT_SKIP_KEYS,
  "content/bug-tasks.json": BUG_TASKS_SKIP_KEYS,
  "content/reports.json": REPORTS_SKIP_KEYS,
  "content/mails.json": MAILS_SKIP_KEYS,
  "content/dengon.json": DENGON_SKIP_KEYS,
  "content/shitsumon.json": SHITSUMON_SKIP_KEYS,
  "content/nittei.json": NITTEI_SKIP_KEYS,
};

function walkStrings(
  value: unknown,
  file: string,
  where: string,
  skip: Set<string>,
  kind: CollectedText["kind"],
  out: CollectedText[],
  ownFurigana?: readonly FuriganaEntry[],
  key?: string,
) {
  if (key && skip.has(key)) return;
  if (typeof value === "string") {
    out.push({ where, file, text: value, kind, ownFurigana });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => walkStrings(v, file, `${where}[${i}]`, skip, kind, out, ownFurigana));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      walkStrings(v, file, `${where}.${k}`, skip, kind, out, ownFurigana, k);
    }
  }
}

function listJsonFilesRecursive(root: string, dirRel: string): string[] {
  const full = join(root, dirRel);
  if (!existsSync(full)) return [];
  const out: string[] = [];
  for (const ent of readdirSync(full, { withFileTypes: true })) {
    const rel = `${dirRel}/${ent.name}`;
    if (ent.isDirectory()) out.push(...listJsonFilesRecursive(root, rel));
    else if (ent.name.endsWith(".json")) out.push(rel);
  }
  return out.sort();
}

export function collectAllTexts(root: string): CollectResult {
  const texts: CollectedText[] = [];
  const handled = new Set<string>(NON_TEXT_FILES);

  const readJson = (rel: string) => JSON.parse(readFileSync(join(root, rel), "utf8"));

  // 1. 通常のコンテンツファイル
  for (const [rel, skip] of Object.entries(MAIN_FILE_SKIP)) {
    if (!existsSync(join(root, rel))) continue;
    handled.add(rel);
    walkStrings(readJson(rel), rel, rel, skip, "main", texts);
  }

  // 2. stages / meetings / listenings
  const dirConfigs: [string, Set<string>][] = [
    ["content/stages", DEFAULT_SKIP_KEYS],
    ["content/meetings", MEETING_SKIP_KEYS],
    ["content/listenings", LISTENING_SKIP_KEYS],
  ];
  for (const [dir, skip] of dirConfigs) {
    const full = join(root, dir);
    if (!existsSync(full)) continue;
    for (const f of readdirSync(full).sort()) {
      if (!f.endsWith(".json")) continue;
      const rel = `${dir}/${f}`;
      handled.add(rel);
      walkStrings(readJson(rel), rel, rel, skip, "main", texts);
    }
  }

  // 3. ライブラリのクエスト
  const questPath = "content/library/quests/waterfall_quest.json";
  if (existsSync(join(root, questPath))) {
    handled.add(questPath);
    const raw = readJson(questPath) as { furigana?: FuriganaEntry[] };
    walkStrings(raw, questPath, questPath, QUEST_SKIP_KEYS, "quest", texts, raw.furigana ?? []);
  }

  // 4. ライブラリのまんが・記事
  for (const dir of ["content/library/manga", "content/library/articles"]) {
    const full = join(root, dir);
    if (!existsSync(full)) continue;
    for (const f of readdirSync(full).sort()) {
      if (!f.endsWith(".json")) continue;
      const rel = `${dir}/${f}`;
      handled.add(rel);
      const raw = readJson(rel) as { furigana?: FuriganaEntry[] };
      walkStrings(raw, rel, rel, LIBRARY_SKIP_KEYS, "library", texts, raw.furigana ?? []);
    }
  }

  // 未登録ファイルがないかチェック
  const allFiles = listJsonFilesRecursive(root, "content");
  const unhandledFiles = allFiles.filter((f) => !handled.has(f));

  return { texts, unhandledFiles };
}
