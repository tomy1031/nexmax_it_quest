import codeJson from "@content/code-shigoto.json";
import junbanJson from "@content/junban.json";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CodeCase, CodeTask, JunbanTask, MakeTask } from "@/content/schema";

/** チケットを 1人で 進める 仕事と、仕事の 順番（docs/design/32_1人で進める仕事.md）。 */
export const CODE_TASKS = (codeJson as { tasks: CodeTask[] }).tasks;
export const JUNBAN_TASKS = (junbanJson as { tasks: JunbanTask[] }).tasks;
export const codeTaskOf = (id: string) => CODE_TASKS.find((x) => x.id === id);
export const junbanTaskOf = (id: string) => JUNBAN_TASKS.find((x) => x.id === id);

export const CODE_STEPS = ["kiku", "tsukuru", "dasu"] as const;
export type CodeStep = (typeof CODE_STEPS)[number];
/** 台本の mode「<id>:<手順>」を 読む。 */
export function codeMode(mode: string): { task: CodeTask; step: CodeStep } | null {
  const [id = "", step = ""] = mode.split(":");
  const task = codeTaskOf(id);
  const s = CODE_STEPS.find((x) => x === step);
  return task && s && task[s] ? { task, step: s } : null;
}

export interface MyCode {
  code: string;
  cases: CodeCase[];
}
/** 学生が 書いた コードと テスト（この 端末だけに 置く。次の 仕事が この つづきから 始まる）。 */
export const useMyCode = create<{
  done: Record<string, MyCode>;
  save: (id: string, v: MyCode) => void;
}>()(
  persist(
    (set) => ({
      done: {},
      save: (id, v) => set((s) => ({ done: { ...s.done, [id]: v } })),
    }),
    { name: "nexmax-it-quest:my-code" },
  ),
);

export const isMake = (t: CodeTask | undefined): t is MakeTask => Boolean(t?.tsukuru);

/** 書き始めの コードと テスト（前の 仕事の つづきなら、自分の 物。無ければ 前の 見本）。 */
export function startOf(task: MakeTask, done: Record<string, MyCode>): MyCode {
  const T = task.tsukuru;
  const before = T.carry ? codeTaskOf(T.carry) : undefined;
  if (!isMake(before)) return { code: T.start.join("\n"), cases: T.startCases };
  const mine = done[before.id];
  const base = mine ?? {
    code: before.tsukuru.model.join("\n"),
    cases: before.tsukuru.modelCases,
  };
  // 新しく 足した 引数（場所など）は、前の テストでは 1つ目の 値に する
  const cases = base.cases.map((c) => ({
    ...c,
    args: T.params.map((p, i) => c.args[i] ?? p.options?.[0] ?? 0),
  }));
  return { code: base.code, cases };
}

/** 押した 順番の、最初に ちがう カード（全部 合って いれば null）。 */
export function wrongTurn(task: JunbanTask, picked: readonly string[]) {
  const i = task.order.findIndex((id, k) => picked[k] !== id);
  return i < 0 ? null : (task.cards.find((c) => c.id === picked[i]) ?? null);
}
