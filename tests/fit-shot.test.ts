import { describe, expect, it } from "vitest";
import { fitShot } from "@/three/fit-shot";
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
