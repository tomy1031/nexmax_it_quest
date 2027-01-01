import { describe, expect, it } from "vitest";
import {
  buildClassTable,
  changedWords,
  cleanOpenUntil,
  currentOf,
  hardWords,
  isLocked,
  limitWords,
  MAX_WORDS,
  newPending,
  raiseHint,
  sendDelay,
  latestStage,
  stuckStudents,
  toPayload,
  type ClassRow,
} from "@/lib/progress-rules";

/** docs/design/05_先生の画面.md §6 の 単体テスト。 */

describe("送る 中身の まとめ方", () => {
  it("ヒントの 段は 上がるだけ（0〜3）", () => {
    expect(raiseHint(0, 1)).toBe(1);
    expect(raiseHint(2, 0)).toBe(2);
    expect(raiseHint(2, 3)).toBe(3);
    expect(raiseHint(3, 9)).toBe(3);
    expect(raiseHint(-1, -5)).toBe(0);
  });

  it("その 場面の 間に 段が 上がった 言葉だけ 入れる", () => {
    const before = { a: { level: 2 }, b: { level: 4 }, c: { level: 0 } };
    const after = {
      a: { level: 3 },
      b: { level: 4 },
      c: { level: 0 },
      d: { level: 1 },
      e: { level: 0 },
    };
    expect(changedWords(before, after)).toEqual({ a: 3, d: 1 });
  });

  it("言葉は 上限まで（深い 段を 残す）", () => {
    const many: Record<string, number> = {};
    for (let i = 0; i < MAX_WORDS + 5; i++) many[`w${i}`] = i < 5 ? 4 : 1;
    const out = limitWords(many);
    expect(Object.keys(out)).toHaveLength(MAX_WORDS);
    for (let i = 0; i < 5; i++) expect(out[`w${i}`]).toBe(4);
  });

  it("30秒に 1回まで", () => {
    expect(sendDelay(null, 1000)).toBe(0);
    expect(sendDelay(1000, 11_000)).toBe(20_000);
    expect(sendDelay(1000, 31_000)).toBe(0);
    expect(sendDelay(1000, 99_000)).toBe(0);
  });

  it("送る 行の 形（はじめて 入った ときだけ 始めた 時を 押しなおす）", () => {
    const p = newPending("stage1", "s08-platform");
    p.hintLevel = 2;
    p.wrong = 1;
    p.words = { teikiken: 3 };
    expect(toPayload(p)).toEqual({
      stage_id: "stage1",
      section_id: "s08-platform",
      hint_level: 2,
      wrong: 1,
      words: { teikiken: 3 },
      check_ok: null,
      check_total: null,
      finished_at: null,
      started_at: null,
    });
    p.fresh = false;
    p.checkOk = 2;
    p.checkTotal = 3;
    p.finishedAt = "2026-12-07T01:00:00.000Z";
    const row = toPayload(p);
    expect(row).not.toHaveProperty("started_at");
    expect(row).toMatchObject({ check_ok: 2, check_total: 3, finished_at: p.finishedAt });
  });
});

describe("今日は ここまで", () => {
  const ids = ["s01", "s02", "s03", "s04"];

  it("ここまでの 場面より 後ろだけ 止める", () => {
    const open = { stage1: "s02" };
    expect(isLocked(ids, "stage1", "s01", open)).toBe(false);
    expect(isLocked(ids, "stage1", "s02", open)).toBe(false);
    expect(isLocked(ids, "stage1", "s03", open)).toBe(true);
    expect(isLocked(ids, "stage1", "s04", open)).toBe(true);
  });

  it("設定が 無い・場面が 台本に 無い ときは 止めない", () => {
    expect(isLocked(ids, "stage1", "s04", null)).toBe(false);
    expect(isLocked(ids, "stage1", "s04", {})).toBe(false);
    expect(isLocked(ids, "stage1", "s04", { stage2: "s01" })).toBe(false);
    expect(isLocked(ids, "stage1", "s04", { stage1: "s99" })).toBe(false);
    expect(isLocked(ids, "stage1", "s99", { stage1: "s01" })).toBe(false);
  });

  it("DB の 値を 決まった 形に そろえる", () => {
    expect(cleanOpenUntil({ stage1: "s08-platform", stage2: 3, "BAD KEY": "x" })).toEqual({
      stage1: "s08-platform",
    });
    expect(cleanOpenUntil(null)).toEqual({});
    expect(cleanOpenUntil(["a"])).toEqual({});
  });
});

