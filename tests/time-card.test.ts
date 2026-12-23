import { describe, expect, test } from "vitest";
import { cardDate, dateLabel, fromMinutes, isNight, timeLabel, toMinutes } from "@/lib/time-card";

describe("日付と 時間の 札（docs/design/21_行き方を調べる.md §1-1）", () => {
  test("時間の 言い方", () => {
    expect(timeLabel("21:00")).toBe("夜 9時");
    expect(timeLabel("7:00")).toBe("朝 7時");
    expect(timeLabel("21:30")).toBe("夜 9時30分");
    expect(timeLabel("14:00")).toBe("14時");
  });
  test("夜か 朝か", () => {
    expect(isNight("21:00")).toBe(true);
    expect(isNight("7:00")).toBe(false);
  });
  test("分との 行き来（日を またぐ）", () => {
    expect(toMinutes("21:30")).toBe(1290);
    expect(fromMinutes(1290 + 570)).toBe("7:00");
  });
  test("セリフで 言った 曜日は、どの 年でも 合う（印鑑を 取りに 行く 火曜日）", () => {
    for (let y = 2026; y < 2034; y += 1) {
      const from = new Date(y, 3, 17);
      const d = cardDate(from, 3, 2);
      expect(d.getDay()).toBe(2);
      const days = Math.round((d.getTime() - from.getTime()) / 86_400_000);
      expect(days).toBeGreaterThanOrEqual(3);
      expect(days).toBeLessThan(10);
    }
    expect(cardDate(new Date(2027, 3, 1), -1)).toEqual(new Date(2027, 2, 31));
  });
  test("日付は 曜日つき（年で 曜日が かわる）", () => {
    expect(dateLabel(new Date(2027, 2, 31))).toBe("3月31日（水曜日）");
    expect(dateLabel(new Date(2027, 3, 1))).toBe("4月1日（木曜日）");
  });
});
