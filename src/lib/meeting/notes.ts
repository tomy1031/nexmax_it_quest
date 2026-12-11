import { create } from "zustand";
import type { MinutesNotes } from "./minutes";

/**
 * ミーティングで わかった こと（上級の 議事録の 横に 出す メモ。保存しない）。
 * 質問の 画面（MeetingPanel）が 1回ごとに 書き、議事録の 画面（MinutesPanel）が 読む。
 */
export const useMeetingNotes = create<MinutesNotes & { meetingId: string | null }>(() => ({
  meetingId: null,
  opened: [],
  half: [],
  undecided: [],
}));
