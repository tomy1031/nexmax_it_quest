import aiJson from "@content/ai-shigoto.json";
import { hasAny } from "@/lib/renraku";
import type { AiAnswerLine, AiShigotoFile, AiTask } from "@/content/schema";

/**
 * 会社の AIと 働く（panel "ai"。docs/design/31_AIと働く.md）の 計算だけ。画面は src/ui/hud/AiShigotoPanel.tsx。
 * AIの 答えは データに 書いて ある（本物の AIには つながない）。
 */
export const AI_TASKS: readonly AiTask[] = (aiJson as unknown as AiShigotoFile).tasks;

export function aiTaskOf(id: string): AiTask | undefined {
  return AI_TASKS.find((x) => x.id === id);
}

/** 空白を 取り、全角の 英数字を 半角に そろえる。 */
export function tight(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, "");
}

/** 消す 字の id（全部 押すと 合格）。 */
export function secretIds(task: AiTask): string[] {
  return (task.hide?.lines ?? [])
    .flat()
    .filter((p) => p.secret && p.id)
    .map((p) => p.id!);
}

/** まちがいの 行の 番号。 */
export function wrongLines(task: AiTask): number[] {
  return (task.answer.kurabe?.lines ?? []).filter((l) => l.wrong).map((l) => l.no);
}

/** 直した 文が 正しいか。 */
export function judgeAiFix(line: AiAnswerLine, text: string): boolean {
  const w = line.wrong;
  if (!w) return false;
  const s = tight(text);
  if (w.remove) return s === "";
  if (!s) return false;
  if ((w.accept ?? []).some((a) => tight(a) === s)) return true;
  if (!w.has) return false;
  // かなで 書いても よい（先輩に 伝える 画面と 同じ くらべ方）
  return w.has.every((any) => hasAny(text, any)) && !hasAny(text, w.hasNot ?? []);
}
