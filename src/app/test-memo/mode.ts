import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * デバッグモード（管理者だけ。管理の 画面で 入れる・切る。はじめは 切れて いる）と、ボタンを 置く 所。
 * 端末ごとに 覚える。切れて いる 間は、管理者にも 学生と 同じ 画面を 見せる。x・y は 画面に 対する 割合。
 */
export const useMemoMode = create<{
  on: boolean;
  x: number;
  y: number;
  set: (v: { on?: boolean; x?: number; y?: number }) => void;
}>()(
  persist((set) => ({ on: false, x: 0.985, y: 0.42, set: (v) => set(v) }), {
    name: "nexmax-it-quest:test-memo",
    storage: createJSONStorage(() => localStorage),
  }),
);
