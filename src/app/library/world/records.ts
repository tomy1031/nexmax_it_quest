import { QUEST_SAVE_KEY } from "@/lib/quest/save";

/**
 * ゲーム機の 上の 札に 出す 遊んだ 記録（docs/design/11_ネクストメイクライブラリ.md §9）。
 * - 空気読み: 50の 場面を ぜんぶ 遊んだか（src/lib/library-kuuki.ts の kuukiDone）
 * - クエスト: 端末の セーブ（src/lib/quest/save.ts）の うち、いちばん 先まで 進んだ 組の 場面
 *
 * クエストの 中身（教材の JSON）は 大きいので 読まない。場面の 数は QUEST_PHASES（テストが 教材と 同じかを 見る）。
 */
export const QUEST_PHASES = 30;

export type QuestRecord =
  { kind: "none" } | { kind: "cleared" } | { kind: "playing"; phase: number; total: number };

type Storage = Pick<globalThis.Storage, "getItem">;

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** いちばん 先まで 進んだ ところ（壊れた 保存値は 見ない）。 */
export function questRecord(storage: Storage | null = defaultStorage()): QuestRecord {
  let saves: Record<string, unknown> = {};
  try {
    const raw = storage?.getItem(QUEST_SAVE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { saves?: unknown }) : null;
    if (parsed?.saves && typeof parsed.saves === "object")
      saves = parsed.saves as Record<string, unknown>;
  } catch {
    return { kind: "none" };
  }
  let best = 0;
  for (const value of Object.values(saves)) {
    if (!value || typeof value !== "object") continue;
    const s = value as { phaseIndex?: unknown; status?: { kind?: unknown } };
    if (s.status?.kind === "cleared") return { kind: "cleared" };
    if (typeof s.phaseIndex === "number" && Number.isFinite(s.phaseIndex))
      best = Math.max(best, Math.min(QUEST_PHASES, Math.floor(s.phaseIndex) + 1));
  }
  return best > 0 ? { kind: "playing", phase: best, total: QUEST_PHASES } : { kind: "none" };
}
