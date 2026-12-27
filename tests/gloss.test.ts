import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { WordEntry } from "@/content/schema";
import { buildSurfaces, findGloss, glossSegments, groupRuby } from "@/lib/gloss";
import { FURIGANA } from "@/lib/furigana-index";
import { annotateRuby, type RubySegment } from "@/lib/text/furigana";
import { WORD_SETS } from "@/lib/word-sets";
import { WORDS } from "@/lib/words";

const ids = (text: string) => findGloss(text).map((h) => text.slice(h.start, h.end));

const word = (id: string, w: string, forms?: string[]): WordEntry => ({
  id,
  word: w,
  forms,
  icon: "x",
  easy: "x",
  en: "x",
  kind: "work",
});

/** 学生が 読む 文（$comment は 除く）。 */
function stringsOf(value: unknown, key?: string, out: string[] = []): string[] {
  if (key === "$comment") return out;
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsOf(v, undefined, out));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) stringsOf(v, k, out);
  return out;
}
const json = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;
const dir = (d: string) =>
  readdirSync(d)
    .filter((f) => f.endsWith(".json"))
    .map((f) => `${d}/${f}`);
const LEARNER_FILES = [
  ...dir("content/stages"),
  "content/tips.json",
  "content/whys.json",
  "content/nmchat.json",
  "content/ui.json",
  "content/bug-tasks.json",
  "content/talks.json",
  "content/reports.json",
  "content/horenso.json",
  "content/taki.json",
  "content/marine.json",
  "content/research.json",
  "content/manga-kashi.json",
  // 生活の 紙（健康診断の お知らせ・レジの 計算など）。学生が 画面で 読む
  ...dir("content/seikatsu"),
  ...dir("content/meetings"),
  ...dir("content/listenings"),
];
/** 画面の 文（ui.json）の うち、学生が 見ない もの（先生の 画面・もう 無い 区役所と 銀行の 場面）。 */
const NOT_STUDENT_UI = /^(admin|hw|rec|yakusho|ginko|kform|pin)\./;
const LEARNER_TEXTS = LEARNER_FILES.flatMap((f) => {
  if (f !== "content/ui.json") return stringsOf(json(f));
  const { text } = json(f) as { text: Record<string, string> };
  return Object.entries(text).flatMap(([k, v]) => (NOT_STUDENT_UI.test(k) ? [] : [v]));
});

describe("findGloss（文の 中の ことばを さがす）", () => {
  it("長い ことばを 先に 当てる", () => {
    expect(ids("入社式の 会場")).toEqual(["入社式", "会場"]);
    expect(ids("採用ページを 作ります。")).toEqual(["採用ページ", "作ります"]);
    expect(ids("青信号に なりました。")).toEqual(["青信号"]);
    expect(ids("報告書を 書きます。")).toEqual(["報告書", "書きます"]);
    expect(ids("会議室に 行きます。")).toEqual(["会議室", "行きます"]);
  });

  it("漢字 1字の ことばは、つながった 漢字を 切らない（日本 → 日・本 に しない）", () => {
    expect(ids("日本の 会社")).not.toContain("日");
    expect(ids("日本の 会社")).not.toContain("本");
    expect(ids("本町で 乗りかえます。")).not.toContain("町");
    expect(ids("その 日の 朝")).toContain("日");
  });

  it("名詞と 同じ 形の 動詞は、動詞の 意味が 出る（行きます → 行く）", () => {
    const id = (text: string) => findGloss(text).map((h) => h.id);
    expect(id("会社へ 行きます。")).toContain("iku");
    expect(id("会社へ 行きましょう。")).toContain("iku");
    expect(id("会社へ 行きます。")).not.toContain("yuki");
  });

  it("漢字の ことばは、となりが 漢字なら 当てない", () => {
    const list = buildSurfaces([word("kaishi", "開始"), word("seki", "席")]);
    expect(findGloss("開始日を 見ます。", list)).toEqual([]);
    expect(findGloss("出席します。", list)).toEqual([]);
    expect(findGloss("開始の 時間", list).map((h) => h.id)).toEqual(["kaishi"]);
  });

  it("となりの 漢字が 別の ことばなら、両方 当てる（予約画面）", () => {
    // 「開く」は 第3週の 単語 セットで 足した ことば（docs/design/04_ことばと読む補助.md §13）
    expect(ids("予約画面を 開きます。")).toEqual(["予約", "画面", "開き"]);
    // となりの ことばが 当たらない ときは 当てない
    const list = buildSurfaces([word("yoyaku", "予約"), word("gamen", "画面")]);
    expect(findGloss("予約画面上", list)).toEqual([]);
  });

  it("カタカナの ことばは、となりが カタカナ・長音なら 当てない", () => {
    expect(ids("テスターの 仕事")).toEqual(["テスター", "仕事"]);
    const list = buildSurfaces([word("test", "テスト"), word("bug", "バグ")]);
    expect(findGloss("テストー", list)).toEqual([]);
    expect(findGloss("ステスト", list)).toEqual([]);
    expect(findGloss("バグを テストします。", list).map((h) => h.id)).toEqual(["bug", "test"]);
  });

  it("ひらがなで 始まる ことばは、前が ひらがなら 当てない", () => {
    const list = buildSurfaces([word("aisatsu", "あいさつ")]);
    expect(findGloss("まず、あいさつを します。", list)).toHaveLength(1);
    expect(findGloss("まあいさつ", list)).toEqual([]);
  });

  it("教材の 文", () => {
    expect(ids("ヘンディさんに、着いたことを 連絡しましょう。")).toEqual(["着いた", "連絡"]);
    expect(ids("光って いる 席を クリックしましょう。")).toEqual([
      "光って",
      "席",
      "クリックしましょう",
    ]);
    expect(findGloss("光って いる 席を クリックしましょう。").map((h) => h.id)).toEqual([
      "hikaru",
      "seki",
      "kurikku",
    ]);
  });

  it("glossSegments は 文を 欠けなく 分ける", () => {
    const text = "入社式の 会場は どこですか。";
    const segs = glossSegments(text);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.wordId).map((s) => s.wordId)).toEqual(["nyushashiki", "kaijo"]);
  });
});

