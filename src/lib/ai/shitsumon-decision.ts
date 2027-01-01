/**
 * チャットの 質問と お礼を Gemini Decision で 見る（使う 人が 自分の キーを 入れた ときだけ。docs/design/09_チケットと朝礼.md §12）。
 * キーが 無い・失敗した ときは 決まりの 判定（src/lib/shitsumon.ts）の まま。
 * 決まりで ✕の 欄（決まりの ことばが 無い・エラーの 文が 貼って ない・です・ます で ない）は、AI が どう 答えても ✕の まま。
 * エラーを 貼る 欄は、文が そのまま あるかだけなので、AI に 聞かない。
 */
import { canAskAi } from "@/lib/test-mode";
import type { ShitsumonField } from "@/content/schema";
import { createDecision, type DecisionQuestion } from "@/lib/ai/decisions";
import {
  judgeFollowRule,
  judgeShitsumonRule,
  shitsumonPassed,
  type ShitsumonFollow,
  type ShitsumonItem,
  type ShitsumonJudgeResult,
} from "@/lib/shitsumon";

/** エラーの 文を 貼る 欄（AI に 聞かない）。 */
const PASTE_FIELD = "error";

export async function judgeShitsumon(
  apiKey: string,
  context: string,
  fields: readonly ShitsumonField[],
  texts: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<ShitsumonJudgeResult> {
  const rule = judgeShitsumonRule(texts, fields);
  if (!canAskAi(apiKey)) return rule;
  const asked = fields.filter(
    (f) => f.id !== PASTE_FIELD && rule.items[f.id]?.status !== "missing",
  );
  if (asked.length === 0) return rule;
  // 上級は1つの文章で全欄を見る。エラー行を切り分けられないときは端末内の判定にする。
  const error = fields.find((f) => f.id === PASTE_FIELD);
  const shared = error && asked.every((f) => texts[f.id] === texts[PASTE_FIELD]);
  let message: string | undefined;
  if (shared) {
    const lines = texts[PASTE_FIELD]!.split(/\r?\n/);
    const markers = error.need.flatMap((n) => n.anyOf);
    const keep = lines.filter((line) => !markers.some((k) => line.includes(k)));
    if (keep.length === lines.length || !keep.join("").trim()) return rule;
    message = keep.join("\n");
  }
  const input = [
    `Situation: ${context}`,
    ...(message
      ? ["Check the requested parts of this one Japanese message (error omitted):", message]
      : [
          "The learner wrote each part in Japanese:",
          ...asked.map((f) => `[${f.id}] ${(texts[f.id] ?? "").trim() || "(empty)"}`),
        ]),
  ].join("\n");
  const criteria = {
    missing: "Not written, wrong, or rude.",
    partial: "Written, but a part is missing.",
    clear: "Clear, polite and correct.",
  };
  const questions: Record<string, DecisionQuestion> = {};
  for (const f of asked) questions[f.id] = { type: "choice", instructions: f.check, criteria };
  try {
    const res = await createDecision(apiKey, input, questions, fetchImpl);
    const items: Record<string, ShitsumonItem> = { ...rule.items };
    for (const f of asked) {
      const ans = res.answers[f.id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      if (c === "clear") continue;
      items[f.id] = {
        status: c === "partial" ? "partial" : "missing",
        fix: f.need[0]!.fix,
      };
    }
    return { items, passed: shitsumonPassed(items), source: "ai" };
  } catch {
    return rule;
  }
}

/**
 * 上級: 先輩の 聞き返しへの 答えを 見る（docs/design/09_チケットと朝礼.md §12-8）。
 * 決まりで ✕なら ✕の まま。決まりで ○の ときだけ、キーが あれば AI にも「質問に 答えて いるか」を 聞く。
 */
export async function judgeShitsumonFollow(
  apiKey: string,
  context: string,
  follow: ShitsumonFollow,
  _question: string,
  answer: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ShitsumonItem & { source: "ai" | "rule" }> {
  const rule = judgeFollowRule(answer, follow);
  if (rule.status === "missing" || !canAskAi(apiKey)) return { ...rule, source: "rule" };
  const input = [
    `Situation: ${context}`,
    `The senior asked back: ${follow.ask}`,
    `The learner answered: ${answer.trim()}`,
  ].join("\n");
  try {
    const res = await createDecision(
      apiKey,
      input,
      {
        follow: {
          type: "choice",
          instructions: follow.check,
          criteria: {
            missing: "It does not answer the question, or it is rude.",
            clear: "It answers the question politely.",
          },
        },
      },
      fetchImpl,
    );
    const ans = res.answers.follow;
    const c = ans?.type === "choice" ? ans.choice : "missing";
    return c === "clear"
      ? { status: "ok", fix: null, source: "ai" }
      : { status: "missing", fix: follow.need[0]!.fix, source: "ai" };
  } catch {
    return { ...rule, source: "rule" };
  }
}
