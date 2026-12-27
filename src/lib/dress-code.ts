import type { DressCode } from "@/content/schema";

/**
 * 服装の きまりの 謎解きの 計算（画面に よらない。docs/design/12_1日目の流れ.md §1-2）。
 */

/** カレンダーの 日ごとの 判定（置いた カードが その日に 合うか）。置いて いない 日は false。 */
export function judgeDays(
  days: DressCode["days"],
  placed: Readonly<Record<string, string | null | undefined>>,
): Record<string, boolean> {
  const r: Record<string, boolean> = {};
  for (const d of days) r[d.id] = d.ok.includes(placed[d.id] ?? "");
  return r;
}