describe("先生の 画面の 表", () => {
  const base = {
    started_at: null,
    finished_at: null,
    hint_level: 0,
    wrong: 0,
    words: {},
    check_ok: null,
    check_total: null,
    updated_at: null,
  };
  const row = (r: Partial<ClassRow> & { profile_id: string }): ClassRow => ({
    display_name: r.profile_id.toUpperCase(),
    stage_id: "stage1",
    section_id: null,
    ...base,
    ...r,
  });
  const T = (min: number) => new Date(Date.UTC(2026, 11, 7, 1, min)).toISOString();
  const NOW = Date.parse(T(30));

  const rows: ClassRow[] = [
    // a: s01 を 終えて、s02 の とちゅう（20分 前から）
    row({
      profile_id: "a",
      section_id: "s01",
      started_at: T(0),
      finished_at: T(5),
      updated_at: T(5),
      hint_level: 2,
      wrong: 1,
      check_ok: 2,
      check_total: 3,
      words: { teikiken: 3, kaisatsu: 1 },
    }),
    row({
      profile_id: "a",
      section_id: "s02",
      started_at: T(10),
      updated_at: T(12),
      words: { teikiken: 4 },
    }),
    // b: s01 の とちゅう（2分 前から）
    row({
      profile_id: "b",
      section_id: "s01",
      started_at: T(28),
      updated_at: T(29),
      words: { teikiken: 3, houmen: 4 },
    }),
    // c: s01 を 終えた あと（次に まだ 入って いない）
    row({
      profile_id: "c",
      section_id: "s01",
      started_at: T(1),
      finished_at: T(3),
      updated_at: T(3),
    }),
    // d: 進み具合 なし
    row({ profile_id: "d", stage_id: null }),
    // e: 6分 前から s01（止まって いる。a より 短い）
    row({ profile_id: "e", section_id: "s01", started_at: T(24), updated_at: T(25) }),
  ];

  it("マスの 状態（まだ・とちゅう・おわった）と 数", () => {
    const table = buildClassTable(rows, "stage1", ["s01", "s02", "s03"]);
    expect(table.map((s) => s.id)).toEqual(["a", "b", "c", "d", "e"]);
    const a = table[0]!;
    expect(a.cells.s01).toMatchObject({
      state: "done",
      hint: 2,
      wrong: 1,
      checkOk: 2,
      checkTotal: 3,
      current: false,
    });
    expect(a.cells.s02).toMatchObject({ state: "doing", current: true, checkTotal: null });
    expect(a.cells.s03).toMatchObject({ state: "none", current: false });
    expect(table[2]!.cells.s01).toMatchObject({ state: "done", current: false });
    expect(table[3]!.cells.s01!.state).toBe("none");
  });

  it("ほかの ステージに 居る 人は、この ステージの マスを 光らせない", () => {
    const other = [
      ...rows,
      row({
        profile_id: "a",
        stage_id: "stage2",
        section_id: "s01",
        started_at: T(20),
        updated_at: T(21),
      }),
    ];
    const table = buildClassTable(other, "stage1", ["s01", "s02"]);
    expect(table[0]!.cells.s02!.current).toBe(false);
    expect(table[0]!.current).toMatchObject({ stageId: "stage2", sectionId: "s01" });
  });

  it("終えた 場面に 入りなおしたら、その 場面が いま 居る 場面", () => {
    const again = row({
      profile_id: "x",
      section_id: "s01",
      started_at: T(20),
      finished_at: T(5),
      updated_at: T(21),
    });
    expect(currentOf([again])).toMatchObject({ sectionId: "s01" });
  });

  it("止まって いる 人（5分を こえる。長い 順）", () => {
    const stuck = stuckStudents(rows, NOW);
    expect(stuck.map((s) => [s.id, s.minutes])).toEqual([
      ["a", 20],
      ["e", 6],
    ]);
  });

  it("つまずいた 言葉（段 3 以上を 見た 人数。1人は 1回）", () => {
    expect(hardWords(rows)).toEqual([
      { id: "teikiken", n: 2 },
      { id: "houmen", n: 1 },
    ]);
    expect(hardWords(rows, { limit: 1 })).toHaveLength(1);
    expect(hardWords(rows, { stageId: "stage2" })).toEqual([]);
  });

  it("いちばん 最近 進めた ステージ（先生の 画面が はじめに 開く 所）", () => {
    const at = (stage_id: string | null, updated_at: string | null) =>
      row({ profile_id: "p1", stage_id, updated_at });
    const known = new Set(["junbi", "stage1", "life"]);
    const list = [
      at("stage1", "2027-01-06T01:00:00Z"),
      at("life", "2027-01-06T03:00:00Z"),
      at("junbi", "2027-01-06T00:30:00Z"),
      at("kakushi", "2027-01-06T09:00:00Z"),
      at(null, null),
    ];
    expect(latestStage(list, known)).toBe("life");
    expect(latestStage([at(null, null)], known)).toBeNull();
  });
});
