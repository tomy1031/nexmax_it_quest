/**
 * 電話の 伝言メモを Gemini Decision で 見る（使う 人が 自分の キーを 入れた ときだけ。docs/design/09_チケットと朝礼.md §11）。
 * キーが 無い・失敗した ときは 決まりの 判定（src/lib/dengon.ts）の まま。
 * 決まりで ✕の 欄（名前・件の ことばが 無い・番号の 数字が ちがう）は、AI が どう 答えても ✕の まま（合格の 線を ずらさない）。
 * 番号の 欄は 数字が 合って いるかだけなので、AI に 聞かない。
 */
import { canAskAi } from "@/lib/test-mode";
import type { DengonFieldId, DengonTask } from "@/content/schema";
import { createDecision, type DecisionQuestion } from "@/lib/ai/decisions";
import {
  dengonPassed,
  judgeDengonRule,
  type DengonJudgeResult,
  type DengonStatus,
  type DengonTexts,
} from "@/lib/dengon";

export async function judgeDengon(
  apiKey: string,
  memo: DengonTask,
  texts: DengonTexts,
  fetchImpl: typeof fetch = fetch,
): Promise<DengonJudgeResult> {
  const rule = judgeDengonRule(texts, memo);
  if (!canAskAi(apiKey)) return rule;
  const asked = memo.fields.filter((f) => f.digits === undefined);
  const input = [
    `Situation: ${memo.context}`,
    "The learner wrote each part of the memo in Japanese:",
    ...asked.map((f) => `[${f.id}] ${texts[f.id].trim() || "(empty)"}`),
  ].join("\n");
  const criteria = {
    missing: "Not written, or wrong.",
    partial: "Written, but a part is missing.",
    clear: "Clear and correct.",
  };
  const questions: Record<string, DecisionQuestion> = {};
  for (const f of asked) questions[f.id] = { type: "choice", instructions: f.check, criteria };
  try {
    const res = await createDecision(apiKey, input, questions, fetchImpl);
    const items = { ...rule.items } as Record<DengonFieldId, DengonStatus>;
    for (const f of asked) {
      if (rule.items[f.id] === "missing") continue;
      const ans = res.answers[f.id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      items[f.id] = c === "clear" ? "ok" : c === "partial" ? "partial" : "missing";
    }
    return { items, passed: dengonPassed(items), source: "ai" };
  } catch {
    return rule;
  }
}
