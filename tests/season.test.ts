import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  broadSeason,
  currentSeason,
  dateOfDay,
  gameDate,
  isoDay,
  sceneDate,
  sceneDay,
  sceneSeason,
  sceneSeasonOf,
  seasonOf,
} from "@/lib/season";
import { initialPlay, usePlay } from "@/stages/play-store";

describe("ゲームの中の日と季節", () => {
  it("入社式の日は、今日から見て次に来る 4月1日", () => {
    expect(isoDay(gameDate(new Date(2026, 10, 23)))).toBe("2027-04-01");
    expect(isoDay(gameDate(new Date(2027, 2, 31)))).toBe("2027-04-01");
    expect(isoDay(gameDate(new Date(2027, 3, 1, 15)))).toBe("2027-04-01");
    expect(isoDay(gameDate(new Date(2027, 3, 2)))).toBe("2028-04-01");
  });
  it("4月1日は春", () => {
    expect(seasonOf(gameDate(new Date(2026, 10, 23)))).toBe("spring");
  });
  it("月から季節が決まる", () => {
    expect(seasonOf(new Date(2027, 6, 1))).toBe("summer");
    expect(seasonOf(new Date(2026, 10, 23))).toBe("autumn");
    expect(seasonOf(new Date(2027, 0, 10))).toBe("winter");
    expect(seasonOf(new Date(2027, 2, 1))).toBe("spring");
  });
});

/** 台本の day（ステージ id → MM-DD）。 */
const DIR = join(process.cwd(), "content/stages");
const DAYS: Record<string, string | undefined> = Object.fromEntries(
  readdirSync(DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const s = JSON.parse(readFileSync(join(DIR, f), "utf8")) as { id: string; day?: string };
      return [s.id, s.day];
    }),
);

describe("いま遊んでいるステージの日と季節", () => {
  beforeEach(() => usePlay.setState({ ...initialPlay }));
  afterEach(() => {
    usePlay.setState({ ...initialPlay });
    vi.unstubAllGlobals();
  });

  it("ステージの外では、入社式の日（4月1日・桜）", () => {
    expect(sceneDay()).toBe("04-01");
    expect(sceneSeason()).toBe("spring");
  });

  it("ステージの日に合わせて変わる。ステージ選択の季節は春のまま", () => {
    usePlay.setState({ stageId: "bosai", stageDay: "11-12" });
    expect(sceneDay()).toBe("11-12");
    expect(sceneSeason()).toBe("autumn");
    expect(currentSeason()).toBe("spring");
    usePlay.setState({ stageId: "hajimete", stageDay: "06-01" });
    expect(sceneSeason()).toBe("summer");
  });

  it("日を渡すと、その日の季節になる", () => {
    expect(sceneSeason("04-22")).toBe("hazakura");
  });

  it("桜は3月25日から4月15日まで。下旬は葉桜、5月は新緑、6月は夏の緑", () => {
    expect(sceneSeasonOf("03-24")).toBe("winter");
    expect(sceneSeasonOf("03-25")).toBe("spring");
    expect(sceneSeasonOf("04-15")).toBe("spring");
    expect(sceneSeasonOf("04-16")).toBe("hazakura");
    expect(sceneSeasonOf("04-25")).toBe("hazakura");
    expect(sceneSeasonOf("04-26")).toBe("fresh");
    expect(sceneSeasonOf("05-31")).toBe("fresh");
    expect(sceneSeasonOf("06-01")).toBe("summer");
    expect(sceneSeasonOf("09-30")).toBe("summer");
    expect(sceneSeasonOf("10-01")).toBe("autumn");
    expect(sceneSeasonOf("12-10")).toBe("autumn");
    expect(sceneSeasonOf("12-11")).toBe("winter");
    expect(sceneSeasonOf("01-15")).toBe("winter");
  });

  it("4つの季節にまとめると、葉桜は春・新緑は夏", () => {
    expect(broadSeason("hazakura")).toBe("spring");
    expect(broadSeason("fresh")).toBe("summer");
    expect(broadSeason("autumn")).toBe("autumn");
  });

  it("すべてのステージに日があり、5月より後のステージでは桜が咲かない", () => {
    for (const [id, day] of Object.entries(DAYS)) {
      expect(day, id).toMatch(/^\d{2}-\d{2}$/);
      if (Number(day!.slice(0, 2)) >= 5) {
        expect(["spring", "hazakura"], id).not.toContain(sceneSeasonOf(day!));
      }
    }
    expect(sceneSeasonOf(DAYS.stage1!)).toBe("spring");
    expect(sceneSeasonOf(DAYS["ido-chosa"]!)).toBe("fresh");
    expect(sceneSeasonOf(DAYS.hajimete!)).toBe("summer");
    expect(sceneSeasonOf(DAYS.bosai!)).toBe("autumn");
  });

  it("URL の ?season= は、ステージの日より先に使う（知らない値は使わない）", () => {
    usePlay.setState({ stageId: "stage1", stageDay: "04-01" });
    vi.stubGlobal("window", { location: { search: "?season=autumn" } });
    expect(sceneSeason()).toBe("autumn");
    expect(currentSeason()).toBe("autumn");
    vi.stubGlobal("window", { location: { search: "?season=fresh" } });
    expect(sceneSeason()).toBe("fresh");
    expect(currentSeason()).toBe("summer");
    vi.stubGlobal("window", { location: { search: "?season=tsuyu" } });
    expect(sceneSeason()).toBe("spring");
  });

  it("ステージの日は、入社式から1年の間の日になる", () => {
    const now = new Date(2026, 10, 23);
    expect(isoDay(dateOfDay("04-01", now))).toBe("2027-04-01");
    expect(isoDay(dateOfDay("11-12", now))).toBe("2027-11-12");
    expect(isoDay(dateOfDay("03-31", now))).toBe("2028-03-31");
    usePlay.setState({ stageId: "byoin", stageDay: "04-15" });
    expect(isoDay(sceneDate(now))).toBe("2027-04-15");
  });
});
