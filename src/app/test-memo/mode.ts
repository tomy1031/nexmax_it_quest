import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** メモの ボタンを 出すか・どこに 置くか（この 端末だけ。出るのは 管理者だけ）。x・y は 画面に 対する 割合。 */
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
