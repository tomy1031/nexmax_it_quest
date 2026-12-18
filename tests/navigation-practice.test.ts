import { describe, expect, it } from "vitest";
import {
  findPracticeRoute,
  getPracticeRoute,
  matchesPracticeDestination,
  normalizePlace,
  PRACTICE_ROUTE,
} from "@/lib/navigation-practice";

describe("地図の経路検索（教材内）", () => {
  it("同じ駅を日本語・英字で見つけられ、対象外の場所は検索結果を作らない", () => {
    expect(normalizePlace(" ＡＷＡＺＡ ")).toBe("awaza");
    for (const term of ["あわざ", "アワザ", "阿波座駅", "Awaza", "会社"]) {
      expect(matchesPracticeDestination(term)).toBe(true);
    }
    expect(matchesPracticeDestination("東京")).toBe(false);
  });
  it("選んだ電車経路だけを定期券に引き継ぎ、別の経路や徒歩の経路を偽装しない", () => {
    const found = findPracticeRoute("tennoji", "awaza", "train");
    expect(found).toEqual(PRACTICE_ROUTE);
    expect(getPracticeRoute(found?.id)?.pass.via.map((station) => station.id)).toEqual([
      "hommachi",
    ]);
    expect(findPracticeRoute("tennoji", "awaza", "walk")).toBeUndefined();
    expect(findPracticeRoute("tennoji", "namba", "train")).toBeUndefined();
    expect(getPracticeRoute("unexpected")).toBeUndefined();
    expect(found?.rides.map((ride) => ride.stations.length - 1)).toEqual([5, 1]);
  });
});
