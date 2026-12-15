import { describe, expect, it } from "vitest";
import { FURIGANA } from "@/lib/furigana-index";
import { kanaOf } from "@/lib/text/furigana";
import {
  buildWordTest,
  meaningOptions,
  needsRetry,
  PASS_SCORE,
  scoreOf,
  TEST_MEAN,
  TEST_READ,
  WORD_SETS,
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

const readingOf = (id: string) => {
  const w = wordById(id);
  return w ? (kanaOf(w.word, FURIGANA)?.replace(/\s/g, "") ?? null) : null;
};

describe("単語 セットの データ", () => {
  it("第1週と 第2週が あり、どちらも 20語で、ことばは 全部 データに ある", () => {
    expect(WORD_SETS.map((s) => s.id)).toEqual(["w1", "w2"]);
    for (const set of WORD_SETS) {
      expect(set.words).toHaveLength(20);
      expect(new Set(set.words.map((w) => w.id)).size).toBe(20);
      for (const w of set.words) expect(wordById(w.id), w.id).toBeDefined();
    }
  });

  it("読み方の 選択肢は、正しい 読みと ちがい、4つとも ちがう", () => {
    for (const set of WORD_SETS) {
      for (const w of set.words) {
        if (!w.read) continue;
        const kana = readingOf(w.id);
        expect(kana, w.id).toBeTruthy();
        expect(w.read, w.id).not.toContain(kana);
        expect(new Set([kana, ...w.read]).size, w.id).toBe(4);
      }
    }
  });

  it("読み方の 問題に 出せる ことばが 5つ より 多い", () => {
    for (const set of WORD_SETS)
      expect(set.words.filter((w) => w.read && readingOf(w.id)).length).toBeGreaterThan(TEST_READ);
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

describe("単語 テスト", () => {
  it("10問: 読み方 5問 → 意味 5問。同じ ことばは 2回 出ない", () => {
    for (const set of WORD_SETS) {
      for (let seed = 1; seed <= 30; seed++) {
        const qs = buildWordTest(set, readingOf, seeded(seed));
        expect(qs).toHaveLength(TEST_READ + TEST_MEAN);
        expect(qs.slice(0, TEST_READ).every((q) => q.type === "read")).toBe(true);
        expect(qs.slice(TEST_READ).every((q) => q.type === "mean")).toBe(true);
        expect(new Set(qs.map((q) => q.id)).size).toBe(10);
        for (const q of qs) {
          expect(q.options).toHaveLength(4);
          expect(q.options).toContain(q.answer);
          expect(new Set(q.options).size).toBe(4);
        }
      }
    }
  });

  it("読み方の 問題は カタカナの ことば（read が 無い）を 出さない", () => {
    const set = WORD_SETS.find((s) => s.id === "w2")!;
    for (let seed = 1; seed <= 30; seed++) {
      const ids = buildWordTest(set, readingOf, seeded(seed))
        .filter((q) => q.type === "read")
        .map((q) => q.id);
      for (const id of ["ticket", "bug", "review"]) expect(ids).not.toContain(id);
    }
  });

  it("意味の 問題で、英語の 近い 組を いっしょに ならべない", () => {
    const set = WORD_SETS.find((s) => s.id === "w2")!;
    for (let seed = 1; seed <= 50; seed++) {
      const opts = meaningOptions(set, "shusei", seeded(seed));
      expect(opts).not.toContain("naosu");
      expect(opts).not.toContain("review");
    }
  });

  it("点と「もう一度 覚えましょう」の 線（60点）", () => {
    expect(scoreOf(7, 10)).toBe(70);
    expect(scoreOf(0, 0)).toBe(0);
    expect(PASS_SCORE).toBe(60);
    expect(needsRetry(50)).toBe(true);
    expect(needsRetry(60)).toBe(false);
  });
});
