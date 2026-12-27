import { describe, expect, it } from "vitest";
import { initialIssue, judgeIssue } from "@/lib/incident";
import {
  actualErrors,
  DEFAULT_VALUES,
  judgeKekka,
  judgeOwnRow,
  matchesRow,
  outcomeOf,
  passOf,
  rowInput,
  specErrors,
  tally,
  TEST,
  testModeOf,
  saitestRows,
} from "@/lib/test-koumoku";
import { GENIN } from "@/lib/yoyaku";

const row = (no: number) => TEST.rows.find((r) => r.no === no)!;

describe("テスト：自分で 確かめる（docs/design/19_案件の構成.md §17）", () => {
  it("台本の mode から テストの 画面を 出す（ほかは IncidentPanel の まま）", () => {
    expect(testModeOf("aoba-reserve:koumoku")).toBe("koumoku");
    expect(testModeOf("aoba-reserve:test-issue")).toBe("test-issue");
    expect(testModeOf("aoba-reserve:tometa")).toBe("tometa");
    expect(testModeOf("aoba-reserve:repro")).toBeNull();
    expect(testModeOf("aoba-reserve:issue")).toBeNull();
    expect(testModeOf("aoba-reserve")).toBeNull();
  });

  it("はじめの 値は 設計書どおり 正しく、予約 できる", () => {
    expect(specErrors(DEFAULT_VALUES)).toEqual([]);
    expect(outcomeOf(DEFAULT_VALUES)).toBe("ok");
  });

  it("フォームの 動き: 人数は 1〜8、名前は 必須で 20文字まで。電話は 空しか 見て いない（バグ）", () => {
    for (const p of ["0", "9", "10", "-1", "2.5", "あ", ""])
      expect(actualErrors({ ...DEFAULT_VALUES, people: p })).toEqual(["people"]);
    for (const p of ["1", "8", "８"])
      expect(outcomeOf({ ...DEFAULT_VALUES, people: p })).toBe("ok");
    expect(actualErrors({ ...DEFAULT_VALUES, name: "  " })).toEqual(["name"]);
    expect(actualErrors({ ...DEFAULT_VALUES, name: "あ".repeat(21) })).toEqual(["name"]);
    // 電話: 設計書では エラー、本当の 動きでは 通る
    for (const p of ["あいう", "abc", "00012345678901"]) {
      const v = { ...DEFAULT_VALUES, phone: p };
      expect(specErrors(v)).toEqual(["phone"]);
      expect(outcomeOf(v)).toBe("ok");
    }
    expect(actualErrors({ ...DEFAULT_VALUES, phone: "" })).toEqual(["phone"]);
    expect(specErrors({ ...DEFAULT_VALUES, phone: "０００-１２３４-５６７８" })).toEqual([]);
  });

  it("テスト項目: 入れる 物は 設計書で エラーに なる 物、期待は エラーに なる こと", () => {
    // 境目の 数
    expect(judgeOwnRow(row(4), "9", "エラーが 出る").ok).toBe(true);
    expect(judgeOwnRow(row(4), "０", "予約 できない").ok).toBe(true);
    expect(judgeOwnRow(row(4), "5", "エラーが 出る").input).toBe("valid");
    expect(judgeOwnRow(row(4), "8", "エラーが 出る").input).toBe("valid");
    expect(judgeOwnRow(row(4), " ", "エラーが 出る").input).toBe("empty");
    expect(judgeOwnRow(row(4), "9", "予約 できる").expect).toBe(false);
    expect(judgeOwnRow(row(4), "9", "予約 できる").ok).toBe(false);
    // 電話: 字・長い 番号
    expect(judgeOwnRow(row(5), "あいう", "エラーが 出ます").ok).toBe(true);
    expect(judgeOwnRow(row(5), "00012345678901", "エラー").ok).toBe(true);
    expect(judgeOwnRow(row(5), "000-1111-2222", "エラー").input).toBe("valid");
    expect(judgeOwnRow(row(5), "", "エラー").input).toBe("empty");
  });

  it("テストする: 今の 行の とおりで、ほかの 項目が 正しい ときだけ 数える", () => {
    expect(matchesRow(row(1), "テスト 太郎", DEFAULT_VALUES)).toBe(true);
    expect(matchesRow(row(1), "テスト 太郎", { ...DEFAULT_VALUES, name: "テスト太郎" })).toBe(true);
    expect(matchesRow(row(2), "8", DEFAULT_VALUES)).toBe(false);
    expect(matchesRow(row(2), "8", { ...DEFAULT_VALUES, people: "8" })).toBe(true);
    expect(matchesRow(row(3), "", { ...DEFAULT_VALUES, name: "" })).toBe(true);
    // 3番の あと 名前を もどさずに 4番 → ほかの 項目が 正しく ないので 数えない
    expect(matchesRow(row(4), "9", { ...DEFAULT_VALUES, name: "", people: "9" })).toBe(false);
    expect(matchesRow(row(4), "9", { ...DEFAULT_VALUES, people: "9" })).toBe(true);
  });

  it("合格／不合格: 1〜4番と 6番は 合格、5番（電話）は 不合格。確認ページ（7番）を 入れて 7こ・5こ・2こ", () => {
    const own = { 4: { input: "9", expect: "エラー" }, 5: { input: "あいう", expect: "エラー" } };
    const results = TEST.rows.map((r) =>
      passOf(r, outcomeOf({ ...DEFAULT_VALUES, [r.field]: rowInput(r, own) })),
    );
    expect(results).toEqual([true, true, true, true, false, true]);
    expect(tally(own)).toEqual({ total: 7, ok: 5, ng: 2 });
    // 書かずに 途中から 始めても 同じ（fallback）
    expect(tally({})).toEqual({ total: 7, ok: 5, ng: 2 });
    // 5番に 長い 番号を 書いても 不合格（電話の バグ）
    expect(tally({ 5: { input: "00012345678901", expect: "エラー" } })).toEqual({
      total: 7,
      ok: 5,
      ng: 2,
    });
  });

  it("6番は スマホの 幅で ためす 行。確認ページは 7番", () => {
    expect(TEST.rows.find((r) => r.no === 6)).toMatchObject({ device: "sp", expect: "ok" });
    expect(TEST.rows.filter((r) => r.device).map((r) => r.no)).toEqual([6]);
    expect(TEST.kakunin.row.no).toBe(7);
  });

  it("もう 一度 テストする 表: 7行。前は 5番と 7番が 不合格。直した あとは 期待の とおり", () => {
    const rows = saitestRows({});
    expect(rows.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rows.filter((r) => !r.beforePass).map((r) => r.no)).toEqual(GENIN.saitest.naoshita);
    expect(rows).toHaveLength(GENIN.saitest.all);
    expect(rows[4]!.after).toBe("エラーが 出た");
    expect(rows[6]!.after).toContain("見られません");
  });

  it("結果の 1文: 全部・合格・不合格の 数が 表と 同じ", () => {
    const want = { total: 7, ok: 5, ng: 2 };
    expect(judgeKekka("7こ テストしました。5こ 合格、2こ 不合格です。", want)).toEqual({
      ok: true,
      fix: null,
    });
    expect(judgeKekka("テストは ７こです。合格は ５こ、不合格は ２こでした。", want).ok).toBe(true);
    expect(judgeKekka("7個のテストをしました。5個が合格、2個が不合格です。", want).ok).toBe(true);
    expect(judgeKekka("6こ テストしました。5こ 合格、2こ 不合格です。", want).fix).toBe("total");
    expect(judgeKekka("7こ テストしました。4こ 合格、2こ 不合格です。", want).fix).toBe("ok");
    expect(judgeKekka("7こ テストしました。5こ 合格、1こ 不合格です。", want).fix).toBe("ng");
    expect(judgeKekka("7こ テスト 5こ 合格 2こ 不合格", want).fix).toBe("polite");
    expect(judgeKekka("テストしました。", want).ok).toBe(false);
  });
  it("イシュー: 重要度は 高か 中で ○（低は 不正解）。欄は shogai と 同じ 判定", () => {
    const texts = {
      title: "電話に 字を 入れても、予約 できる",
      where: "Aobaの 予約の フォーム",
      action: "電話に「あいう」を 入れて、「予約する」を 押しました",
      actual: "予約が できました",
      expected: "エラーが 出る はずです",
      why: "店が お客さまに 電話 できないので、重要度は 中です。",
    };
    expect(judgeIssue(TEST.issue, texts, "middle").passed).toBe(true);
    expect(judgeIssue(TEST.issue, texts, "high").passed).toBe(true);
    expect(judgeIssue(TEST.issue, texts, "low").fix).toBe("priority");
    expect(judgeIssue(TEST.issue, { ...texts, title: "バグです" }, "middle").fix).toBe("title");
  });
  it("イシュー: テストから 入って いる 文は、その 欄の 決まりを 通る（学生は 題と 重要度だけ）", () => {
    const texts = initialIssue(TEST.issue);
    expect(texts.title).toBe("");
    expect(texts.action).toContain("%input%");
    expect(judgeIssue(TEST.issue, texts, "middle").items).toEqual({
      title: false,
      where: true,
      action: true,
      actual: true,
      expected: true,
    });
  });
});
