import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GRAMMAR } from "@/lib/grammar";
import { WORDS } from "@/lib/words";

/**
 * ことばノート・文法ノートの「ゲームで 出た 文」（used）が、今の 教材に 本当に ある こと。
 * 台本や 豆知識を 変えたり 消したり したら、used も 今の 文に 付けかえる。良い 文が 無ければ used を 外す
 * （作り文を 入れない）。
 */

/** 文の 出どころに しない データ（ことばの 辞書や、もう 遊べない 場面の 控え）。 */
const NOT_SOURCES = new Set([
  "content/words.json",
  "content/dict.json",
  "content/word-sets.json",
  "content/furigana.json",
  "content/grammar.json",
  "content/speak.json",
  "content/cert-retired.json",
]);

/** 画面の 文（ui.json）の うち、学生が 見ない もの（先生の 画面・もう 無い 区役所と 銀行の 場面）。 */
const NOT_STUDENT_UI = /^(admin|hw|rec|yakusho|ginko|kform|pin)\./;

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );
}

function stringsOf(value: unknown, key?: string, out: string[] = []): string[] {
  if (key === "$comment") return out;
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsOf(v, undefined, out));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) stringsOf(v, k, out);
  return out;
}

const squash = (text: string) => text.replace(/\s/g, "");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const TEXTS = filesIn("content")
  .filter((f) => f.endsWith(".json") && !NOT_SOURCES.has(f))
  .flatMap((f) => {
    const data = JSON.parse(readFileSync(f, "utf8")) as { text?: Record<string, string> };
    if (f !== "content/ui.json") return stringsOf(data);
    return Object.entries(data.text ?? {}).flatMap(([k, v]) => (NOT_STUDENT_UI.test(k) ? [] : [v]));
  })
  .map(squash);
const ALL = TEXTS.join("\n");
const VAR = /%[a-zA-Z0-9]+%/;
/** 名前などが 入る 文（%nickname%さん、…）。入る ところは 12字までの どんな 字でも よい。 */
const WITH_VARS = TEXTS.filter(
  (text) => VAR.test(text) && text.replace(/%[a-zA-Z0-9]+%|[、。]/g, "").length >= 6,
).map((text) => new RegExp(text.split(VAR).map(escape).join(".{1,12}")));

const inGame = (text: string) => {
  const t = squash(text);
  return ALL.includes(t) || WITH_VARS.some((re) => re.test(t));
};

describe("ゲームで 出た 文（used）", () => {
  it("ことばノートの 文は、今の 教材に ある", () => {
    const gone = WORDS.filter((w) => w.used && !inGame(w.used.text)).map(
      (w) => `${w.id}（${w.used!.where}）: ${w.used!.text}`,
    );
    expect(gone).toEqual([]);
  });

  it("文法ノートの 文は、今の 教材に ある", () => {
    const gone = GRAMMAR.filter((g) => !inGame(g.used.text)).map(
      (g) => `${g.id}（${g.used.where}）: ${g.used.text}`,
    );
    expect(gone).toEqual([]);
  });

  it("もう 無い 場所の 名前を 出さない", () => {
    const GONE = ["区役所", "銀行", "勤怠と 退勤", "年末調整", "ミーティングの 上級", "取り次ぎ"];
    const old = [...WORDS, ...GRAMMAR]
      .filter((w) => w.used && GONE.some((g) => squash(w.used!.where).includes(squash(g))))
      .map((w) => `${w.id}: ${w.used!.where}`);
    expect(old).toEqual([]);
  });
});
