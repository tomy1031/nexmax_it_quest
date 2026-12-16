import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import data from "@content/day-clock.json";
import ui from "@content/ui.json";
import { dayClockFile } from "@/content/schema";
import {
  DAY_CLOCKS,
  dayClockOfArea,
  dayClockOfSave,
  isEvening,
  minutesOf,
  stepMarks,
} from "@/app/day-clock";
import { AREAS, STAGE_ORDER } from "@/app/stage-order";

const ROOT = join(import.meta.dirname, "..");
const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };

describe("1日の 時計（docs/design/12_1日目の流れ.md §7-2）", () => {
  it("データの 形が 合って いる", () => {
    expect(dayClockFile.safeParse(data).success).toBe(true);
  });

  it("どの 日も、エリアが ある・ステップ ぜんぶに 時刻・絵・題が ある・時刻が 朝から 夜へ 進む", () => {
    const keys = new Set(Object.keys(ui.text));
    const areaIds = new Set(AREAS.map((a) => a.id as string));
    for (const day of DAY_CLOCKS) {
      expect(keys.has(day.dayKey)).toBe(true);
      for (const a of day.areas) expect(areaIds.has(a)).toBe(true);
      expect(day.steps.length).toBeGreaterThan(1);
      let prev = -1;
      for (const s of day.steps) {
        // STAGE_ORDER に 足された ステージに データが 無いと ここで 止まる（content/day-clock.json に 足す）
        expect(s.time, s.node.save).not.toBe("");
        expect(s.img, s.node.save).not.toBeNull();
        expect(existsSync(join(ROOT, "public", s.img!)), s.img!).toBe(true);
        expect(keys.has(s.labelKey), s.labelKey).toBe(true);
        const m = minutesOf(s.time)!;
        expect(m, s.node.save).toBeGreaterThan(prev);
        prev = m;
      }
    }
  });

  it("データの steps に、その 日の エリアに 無い ステージを 書いて いない", () => {
    for (const d of data.days) {
      const saves = STAGE_ORDER.filter((n) => d.areas.includes(n.area)).map((n) => n.save);
      for (const k of Object.keys(d.steps)) expect(saves, k).toContain(k);
    }
  });

  it("1日目は stage-order の 並び（入社の 日: ステージ1 → ランチ → バグ探し → コンビニ）を そのまま 使う", () => {
    const day1 = DAY_CLOCKS.find((d) => d.id === "day1")!;
    expect(day1.steps.map((s) => s.node.save)).toEqual(["stage1", "lunch", "stage2", "konbini"]);
    expect(dayClockOfSave("konbini")?.id).toBe("day1");
    expect(dayClockOfArea("join")?.id).toBe("day1");
    expect(dayClockOfSave("supermarket")).toBeUndefined();
    // セキュリティ・依頼・勤怠は 第3週・第4週の エリアに 動いたので、1日目の 時計には 出ない（2026-12-15）
    expect(dayClockOfSave("security")).toBeUndefined();
  });

  it("印: クリアした 所は done、まだの いちばん 前が now（1つだけ）、のこりは later", () => {
    const day1 = dayClockOfSave("stage1")!;
    expect(stepMarks(day1, {})).toEqual(["now", "later", "later", "later"]);
    const m = stepMarks(day1, { stage1: done, lunch: done });
    expect(m.slice(0, 3)).toEqual(["done", "done", "now"]);
    expect(m.filter((x) => x === "now")).toHaveLength(1);
    // ステージの 中（今の 流れ）は、今 遊んで いる ステージに now
    expect(stepMarks(day1, { stage1: done, lunch: done }, { now: "stage1" })[0]).toBe("now");
    // 全部 クリアなら now は 無い。その 日の 最後の 場面では 必修だけ完了扱いにする
    const all = Object.fromEntries(day1.steps.map((s) => [s.node.save, done]));
    expect(stepMarks(day1, all).every((x) => x === "done")).toBe(true);
    expect(
      stepMarks(day1, { stage1: done, stage2: done }, { allDone: true, now: "konbini" }),
    ).toEqual(["done", "later", "done", "done"]);
    expect(stepMarks(day1, { stage1: done })).toEqual(["done", "later", "now", "later"]);
  });

  it("17時から あとは 月", () => {
    expect(isEvening("12:00")).toBe(false);
    expect(isEvening("17:30")).toBe(true);
    expect(minutesOf("8:30")).toBe(510);
  });
});
