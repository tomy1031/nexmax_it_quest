import { describe, expect, it } from "vitest";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  ANSWER_PAGE,
  ANSWER_ROW_LIMIT,
  clearedStageIds,
  covers,
  csvCell,
  firstTryRate,
  hardItems,
  hardMinStudents,
  mergeAnswers,
  periodSince,
  playerCount,
  readAllStages,
  readPages,
  sortItemsBySection,
  sortStudents,
  stageProgress,
  summarizeItems,
  summarizeStudents,
  toCsv,
} from "@/lib/class-answers";
import type { ClassRow } from "@/lib/progress-rules";

/** docs/design/05_先生の画面.md §8・§10 の 単体テスト（先生の 画面の まとめ方）。 */

let nextId = 1;
const at = (min: number) => new Date(Date.UTC(2026, 11, 11, 9, min)).toISOString();
function ans(o: Partial<ClassAnswerRow> & { profile_id: string; item_id: string }): ClassAnswerRow {
  return {
    id: nextId++,
    display_name: o.profile_id.toUpperCase(),
    stage_id: "stage1",
    section_id: "s01-wake",
    kind: "choice",
    label: "q",
    answer: "a",
    result: "ok",
    try: 1,
    judge: "rule",
    created_at: at(0),
    ...o,
  };
}
const prog = (o: Partial<ClassRow> & { profile_id: string }): ClassRow => ({
  display_name: o.profile_id.toUpperCase(),
  stage_id: "stage1",
  section_id: "s01-wake",
  started_at: at(0),
  finished_at: null,
  hint_level: 0,
  wrong: 0,
  words: {},
  check_ok: null,
  check_total: null,
  updated_at: at(0),
  ...o,
});

describe("1回目の 正解の 割合", () => {
  it("学生 × 問題ごとに いちばん 古い 答えだけを 見る。△は 正解に 数えない", () => {
    const rows = [
      // a: 1回目 ✕ → 2回目 ○（新しい 順に 来ても 古い ほうを 見る）
      ans({ profile_id: "a", item_id: "q1", result: "ok", try: 2, created_at: at(5) }),
      ans({ profile_id: "a", item_id: "q1", result: "ng", try: 1, created_at: at(1) }),
      // b: 1回目 ○
      ans({ profile_id: "b", item_id: "q1", result: "ok", created_at: at(2) }),
      // c: 1回目 △
      ans({ profile_id: "c", item_id: "q1", result: "part", created_at: at(2) }),
      // b: 別の 問題 ○
      ans({ profile_id: "b", item_id: "q2", result: "ok", created_at: at(3) }),
    ];
    expect(firstTryRate(rows)).toBeCloseTo(2 / 4);
    expect(firstTryRate([])).toBeNull();
  });

  it("同じ 時刻なら 回数の 小さい ほうを 1回目と する", () => {
    const rows = [
      ans({ profile_id: "a", item_id: "q1", result: "ok", try: 2, created_at: at(1) }),
      ans({ profile_id: "a", item_id: "q1", result: "ng", try: 1, created_at: at(1) }),
    ];
    expect(firstTryRate(rows)).toBe(0);
  });

  it("同じ item_id でも ステージが ちがえば 別の 問題", () => {
    const rows = [
      ans({ profile_id: "a", item_id: "q1", stage_id: "stage1", result: "ng" }),
      ans({ profile_id: "a", item_id: "q1", stage_id: "stage2", result: "ok", created_at: at(9) }),
    ];
    expect(firstTryRate(rows)).toBe(0.5);
    expect(summarizeItems(rows)).toHaveLength(2);
  });
});

