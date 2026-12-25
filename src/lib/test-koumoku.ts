/**
 * テスト：自分で 確かめる（ステージ test。docs/design/19_案件の構成.md §17）の 判定。計算だけ（画面に よらない）。
 * - テスト項目の 表: 学生が 書く 行（入れる 物・期待）を 設計書で 見る。
 * - 予約の フォーム（作り物）: 設計書どおりの 動きと、本当の 動き（電話だけ 空しか 見て いない ＝ 見つける バグ）。
 * - テストする: 今の 行の とおりに 入れたか・合格／不合格が 正しいか。
 * - 結果の 1文: 全部の 数・合格の 数・不合格の 数が 表と 同じか。
 */
import { create } from "zustand";
import testJson from "@content/test.json";
import type { TestData, TestFieldId } from "@/content/schema";
import { t } from "@/lib/t";

export const TEST = testJson as unknown as TestData;
export type TestRow = TestData["rows"][number];
export type TestOutcome = "ok" | "error";
export type FormValues = Record<TestFieldId, string>;

export const TEST_MODES = ["koumoku", "yaru", "test-issue", "kakunin", "tometa", "kekka"] as const;
export type TestMode = (typeof TEST_MODES)[number];

/** 台本の mode（「aoba-reserve:koumoku」の 形）から テストの 画面を 出す。テストで なければ null。 */
export function testModeOf(mode: string): TestMode | null {
  const m = mode.split(":")[1] ?? "";
  return (TEST_MODES as readonly string[]).includes(m) ? (m as TestMode) : null;
}

/** 全角の 英数字・記号を 半角に、空白を つめる。 */
export function norm(s: string): string {
  return s
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[‐―−]/g, "-")
    .replace(/[\s\u3000]+/g, "")
    .trim();
}

const len = (s: string) => [...s].length;

/** 設計書どおりなら エラーに なる 項目（正しい 動き）。 */
export function specErrors(v: FormValues): TestFieldId[] {
  const out: TestFieldId[] = [];
  const name = v.name.trim();
  if (!name || len(name) > 20) out.push("name");
  if (!isPeople(v.people)) out.push("people");
  const phone = norm(v.phone);
  if (!phone || !/^[0-9-]+$/.test(phone) || len(phone) > 13) out.push("phone");
  if (len(v.memo) > 100) out.push("memo");
  return out;
}

/** 本当の 動き（作り物の フォーム）。電話は 空の ときしか エラーに しない（字や 長さを 見て いない）。 */
export function actualErrors(v: FormValues): TestFieldId[] {
  const out: TestFieldId[] = specErrors(v).filter((f) => f !== "phone");
  if (!norm(v.phone)) out.push("phone");
  return out;
}

export function isPeople(s: string): boolean {
  const n = norm(s);
  if (!/^[0-9]+$/.test(n)) return false;
  const x = Number(n);
  return x >= 1 && x <= 8;
}

export function outcomeOf(v: FormValues): TestOutcome {
  return actualErrors(v).length > 0 ? "error" : "ok";
}

export const DEFAULT_VALUES: FormValues = Object.fromEntries(
  TEST.form.fields.map((f) => [f.id, f.value]),
) as FormValues;

// ── テスト項目の 表（学生が 書く 行） ──

export interface OwnRowJudge {
  /** 入れる 物: ok・空・正しい 値（エラーに ならない）。 */
  input: "ok" | "empty" | "valid";
  expect: boolean;
  ok: boolean;
}

/** 学生が 書いた 1行を 見る。入れる 物は、設計書で エラーに なる 物。期待は エラーに なる こと。 */
export function judgeOwnRow(row: TestRow, input: string, expect: string): OwnRowJudge {
  const v = { ...DEFAULT_VALUES, [row.field]: input };
  const inputJ: OwnRowJudge["input"] = !norm(input)
    ? "empty"
    : specErrors(v).includes(row.field)
      ? "ok"
      : "valid";
  const e = norm(expect).toLowerCase();
  const expectOk =
    e.length >= 2 && TEST.koumoku.expectKeywords.some((k) => e.includes(norm(k).toLowerCase()));
  return { input: inputJ, expect: expectOk, ok: inputJ === "ok" && expectOk };
}

