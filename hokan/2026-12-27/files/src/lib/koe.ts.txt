import type { SkitStatus } from "@/lib/homework";
import type { JikoRecord } from "@/lib/jiko/rules";

/**
 * 「声で 言う（1分）」の 決まり（画面も DB も 使わない 計算だけ。docs/design/04_ことばと読む補助.md §14。tests/koe.test.ts）。
 * 自己紹介タイムの 仕組み（src/lib/jiko/rules.ts）を 使い回す: 名簿・状態（まだ・終わった・スキップ・後日・欠席）・次の 人。
 * 足す のは、先生が 付ける「言えた／もう1回／まだ」だけ。文字起こしだけで 点を 付けない（17 の 決まり）。声は 残さない。
 */

/** 先生が 付ける 評価（スキットの 発表と 同じ 3つ。"todo" は まだ 付けて いない）。 */
export type KoeGrade = SkitStatus;

/** 学生 1人の 記録（自己紹介の 記録に 評価を 足した 物）。 */
export interface KoeRecord extends JikoRecord {
  grade?: Exclude<KoeGrade, "todo">;
  /** 評価を 付けた 日時。 */
  gradedAt?: string;
}

/** 評価を 付ける（「まだ」に もどすと 消す）。 */
export function setGrade(rec: KoeRecord, grade: KoeGrade, now: Date): KoeRecord {
  const { grade: _g, gradedAt: _a, ...rest } = rec;
  if (grade === "todo") return rest;
  return { ...rest, grade, gradedAt: now.toISOString() };
}

/** 評価ごとの 人数（後日・欠席の 人も「まだ」に 数える）。 */
export function countGrades(records: readonly KoeRecord[]): Record<KoeGrade, number> {
  const out: Record<KoeGrade, number> = { ok: 0, again: 0, todo: 0 };
  for (const r of records) out[r.grade ?? "todo"]++;
  return out;
}

/** 質問ごとの 答えの 文字（聞きとった 文字。無ければ 記録の 関数の 文。どちらも 無ければ ""）。 */
export function heardOf(rec: KoeRecord | undefined, qid: string): string {
  const turn = rec?.turns.find((x) => x.q === qid);
  return (turn?.heard || turn?.saved || "").trim();
}
