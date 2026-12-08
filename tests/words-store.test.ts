import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sceneId } from "@/content/schema";
import { useGame } from "@/lib/store";
import { PLACES, placeOfScene, placeOfWord } from "@/lib/word-places";
import { WORDS, wordById } from "@/lib/words";
import { initialPlay, usePlay } from "@/stages/play-store";

/** ことばノートの 記録（docs/design/04_ことばと読む補助.md §4）。 */
describe("ことばノートの 記録", () => {
  beforeEach(() => useGame.setState({ words: {} }));
  const note = (id: string) => useGame.getState().words[id];

  it("meetWord は 押した 回数を 数え、見た 段の いちばん 深い 所を 残す", () => {
    useGame.getState().meetWord("renraku", 1);
    expect(note("renraku")).toMatchObject({ level: 1, taps: 1 });
    useGame.getState().meetWord("renraku", 3);
    useGame.getState().meetWord("renraku", 1);
    expect(note("renraku")).toMatchObject({ level: 3, taps: 3 });
  });

  it("markWord は 印を 付け、「知らない」は つまずきの 目安を 4 に する（回数は 増やさない）", () => {
    useGame.getState().meetWord("seki", 1);
    useGame.getState().markWord("seki", true);
    expect(note("seki")).toMatchObject({ level: 1, taps: 1, know: true });
    useGame.getState().markWord("seki", false);
    expect(note("seki")).toMatchObject({ level: 4, taps: 1, know: false });
    useGame.getState().markWord("seki", true);
    expect(note("seki")).toMatchObject({ level: 4, taps: 1, know: true });
  });

  it("noteWord は 無い ときだけ 入れ、ある 記録は 変えない", () => {
    useGame.getState().noteWord("kaijo");
    expect(note("kaijo")).toMatchObject({ level: 0, taps: 0 });
    useGame.getState().meetWord("kaijo", 2);
    useGame.getState().noteWord("kaijo");
    expect(note("kaijo")).toMatchObject({ level: 2, taps: 1 });
  });

  it("passWord は ★を 付け、段と 回数は 残す", () => {
    useGame.getState().meetWord("bug", 4);
    useGame.getState().passWord("bug");
    expect(note("bug")).toMatchObject({ level: 4, taps: 1, ok: true });
    useGame.getState().passWord("tester");
    expect(note("tester")).toMatchObject({ level: 0, taps: 0, ok: true });
  });

  it("★の 付いた ことばを もう一度 押しても ★は 消えない", () => {
    useGame.getState().passWord("uketsuke");
    useGame.getState().meetWord("uketsuke", 1);
    useGame.getState().markWord("uketsuke", false);
    expect(note("uketsuke")).toMatchObject({ ok: true, level: 4, taps: 1, know: false });
  });

  it("はじめて 出会った 場所を 残す（後で 別の 場所で 押しても 変えない。★を 付けても 消えない）", () => {
    usePlay.setState({ ...initialPlay, stageId: "konbini", scene: "konbini" });
    useGame.getState().meetWord("reji", 1);
    usePlay.setState({ ...initialPlay, stageId: "lunch", scene: "restaurant" });
    useGame.getState().meetWord("reji", 1);
    useGame.getState().noteWord("teishoku");
    useGame.getState().passWord("reji");
    expect(note("reji")).toMatchObject({ place: "konbini", ok: true });
    expect(note("teishoku")).toMatchObject({ place: "shokudo" });
    // ステージの 外では 場所を 入れない（台本から 決める）
    usePlay.setState({ ...initialPlay });
    useGame.getState().noteWord("kaijo");
    expect(note("kaijo")?.place).toBeUndefined();
  });
});

/** 1週間に 1回の 大きい テスト（docs/design/04_ことばと読む補助.md §10）。 */
describe("大きい テストの 記録", () => {
  afterEach(() => vi.useRealTimers());
  const at = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`));

  it("はじめて 今日の 5問を 終えた 日から 数え、テストの 次の 日の 5問で まちがいを 消す", () => {
    vi.useFakeTimers();
    useGame.setState({ daily: undefined, weekly: undefined, retry: undefined });
    at("2026-12-08");
    useGame.getState().finishDaily();
    expect(useGame.getState().weekly).toEqual({ since: "2026-12-08" });
    at("2026-12-09");
    useGame.getState().finishDaily();
    expect(useGame.getState().weekly).toEqual({ since: "2026-12-08" });

    at("2026-12-15");
    useGame.getState().finishWeekly(16, 20, ["kaisatsu", "seki", "kaisatsu"]);
    expect(useGame.getState().weekly).toEqual({ since: "2026-12-15", ok: 16, total: 20 });
    expect(useGame.getState().retry).toEqual({ from: "2026-12-15", ids: ["kaisatsu", "seki"] });
    // テストと 同じ 日の 5問では 消さない
    useGame.getState().finishDaily();
    expect(useGame.getState().retry?.ids).toEqual(["kaisatsu", "seki"]);
    at("2026-12-16");
    useGame.getState().finishDaily();
    expect(useGame.getState().retry).toBeUndefined();
  });

  it("ぜんぶ 正解なら、次の 日に 先に 入れる ことばは 無い", () => {
    vi.useFakeTimers();
    at("2026-12-20");
    useGame.getState().finishWeekly(5, 5, []);
    expect(useGame.getState().retry).toBeUndefined();
  });
});

/** 場所で 分ける（docs/design/04_ことばと読む補助.md §4-1）。 */
describe("ことばの 場所", () => {
  const word = (id: string) => wordById(id)!;
  it("保存した 場所 → 台本の 場面 → 店の 字 → 分け方 の 順で 決まる", () => {
    expect(placeOfWord(word("reji"), { place: "shokudo" })).toBe("shokudo");
    expect(placeOfWord(word("kaisatsu"))).toBe("station");
    expect(placeOfWord(word("uketsuke"))).toBe("office");
    expect(placeOfWord(word("teishoku"))).toBe("shokudo");
    expect(placeOfWord(word("izakaya"))).toBe("izakaya");
    expect(placeOfWord(word("bento"))).toBe("konbini");
    expect(placeOfWord(word("eigyochu"))).toBe("shokudo");
    expect(placeOfWord(word("yakitori"))).toBe("izakaya");
    // 知らない 場所の 名前が 保存に 入って いても、台本から 決める
    expect(placeOfWord(word("kaisatsu"), { place: "mars" })).toBe("station");
  });

  it("3D の 場面は 全部 どこかの 場所に なる", () => {
    for (const scene of sceneId.options) expect(placeOfScene(scene)).toBeDefined();
  });

  it("本物の データの ことばは 全部 どれかの 場所に 入る", () => {
    for (const w of WORDS) expect(PLACES).toContain(placeOfWord(w));
  });
});
