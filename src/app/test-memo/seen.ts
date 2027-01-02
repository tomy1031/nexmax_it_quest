import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * 確かめ終わった 場面の しるし（管理者の 端末の 中だけ。docs/design/35_オフラインの確認.md §4）。
 * 場面を さいごまで 進めると 付く。一覧で 押すと、付ける・取る。学生の 進み具合とは 別に 持つ。
 */
export const seenKey = (stageId: string, sectionId: string) => `${stageId}/${sectionId}`;

export const useSeen = create<{
  seen: Record<string, number>;
  mark: (stageId: string, sectionId: string, on: boolean) => void;
}>()(
  persist(
    (set) => ({
      seen: {},
      mark: (stageId, sectionId, on) => {
        // 2つの タブで 開いて いても、ほかの タブの しるしを 消さない
        void useSeen.persist?.rehydrate();
        set((s) => {
          const key = seenKey(stageId, sectionId);
          if (Boolean(s.seen[key]) === on) return s;
          const { [key]: _, ...rest } = s.seen;
          return { seen: on ? { ...rest, [key]: Date.now() } : rest };
        });
      },
    }),
    { name: "nexmax-it-quest:test-seen", storage: createJSONStorage(() => localStorage) },
  ),
);

interface At {
  stageId: string;
  sectionId: string;
  ended: boolean;
}

/** 場面を さいごまで 進めたか（同じ ステージの 次の 場面へ 進んだ・台本が 終わった）。 */
export function finishedSection(
  was: At,
  now: At,
  ids: readonly string[],
): { stageId: string; sectionId: string } | null {
  if (!was.stageId || was.stageId !== now.stageId) return null;
  const end =
    was.sectionId !== now.sectionId
      ? ids.indexOf(now.sectionId) > ids.indexOf(was.sectionId) && ids.includes(was.sectionId)
      : !was.ended && now.ended;
  return end ? { stageId: was.stageId, sectionId: was.sectionId } : null;
}