describe("答えを 全部 読む", () => {
  const many = (n: number, stage = "stage1", base = 0) =>
    Array.from({ length: n }, (_, i) =>
      ans({ id: base + i + 1, profile_id: "a", item_id: "q", stage_id: stage }),
    );

  it("1,000行ずつ、なくなるまで 読む", async () => {
    const all = many(2300);
    const asked: number[] = [];
    const rows = await readPages(async (a, b) => {
      asked.push(a);
      return all.slice(a, b + 1);
    });
    expect(rows).toHaveLength(2300);
    expect(asked).toEqual([0, ANSWER_PAGE, 2 * ANSWER_PAGE]);
  });

  it("とちゅうで 読めなければ null（半分だけの 結果を 出さない）", async () => {
    expect(await readPages(async (a) => (a === 0 ? many(ANSWER_PAGE) : null))).toBeNull();
  });

  it("上限に 届いたら、ステージごとに 分けて 読み足す。同じ 行は 1つに する", async () => {
    const one = many(ANSWER_ROW_LIMIT, "stage1", 0);
    const two = many(500, "stage2", ANSWER_ROW_LIMIT);
    const got = await readAllStages(
      async (id) =>
        id === "stage1"
          ? one.slice(0, 9000)
          : id === "stage2"
            ? two
            : [...one, ...two].slice(0, ANSWER_ROW_LIMIT),
      ["stage1", "stage2"],
    );
    expect(got?.full).toBe(false);
    expect(got?.rows).toHaveLength(ANSWER_ROW_LIMIT + 500);
    const few = await readAllStages(async () => two, ["stage1"]);
    expect(few).toMatchObject({ full: false });
    expect(few?.rows).toHaveLength(500);
  });

  it("前に 読んだ 期間が 広ければ、新しい 分だけ 読み足せば よい", () => {
    expect(covers(null, at(5))).toBe(true);
    expect(covers(at(1), at(5))).toBe(true);
    expect(covers(at(5), at(1))).toBe(false);
    expect(covers(at(1), null)).toBe(false);
    const a = ans({ id: 1, profile_id: "a", item_id: "q", created_at: at(1) });
    const b = ans({ id: 2, profile_id: "a", item_id: "q", created_at: at(2) });
    expect(mergeAnswers([a], [b, a]).map((r) => r.id)).toEqual([2, 1]);
  });
});

describe("正解の ない 入力（free:）", () => {
  it("答えは 出すが、正解の 割合・つまずいた 問題に 数えない", () => {
    const rows = ["a", "b", "c"].flatMap((p) => [
      ans({ profile_id: p, item_id: "free:sheet:skill", kind: "write", answer: "Java ★★★" }),
      ans({ profile_id: p, item_id: "sheet:pr", kind: "write", result: p === "a" ? "ok" : "ng" }),
    ]);
    expect(firstTryRate(rows)).toBeCloseTo(1 / 3);
    const items = summarizeItems(rows);
    const free = items.find((i) => i.itemId === "free:sheet:skill")!;
    expect(free.firstOkRate).toBeNull();
    expect(free.byStudent).toHaveLength(3);
    expect(hardItems(items, 10).map((i) => i.itemId)).toEqual(["sheet:pr"]);
    const s = summarizeStudents(rows, [], []).find((x) => x.id === "b")!;
    expect(s.answers).toBe(2);
    expect(s.outputAnswers).toBe(1);
    expect(s.outputOkRate).toBe(0);
  });
});

