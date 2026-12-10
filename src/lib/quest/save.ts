/**
 * クエストの セーブ — **この 端末だけ**（localStorage の `nexmax-it-quest:library-quest`）
 *
 * academy の `src/lib/quest/save.ts` は「端末には 1手ごと・Supabase には 節目だけ」の 2つ だった。
 * ライブラリでは DB に 送らない（docs/design/11_ネクストメイクライブラリ.md §3「記録」）ので、端末の ほうだけを 写した。
 *
 * ## 組が 同じなら 同じ セーブに 戻る（academy と 同じ）
 * 鍵は **並べ替えて つないだ メンバーID**。えらぶ 順番が ちがっても、同じ 4人なら きのうの つづきに 戻れる。
 * 1つの 鍵（`nexmax-it-quest:library-quest`）の 中に、クエストと 組ごとの セーブを 並べて 持つ。
 *
 * ## 落ちない
 * 書けない 端末（容量・プライベートモード）でも 遊びは 続く。壊れた 保存値は 読まない（はじめから 遊べる）。
 */
import type { Quest } from "@/content/schema";
import { parseQuestState, toSaved, type QuestState } from "./state";

export const QUEST_SAVE_KEY = "nexmax-it-quest:library-quest";

/** 読み書きの 相手（テストでは にせものを わたす）。 */
export type QuestStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): QuestStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 組の 鍵（並べ替えて カンマで つなぐ）。えらぶ 順番で 変わらない。 */
export function questMemberKey(memberIds: readonly string[]): string {
  return [...memberIds].sort().join(",");
}

function slot(questId: string, memberIds: readonly string[]): string {
  return `${questId}:${questMemberKey(memberIds)}`;
}

interface SaveFile {
  v: 1;
  saves: Record<string, unknown>;
}

function readAll(storage: QuestStorage | null): SaveFile {
  try {
    const raw = storage?.getItem(QUEST_SAVE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && "saves" in parsed) {
      const saves = (parsed as { saves: unknown }).saves;
      if (saves && typeof saves === "object") return { v: 1, saves: { ...saves } };
    }
  } catch {
    // 壊れて いたら はじめから
  }
  return { v: 1, saves: {} };
}

function writeAll(storage: QuestStorage | null, file: SaveFile): void {
  try {
    storage?.setItem(QUEST_SAVE_KEY, JSON.stringify(file));
  } catch {
    // 書けなくても 遊びは 続く
  }
}

/** 1手ごとに 端末へ 置く（解説の 途中は 残さない）。 */
export function saveQuestLocal(
  state: QuestState,
  memberIds: readonly string[],
  storage: QuestStorage | null = defaultStorage(),
): void {
  const file = readAll(storage);
  file.saves[slot(state.questId, memberIds)] = toSaved(state);
  writeAll(storage, file);
}

/** 端末に 残って いる ところ（無ければ・壊れて いれば null）。 */
export function readQuestLocal(
  quest: Quest,
  memberIds: readonly string[],
  storage: QuestStorage | null = defaultStorage(),
): QuestState | null {
  const value = readAll(storage).saves[slot(quest.id, memberIds)];
  return value === undefined ? null : parseQuestState(value, quest);
}

export function clearQuestLocal(
  questId: string,
  memberIds: readonly string[],
  storage: QuestStorage | null = defaultStorage(),
): void {
  const file = readAll(storage);
  if (!(slot(questId, memberIds) in file.saves)) return;
  delete file.saves[slot(questId, memberIds)];
  writeAll(storage, file);
}
