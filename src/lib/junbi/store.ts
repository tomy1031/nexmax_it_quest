import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { betterResult, type GameResult } from "@/lib/junbi/game";

/**
 * パソコンの 準備の 記録（この 端末だけ。docs/design/36_パソコンの準備.md §8）。
 * 一番 よい 記録を 残す（何度 遊んでも、修了証の 成績は 下がらない）。先生には 答えの 記録（logAnswer）で 送る。
 */
interface JunbiState {
  /** この パソコンで 日本語の 入力が できた（できなければ、アプリの 中で ひらがなに する）。 */
  ime: boolean;
  best: GameResult | null;
  /** 音だけモードの 一番 よい 記録。 */
  listen: GameResult | null;
  /** あかさたなの どの 行まで 進んだか（とちゅうで 閉じても、その 行から）。終わったら 0。 */
  row: number;
  setRow: (row: number) => void;
  setIme: (ok: boolean) => void;
  save: (r: GameResult, listenOnly: boolean) => void;
}

export const useJunbi = create<JunbiState>()(
  persist(
    (set) => ({
      ime: false,
      best: null,
      listen: null,
      row: 0,
      setRow: (row) => set({ row }),
      setIme: (ime) => set({ ime }),
      save: (r, listenOnly) =>
        set((s) =>
          listenOnly ? { listen: betterResult(s.listen, r) } : { best: betterResult(s.best, r) },
        ),
    }),
    {
      name: "nexmax-it-quest:junbi",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
