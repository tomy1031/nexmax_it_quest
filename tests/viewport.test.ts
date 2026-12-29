import { describe, expect, it } from "vitest";
import { dprRange, viewOf } from "@/lib/viewport";

const TALL = [
  [320, 568],
  [360, 640],
  [360, 800],
  [390, 844],
  [412, 915],
  [430, 932],
] as const;
const PC = [
  [1280, 800],
  [1366, 768],
  [1920, 1080],
] as const;

describe("画面の 形", () => {
  it("スマホは、縦が tall・横が low", () => {
    for (const [w, h] of TALL) {
      expect(viewOf(w, h)).toEqual({ shape: "tall", phone: true });
      expect(viewOf(h, w)).toEqual({ shape: "low", phone: true });
    }
  });
  it("タブレットは、縦が tall・横が ふつう。どちらも スマホでは ない", () => {
    expect(viewOf(768, 1024)).toEqual({ shape: "tall", phone: false });
    expect(viewOf(820, 1180)).toEqual({ shape: "tall", phone: false });
    expect(viewOf(1180, 820)).toEqual({ shape: "wide", phone: false });
  });
  it("PC は ふつう。窓を 低く しても スマホの 形に しない", () => {
    for (const [w, h] of [...PC, [1280, 480], [1024, 400]] as const)
      expect(viewOf(w, h)).toEqual({ shape: "wide", phone: false });
  });
});

describe("3D の 細かさの 上限", () => {
  it("PC の 横長は 今までと 同じ", () => {
    for (const [w, h] of PC) {
      expect(dprRange("low", w, h)).toEqual([0.75, 1]);
      expect(dprRange("normal", w, h)).toEqual([1, 1.5]);
    }
  });
  it("「かるい」は どの 画面でも 1倍まで", () => {
    for (const [w, h] of [...TALL, [820, 1180]] as const) expect(dprRange("low", w, h)[1]).toBe(1);
  });
  it("スマホと 縦の タブレットは、描く 点が 160万を こえない", () => {
    for (const [w, h] of [...TALL, [768, 1024], [820, 1180], [1024, 1366]] as const) {
      const most = dprRange("normal", w, h)[1];
      expect(most).toBeGreaterThanOrEqual(1);
      expect(most).toBeLessThanOrEqual(1.75);
      if (most > 1) expect(w * h * most * most).toBeLessThanOrEqual(1_600_001);
    }
  });
});
