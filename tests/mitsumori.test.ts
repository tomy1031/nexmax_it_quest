import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/mitsumori.json";

/** 受託：見積もり（docs/design/19_案件の構成.md §20）。日数・金額の 計算と、書く 所の 判定。 */

describe("台本", () => {
  it("章と 場面が つながって いる・セリフは 場面ごとに 少ない", () => {
    const nos = stageJson.chapters.map((c) => c.no);
    for (const s of stageJson.sections) {
      expect(nos).toContain(s.chapter);
      const says = s.beats.filter((b) => b.t === "say").length;
      expect(says, s.id).toBeLessThanOrEqual(7);
    }
  });
});
