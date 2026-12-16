import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { flushAnswers, logInput } from "@/lib/answers";
import { putEntry, type NippoEntry, type NippoLines, type NippoRow } from "@/lib/class-nippo-rules";
import { dateKey } from "@/lib/word-quiz";

/**
 * 授業の おわりの 日報（いつでも 開ける 3行。docs/design/05_先生の画面.md §12）。
 * - 端末に 残す（`nexmax-it-quest:nippo`）。次に 開いた ときの「つづきから」に 使う。
 * - 出した ときに 答えの 記録（itquest_answers。「判定なし」）に 送る。先生の 画面の 書く 答えに 出る（表を 足さない）。
 * - 開く・閉じるは だれでも できる（HUD の ボタン・先生の「次へ 進む」）。
 */

interface NippoState {
  entries: NippoEntry[];
  save: (e: NippoEntry) => void;
}

export const useNippo = create<NippoState>()(
  persist(
    (set) => ({
      entries: [],
      save: (e) => set((s) => ({ entries: putEntry(s.entries, e) })),
    }),
    {
      name: "nexmax-it-quest:nippo",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ entries: s.entries }),
    },
  ),
);

/** 日報の 画面を 開いて いるか（どこからでも 開ける。保存しない）。why は 開いた わけ。 */
export const useNippoOpen = create<{ open: null | "hud" | "teacher" }>(() => ({ open: null }));

export function openNippo(why: "hud" | "teacher" = "hud"): void {
  useNippoOpen.setState({ open: why });
}

export function closeNippo(): void {
  useNippoOpen.setState({ open: null });
}

/** 今日の 日報（書き直す ときに 前の 文を 入れて おく）。 */
export function todayNippo(entries: NippoEntry[]): NippoEntry | undefined {
  const today = dateKey();
  return entries.find((e) => e.date === today);
}

/** 日報を 出す（端末に 残して、答えの 記録に 送る）。label は 行の 名前（先生の 画面に 出る）。 */
export function submitNippo(
  where: { stageId: string; sectionId: string },
  lines: NippoLines,
  labels: Record<NippoRow, string>,
): NippoEntry {
  const entry: NippoEntry = {
    date: dateKey(),
    at: new Date().toISOString(),
    stageId: where.stageId,
    sectionId: where.sectionId,
    lines: {
      did: lines.did.trim(),
      learned: lines.learned.trim(),
      next: lines.next.trim(),
    },
  };
  useNippo.getState().save(entry);
  for (const row of ["did", "learned", "next"] as const) {
    const text = entry.lines[row];
    if (!text) continue;
    logInput({
      kind: "write",
      itemId: `nippo-day:${row}`,
      label: labels[row],
      answer: text,
      where,
    });
  }
  void flushAnswers();
  return entry;
}
