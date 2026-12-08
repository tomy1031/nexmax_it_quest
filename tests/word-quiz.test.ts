import { describe, expect, it } from "vitest";
import type { WordEntry } from "@/content/schema";
import {
  buildDailyQuiz,
  buildQuiz,
  DAILY_COUNT,
  dateKey,
  nextDaily,
  pickQuizWords,
  QUIZ_MAX,
} from "@/lib/word-quiz";
import { WORDS } from "@/lib/words";

/** 決まった 順の 乱数（テストが 毎回 同じに なる）。 */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const w = (id: string, img = false): WordEntry => ({
  id,
  word: `ことば${id}`,
  icon: "🙂",
  easy: `いみ${id}`,
  en: id,
  kind: "work",
  ...(img ? { img: `${id}.webp` } : {}),
});

describe("ことば テストの 問題", () => {
  it("ことばノートに 入って いる ことばだけを 出す", () => {
    const all = ["a", "b", "c", "d", "e"].map((id) => w(id));
    expect(pickQuizWords({ a: {}, c: {} }, all, seeded(1)).sort()).toEqual(["a", "c"]);
  });

  it("「知らない」→ ★が まだ → ★あり の 順に 選び、上限で 切る", () => {
    const all = Array.from({ length: 14 }, (_, i) => w(`w${i}`));
    const notes: Record<string, { ok?: boolean; know?: boolean }> = {};
    all.forEach((x, i) => (notes[x.id] = i < 4 ? { know: false } : i < 9 ? {} : { ok: true }));
    const picked = pickQuizWords(notes, all, seeded(7));
    expect(picked).toHaveLength(QUIZ_MAX);
    expect(new Set(picked.slice(0, 4))).toEqual(new Set(["w0", "w1", "w2", "w3"]));
    expect(new Set(picked.slice(4, 9))).toEqual(new Set(["w4", "w5", "w6", "w7", "w8"]));
    expect(notes[picked[9]!]?.ok).toBe(true);
  });

  it("絵を 選ぶ 問題は、絵の ある ことば 4つ（答えを ふくむ）で 作る", () => {
    const all = [...["a", "b", "c", "d", "e"].map((id) => w(id, true)), w("x"), w("y")];
    const notes = Object.fromEntries(all.map((x) => [x.id, {}]));
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of buildQuiz(notes, all, seeded(seed))) {
        expect(q.options).toContain(q.id);
        expect(new Set(q.options).size).toBe(q.options.length);
        if (q.type === "picture") {
          expect(q.options).toHaveLength(4);
          for (const id of q.options) expect(all.find((x) => x.id === id)?.img).toBeTruthy();
        } else expect(q.options).toHaveLength(3);
      }
    }
  });

  it("絵の ある ことばが 足りない ときは、ことばを 選ぶ 問題に する", () => {
    const all = [w("a", true), w("b", true), w("c"), w("d")];
    const notes = { a: {}, b: {} };
    for (let seed = 1; seed <= 10; seed++)
      for (const q of buildQuiz(notes, all, seeded(seed))) expect(q.type).toBe("word");
  });

  it("本物の データで、どの 問題も 答えが 選ぶ ものに 入る", () => {
    const notes = Object.fromEntries(WORDS.map((x) => [x.id, {}]));
    for (let seed = 1; seed <= 10; seed++) {
      const quiz = buildQuiz(notes, WORDS, seeded(seed));
      expect(quiz).toHaveLength(QUIZ_MAX);
      for (const q of quiz) expect(q.options).toContain(q.id);
    }
  });
});

describe("今日の ことば 5問", () => {
  const notes = Object.fromEntries(WORDS.map((x) => [x.id, {}]));

  it("5問で、同じ 日は 同じ 問題、日が 変わると 変わる", () => {
    const a = buildDailyQuiz(notes, WORDS, "2026-12-08");
    const b = buildDailyQuiz(notes, WORDS, "2026-12-08");
    const c = buildDailyQuiz(notes, WORDS, "2026-12-09");
    expect(a).toHaveLength(DAILY_COUNT);
    expect(a).toEqual(b);
    expect(a.map((q) => q.id)).not.toEqual(c.map((q) => q.id));
    for (const q of a) expect(q.options).toContain(q.id);
  });

  it("日付は その 端末の 日で YYYY-MM-DD に なる", () => {
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("つづけた 日数: 同じ 日は 変わらない・次の 日は ふえる・あくと 1に もどる", () => {
    const d1 = nextDaily(undefined, "2026-12-08");
    expect(d1).toEqual({ last: "2026-12-08", streak: 1 });
    expect(nextDaily(d1, "2026-12-08")).toBe(d1);
    const d2 = nextDaily(d1, "2026-12-09");
    expect(d2).toEqual({ last: "2026-12-09", streak: 2 });
    expect(nextDaily(d2, "2026-12-11")).toEqual({ last: "2026-12-11", streak: 1 });
    // 月と 年を またぐ
    expect(nextDaily({ last: "2026-12-31", streak: 4 }, "2027-01-01").streak).toBe(5);
  });
});
