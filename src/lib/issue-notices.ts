import { create } from "zustand";

/**
 * 「イシューに コメントが 付きました」の 知らせ（docs/design/09_チケットと朝礼.md §5）。
 * イシューの 画面（TicketsPanel）で ヘンディさんの 返事が 付くと 知らせを 1つ 足し、
 * NMChat（メニューの タイルと、開いた ときの 上の 帯）が 見せる。「見ました」で 消す。
 * 画面の 中だけの 状態（保存しない）。
 */
export interface IssueNotice {
  /** 重ならない 印（board:no:しゅるい）。 */
  readonly id: string;
  readonly no: number;
  /** 返事を した 人（speaker の id）。 */
  readonly who: string;
}

export const useIssueNotices = create<{
  items: IssueNotice[];
  add: (n: IssueNotice) => void;
  clear: () => void;
}>((set) => ({
  items: [],
  add: (n) => set((s) => (s.items.some((x) => x.id === n.id) ? s : { items: [...s.items, n] })),
  clear: () => set({ items: [] }),
}));
