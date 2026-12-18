import { describe, expect, test } from "vitest";
import { dateLabel, fromMinutes, isNight, timeLabel, toMinutes } from "@/lib/time-card";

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
  test("日付は 曜日つき（年で 曜日が かわる）", () => {
    expect(dateLabel(new Date(2027, 2, 31))).toBe("3月31日（水曜日）");
    expect(dateLabel(new Date(2027, 3, 1))).toBe("4月1日（木曜日）");
  });
});
