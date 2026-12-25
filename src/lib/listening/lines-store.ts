import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LineProgress, WholeProgress } from "@/lib/listening/lines";

/**
 * 聞く 練習の 保存（端末。docs/design/16_社長の話.md §12）。途中で やめても つづきから できる。
 * 入れた 言葉（文ごと）・文ごとの いちばん 高い ％・話 1本の 記録（全体の ％・問題の 答え・パスワードで 開けた）。
 * 前の 形（1文ずつ）の 記録は、言葉と ％だけ そのまま 使う。パスワードの 言葉 そのものは 保存しない。
 */
export const useLineSaves = create<{
  inputs: Record<string, string[]>;
  progress: Record<string, Record<number, LineProgress>>;
  whole: Record<string, WholeProgress>;
  setInputs: (id: string, line: number, inputs: string[]) => void;
  patch: (id: string, line: number, p: Partial<LineProgress>) => void;
  patchWhole: (id: string, p: Partial<WholeProgress>) => void;
}>()(
  persist(
    (set) => ({
      inputs: {},
      progress: {},
      whole: {},
      setInputs: (id, line, inputs) =>
        set((s) => ({ inputs: { ...s.inputs, [`${id}#${line}`]: inputs } })),
      patch: (id, line, p) =>
        set((s) => {
          const mine = s.progress[id] ?? {};
          return {
            progress: { ...s.progress, [id]: { ...mine, [line]: { ...mine[line], ...p } } },
          };
        }),
      patchWhole: (id, p) =>
        set((s) => ({ whole: { ...s.whole, [id]: { ...s.whole[id], ...p } } })),
    }),
    {
      name: "nexmax-it-quest:listening-lines",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
