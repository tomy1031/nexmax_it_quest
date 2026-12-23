import pullreqsJson from "@content/pullreqs.json";
import type { PullRequest } from "@/content/schema";

export const PULL_REQUESTS = pullreqsJson.pulls as PullRequest[];

/** 読む 確認の 判定。押した 行（no）が、質問の 答えの 行の どれかなら 正解。 */
export function judgePullLine(answer: number[], no: number): boolean {
  return answer.includes(no);
}

// ── 行を 選んで 質問する（レビューの コメント。docs/design/09_チケットと朝礼.md §2-2） ──

export type ReviewReply = NonNullable<PullRequest["review"]>["replies"][number];

export interface ReviewJudgeResult {
  /** 文の 終わりが です・ます（ていねい）か。 */
  polite: boolean;
  /** 質問の 形（「〜か。」「？」で 終わる）か。 */
  question: boolean;
  passed: boolean;
  /** ヘンディさんの 返事の id（replies の どれか）。 */
  reply: string;
  source: "ai" | "rule";
}

/** 1つの 質問に 要る 字の 数（句読点は 数えない）。 */
export const REVIEW_MIN = 5;
export const REVIEW_MAX = 60;

const strip = (s: string) => s.replace(/\s+/g, "");
/** 最後の 文（「。」「？」で 切った 最後の かたまり）と、その 終わりの 記号。 */
function lastSentence(text: string): { body: string; mark: string } {
  const s = strip(text);
  const m = /([^。！？!?]+)([。！？!?]*)$/.exec(s);
  return { body: m?.[1] ?? "", mark: m?.[2] ?? "" };
}

/** 短すぎない か（句読点を のぞいて REVIEW_MIN 字 以上）。 */
export function reviewLongEnough(text: string): boolean {
  return [...strip(text).replace(/[。！？!?、,]/g, "")].length >= REVIEW_MIN;
}

const POLITE_Q = /(です|ます|ました|でした|ません|でしょう|ましょう|ください)か?$/;

/** その 行で 使う 返事（line が 無い 返事は どの 行でも 使う）。line を わたさなければ 全部。 */
export function repliesForLine(replies: readonly ReviewReply[], line?: number): ReviewReply[] {
  return replies.filter((r) => line === undefined || !r.line || r.line.includes(line));
}

/** 返事を 選ぶ: 上から 見て keywords が 入って いる もの。無ければ other の 返事（それも 無ければ 1つ目）。 */
export function pickReviewReply(text: string, replies: readonly ReviewReply[]): string {
  const s = strip(text).toLowerCase();
  const hit = replies.find((r) => r.keywords.some((k) => s.includes(k.toLowerCase())));
  return (hit ?? replies.find((r) => r.other) ?? replies[0])?.id ?? "";
}

/**
 * 決まりで 見る: ていねい（です・ます などで 終わる）で、質問の 形（「か」か「？」で 終わる）。
 * 短すぎる 文は どちらも 不合格。
 */
export function judgeReviewRule(text: string, replies: readonly ReviewReply[]): ReviewJudgeResult {
  const { body, mark } = lastSentence(text);
  const long = reviewLongEnough(text);
  const question = long && (/[?？]/.test(mark) || /か$/.test(body));
  const polite = long && POLITE_Q.test(body);
  return {
    polite,
    question,
    passed: polite && question,
    reply: pickReviewReply(text, replies),
    source: "rule",
  };
}