/** その 行の 入れる 物（学生の 行は 書いた 物。書いて いなければ fallback）。 */
export function rowInput(row: TestRow, own: OwnInputs): string {
  if (!row.own) return row.input ?? "";
  return own[row.no]?.input ?? row.own.fallback;
}

// ── テストする ──

/** 今の 行の とおりに 入れたか。ほかの 項目は 設計書どおり 正しい こと。 */
export function matchesRow(row: TestRow, input: string, v: FormValues): boolean {
  if (norm(v[row.field]) !== norm(input)) return false;
  return specErrors(v).every((f) => f === row.field);
}

/** 合格か（期待と 結果が 同じ）。 */
export const passOf = (row: TestRow, outcome: TestOutcome) => row.expect === outcome;

/** 表の 全部の 行（確認ページの 行も 入れる）の 合格・不合格の 数。 */
export function tally(own: OwnInputs): { total: number; ok: number; ng: number } {
  let ok = 0;
  let ng = 0;
  for (const row of TEST.rows) {
    const v = { ...DEFAULT_VALUES, [row.field]: rowInput(row, own) };
    if (passOf(row, outcomeOf(v))) ok++;
    else ng++;
  }
  // 確認ページ（ほかの 人の 予約が 見えた）は 不合格
  ng++;
  return { total: ok + ng, ok, ng };
}

// ── 結果の 1文 ──

export type KekkaFix = "total" | "ok" | "ng" | "polite" | null;

/** 数を 取り出す（「6こ テスト」「テストは 6こ」「4こ 合格」「2こ 不合格」）。 */
export function judgeKekka(
  text: string,
  want: { total: number; ok: number; ng: number },
): { ok: boolean; fix: KekkaFix } {
  const s = norm(text);
  const num = /([0-9]+)(?:こ|個|つ|件|本)?(?:の)?/.source;
  const re = (tail: RegExp) => new RegExp(num + tail.source);
  const total = s.match(re(/(?:を|は)?テスト/)) ?? s.match(/テスト(?:を|は)?([0-9]+)/);
  const ng = s.match(re(/(?:が|は)?不合格/)) ?? s.match(/不合格(?:は|が)?([0-9]+)/);
  const ok = s.match(re(/(?:が|は)?(?<!不)合格/)) ?? s.match(/(?<!不)合格(?:は|が)?([0-9]+)/);
  const fix: KekkaFix =
    Number(total?.[1]) !== want.total
      ? "total"
      : Number(ok?.[1]) !== want.ok
        ? "ok"
        : Number(ng?.[1]) !== want.ng
          ? "ng"
          : !/(です|ました|ます)/.test(s)
            ? "polite"
            : null;
  return { ok: fix === null, fix };
}

// ── 場面を またぐ 状態（保存は しない。途中の 場面から 始めた ときは fallback） ──

export type OwnInputs = Record<number, { input: string; expect: string }>;

export const useTestRun = create<{ own: OwnInputs }>(() => ({ own: {} }));

export function saveOwnRow(no: number, input: string, expect: string): void {
  useTestRun.setState((s) => ({ own: { ...s.own, [no]: { input, expect } } }));
}

// ── もう 一度 テストする（content/genin.json の saitest） ──

/** 表の 行（6番までの テストと、確認ページの 行）。前の 結果と、直した あとの 結果。 */
export function saitestRows(own: OwnInputs) {
  const label = (id: TestFieldId) => TEST.form.fields.find((f) => f.id === id)!.label;
  const input = (row: TestRow) => {
    const value = rowInput(row, own);
    return value
      ? t("test.inputOf", { field: label(row.field), value })
      : t("test.inputEmpty", { field: label(row.field) });
  };
  return [
    ...TEST.rows.map((row) => ({
      no: row.no,
      input: input(row),
      device: row.device,
      beforePass: passOf(row, outcomeOf({ ...DEFAULT_VALUES, [row.field]: rowInput(row, own) })),
      // 直した あとは、どの 行も 期待の とおり
      after: t(row.expect === "ok" ? "test.outcomeOk" : "test.outcomeError"),
    })),
    {
      no: TEST.kakunin.row.no,
      input: TEST.kakunin.row.input,
      device: undefined,
      beforePass: false,
      after: t("saitest.blocked"),
    },
  ];
}
