/**
 * スキルシートの「得意な こと」と「自己PR」を Gemini Decision で 見る（使う 人が 自分の キーを 入れた ときだけ。
 * docs/design/12_スキルシートと面接.md §7-2）。
 * 決まりの 判定（src/lib/skillsheet.ts）で ✕の 文は、AI が どう 答えても ✕の まま。決まりで ○の 文だけ、
 * 「自分の 得意な ことを 言って いるか」「自分の よい 所や 働き方を 言って いるか」を AI に 聞く。
 * キーが 無い・失敗した ときは 決まりの 判定の まま。書いた 文は どこにも 保存しない（DB に 送らない）。
 */
import { canAskAi } from "@/lib/test-mode";
import type { SkillsheetData } from "@/content/schema";
import { createDecision } from "@/lib/ai/decisions";
import { judgePrRule, judgeTokuiRule, SKILLSHEET, type PrMode } from "@/lib/skillsheet";

export interface SkillJudge {
  ok: boolean;
  source: "ai" | "rule";
}

async function askNoul(
  apiKey: string,
  instructions: string,
  text: string,
  fetchImpl: typeof fetch,
): Promise<boolean | null> {
  try {
    const res = await createDecision(
      apiKey,
      `The learner wrote (Japanese): ${text}`,
      {
        fits: {
          type: "noul",
          instructions,
          criteria: {
            true_description: "Yes, it does.",
            false_description: "No, it does not (empty, off-topic, or about someone else).",
          },
        },
      },
      fetchImpl,
    );
    const ans = res.answers.fits;
    return ans?.type === "noul" ? ans.noul >= 0.5 : null;
  } catch {
    return null;
  }
}

export async function judgeTokui(
  apiKey: string,
  text: string,
  data: SkillsheetData["tokui"] = SKILLSHEET.tokui,
  fetchImpl: typeof fetch = fetch,
): Promise<SkillJudge> {
  if (!judgeTokuiRule(text, data)) return { ok: false, source: "rule" };
  if (!canAskAi(apiKey)) return { ok: true, source: "rule" };
  const ai = await askNoul(apiKey, data.check, text.trim(), fetchImpl);
  return ai === null ? { ok: true, source: "rule" } : { ok: ai, source: "ai" };
}

export async function judgePr(
  apiKey: string,
  lines: readonly string[],
  mode: PrMode,
  data: SkillsheetData["pr"] = SKILLSHEET.pr,
  fetchImpl: typeof fetch = fetch,
): Promise<SkillJudge> {
  if (!judgePrRule(lines, mode, data)) return { ok: false, source: "rule" };
  if (!canAskAi(apiKey)) return { ok: true, source: "rule" };
  const text = lines.map((l) => l.trim()).join(" / ");
  const ai = await askNoul(apiKey, data.check, text, fetchImpl);
  return ai === null ? { ok: true, source: "rule" } : { ok: ai, source: "ai" };
}
