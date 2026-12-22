import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHANGE_COUNT,
  CHANGE_NOTES,
  CHANGE_STEP,
  crossingSounds,
  crossingVolume,
} from "@/lib/street-sound";

const off = { toryanse: false, kakko: false, buttonWait: false, change: null };

describe("横断歩道の音", () => {
  it("ステージ1の信号の順番どおりに変わる", () => {
    // 青 → 点滅 → 赤 → 車が青 → ボタン → 黄色 → 赤と矢印 → 赤 → 青
    expect(crossingSounds("green", "red", false)).toEqual({ ...off, toryanse: true });
    expect(crossingSounds("blink", "red", false)).toEqual({ ...off, change: "near" });
    expect(crossingSounds("red", "red", false)).toEqual(off);
    expect(crossingSounds("red", "green", false)).toEqual({ ...off, kakko: true });
    expect(crossingSounds("red", "green", true)).toEqual({ ...off, kakko: true, buttonWait: true });
    expect(crossingSounds("red", "yellow", true)).toEqual({
      ...off,
      kakko: true,
      buttonWait: true,
    });
    expect(crossingSounds("red", "red-arrow", true)).toEqual({
      ...off,
      buttonWait: true,
      change: "far",
    });
    expect(crossingSounds("red", "red", true)).toEqual({ ...off, buttonWait: true });
    expect(crossingSounds("green", "red", false)).toEqual({ ...off, toryanse: true });
  });

  it("切り替わる音は、通りゃんせの一拍に1音で、点滅の間に鳴りおわる", () => {
    expect(CHANGE_STEP).toBeCloseTo(0.545, 3);
    // ファとシ♭の組で終わる
    expect(CHANGE_COUNT % 2).toBe(0);
    expect(CHANGE_COUNT * CHANGE_STEP).toBeLessThan(2.4);
    // 耳に聞こえる高さが、ファ4とシ♭4（ラ4 = 440Hz から数えた半音の数）
    expect(CHANGE_NOTES.map((n) => Math.round(12 * Math.log2(n.base / 440)))).toEqual([-4, 1]);
  });

  it("横断歩道に近いほど大きい", () => {
    expect(crossingVolume(32)).toBe(1);
    expect(crossingVolume(15)).toBeGreaterThan(crossingVolume(8));
    expect(crossingVolume(0)).toBe(0);
  });

  it("使っている音のファイルが全部あり、クレジットに書いてある", () => {
    const { sounds } = JSON.parse(readFileSync("assets.json", "utf8")) as {
      sounds: { files: string[] }[];
    };
    for (const p of ["CREDITS.md", "public/credits.txt"]) {
      const text = readFileSync(p, "utf8");
      expect(text).toContain("https://otologic.jp");
      for (const f of sounds.flatMap((s) => s.files)) {
        expect(existsSync(`public/sound/${f}.mp3`)).toBe(true);
        expect(text).toContain(`public/sound/${f}.mp3`);
      }
    }
  });
});
