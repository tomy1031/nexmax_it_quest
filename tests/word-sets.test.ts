import { canAppendRomaji, romajiCandidates } from "@/lib/text/romaji";
import { kanaToRomaji } from "../e2e/kana-romaji";
import { describe, expect, it } from "vitest";
import { readingMatches } from "@/lib/text/normalize";
import {
  buildWordTest,
  countOk,
  HAS_KANJI,
  meaningOptions,
  needsRetry,
  PASS_SCORE,
  pointsToPass,
  readingOf,
  scoreOf,
  TEST_WORDS,
  WORD_SETS,
  type WordTestAnswer,
} from "@/lib/word-sets";
import { wordById } from "@/lib/words";

/** 決まった 順の 乱数（テストが 毎回 同じに なる）。 */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("単語 セットの データ", () => {
  it("週の 順に ならび、どれも 20語で、ことばは 全部 データに ある", () => {
    // ステージごとに 担当が 足すので、ある 週だけを 確かめる（第7〜9週・第12週などは あとから 入る）
    expect(WORD_SETS.map((s) => s.id)).toEqual(
      expect.arrayContaining([
        "w1",
        "w2",
        "w3",
        "w4",
        "w5",
        "w6",
        "w7",
        "w8",
        "w9",
        "w10",
        "w11",
        "w12",
        "w13",
        "w14",
        "w15",
        "w16",
        "w17",
        "w18",
        "w19",
        "w20",
        "w21",
      ]),
    );
    const tests = WORD_SETS.map((s) => s.test);
    expect(tests).toEqual([...tests].sort((a, b) => a - b));
    for (const set of WORD_SETS) expect(set.id).toBe(`w${set.test}`);
    for (const set of WORD_SETS) {
      expect(set.words).toHaveLength(20);
      expect(new Set(set.words.map((w) => w.id)).size).toBe(20);
      for (const w of set.words) expect(wordById(w.id), w.id).toBeDefined();
    }
  });

  it("漢字の ある ことばは、読み方の データから ひらがなの 読みが 出せる", () => {
    for (const set of WORD_SETS)
      for (const w of set.words) {
        if (!HAS_KANJI.test(wordById(w.id)!.word)) continue;
        expect(readingOf(w.id), w.id).toMatch(/^[ぁ-ゖー]+$/);
      }
  });

  it("読みを 打つ 問題に 出せる ことばが 5つ より 多い", () => {
    for (const set of WORD_SETS)
      expect(
        set.words.filter((w) => HAS_KANJI.test(wordById(w.id)!.word) && readingOf(w.id)).length,
      ).toBeGreaterThan(TEST_WORDS);
  });

  it("近い 組（apart）の ことばは、セットの 中に ある", () => {
    for (const set of WORD_SETS)
      for (const g of set.apart ?? [])
        for (const id of g)
          expect(
            set.words.map((w) => w.id),
            id,
          ).toContain(id);
  });
});

describe("単語 テスト（academy と 同じ 形: 1語ごとに 読みを 打つ → 意味を 4つから 選ぶ）", () => {
  it("5語。同じ ことばは 2回 出ない。意味の 選ぶ ものは 4つで 答えを ふくむ", () => {
    for (const set of WORD_SETS) {
      for (let seed = 1; seed <= 30; seed++) {
        const qs = buildWordTest(set, readingOf, seeded(seed));
        expect(qs).toHaveLength(TEST_WORDS);
        expect(new Set(qs.map((q) => q.id)).size).toBe(TEST_WORDS);
        for (const q of qs) {
          expect(q.reading).toBe(readingOf(q.id));
          expect(q.choices).toHaveLength(4);
          expect(q.choices).toContain(q.id);
          expect(new Set(q.choices).size).toBe(4);
        }
      }
    }
  });

  it("カタカナの ことば（チケット・バグ・レビュー）は 出さない", () => {
    const set = WORD_SETS.find((s) => s.id === "w2")!;
    for (let seed = 1; seed <= 30; seed++) {
      const ids = buildWordTest(set, readingOf, seeded(seed)).map((q) => q.id);
      for (const id of ["ticket", "bug", "review"]) expect(ids).not.toContain(id);
    }
  });

  it("読みの 判定は カタカナで 打っても ゆるす（readingMatches）", () => {
    expect(readingMatches("カイシャ", readingOf("kaisha")!)).toBe(true);
    expect(readingMatches("かいし", readingOf("kaisha")!)).toBe(false);
  });

  it("意味の 問題で、英語の 近い 組を いっしょに ならべない", () => {
    const set = WORD_SETS.find((s) => s.id === "w2")!;
    for (let seed = 1; seed <= 50; seed++) {
      const opts = meaningOptions(set, "shusei", seeded(seed));
      expect(opts).not.toContain("naosu");
      expect(opts).not.toContain("review");
    }
  });

  it("点は 1問 10点。60点より 下は「もう一度 覚えましょう」", () => {
    const a = (id: string, readOk: boolean, picked: string | null): WordTestAnswer => ({
      id,
      readOk,
      typed: null,
      picked,
    });
    const answers = [
      a("kaisha", true, "kaisha"),
      a("shain", true, "shacho"),
      a("senpai", false, "senpai"),
      a("nyusha", false, null),
      a("taikin", true, "taikin"),
    ];
    expect(countOk(answers)).toEqual({ read: 3, mean: 3 });
    expect(scoreOf(answers)).toBe(60);
    expect(scoreOf([])).toBe(0);
    expect(PASS_SCORE).toBe(60);
    expect(needsRetry(50)).toBe(true);
    expect(needsRetry(60)).toBe(false);
    expect(pointsToPass(40)).toBe(20);
    expect(pointsToPass(80)).toBe(0);
  });
});

describe("通しのテストが打つローマ字", () => {
  it("単語セットの全部のことばを、1字ずつ打って正しい読みになる", () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const id of new Set(WORD_SETS.flatMap((s) => s.words.map((w) => w.id)))) {
      const kana = readingOf(id);
      // カタカナの ことばは 読みの 問題に 出ない
      if (!kana || !/^[ぁ-んー]+$/.test(kana)) continue;
      seen += 1;
      let raw = "";
      for (const key of kanaToRomaji(kana)) if (canAppendRomaji(raw, key)) raw += key;
      if (!romajiCandidates(raw).some((k) => readingMatches(k, kana)))
        wrong.push(`${kana}: ${raw}`);
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(100);
  });
});
