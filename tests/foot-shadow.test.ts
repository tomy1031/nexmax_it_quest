import { describe, expect, it } from "vitest";
import { footShadowMaterial, footShadowSize } from "../src/three/foot-shadow";

describe("足もとの かげ", () => {
  const base = { resting: false, up: 0, climbing: false, scale: 1 };
  it("立って いる 人には 出し、座る・寝る 人には 出さない", () => {
    expect(footShadowSize(base)[0]).toBeGreaterThan(0.5);
    expect(footShadowSize({ ...base, resting: true })).toEqual([0, 0]);
  });
  it("とぶと 小さく なり、階段では 段に おさまる", () => {
    expect(footShadowSize({ ...base, up: 0.09 })[0]).toBeLessThan(footShadowSize(base)[0]);
    expect(footShadowSize({ ...base, up: 9 })[0]).toBeGreaterThan(0);
    expect(footShadowSize({ ...base, climbing: true })[1]).toBeLessThan(0.3);
  });
  it("材質は みんなで 1つ（人が 多くても 重く ならない）", () => {
    expect(footShadowMaterial()).toBe(footShadowMaterial());
    expect(footShadowMaterial().depthWrite).toBe(false);
  });
});
