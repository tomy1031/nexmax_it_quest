import type { DressCode } from "@/content/schema";

/**
 * 服装の きまりの 謎解きの 計算（画面に よらない。docs/design/12_1日目の流れ.md §1-2）。
 */

/** 書いた 1文に、理由の 言葉（お客さま など）が 入って いるか。キーが 無くても 動く 判定。 */
export function dressReasonOk(text: string, keys: readonly string[]): boolean {
  const s = text.replace(/\s/g, "").toLowerCase();
  return s.length >= 3 && keys.some((k) => s.includes(k.toLowerCase()));
}

/** カレンダーの 日ごとの 判定（置いた カードが その日に 合うか）。置いて いない 日は false。 */
export function judgeDays(
  days: DressCode["days"],
  placed: Readonly<Record<string, string | null | undefined>>,
): Record<string, boolean> {
  const r: Record<string, boolean> = {};
  for (const d of days) r[d.id] = d.ok.includes(placed[d.id] ?? "");
  return r;
}
