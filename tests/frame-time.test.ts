import { describe, expect, it } from "vitest";
import { frameTime, STEP, stepsOf } from "@/three/frame-time";

/** 絵が 1枚 raw 秒の PC で、sec 秒の 間に 進む 時間。 */
const walked = (raw: number, sec: number): number => {
  let [prev, sum] = [raw, 0];
  for (let t = 0; t < sec - 1e-9; t += raw) {
    sum += frameTime(raw, prev);
    prev = raw;
  }
  return sum;
};

describe("絵が おそい PC でも、歩く 速さは 同じ", () => {
  it.each([60, 30, 10, 5, 2])("1秒に %i枚でも、10秒で 10秒ぶん 進む", (fps) => {
    expect(walked(1 / fps, 10)).toBeCloseTo(10, 1);
  });

  it("1回だけの 引っかかりでは、急に とばない", () => {
    expect(frameTime(1.2, 1 / 60)).toBe(STEP);
    // 引っかかった すぐ あとの ふつうの 絵も、ふつうの 長さ
    expect(frameTime(1 / 60, 1.2)).toBeCloseTo(1 / 60);
  });

  it("長い 時間は、短い 歩に 分けて 進める（かべや 合図を とばさない）", () => {
    for (const time of [0, 1 / 60, 0.05, 0.12, 0.5]) {
      const { count, dt } = stepsOf(time);
      expect(dt).toBeLessThanOrEqual(STEP + 1e-6);
      expect(count * dt).toBeCloseTo(time);
    }
    expect(stepsOf(1 / 60).count).toBe(1);
    expect(stepsOf(0.05).count).toBe(1);
  });
});
