/**
 * 議事録を Gemini Decision で 見る（使う 人が 自分の キーを 入れた ときだけ。03_ステージ2.md §9-4）。
 * キーが 無い・失敗した ときは 決まりの 判定（src/lib/meeting/minutes.ts）の まま。
 * 決まりで ✕の 欄（5字より 短い）は、AI が どう 答えても ✕の まま。です・ます は 決まりで 見る（合格の 線を そろえる）。
 * テスト（e2e）は window.__fakeDecision.minutes を 置くと、それを 順に 返す。
 */
import { canAskAi } from "@/lib/test-mode";
import type { MeetingFile } from "@/content/schema";
import { createDecision, type DecisionQuestion } from "@/lib/ai/decisions";
import { isDevTools } from "@/lib/env";
import {
  finishMinutes,
  judgeMinutesRule,
  MINUTES_FIELD_IDS,
  minutesOf,
  minutesTooShort,
  rejectsMinutesFact,
  type MinutesFieldId,
  type MinutesJudgeResult,
  type MinutesNotes,
  type MinutesStatus,
  type MinutesTexts,
} from "@/lib/meeting/minutes";

declare module "@/lib/ai/decisions" {
  interface FakeDecisionScript {
    /** 議事録の 判定結果（順番に 消費される）。 */
    minutes?: MinutesJudgeResult[];
  }
}

export async function judgeMinutes(
  apiKey: string,
  m: MeetingFile,
  texts: MinutesTexts,
  notes: MinutesNotes,
  fetchImpl: typeof fetch = fetch,
): Promise<MinutesJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.minutes) {
    const next = window.__fakeDecision.minutes.shift();
    if (next) return next;
  }
  const mn = minutesOf(m);
  const rule = judgeMinutesRule(m, texts, notes);
  if (!canAskAi(apiKey) || !mn) return rule;

  const input = [
    `Situation: ${mn.context}`,
    "The learner wrote each part of the minutes in Japanese:",
    ...mn.fields.map((f) => `[${f.id}] ${texts[f.id].trim() || "(empty)"}`),
  ].join("\n");
  const criteria = {
    missing: "Not written, or does not say this at all.",
    partial: "Written, but vague or too thin.",
    clear: "Clearly says it.",
  };
  const questions: Record<string, DecisionQuestion> = {};
  for (const f of mn.fields) questions[f.id] = { type: "choice", instructions: f.check, criteria };
  try {
    const res = await createDecision(apiKey, input, questions, fetchImpl);
    const items = {} as Record<MinutesFieldId, MinutesStatus>;
    for (const id of MINUTES_FIELD_IDS) {
      // 5字より 短い 欄は、AI の 答えに かかわらず ✕
      if (minutesTooShort(texts[id] ?? "") || rejectsMinutesFact(id, texts[id] ?? "")) {
        items[id] = "missing";
        continue;
      }
      const ans = res.answers[id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      items[id] = c === "clear" ? "ok" : c === "partial" ? "partial" : "missing";
    }
    return finishMinutes(items, texts, "ai");
  } catch {
    return rule;
  }
}
