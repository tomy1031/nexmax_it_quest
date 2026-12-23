import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { newGame, step, type TakiAction, type TakiGame } from "@/lib/taki";

/**
 * ウォーターフォールの 時間の 記録（端末だけに 残す。DB には 送らない）。
 * とちゅうで 閉じても、同じ 場面から つづけられる。終わった あとは、名前を かべの 地図の 横に 出す。
 */
interface TakiState {
  game: TakiGame | null;
  /** 最後まで 遊んだ 人の 名前（かべの 地図の 横に 残る）。 */
  team: string[];
  start: (names: readonly string[]) => void;
  act: (a: TakiAction) => void;
  /** 終わった ゲームを かたづける（もう 一度 遊べる ように する）。 */
  finish: () => void;
}

export const useTaki = create<TakiState>()(
  persist(
    (set) => ({
      game: null,
      team: [],
      start: (names) => set({ game: newGame(names) }),
      act: (a) => set((s) => (s.game ? { game: step(s.game, a) } : s)),
      finish: () => set((s) => (s.game ? { game: null, team: s.game.names } : s)),
    }),
    {
      name: "nexmax-it-quest:taki",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ game: s.game, team: s.team }),
    },
  ),
);