describe("問題ごとの まとめ", () => {
  const rows = [
    ans({
      profile_id: "a",
      item_id: "q1",
      answer: "A",
      result: "ng",
      created_at: at(1),
      label: "old",
    }),
    ans({ profile_id: "a", item_id: "q1", answer: "B", result: "ok", try: 2, created_at: at(2) }),
    ans({ profile_id: "b", item_id: "q1", answer: "B", result: "ok", created_at: at(3) }),
    ans({ profile_id: "c", item_id: "q1", answer: "A", result: "ng", created_at: at(4) }),
    ans({
      profile_id: "c",
      item_id: "q1",
      answer: "A",
      result: "ng",
      try: 2,
      created_at: at(5),
      label: "new",
    }),
  ];
  const [q1] = summarizeItems(rows);

  it("答えた 人数・1回目の 正解・平均の 回数・問題の 文（新しい もの）", () => {
    expect(q1!.students).toBe(3);
    expect(q1!.firstOkRate).toBeCloseTo(1 / 3);
    expect(q1!.avgTries).toBeCloseTo(5 / 3);
    expect(q1!.label).toBe("new");
  });

  it("答えの 分布は 人数（1人が 何回 出しても 1人）。正解に 印", () => {
    expect(q1!.answers).toEqual(
      [
        { answer: "A", students: 2, ok: false, result: "ng" },
        { answer: "B", students: 2, ok: true, result: "ok" },
      ].sort((x, y) => y.students - x.students || Number(y.ok) - Number(x.ok)),
    );
  });

  it("学生ごとの 答えは 古い 順", () => {
    const c = q1!.byStudent.find((s) => s.id === "c")!;
    expect(c.rows.map((r) => r.try)).toEqual([1, 2]);
  });

  it("場面の 順に 並べる（知らない 場面は 後ろ）", () => {
    const items = summarizeItems([
      ans({ profile_id: "a", item_id: "x", section_id: "s09", created_at: at(1) }),
      ans({ profile_id: "a", item_id: "y", section_id: "s02", created_at: at(5) }),
      ans({ profile_id: "a", item_id: "z", section_id: "s02", created_at: at(3) }),
      ans({ profile_id: "a", item_id: "w", section_id: "zz", created_at: at(0) }),
    ]);
    expect(sortItemsBySection(items, ["s02", "s09"]).map((i) => i.itemId)).toEqual([
      "z",
      "y",
      "x",
      "w",
    ]);
  });
});

describe("つまずいた 問題の 順", () => {
  const many = (item: string, results: ("ok" | "ng" | "part")[]) =>
    results.map((result, i) => ans({ profile_id: `p${i}`, item_id: item, result }));

  it("3人以上が 答えた 問題だけ、1回目の 正解の 割合が 低い 順。全員 正解は 出さない", () => {
    const items = summarizeItems([
      ...many("easy", ["ok", "ok", "ok", "ok"]),
      ...many("mid", ["ok", "ng", "ok", "ng"]),
      ...many("hard", ["ng", "ng", "part", "ok"]),
      ...many("hard3", ["ng", "ng", "ng"]),
      ...many("two", ["ng", "ng"]),
    ]);
    expect(hardItems(items, 5).map((i) => i.itemId)).toEqual(["hard3", "hard", "mid"]);
  });

  it("同じ 割合なら 答えた 人が 多い ほうが 先", () => {
    const items = summarizeItems([
      ...many("a3", ["ng", "ng", "ng"]),
      ...many("a4", ["ng", "ng", "ng", "ng"]),
    ]);
    expect(hardItems(items, 5).map((i) => i.itemId)).toEqual(["a4", "a3"]);
  });

  it("小さい クラス（遊んだ 学生が 4人より 少ない）は 2人以上で 出す", () => {
    expect(hardMinStudents(3)).toBe(2);
    expect(hardMinStudents(4)).toBe(3);
    const items = summarizeItems(many("two", ["ng", "ok"]));
    expect(hardItems(items, 3)).toHaveLength(1);
    expect(hardItems(items, 4)).toHaveLength(0);
  });

  it("多くて 8つ", () => {
    const rows = Array.from({ length: 12 }, (_, k) => many(`i${k}`, ["ng", "ng", "ng"])).flat();
    expect(hardItems(summarizeItems(rows), 10)).toHaveLength(8);
  });
});

