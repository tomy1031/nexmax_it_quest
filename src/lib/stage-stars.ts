import type { AnswerResult } from "@/lib/answers-rules";
import { useGame } from "@/lib/store";

/** ステージの星評価（1〜5）。クリア済みステージで表示する。 */
export type StageStars = 1 | 2 | 3 | 4 | 5;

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

/**
 * ステージを 最初の 場面から 始める ときに、成績の 数え直しを 始める。
 * 数は 端末に 保存する（とちゅうで やめて「つづきから」に しても、前半の 答えを 忘れない）。
 */
export function resetStageScore(stageId: string): void {
  useGame.setState((s) => ({
    stageScores: { ...s.stageScores, [stageId]: { score: 0, total: 0 } },
  }));
}

/** 判定のある回答を 1件記録する。最初から 始めて いない 回（クリア後の 復習など）は 数えない。 */
export function recordStageResult(stageId: string, result: AnswerResult): void {
  const cur = useGame.getState().stageScores?.[stageId];
  if (!cur) return;
  const add = result === "ok" ? 1 : result === "part" ? 0.5 : 0;
  useGame.setState((s) => ({
    stageScores: {
      ...s.stageScores,
      [stageId]: { score: cur.score + add, total: cur.total + 1 },
    },
  }));
}

/**
 * ステージ終了時に星1〜5を確定して返す。
 * 最初から 数えて いない ときは undefined（前の 星を 変えない）。
 */
export function finishStageStars(stageId: string): StageStars | undefined {
  const { [stageId]: cur, ...rest } = useGame.getState().stageScores ?? {};
  if (!cur) return undefined;
  useGame.setState({ stageScores: rest });
  return computeStageStars(cur.score, cur.total);
}

/** テスト用: すべてのステージ成績をクリアする。 */
export function resetAllStageScores(): void {
  useGame.setState({ stageScores: {} });
}
