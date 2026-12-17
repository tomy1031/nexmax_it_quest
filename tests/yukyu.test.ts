import { describe, expect, it } from "vitest";
import { yukyuFile } from "@/content/schema";
import {
  applyYukyuFx,
  checkDeadline,
  checkHandover,
  checkLeaveDays,
  checkLeaveEnd,
  checkLeaveReason,
  checkLeaveStart,
  deadline,
  grantDate,
  initialYukyu,
  isYukyuMode,
  leaveEnd,
  leaveStart,
  leftDays,
  octToday,
  parseMD,
  pickMonth,
  YUKYU,
  yoteiFreeDays,
  yoteiPick,
  yukyuAt,
} from "@/lib/yukyu";

const fix = (r: { ok: boolean; fix?: string }) => (r.ok ? "ok" : r.fix);

describe("有給休暇の データと 日付（docs/design/12_1日目の流れ.md §6 の 11）", () => {
  it("データの 形が 合う", () => {
    expect(yukyuFile.safeParse(YUKYU).success).toBe(true);
  });

  it("有給は 入社（4月）から 6か月の 10月1日に 10日", () => {
    expect(grantDate(2027)).toEqual(new Date(2027, 9, 1));
    expect(YUKYU.grant.days).toBe(10);
    expect(pickMonth(10)).toBe("ok");
    expect(pickMonth(9)).toBe("early");
    expect(pickMonth(4)).toBe("early");
    expect(pickMonth(11)).toBe("late");
  });

  it("休める 日は 木曜日と 金曜日（リリースの 準備・リリース・ヘンディさんの 休みは だめ）", () => {
    expect(yoteiFreeDays()).toEqual([4, 5]);
    expect(yoteiPick(3)).toMatchObject({ ok: false, what: "リリース" });
    expect(yoteiPick(1)).toMatchObject({ ok: false, what: "有給休暇" });
    for (const y of [2026, 2027, 2028, 2030, 2033]) {
      expect(leaveStart(y).getDay()).toBe(4);
      expect(leaveEnd(y).getDay()).toBe(5);
      expect(leaveStart(y).getMonth()).toBe(10);
      // 相談と 申請の 日（10月）は 締め切りより 前、もらえる 日より 後
      expect(octToday(y) < deadline(y)).toBe(true);
      expect(octToday(y) > grantDate(y)).toBe(true);
    }
  });

  it("締め切りは 休みの 1日目の 2週間 前", () => {
    // 2027年: 11月の 第2月曜日は 8日 → 木曜日は 11日 → 締め切りは 10月28日
    expect(leaveStart(2027)).toEqual(new Date(2027, 10, 11));
    expect(deadline(2027)).toEqual(new Date(2027, 9, 28));
    expect(fix(checkDeadline("10月28日", 2027))).toBe("ok");
    expect(fix(checkDeadline("１０／２８", 2027))).toBe("ok");
    expect(fix(checkDeadline("10月28日（木）", 2027))).toBe("ok");
    expect(fix(checkDeadline("", 2027))).toBe("yukyu.e.dateEmpty");
    expect(fix(checkDeadline("あした", 2027))).toBe("yukyu.e.dateForm");
    expect(fix(checkDeadline("11月11日", 2027))).toBe("yukyu.e.dlLeave");
    expect(fix(checkDeadline("11月4日", 2027))).toBe("yukyu.e.dlWeek");
    expect(fix(checkDeadline("11月1日", 2027))).toBe("yukyu.e.dlLate");
    expect(fix(checkDeadline("10月1日", 2027))).toBe("yukyu.e.dlEarly");
  });

  it("日付の 読み方", () => {
    expect(parseMD("11月11日")).toEqual({ m: 11, d: 11 });
    expect(parseMD("11/12")).toEqual({ m: 11, d: 12 });
    expect(parseMD("11月")).toBeNull();
  });
});

describe("有給の 申請の 書類", () => {
  it("日付・日数", () => {
    expect(fix(checkLeaveStart("11月11日", 2027))).toBe("ok");
    expect(fix(checkLeaveStart("11月10日", 2027))).toBe("yukyu.e.startWrong");
    expect(fix(checkLeaveEnd("11/12", 2027))).toBe("ok");
    expect(fix(checkLeaveEnd("11月11日", 2027))).toBe("yukyu.e.endWrong");
    expect(fix(checkLeaveDays("2日"))).toBe("ok");
    expect(fix(checkLeaveDays("２日間"))).toBe("ok");
    expect(fix(checkLeaveDays("3日"))).toBe("yukyu.e.daysWrong");
    expect(fix(checkLeaveDays("たくさん"))).toBe("yukyu.e.daysForm");
  });

  it("理由は 短い 一言で よい（長すぎる ときは 短く）", () => {
    expect(fix(checkLeaveReason("私用のため"))).toBe("ok");
    expect(fix(checkLeaveReason("家族が 来るため"))).toBe("ok");
    expect(fix(checkLeaveReason(""))).toBe("yukyu.e.reason");
    expect(fix(checkLeaveReason("あ".repeat(31)))).toBe("yukyu.e.reasonLong");
  });

  it("引きつぎは だれに・何を を です・ます で", () => {
    expect(fix(checkHandover("テストの チケットを ヘンディさんに お願いします。"))).toBe("ok");
    expect(fix(checkHandover("ヘンディさんに 引きつぎます"))).toBe("yukyu.e.handTask");
    expect(fix(checkHandover("あ"))).toBe("yukyu.e.handEmpty");
    expect(fix(checkHandover("ヘンディさんに 言います。"))).toBe("yukyu.e.handWhat");
    expect(fix(checkHandover("仕事を 引きつぎます。"))).toBe("yukyu.e.handWho");
    expect(fix(checkHandover("ヘンディさんに 引きつぐ"))).toBe("yukyu.e.polite");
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
    expect(yukyuAt("s03-sodan")).toMatchObject({ picked: true, october: true, approved: false });
  });

  it("有給の mode", () => {
    expect(isYukyuMode("yotei")).toBe(true);
    expect(isYukyuMode("dakoku")).toBe(false);
  });
});
