import { describe, expect, it } from "vitest";
import { yukyuFile } from "@/content/schema";
import {
  applyYukyuFx,
  grantDate,
  initialYukyu,
  isYukyuMode,
  leaveDaysText,
  leftDays,
  octToday,
  YUKYU,
  yoteiFreeDays,
  yoteiPick,
  yukyuAt,
} from "@/lib/yukyu";

describe("有給休暇の データと 日付（docs/design/12_1日目の流れ.md §6 の 11）", () => {
  it("データの 形が 合う", () => {
    expect(yukyuFile.safeParse(YUKYU).success).toBe(true);
  });

  it("有給は 入社（4月）から 6か月の 10月1日に 10日", () => {
    expect(grantDate(2027)).toEqual(new Date(2027, 9, 1));
    expect(YUKYU.grant.days).toBe(10);
    for (const y of [2026, 2027, 2028, 2030, 2033])
      expect(octToday(y) > grantDate(y), String(y)).toBe(true);
  });

  it("休める 日は 3日 あり、2日を 自分で 選ぶ（リリースの 準備・リリースの 日は だめ）", () => {
    expect(yoteiFreeDays()).toEqual([1, 4, 5]);
    expect(yoteiFreeDays().length).toBeGreaterThan(YUKYU.yotei.need);
    expect(yoteiPick(3)).toMatchObject({ ok: false, what: "リリース" });
    expect(yoteiPick(1)).toEqual({ ok: true });
  });

  it("選んだ 日を そのまま 出す（2027年: 11月の 第2月曜日は 8日）", () => {
    expect(leaveDaysText(2027, [1, 4])).toBe("11月8日（月）・11月11日（木）");
    expect(leaveDaysText(2027, [4, 5])).toBe("11月11日（木）・11月12日（金）");
  });
});

describe("3D と 画面の 様子", () => {
  it("fx で 変わり、のこりの 日数は 0 → 10 → 8", () => {
    let s = initialYukyu();
    expect(leftDays(s)).toBe(0);
    s = applyYukyuFx(s, "yukyu-october");
    expect(leftDays(s)).toBe(10);
    s = applyYukyuFx(s, "yukyu-approved");
    expect(leftDays(s)).toBe(8);
    expect(applyYukyuFx(s, "nanika")).toBe(s);
  });

  it("とちゅうの 場面から 始めた ときの 様子", () => {
    expect(yukyuAt("s01-morau")).toEqual(initialYukyu());
    expect(yukyuAt("s03-sodan")).toMatchObject({
      picked: true,
      days: [4, 5],
      october: true,
      approved: false,
    });
  });

  it("有給の mode", () => {
    expect(isYukyuMode("yotei")).toBe(true);
    expect(isYukyuMode("dakoku")).toBe(false);
  });
});
