/**
 * チャットの 質問と お礼を Gemini Decision で 見る（使う 人が 自分の キーを 入れた ときだけ。docs/design/09_チケットと朝礼.md §12）。
 * キーが 無い・失敗した ときは 決まりの 判定（src/lib/shitsumon.ts）の まま。
 * 決まりで ✕の 欄（決まりの ことばが 無い・エラーの 文が 貼って ない・です・ます で ない）は、AI が どう 答えても ✕の まま。
 * エラーを 貼る 欄は、文が そのまま あるかだけなので、AI に 聞かない。
 */
import type { ShitsumonField } from "@/content/schema";
import { createDecision, type DecisionQuestion } from "@/lib/ai/decisions";
import {
  judgeShitsumonRule,
  shitsumonPassed,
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
  if (!apiKey.trim()) return rule;
  const asked = fields.filter(
    (f) => f.id !== PASTE_FIELD && rule.items[f.id]?.status !== "missing",
  );
  if (asked.length === 0) return rule;
  const input = [
    `Situation: ${context}`,
    "The learner wrote each part in Japanese:",
    ...fields.map((f) => `[${f.id}] ${(texts[f.id] ?? "").trim() || "(empty)"}`),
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
