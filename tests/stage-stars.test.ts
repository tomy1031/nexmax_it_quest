import { describe, expect, it, beforeEach } from "vitest";
import {
  computeStageStars,
  finishStageStars,
  recordStageResult,
  resetAllStageScores,
  resetStageScore,
} from "@/lib/stage-stars";

describe("stage-stars", () => {
  beforeEach(() => {
    resetAllStageScores();
  });

  it("computes 1 to 5 stars from accuracy ratio", () => {
    expect(computeStageStars(0, 0)).toBe(5);
    expect(computeStageStars(9, 10)).toBe(5);
    expect(computeStageStars(8, 10)).toBe(4);
    expect(computeStageStars(6, 10)).toBe(3);
    expect(computeStageStars(4, 10)).toBe(2);
    expect(computeStageStars(1, 10)).toBe(1);
    expect(computeStageStars(0, 5)).toBe(1);
  });

  it("tracks per-stage graded answers including partial credit", () => {
    resetStageScore("stage1");
    recordStageResult("stage1", "ok");
    recordStageResult("stage1", "part");
    recordStageResult("stage1", "ok");
    recordStageResult("stage1", "ng");
    // 2.5 / 4 = 0.625 -> 3 stars
    expect(finishStageStars("stage1")).toBe(3);
    // 終えた あとは 数えて いない（前の 星を 変えない）
    expect(finishStageStars("stage1")).toBeUndefined();
  });

  it("gives 5 stars to a full run without questions", () => {
    resetStageScore("lunch");
    expect(finishStageStars("lunch")).toBe(5);
  });

  it("ignores answers when the run did not start from the beginning", () => {
    recordStageResult("stage1", "ok");
    expect(finishStageStars("stage1")).toBeUndefined();
  });
});
