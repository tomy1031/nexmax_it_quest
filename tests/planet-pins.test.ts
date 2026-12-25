import { describe, expect, it } from "vitest";
import { chooseMarks, hits, pushOut, type Box } from "@/three/planet/pin-layout";
import { MARKS } from "@/three/planet/marks";
import { PLANET_RADIUS } from "@/three/planet/planet-layout";

const bounds = { w: 960, h: 720 };
const avoid: Box[] = [
  { x: 24, y: 14, w: 490, h: 42 }, // 上の 列
  { x: 24, y: 64, w: 216, h: 72 }, // つぎの 課題
  { x: 24, y: 144, w: 214, h: 40 }, // 回し方
];
const moved = (b: Box) => {
  const { dx, dy } = pushOut(b, avoid, bounds);
  return { ...b, x: b.x + dx, y: b.y + dy };
};

describe("地球儀の 札の 置き方", () => {
  it("ボタンに かからない 札は 動かさない", () => {
    expect(pushOut({ x: 500, y: 300, w: 100, h: 40 }, avoid, bounds)).toEqual({ dx: 0, dy: 0 });
  });
  it("どこから 入っても、ボタンの 外・画面の 中へ 出る", () => {
    for (let x = -40; x < 960; x += 23)
      for (let y = -30; y < 700; y += 19) {
        const b = moved({ x, y, w: 104, h: 42 });
        expect(avoid.some((o) => hits(b, o))).toBe(false);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(bounds.w);
        expect(b.y + b.h).toBeLessThanOrEqual(bounds.h);
      }
  });
  it("少し かかった だけの 札は、少しだけ ずれる", () => {
    const { dx, dy } = pushOut({ x: 230, y: 90, w: 100, h: 40 }, avoid, bounds);
    expect(Math.hypot(dx, dy)).toBeLessThan(20);
  });
  it("名所の 札は、正面に 近い 物から、重ならない ように 出す", () => {
    const at = (id: string, x: number, facing: number) => ({
      id,
      facing,
      box: { x, y: 300, w: 80, h: 36 },
    });
    const list = [at("a", 100, 0.9), at("b", 150, 0.95), at("c", 400, 0.7), at("d", 600, 0.3)];
    const none = new Set<string>();
    expect([...chooseMarks(list, [], bounds, none, 4)]).toEqual(["b", "c"]);
    // 出て いる 札は、少しの 差では 入れかわらない
    expect([...chooseMarks(list, [], bounds, new Set(["a"]), 4)]).toEqual(["a", "c"]);
    const pin = { x: 380, y: 290, w: 90, h: 60 };
    expect(chooseMarks(list, [pin], bounds, none, 4).has("c")).toBe(false);
    expect(chooseMarks(list, [], bounds, none, 1).size).toBe(1);
  });
  it("名所の 札は、地面より 上に 立ち、名所ごとに 1つ", () => {
    expect(new Set(MARKS.map((m) => m.id)).size).toBe(MARKS.length);
    for (const { point } of MARKS) {
      expect(point.length()).toBeGreaterThan(PLANET_RADIUS);
      expect(point.length()).toBeLessThan(PLANET_RADIUS + 1.1);
    }
  });
});
