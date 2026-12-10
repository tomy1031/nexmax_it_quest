import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { questFile, type Quest } from "../src/content/schema";
import {
  clearQuestLocal,
  QUEST_SAVE_KEY,
  readQuestLocal,
  saveQuestLocal,
  type QuestStorage,
} from "../src/lib/quest/save";
import { createQuestState, questReducer, type QuestMember } from "../src/lib/quest/state";

/**
 * ライブラリの クエストの セーブ（端末だけ。`nexmax-it-quest:library-quest`）。
 * academy の DB の セーブ（quest_saves）は 写して いない ので、ここは IT Quest で 足した テスト。
 */

const quest: Quest = questFile.parse(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, "..", "content", "library", "quests", "waterfall_quest.json"),
      "utf8",
    ),
  ),
);

function memoryStorage(): QuestStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

const MEMBERS: QuestMember[] = [
  { id: "own", name: "アン", type: null, gender: "female" },
  { id: "nexmax-ISTJ", name: "まじめの ネクマックス", type: "ISTJ", gender: "male" },
];

describe("端末の セーブ", () => {
  it("1つの 鍵に 入り、同じ 組なら 順番が ちがっても 同じ セーブに 戻る", () => {
    const storage = memoryStorage();
    const state = createQuestState(quest, MEMBERS, 7);
    saveQuestLocal(state, ["own", "nexmax-ISTJ"], storage);
    expect([...storage.data.keys()]).toEqual([QUEST_SAVE_KEY]);
    expect(readQuestLocal(quest, ["nexmax-ISTJ", "own"], storage)).toEqual(state);
    // ちがう 組の セーブは 無い
    expect(readQuestLocal(quest, ["own"], storage)).toBeNull();
  });

  it("組ごとに 別の セーブを 持ち、消すと その 組だけ 消える", () => {
    const storage = memoryStorage();
    const pair = createQuestState(quest, MEMBERS, 1);
    const solo = createQuestState(quest, [MEMBERS[0]!], 2);
    saveQuestLocal(pair, ["own", "nexmax-ISTJ"], storage);
    saveQuestLocal(solo, ["own"], storage);
    clearQuestLocal(quest.id, ["own", "nexmax-ISTJ"], storage);
    expect(readQuestLocal(quest, ["own", "nexmax-ISTJ"], storage)).toBeNull();
    expect(readQuestLocal(quest, ["own"], storage)).toEqual(solo);
  });

  it("解説の 途中は 残さない（開き直したら 4択から）", () => {
    const storage = memoryStorage();
    const state = createQuestState(quest, MEMBERS, 3);
    const chosen = questReducer(quest, state, { type: "choose", optionIndex: 0 });
    expect(chosen.event).not.toBeNull();
    saveQuestLocal(chosen, ["own", "nexmax-ISTJ"], storage);
    const back = readQuestLocal(quest, ["own", "nexmax-ISTJ"], storage);
    expect(back?.event).toBeNull();
    expect(back?.chosen).toEqual([0]);
  });

  it("壊れた 保存値でも 落ちない（はじめから 遊べる）", () => {
    const storage = memoryStorage();
    storage.setItem(QUEST_SAVE_KEY, "{ broken");
    expect(readQuestLocal(quest, ["own"], storage)).toBeNull();
    saveQuestLocal(createQuestState(quest, [MEMBERS[0]!], 4), ["own"], storage);
    expect(readQuestLocal(quest, ["own"], storage)).not.toBeNull();
  });

  it("書けない 端末でも 落ちない", () => {
    const broken: QuestStorage = {
      getItem: () => {
        throw new Error("no storage");
      },
      setItem: () => {
        throw new Error("no storage");
      },
    };
    expect(() =>
      saveQuestLocal(createQuestState(quest, [MEMBERS[0]!]), ["own"], broken),
    ).not.toThrow();
    expect(readQuestLocal(quest, ["own"], broken)).toBeNull();
    expect(() =>
      saveQuestLocal(createQuestState(quest, [MEMBERS[0]!]), ["own"], null),
    ).not.toThrow();
  });
});
