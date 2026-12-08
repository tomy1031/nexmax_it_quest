import { beforeEach, describe, expect, it } from "vitest";
import { useGame } from "@/lib/store";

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
});
