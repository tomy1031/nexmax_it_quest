import { logAnswer } from "@/lib/answers";

/** 受託の 作業の 画面の 答えの 記録（itemId は「marine:<work>:<手順>」。docs/design/19_案件の構成.md §19・§20）。 */
export const logMarine = (
  kind: "choice" | "write",
  id: string,
  label: string,
  answer: string,
  ok: boolean,
) => logAnswer({ kind, itemId: `marine:${id}`, label, answer, result: ok ? "ok" : "ng" });
