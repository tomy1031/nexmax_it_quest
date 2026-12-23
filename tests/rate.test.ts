import { describe, expect, it, vi } from "vitest";
import { DEFAULT_RATE, loadRate, parseRate, RATE_URL, usdToYen } from "../src/lib/rate";

const NOW = new Date(2026, 11, 23, 10);
const GOOD = { amount: 1, base: "USD", date: "2026-12-22", rates: { JPY: 161.68 } };
const box = (first?: object) => {
  const m = new Map<string, string>();
  if (first) m.set("nexmax-it-quest:rate", JSON.stringify(first));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};
const answer = (body: unknown, ok = true) =>
  vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe("1ドルが 何円か（src/lib/rate.ts）", () => {
  it("読めたら その 値と 日付。送るのは 決まった URL だけで、同じ 日は 2回 読まない", async () => {
    const storage = box();
    const f = answer(GOOD);
    expect(await loadRate({ fetchImpl: f, storage, now: NOW })).toEqual({
      yen: 161.68,
      date: "2026-12-22",
    });
    expect((f.mock.calls as unknown[][])[0]![0]).toBe(RATE_URL);
    expect(await loadRate({ fetchImpl: f, storage, now: NOW })).toEqual({
      yen: 161.68,
      date: "2026-12-22",
    });
    expect(f).toHaveBeenCalledTimes(1);
    // 次の 日は もう一度 読む
    await loadRate({ fetchImpl: f, storage, now: new Date(2026, 11, 24, 10) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("時間切れ・つながらない・エラーの 答えは、保存が 無ければ 161円（日付なし）", async () => {
    const never = vi.fn(() => new Promise<Response>(() => {}));
    expect(await loadRate({ fetchImpl: never, storage: box(), now: NOW, waitMs: 10 })).toEqual(
      DEFAULT_RATE,
    );
    const down = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await loadRate({ fetchImpl: down, storage: box(), now: NOW })).toEqual({ yen: 161 });
    expect(await loadRate({ fetchImpl: answer(GOOD, false), storage: box(), now: NOW })).toEqual({
      yen: 161,
    });
  });

  it("だめな ときは、前の 日に 保存した 値と 日付を 使う", async () => {
    const storage = box({ yen: 158.2, date: "2026-12-18", readOn: "2026-12-19" });
    expect(await loadRate({ fetchImpl: answer({}), storage, now: NOW })).toEqual({
      yen: 158.2,
      date: "2026-12-18",
    });
  });

  it("変な 答え・こわれた 保存は 使わない", async () => {
    for (const bad of [
      null,
      "x",
      {},
      { ...GOOD, base: "EUR" },
      { ...GOOD, date: "きのう" },
      { ...GOOD, rates: { JPY: "161" } },
      { ...GOOD, rates: { JPY: 1.6 } },
      { ...GOOD, rates: { JPY: 9999 } },
    ])
      expect(parseRate(bad), JSON.stringify(bad)).toBeNull();
    const storage = box({ yen: 5, date: "2026-12-18", readOn: "2026-12-23" });
    expect(await loadRate({ fetchImpl: answer({}), storage, now: NOW })).toEqual(DEFAULT_RATE);
  });

  it("1.9ドルを 円に する（四捨五入）。はんいの いちばん 下でも 110円より 高い", () => {
    expect(usdToYen(1.9, { yen: 161.68 })).toBe(307);
    expect(usdToYen(1.9, DEFAULT_RATE)).toBe(306);
    expect(usdToYen(1.9, { yen: 80 })).toBeGreaterThan(110);
  });
});
