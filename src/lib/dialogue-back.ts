import { create } from "zustand";
import { playActions, usePlay, type Line } from "@/stages/play-store";

/**
 * セリフの「もう いちど」（docs/design/04_ことばと読む補助.md §6）。
 * 今の セリフは log の いちばん 後ろ。back は「何行 前を 見て いるか」（0 = 今の セリフ）。
 */

/** いま 見せる セリフ（back = 0 なら 今の セリフ）。 */
export function shownLine(log: Line[], back: number): Line | null {
  return log[log.length - 1 - back] ?? null;
}

/** もっと 前の セリフが あるか。 */
export function canBack(log: Line[], back: number): boolean {
  return log.length - 1 - back > 0;
}

export function stepBack(log: Line[], back: number): number {
  return canBack(log, back) ? back + 1 : back;
}

export function stepForward(back: number): number {
  return Math.max(0, back - 1);
}

interface BackState {
  back: number;
  reset(): void;
}

export const useDialogueBack = create<BackState>((set) => ({
  back: 0,
  reset: () => set({ back: 0 }),
}));

export function goBack(): void {
  const log = usePlay.getState().log;
  useDialogueBack.setState((s) => ({ back: stepBack(log, s.back) }));
}

/** 「つぎへ」: 前の セリフを 見て いる ときは 1つ 進めるだけ。今の セリフなら 台本を 進める。 */
export function dialogueNext(): void {
  const { back } = useDialogueBack.getState();
  if (back > 0) useDialogueBack.setState({ back: stepForward(back) });
  else playActions.advance();
}
