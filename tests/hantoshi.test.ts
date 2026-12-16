import { describe, expect, it } from "vitest";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  isLow,
  koeCellOf,
  recordColumns,
  recordStudents,
  scoreFromAnswer,
  scoresFromAnswers,
  skitStatusOf,
  WORD_TEST_COUNT,
} from "@/lib/hantoshi";
import { SKITS, SPEAKS, SUMMARIES } from "@/lib/homework";
import { WORD_SETS } from "@/lib/word-sets";

/** 半年の 記録の 1枚（docs/design/05_先生の画面.md §15）。 */

let seq = 0;
const row = (profile: string, item: string, answer: string, at: string): ClassAnswerRow => ({
  id: ++seq,
  profile_id: profile,
  display_name: profile === "p1" ? "ソク" : "ダラ",
  created_at: at,
  stage_id: "words",
  section_id: "test-w3",
  kind: "word",
  item_id: item,
  label: "",
  answer,
  result: "ok",
  try: 1,
  judge: "rule",
});

describe("半年の 記録", () => {
  it("列: 単語 テスト 23回 → まとめの テスト → スキット → 声で 言う", () => {
    const cols = recordColumns();
    const words = cols.filter((c) => c.kind === "word");
    expect(words).toHaveLength(WORD_TEST_COUNT);
    expect(WORD_TEST_COUNT).toBe(23);
    // アプリに ある セットは id が 入り、無い 回は null（紙）
    for (const s of WORD_SETS.filter((x) => x.test <= 23))
      expect(words.find((c) => c.n === s.test)).toMatchObject({ testId: s.id });
    expect(cols.filter((c) => c.kind === "summary")).toHaveLength(SUMMARIES.length);
    expect(cols.filter((c) => c.kind === "skit")).toHaveLength(SKITS.length);
    expect(cols.filter((c) => c.kind === "koe").map((c) => c.kind === "koe" && c.id)).toEqual(
      SPEAKS.map((k) => k.id),
    );
    expect(cols.map((c) => c.kind)).toEqual(
      [...cols.map((c) => c.kind)].sort((a, b) => order(a) - order(b)),
    );
  });

  it("点の 文から 点を 取る（全角も）", () => {
    expect(scoreFromAnswer("80点")).toBe(80);
    expect(scoreFromAnswer("１００点")).toBe(100);
    expect(scoreFromAnswer("点")).toBeNull();
  });

  it("テストの 点: 最初の 点・いちばん よい 点・回数。点では ない 答えは 数えない", () => {
    const rows = [
      row("p1", "free:wtest:w3:score", "70点", "2027-01-25T02:10:00Z"),
      row("p1", "wtest:w3:mean:x", "word", "2027-01-25T02:05:00Z"),
      row("p1", "free:wtest:w3:score", "40点", "2027-01-25T02:00:00Z"),
      row("p2", "free:wtest:m1:score", "90点", "2027-01-29T02:00:00Z"),
    ];
    const s = scoresFromAnswers(rows);
    expect(s.p1!.w3).toEqual({ first: 40, best: 70, tries: 2 });
    expect(s.p2!.m1).toEqual({ first: 90, best: 90, tries: 1 });
    expect(isLow(40)).toBe(true);
    expect(isLow(60)).toBe(false);
  });

  it("学生: 進み具合の 人 + 点だけ ある 人（重ならない）", () => {
    const list = recordStudents(
      [{ id: "p1", name: "ソク" }],
      [
        row("p1", "free:wtest:w3:score", "70点", "2027-01-25T02:00:00Z"),
        row("p2", "free:wtest:w3:score", "60点", "2027-01-25T02:00:00Z"),
      ],
    );
    expect(list).toEqual([
      { id: "p1", name: "ソク" },
      { id: "p2", name: "ダラ" },
    ]);
  });

  it("スキットの 状態と、声で 言うの 評価と 文字", () => {
    const skits = { nyukan: { p1: { status: "ok" as const, at: "t" } } };
    expect(skitStatusOf(skits, "nyukan", "p1")).toBe("ok");
    expect(skitStatusOf(skits, "nyukan", "p2")).toBe("todo");
    const koe = {
      k24: [
        {
          id: "p1",
          name: "ソク",
          status: "done" as const,
          prep: null,
          turns: [
            { q: "dekiru", heard: "メールが 書けます" },
            { q: "nihon", heard: "日本で 働きたいです" },
          ],
          history: [],
          spokeAt: null,
          grade: "again" as const,
          gradedAt: "t",
        },
      ],
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cell = koeCellOf(koe as any, "k24", "p1");
    expect(cell).toEqual({
      grade: "again",
      text: "メールが 書けます ／ 日本で 働きたいです",
      done: true,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(koeCellOf(koe as any, "k24", "p2")).toEqual({ grade: "todo", text: "", done: false });
  });
});

function order(k: string): number {
  return ["word", "summary", "skit", "koe"].indexOf(k);
}