/** となりあう ふりがなの 無い 断片を つなげる（比べるため）。 */
function merge(parts: readonly RubySegment[]): RubySegment[] {
  const out: RubySegment[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && !last.reading && !p.reading) out[out.length - 1] = { text: last.text + p.text };
    else out.push(p);
  }
  return out;
}

describe("groupRuby（ふりがなは 文 全体と 同じ）", () => {
  it("ステージの セリフ 全部で、ふりがなが RubyText と 同じ", () => {
    let checked = 0;
    for (const f of dir("content/stages")) {
      const data = json(f) as { sections: { beats: { t: string; text?: string }[] }[] };
      for (const s of data.sections)
        for (const b of s.beats) {
          if (b.t !== "say" || !b.text) continue;
          const whole = annotateRuby(b.text, FURIGANA);
          const groups = groupRuby(b.text, whole);
          expect(merge(groups.flatMap((g) => g.parts))).toEqual(merge(whole));
          checked += 1;
        }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("ことばの 所が まとまる", () => {
    const text = "入社式の 会場";
    const groups = groupRuby(text, annotateRuby(text, FURIGANA));
    expect(groups.map((g) => [g.wordId, g.parts.map((p) => p.text).join("")])).toEqual([
      ["nyushashiki", "入社式"],
      [undefined, "の "],
      ["kaijo", "会場"],
    ]);
  });

  it("ふりがなを 出さない ときも 分ける", () => {
    const text = "入社式の 会場";
    const groups = groupRuby(text, [{ text }]);
    expect(groups.map((g) => g.wordId)).toEqual(["nyushashiki", undefined, "kaijo"]);
  });
});

describe("content/words.json の ことば", () => {
  // 文の どこにも 当たらない ことばは、押す 所が 無いので データに 置かない
  // （単語 セットの ことばは 授業で 配る ので、文に 出なくても よい。docs/design/04_ことばと読む補助.md §12）
  const NOT_IN_TEXT: string[] = [];
  const IN_SETS = new Set(WORD_SETS.flatMap((s) => s.words.map((w) => w.id)));
  /** ヒントの 1段目で、ことばの カードとして 出る もの（場面の ladder.words）。 */
  const IN_HINTS = new Set<string>();
  const hintWords = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(hintWords);
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        if (k === "ladder") (x as { words?: string[] }).words?.forEach((id) => IN_HINTS.add(id));
        hintWords(x);
      }
  };
  dir("content/stages").forEach((f) => hintWords(json(f)));
  it("どの ことばも、教材の 文の どこかで 当たる", () => {
    const found = new Set<string>();
    for (const text of LEARNER_TEXTS) for (const h of findGloss(text)) found.add(h.id);
    const missing = WORDS.filter(
      (w) => !found.has(w.id) && !IN_SETS.has(w.id) && !IN_HINTS.has(w.id),
    ).map((w) => w.id);
    expect(missing).toEqual(NOT_IN_TEXT);
  });
});
