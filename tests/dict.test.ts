import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDailyQuiz, buildQuiz } from "@/lib/word-quiz";
import { DICT } from "@/lib/dict";
import { findGloss, groupRuby } from "@/lib/gloss";
import { quizWords, WORDS, wordById } from "@/lib/words";

/** 押すと 意味が 出るだけの 辞書（docs/design/04_ことばと読む補助.md §18）。 */
describe("辞書（content/dict.json）", () => {
  it("教材の ことば（words.json）とは 別で、id でも 引ける", () => {
    expect(DICT.length).toBeGreaterThan(900);
    const main = new Set(WORDS.map((w) => w.id));
    for (const w of DICT) {
      expect(main.has(w.id), w.id).toBe(false);
      expect(wordById(w.id)).toBe(w);
    }
  });

  it("例文には、その ことばが 入って いて 押せる", () => {
    for (const w of DICT)
      expect(
        [w.word, ...(w.forms ?? [])].some((s) => w.example?.includes(s)),
        w.word,
      ).toBe(true);
  });

  it("問題に 出るのは、学生が 押した 辞書の ことばだけ", () => {
    const some = DICT[0]!;
    expect(quizWords({}).length).toBe(WORDS.length);
    const words = quizWords({ [some.id]: {} });
    expect(words.length).toBe(WORDS.length + 1);
    const notes = { [some.id]: { seen: 1, ok: false } } as never;
    expect(buildQuiz(notes, words).map((q) => q.id)).toEqual([some.id]);
    expect(buildDailyQuiz(notes, words, "2026-12-23").map((q) => q.id)).toEqual([some.id]);
  });

  it("やさしい（N5）ことばには 印が 付く（点線を うすく する）", () => {
    const g = groupRuby("本を 読む", [{ text: "本を 読む" }]).filter((x) => x.wordId);
    expect(g.length).toBeGreaterThan(0);
    expect(g.every((x) => x.easy === (wordById(x.wordId!)!.jlpt === "N5" || undefined))).toBe(true);
  });

  it("絵の 残りの 一覧には 入れない", () => {
    expect(readFileSync("scripts/list_missing_pictures.ts", "utf8")).not.toContain("dict.json");
    expect(findGloss("見る").length).toBe(1);
  });
});
