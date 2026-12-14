import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LineProgress } from "@/lib/listening/lines";

/**
 * 1文ずつ 聞く 練習の 保存（端末。docs/design/16_社長の話.md）。途中で やめても つづきから できる。
 * 入れた 言葉（文ごと）と、文ごとの 段（絵・行動の 答え・パスワードで 開けた・いちばん 高い ％）。
 * パスワードの 言葉 そのものは 保存しない。
 */
export const useLineSaves = create<{
  inputs: Record<string, string[]>;
  progress: Record<string, Record<number, LineProgress>>;
  setInputs: (id: string, line: number, inputs: string[]) => void;
  patch: (id: string, line: number, p: Partial<LineProgress>) => void;
}>()(
  persist(
    (set) => ({
      inputs: {},
      progress: {},
      setInputs: (id, line, inputs) =>
        set((s) => ({ inputs: { ...s.inputs, [`${id}#${line}`]: inputs } })),
      patch: (id, line, p) =>
        set((s) => {
          const mine = s.progress[id] ?? {};
          return {
            progress: { ...s.progress, [id]: { ...mine, [line]: { ...mine[line], ...p } } },
          };
        }),
    }),
    {
      name: "nexmax-it-quest:listening-lines",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
