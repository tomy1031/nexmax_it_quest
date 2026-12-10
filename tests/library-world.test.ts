import { describe, expect, it } from "vitest";
import { WATERFALL_QUEST } from "../src/app/library/games/waterfall/quest-data";
import { QUEST_PHASES, questRecord } from "../src/app/library/world/records";
import { decideLibraryGate } from "../src/lib/library-gate";
import { QUEST_SAVE_KEY } from "../src/lib/quest/save";

// 3D の 図書館（docs/design/11_ネクストメイクライブラリ.md §9）の 決め方

describe("ゲームコーナーの ログインの 見張り", () => {
  const base = { configured: true, ready: true, signedIn: false, fake: null };
  it("ログインして いれば 遊べる・いなければ 止める", () => {
    expect(decideLibraryGate({ ...base, signedIn: true })).toBe("open");
    expect(decideLibraryGate(base)).toBe("login");
  });
  it("ログインの 様子を 確かめて いる 間は 決めない", () => {
    expect(decideLibraryGate({ ...base, ready: false })).toBe("checking");
  });
  it("DB の つながって いない 体験版では 止めない", () => {
    expect(decideLibraryGate({ ...base, configured: false })).toBe("open");
  });
  it("開発の 道具の 切りかえが いちばん 強い", () => {
    expect(decideLibraryGate({ ...base, signedIn: true, fake: "out" })).toBe("login");
    expect(decideLibraryGate({ ...base, configured: false, fake: "out" })).toBe("login");
    expect(decideLibraryGate({ ...base, fake: "in" })).toBe("open");
  });
});

describe("ゲーム機の 記録の 札（クエスト）", () => {
  const store = (value: unknown) => ({
    getItem: (k: string) => (k === QUEST_SAVE_KEY ? JSON.stringify(value) : null),
  });
  it("場面の 数が 教材と 同じ", () => {
    expect(QUEST_PHASES).toBe(WATERFALL_QUEST.phases.length);
  });
  it("セーブが なければ「まだ」", () => {
    expect(questRecord({ getItem: () => null })).toEqual({ kind: "none" });
    expect(questRecord({ getItem: () => "{こわれた" })).toEqual({ kind: "none" });
  });
  it("いちばん 先まで 進んだ 組の 場面を 出す", () => {
    const r = questRecord(store({ saves: { a: { phaseIndex: 1 }, b: { phaseIndex: 6 } } }));
    expect(r).toEqual({ kind: "playing", phase: 7, total: QUEST_PHASES });
  });
  it("クリアした 組が あれば クリア", () => {
    const r = questRecord(store({ saves: { a: { phaseIndex: 3, status: { kind: "cleared" } } } }));
    expect(r).toEqual({ kind: "cleared" });
  });
});
