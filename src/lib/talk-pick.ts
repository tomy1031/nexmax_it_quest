import type { Talk, TalkStep } from "@/content/schema";

/**
 * 先輩の 質問が 毎回 変わる（docs/design/08_ランチと飲み会.md「先輩の 質問が 毎回 変わる」）。
 * 答える 質問（answer）に ほかの 質問（alts）が あれば、元の 質問と あわせた 中から 1つを 選んだ 会話を 返す。
 * pick は 数（選べる 数）を 受け取って、0 から 数−1 までの 番号を 返す。
 */
export function pickTalk(talk: Talk, pick: (n: number) => number): Talk {
  if (!talk.steps.some((s) => s.kind === "answer" && s.alts)) return talk;
  const steps = talk.steps.map((step): TalkStep => {
    if (step.kind !== "answer" || !step.alts) return step;
    const { alts, lead, ...base } = step;
    const all = [base, ...alts];
    const i = Math.min(all.length - 1, Math.max(0, Math.floor(pick(all.length))));
    // 選んだ 質問の 判定（check）だけを 使う（元の 質問の check を 引きつがない）
    const chosen = all[i]!;
    return {
      kind: "answer",
      ...(lead ? { lead } : {}),
      ask: chosen.ask,
      hint: chosen.hint,
      ...(chosen.check ? { check: chosen.check } : {}),
      ...(chosen.need ? { need: chosen.need } : {}),
      ...(chosen.retry ? { retry: chosen.retry } : {}),
    };
  });
  return { ...talk, steps };
}

/**
 * どの 質問に するか。URL の ?q=<番号> が あれば それ（テストと、先生が 同じ 質問に そろえたい とき）。
 * 無ければ でたらめ（何度 遊んでも ちがう 質問に なる）。
 */
export function talkQuestionPicker(search: string = globalThis.location?.search ?? "") {
  const q = new URLSearchParams(search).get("q");
  const fixed = q !== null && /^\d+$/.test(q) ? Number(q) : null;
  return (n: number) => (fixed !== null ? fixed % n : Math.floor(Math.random() * n));
}
