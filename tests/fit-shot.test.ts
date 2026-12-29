import { describe, expect, it } from "vitest";
import { fitShot, liftBy, tallLens } from "@/three/fit-shot";
import type { Shot } from "@/three/layout";

const shot: Shot = {
  pos: [0, 1.5, 3],
  look: [0, 1.5, 0],
  fov: 50,
  fit: { width: 2.7, drop: 0.5 },
};

describe("板の アップを 画面の 形に 合わせる", () => {
  it("PC の 画面では 変えない。fit の 無い アップは スマホでも 変えない", () => {
    expect(fitShot(shot, 1280 / 720)).toBe(shot);
    const plain: Shot = { pos: shot.pos, look: shot.look, fov: 50 };
    expect(fitShot(plain, 390 / 844)).toBe(plain);
  });
  it("スマホの 画面では、板の 横が ぜんぶ 入る まで 下がる", () => {
    const a = 390 / 844;
    const s = fitShot(shot, a);
    const seen = 2 * (s.pos[2] - s.look[2]) * Math.tan((25 * Math.PI) / 180) * a;
    expect(seen).toBeGreaterThan(2.7);
    expect(s.look[1]).toBeLessThan(1.5);
  });

  it("tall が ある アップは、たてに 長い 画面でだけ そのカメラに かわる", () => {
    const shot: Shot = {
      pos: [0, 1, 2],
      look: [0, 1, 0],
      fov: 50,
      tall: { pos: [0, 1.5, 3], look: [0, 0.8, 0], fov: 66 },
    };
    expect(fitShot(shot, 16 / 9)).toBe(shot);
    expect(fitShot(shot, 390 / 844)).toMatchObject({ pos: [0, 1.5, 3], fov: 66 });
  });
});

describe("たてに 長い 画面で、横に 見える はばを 足す", () => {
  const width = (fov: number, aspect: number, back = 1) =>
    Math.tan((fov * Math.PI) / 360) * aspect * back;

  it("横長の 画面（PC・スマホの 横・タブレットの 横）では 何も 変えない", () => {
    for (const aspect of [1280 / 720, 1920 / 1080, 844 / 390, 1180 / 820, 1])
      expect(tallLens(55, aspect, 70, 1.3)).toEqual({ fov: 55, back: 1 });
  });

  it("縦の スマホでは 左右が 1.5倍より 広く 見え、決めた 上限より ゆがまない・はなれない", () => {
    for (const [w, h] of [
      [390, 844],
      [360, 800],
      [430, 932],
    ] as const) {
      const lens = tallLens(55, w / h, 70, 1.3);
      expect(width(lens.fov, w / h, lens.back)).toBeGreaterThan(width(55, w / h) * 1.5);
      expect(lens.fov).toBeLessThanOrEqual(70.001);
      expect(lens.back).toBeLessThanOrEqual(1.3);
    }
  });

  it("もう 広い 画角は せまく しない。縦の タブレットは ほとんど 変わらない", () => {
    expect(tallLens(80, 390 / 844, 70, 1).fov).toBeCloseTo(80);
    expect(tallLens(55, 820 / 1180, 70, 1.3).fov).toBeLessThan(63);
  });
});

describe("下の 箱に かくれない ように、絵を 上へ ずらす", () => {
  it("箱が 無い ときは ずらさない。大きい 箱でも 画面の 22% まで", () => {
    expect(liftBy(844, 0)).toBe(0);
    expect(liftBy(390, 220)).toBe(86);
    expect(liftBy(844, 384)).toBe(168);
    expect(liftBy(568, 560)).toBeLessThanOrEqual(171);
  });
});
