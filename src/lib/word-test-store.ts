import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * 単語 テストの 前の 点（セットごと。docs/design/04_ことばと読む補助.md §12）。
 * 端末にだけ 残す。先生は 答えの 記録（logAnswer）で 見る。
 */
interface WordTestState {
  last: Record<string, { score: number; at: string }>;
  record: (setId: string, score: number) => void;
}

export const useWordTests = create<WordTestState>()(
  persist(
    (set) => ({
      last: {},
      record: (setId, score) =>
        set((s) => ({ last: { ...s.last, [setId]: { score, at: new Date().toISOString() } } })),
    }),
    {
      name: "nexmax-it-quest:word-tests",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
