import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  STAR_MARKS,
  WHY_MARKS,
  crossedMark,
  learnedThisWeek,
  useCheers,
  watchCheers,
} from "@/lib/cheer";
import { useGame, type WordNote } from "@/lib/store";
import { whyCount, WHYS } from "@/lib/whys";
import { WORDS } from "@/lib/words";

/** 「分かった！」の 演出（docs/design/04_ことばと読む補助.md §11）。 */
describe("区切りの 数え方", () => {
  it("こえた 区切りの うち いちばん 大きい ものを 返す", () => {
    expect(crossedMark(9, 10, STAR_MARKS)).toBe(10);
    expect(crossedMark(10, 11, STAR_MARKS)).toBeNull();
    expect(crossedMark(8, 26, STAR_MARKS)).toBe(25);
    expect(crossedMark(4, 5, WHY_MARKS)).toBe(5);
    expect(crossedMark(0, 3, WHY_MARKS)).toBeNull();
  });
});

describe("今週 おぼえた ことば", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const n = (okAt?: string, ok = true): WordNote => ({ level: 1, taps: 1, at: "x", ok, okAt });
  it("この 7日で ★が 付いた ことばだけ、新しい 順", () => {
    const list = learnedThisWeek(
      {
        a: n("2026-12-08T10:00:00Z"),
        b: n("2026-12-02T13:00:00Z"),
        c: n("2026-11-30T10:00:00Z"),
        d: n(undefined),
        e: n("2026-12-07T10:00:00Z", false),
      },
      now,
    );
    expect(list.map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("★の 付いた 時（okAt）", () => {
  beforeEach(() => useGame.setState({ words: {} }));
  it("はじめて ★が 付いた 時を 残し、2回目は 変えない", () => {
    useGame.getState().passWord("bug");
    const first = useGame.getState().words.bug?.okAt;
    expect(first).toBeTruthy();
    useGame.setState((s) => ({
      words: { ...s.words, bug: { ...s.words.bug!, okAt: "2026-01-01" } },
    }));
    useGame.getState().passWord("bug");
    expect(useGame.getState().words.bug?.okAt).toBe("2026-01-01");
  });
  it("前の 保存の ★（okAt が 無い）は、そのまま 無い", () => {
    useGame.setState({ words: { bug: { level: 1, taps: 1, at: "x", ok: true } } });
    useGame.getState().passWord("bug");
    expect(useGame.getState().words.bug?.okAt).toBeUndefined();
  });
});

describe("演出を 出す", () => {
  let stop: () => void = () => {};
  beforeEach(() => {
    useGame.setState({ words: {}, whys: [], cheered: [] });
    useCheers.setState({ events: [] });
    stop = watchCheers();
  });
  afterEach(() => stop());
  const kinds = () => useCheers.getState().events.map((e) => e.kind);

  it("★が 付くと 星、10こ めで 区切りの カード。2回 出さない", () => {
    const ids = WORDS.slice(0, 12).map((w) => w.id);
    for (const id of ids.slice(0, 9)) useGame.getState().passWord(id);
    expect(kinds().filter((k) => k === "milestone")).toHaveLength(0);
    useGame.getState().passWord(ids[9]!);
    expect(kinds().filter((k) => k === "milestone")).toHaveLength(1);
    expect(useGame.getState().cheered).toContain("star:10");
    // もう ★の ある ことばを もう一度 正解しても、星は 出ない
    const before = kinds().length;
    useGame.getState().passWord(ids[0]!);
    expect(kinds().length).toBe(before);
    // 一度 出した 区切りは、数が 戻って 越えなおしても 出さない
    useGame.setState({ words: {} });
    useCheers.setState({ events: [] });
    for (const id of ids.slice(0, 10)) useGame.getState().passWord(id);
    expect(kinds().filter((k) => k === "milestone")).toHaveLength(0);
    expect(kinds().filter((k) => k === "star")).toHaveLength(10);
  });

  it("なぜ？は はじめて 見つけた ときだけ。5こ・ぜんぶで カード", () => {
    const ids = WHYS.map((w) => w.id);
    useGame.getState().findWhy(ids[0]!);
    useGame.getState().findWhy(ids[0]!);
    expect(kinds()).toEqual(["why"]);
    for (const id of ids.slice(1, 5)) useGame.getState().findWhy(id);
    expect(useGame.getState().cheered).toContain("why:5");
    for (const id of ids.slice(5)) useGame.getState().findWhy(id);
    expect(useGame.getState().cheered).toEqual(
      expect.arrayContaining(["why:5", "why:10", "why:all"]),
    );
  });
});

describe("なぜ？の 数え方", () => {
  it("隠した ステージの 物と、もう 無い 物は 数えない。見つけた 人には 数える", () => {
    const hidden = (stage: string) => stage === "kyuryo";
    expect(whyCount([]).all).toBe(WHYS.length);
    expect(whyCount([], hidden).all).toBe(WHYS.length - 3);
    expect(whyCount(["hikareru", "mou-nai"], hidden)).toEqual({ found: 1, all: WHYS.length - 2 });
  });
});