describe("学生ごとの まとめ", () => {
  const stages = [
    { id: "stage1", sections: [{ id: "s01-wake" }, { id: "s02-nmchat" }] },
    { id: "stage2", sections: [{ id: "s01-a" }] },
  ];
  const progress = [
    prog({ profile_id: "a", section_id: "s01-wake", finished_at: at(3), updated_at: at(3) }),
    prog({ profile_id: "a", section_id: "s02-nmchat", finished_at: at(8), updated_at: at(8) }),
    prog({
      profile_id: "a",
      stage_id: "stage2",
      section_id: "s01-a",
      started_at: at(9),
      updated_at: at(20),
    }),
    prog({ profile_id: "z", stage_id: null, section_id: null, started_at: null, updated_at: null }),
  ];
  const answers = [
    ans({ profile_id: "a", item_id: "q1", result: "ng", created_at: at(2) }),
    ans({ profile_id: "a", item_id: "q1", result: "ok", try: 2, created_at: at(4) }),
    ans({ profile_id: "a", item_id: "w1", kind: "write", result: "part", created_at: at(5) }),
    ans({ profile_id: "a", item_id: "s1", kind: "speak", result: "ok", created_at: at(6) }),
    ans({ profile_id: "b", item_id: "q1", result: "ok", created_at: at(30) }),
  ];

  it("終えた ステージ・いま 居る 所・答えの 数・割合・さいごに 遊んだ 時", () => {
    const list = summarizeStudents(answers, progress, stages);
    expect(list.map((s) => s.id)).toEqual(["a", "z", "b"]);
    const a = list[0]!;
    expect(a.cleared).toBe(1);
    expect(a.current).toEqual({ stageId: "stage2", sectionId: "s01-a" });
    expect(a.answers).toBe(4);
    expect(a.firstOkRate).toBeCloseTo(1 / 3);
    expect(a.outputOkRate).toBe(0.5);
    expect(a.outputAnswers).toBe(2);
    expect(a.lastAt).toBe(Date.parse(at(20)));
    const z = list[1]!;
    expect(z.answers).toBe(0);
    expect(z.firstOkRate).toBeNull();
    expect(z.lastAt).toBe(0);
    expect(list[2]!.name).toBe("B");
  });

  it("並べかえ（null は いつも 後ろ）", () => {
    const list = summarizeStudents(answers, progress, stages);
    expect(sortStudents(list, "firstOkRate", true).map((s) => s.id)).toEqual(["a", "b", "z"]);
    expect(sortStudents(list, "firstOkRate", false).map((s) => s.id)).toEqual(["b", "a", "z"]);
    expect(sortStudents(list, "answers", false).map((s) => s.id)).toEqual(["a", "b", "z"]);
  });

  it("ステージの 進み・終えた ステージ・遊んだ 学生の 数", () => {
    expect(clearedStageIds(progress, stages)).toEqual(["stage1"]);
    expect(stageProgress(progress, stages)).toEqual([
      { stageId: "stage1", done: 1, doing: 0 },
      { stageId: "stage2", done: 0, doing: 1 },
    ]);
    expect(playerCount(answers, progress)).toBe(2);
  });
});

describe("期間", () => {
  it("今日は この 端末の 0時、7日は 7日前、全部は null", () => {
    const now = new Date(2026, 11, 11, 15, 30);
    expect(new Date(periodSince("today", now)!).getHours()).toBe(0);
    expect(new Date(periodSince("today", now)!).getDate()).toBe(11);
    expect(Date.parse(periodSince("week", now)!)).toBe(now.getTime() - 7 * 86_400_000);
    expect(periodSince("all", now)).toBeNull();
  });
});

describe("CSV", () => {
  it("式の 頭の 字には ' を 付ける", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+81")).toBe("'+81");
    expect(csvCell("-x")).toBe("'-x");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("ふつう")).toBe("ふつう");
    expect(csvCell(3)).toBe("3");
  });

  it('" ・ , ・改行を 包む', () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });

  it("先頭に BOM・行は CRLF", () => {
    const s = toCsv([
      ["名前", "答え"],
      ["ソク", "おはよう"],
    ]);
    expect(s.startsWith("﻿")).toBe(true);
    expect(s).toBe("﻿名前,答え\r\nソク,おはよう\r\n");
  });
});
