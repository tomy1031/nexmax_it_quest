import pullreqsJson from "@content/pullreqs.json";
import type { PullRequest } from "@/content/schema";

export const PULL_REQUESTS = pullreqsJson.pulls as PullRequest[];

/** 読む 確認の 判定。押した 行（no）が、質問の 答えの 行の どれかなら 正解。 */
export function judgePullLine(answer: number[], no: number): boolean {
  return answer.includes(no);
}
