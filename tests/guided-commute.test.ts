import { describe, expect, it } from "vitest";
import stage1 from "@content/stages/stage1.json";
import { fmt, planTrip } from "@/lib/commute";
import {
  GUIDED_PASS,
  GUIDED_RIDES,
  OSAKA_RAIL_EXAMPLES,
  RECOMMENDED_LEAVE,
} from "@/lib/guided-commute";

describe("入社初日の推奨ルート", () => {
  it("ゲームの路線と同じ番線で本町乗換を案内し、定期券と区間が一致する", () => {
    expect(
      GUIDED_RIDES.map(({ from, to, line, track }) => [from.id, to.id, line.id, track.track]),
    ).toEqual([
      ["tennoji", "hommachi", "M", 2],
      ["hommachi", "awaza", "C", 2],
    ]);
    expect(GUIDED_PASS.via.map(({ id }) => id)).toEqual(["hommachi"]);
    expect(GUIDED_PASS.from.id).toBe("tennoji");
    expect(GUIDED_PASS.to.id).toBe("awaza");
    expect(fmt(planTrip(RECOMMENDED_LEAVE).arrive)).toBe("8:40");
  });
  it("前夜の任意検索と翌朝の案内を分け、経路を答える必須クイズは出さない", () => {
    const panelSections = (panel: string) =>
      stage1.sections.flatMap((section) =>
        section.beats
          .filter((beat) => beat.t === "panel" && "id" in beat && beat.id === panel)
          .map(() => section.id),
      );
    expect(panelSections("route-search")).toEqual(["s00-yoru"]);
    expect(panelSections("commute-guide")).toEqual(["s05-routemap"]);
    expect(panelSections("routemap-quiz")).toEqual([]);
    expect(new Set(OSAKA_RAIL_EXAMPLES.map(({ operator }) => operator)).size).toBe(3);
    expect(GUIDED_RIDES).toHaveLength(2);
  });
});
