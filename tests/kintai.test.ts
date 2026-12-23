import { describe, expect, it } from "vitest";
import kintaiStage from "@content/stages/kintai.json";
import type { StageFile } from "@/content/schema";
import {
  checkIn,
  checkRest,
  KINTAI,
  linePos,
  parseDur,
  parseTime,
  pressRecorder,
  showTime,
  todayWorked,
  worked,
  yamadaRows,
  todayLabel,
} from "@/lib/kintai";
import {
  applyKintaiFx,
  initialKintai,
  KINTAI_DONE_AT,
  kintaiAt,
} from "@/stages/stage2/kintai-state";

const stage = kintaiStage as unknown as StageFile;
const fix = (r: ReturnType<typeof checkIn>) => (r.ok ? "ok" : r.fix);

describe("勤怠と 退勤（docs/design/12_1日目の流れ.md §5-4）", () => {
  it("時刻は いろいろな 書き方で 読める", () => {
    expect(parseTime("9:52")).toBe(9 * 60 + 52);
    expect(parseTime("09:52")).toBe(9 * 60 + 52);
    expect(parseTime("９：５２")).toBe(9 * 60 + 52);
    expect(parseTime("9時52分")).toBe(9 * 60 + 52);
    expect(parseTime("9.52")).toBe(9 * 60 + 52);
    expect(parseTime("17時半")).toBe(17 * 60 + 30);
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime("あさ")).toBeNull();
  });

  it("長さは いろいろな 書き方で 読める", () => {
    expect(parseDur("1:00")).toBe(60);
    expect(parseDur("１時間")).toBe(60);
    expect(parseDur("1じかん")).toBe(60);
    expect(parseDur("60分")).toBe(60);
    expect(parseDur("1時間30分")).toBe(90);
    expect(parseDur("ひる")).toBeNull();
  });

  it("今日の 日付は、どの 年でも 4月の 月曜日（入社式の 日・休みの 日に しない）", () => {
    expect(todayLabel(new Date(2026, 3, 1))).toBe("4月13日（月）");
    expect(todayLabel(new Date(2027, 3, 1))).toBe("4月12日（月）");
    expect(todayLabel(new Date(2028, 3, 1))).toBe("4月10日（月）");
  });

  it("出勤は ゲートの 時刻。定時・予定の 時刻には それぞれの 直す こと", () => {
    expect(checkIn("8:38").ok).toBe(true);
    expect(checkIn("８時３８分").ok).toBe(true);
    expect(fix(checkIn(""))).toBe("kintai.e.inEmpty");
    expect(fix(checkIn("くじ"))).toBe("kintai.e.timeForm");
    expect(fix(checkIn("9:00"))).toBe("kintai.e.inTeiji");
    // 依頼の 14:00 は「もう 会社の 中」
    expect(fix(checkIn("14:00"))).toBe("kintai.e.inEvent");
    expect(fix(checkIn("8:30"))).toBe("kintai.e.inGate");
  });

  it("休けいは 長さ（ランチの 1時間）。時刻を 書いたら 長さを 書く ように 言う", () => {
    expect(checkRest("1:00").ok).toBe(true);
    expect(checkRest("1時間").ok).toBe(true);
    expect(checkRest("60分").ok).toBe(true);
    expect(fix(checkRest(""))).toBe("kintai.e.restEmpty");
    expect(fix(checkRest("12:00"))).toBe("kintai.e.restLength");
    expect(fix(checkRest("13:00"))).toBe("kintai.e.restLength");
    expect(fix(checkRest("ひる"))).toBe("kintai.e.restForm");
    expect(fix(checkRest("0:30"))).toBe("kintai.e.restLunch");
  });

  it("見本の 表: 打刻もれの 日は 働いた 時間が 出ない", () => {
    const rows = yamadaRows();
    const missing = rows.filter((r) => r.missing);
    expect(missing).toHaveLength(1);
    expect(missing[0]!.worked).toBe("");
    // 8:51〜17:35 から 休けい 1時間 → 7:44
    expect(rows[0]!.worked).toBe("7:44");
    expect(worked("08:51", "")).toBeNull();
  });

  it("今日 働いた 時間（ゲート〜退勤 − 休けい）", () => {
    // 8:38〜17:42 から 休けい 1時間 → 8:04（入社式は 9時から。docs/design/21_行き方を調べる.md）
    expect(todayWorked()).toBe("8:04");
    expect(showTime(KINTAI.today.gate)).toBe("8:38");
  });

  it("1日の 線: 出来事は 時刻の 順で、線の 中に 入る", () => {
    const pos = KINTAI.today.events.map((e) => linePos(e.at));
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (const p of pos) expect(p > 0 && p < 1).toBe(true);
    expect(linePos(KINTAI.today.out)).toBeGreaterThan(linePos(KINTAI.teiji.end));
  });

  it("退勤の 機械: 出勤の ボタンは 不正解（直す こと 1つ）", () => {
    expect(pressRecorder("out").ok).toBe(true);
    expect(fix(pressRecorder("in"))).toBe("kintai.dakoku.inNg");
  });

  it("3D の 様子: 台本の fx を 当てると 変わり、場面の はじめの 様子は 前の 場面の fx と 同じ", () => {
    let s = initialKintai();
    s = applyKintaiFx(s, "kintai-input");
    s = applyKintaiFx(s, "kintai-papers");
    s = applyKintaiFx(s, "kintai-lock");
    expect(s).toEqual({ input: true, papers: true, lock: true, out: false });
    expect(applyKintaiFx(s, "kintai-out").out).toBe(true);
    expect(applyKintaiFx(s, "other")).toBe(s);

    const ids = stage.sections.map((x) => x.id);
    expect(Object.keys(KINTAI_DONE_AT)).toEqual(ids);
    const fxOf = (i: number) =>
      stage.sections[i]!.beats.flatMap((b) => (b.t === "fx" ? [b.id] : []));
    let before: string[] = [];
    stage.sections.forEach((sec, i) => {
      expect(KINTAI_DONE_AT[sec.id]).toEqual(before);
      before = [...before, ...fxOf(i)].filter((x) => x !== "kintai-out");
    });
    expect(kintaiAt("s04-taikin").lock).toBe(true);
    expect(kintaiAt("")).toEqual(initialKintai());
  });
});
