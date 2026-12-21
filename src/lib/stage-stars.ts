import type { AnswerResult } from "@/lib/answers-rules";

/** ステージの星評価（1〜5）。クリア済みステージで表示する。 */
export type StageStars = 1 | 2 | 3 | 4 | 5;

interface ScoreBucket {
  score: number;
  total: number;
}

const scores = new Map<string, ScoreBucket>();

/**
 * 正解率（ok = 1.0, part = 0.5, ng = 0）から星1〜5を計算する。
 * 問題が 0件（体験・読み物のみのステージ）はクリア時に星5とする。
 */
export function computeStageStars(score: number, total: number): StageStars {
  if (total <= 0) return 5;
  const rate = score / total;
  if (rate >= 0.9) return 5;
  if (rate >= 0.75) return 4;
  if (rate >= 0.55) return 3;
  if (rate >= 0.35) return 2;
  return 1;
}

/** ステージ開始時に今回の回答成績をリセットする。 */
export function resetStageScore(stageId: string): void {
  scores.delete(stageId);
}

/** 判定のある回答を 1件記録する。 */
export function recordStageResult(stageId: string, result: AnswerResult): void {
  if (!stageId) return;
  const cur = scores.get(stageId) ?? { score: 0, total: 0 };
  cur.total += 1;
  cur.score += result === "ok" ? 1 : result === "part" ? 0.5 : 0;
  scores.set(stageId, cur);
}

/** ステージ終了時に星1〜5を確定して返す。 */
export function finishStageStars(stageId: string): StageStars {
  const cur = scores.get(stageId);
  scores.delete(stageId);
  return computeStageStars(cur?.score ?? 0, cur?.total ?? 0);
}

/** テスト用: すべてのステージ成績をクリアする。 */
export function resetAllStageScores(): void {
  scores.clear();
}
