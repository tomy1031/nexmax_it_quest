import { beforeEach, describe, expect, it } from "vitest";
import { useGame } from "@/lib/store";

/** 終えた場面の記録（docs/design/06_報告と復習.md 2章。復習の一覧の印）。 */
describe("終えた場面の記録", () => {
  beforeEach(() => useGame.setState({ stages: {} }));
  const done = () => useGame.getState().stages.stage1?.done ?? [];

  it("同じ場面を 2回 終えても done には 1つだけ入る", () => {
    useGame.getState().finishSection("stage1", "s01-x");
    useGame.getState().finishSection("stage1", "s01-x");
    expect(done()).toEqual(["s01-x"]);
  });

  it("resetStage(はじめから) のあとも done は残る", () => {
    useGame.getState().finishSection("stage1", "s01-x");
    useGame.getState().resetStage("stage1");
    expect(done()).toEqual(["s01-x"]);
  });
});
