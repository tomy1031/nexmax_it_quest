import { describe, expect, it } from "vitest";
import placesJson from "@content/places.json";
import {
  afterStart,
  COMMUTE,
  fmt,
  isLate,
  nextTrain,
  planTrip,
  toMin,
  tripVars,
} from "@/lib/commute";

describe("行き方の 時間の 計算（docs/design/21_行き方を調べる.md）", () => {
  it("時刻と 分を 行き来できる", () => {
    expect(toMin("8:05")).toBe(485);
    expect(toMin("08:05")).toBe(485);
    expect(fmt(485)).toBe("8:05");
    expect(fmt(540)).toBe("9:00");
    expect(Number.isNaN(toMin("8時"))).toBe(true);
  });

  it("次の 電車は、着いた 時刻より 前に 出ない", () => {
    const first = toMin("7:01");
    expect(fmt(nextTrain(toMin("8:10"), first, 4))).toBe("8:13");
    expect(fmt(nextTrain(toMin("8:13"), first, 4))).toBe("8:13");
    expect(fmt(nextTrain(toMin("8:14"), first, 4))).toBe("8:17");
    expect(fmt(nextTrain(toMin("6:30"), first, 4))).toBe("7:01");
  });

  it("8:00に 家を 出ると、天王寺 8:13 → 本町 8:32 → 会社 8:40（間に 合う）", () => {
    const trip = planTrip("8:00");
    expect(trip.rides.map((r) => `${r.from} ${fmt(r.depart)}→${fmt(r.arrive)}`)).toEqual([
      "tennoji 8:13→8:23",
      "hommachi 8:32→8:34",
    ]);
    expect(fmt(trip.arrive)).toBe("8:40");
    expect(trip.total).toBe(40);
    expect(trip.late).toBe(false);
  });

  it("おそい 時間に 出ると、8:45 より おそく 着く", () => {
    expect(fmt(planTrip("8:10").arrive)).toBe("8:48");
    expect(planTrip("8:10").late).toBe(true);
    expect(fmt(planTrip("8:20").arrive)).toBe("9:00");
    expect(fmt(planTrip("8:30").arrive)).toBe("9:08");
    expect(planTrip("8:30").late).toBe(true);
  });

  it("8:45 ちょうどは 間に 合う。8:46 から おそい。9:00 から 入社式が 始まって いる", () => {
    expect(isLate(toMin("8:45"))).toBe(false);
    expect(isLate(toMin("8:46"))).toBe(true);
    expect(afterStart(toMin("8:59"))).toBe(false);
    expect(afterStart(toMin("9:00"))).toBe(true);
  });

  it("札の 時間は、早い 方から 間に 合う → おそい の 順に 1回だけ 変わる", () => {
    const lates = COMMUTE.leaveOptions.map((o) => planTrip(o).late);
    const firstLate = lates.indexOf(true);
    expect(firstLate).toBeGreaterThan(0);
    expect(lates.slice(firstLate).every(Boolean)).toBe(true);
    expect(lates.slice(0, firstLate).some(Boolean)).toBe(false);
  });

  it("台本の 変数（家を 出る・電車・着く）", () => {
    expect(tripVars("8:00")).toEqual({ leave: "8:00", train: "8:13", arrive: "8:40" });
    expect(tripVars("8:30")).toEqual({ leave: "8:30", train: "8:41", arrive: "9:08" });
  });

  it("ホームの 電光掲示板の 時刻（天王寺 2番線・本町の 中央線 2番線）に 乗る 電車が ある", () => {
    const led = (id: string, track: number) =>
      placesJson.platforms
        .find((p) => p.id === id)!
        .tracks.find((t) => t.track === track)!
        .led.map((l) => l.time);
    const trip = planTrip("8:00");
    expect(led("tennoji", 2)).toContain(fmt(trip.rides[0]!.depart));
    expect(led("hommachi-chuo", 2)).toContain(fmt(trip.rides[1]!.depart));
  });
});
