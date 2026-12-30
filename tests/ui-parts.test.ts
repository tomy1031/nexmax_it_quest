import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * ボタンの 決まり（docs/design/34_画面の部品の一覧.md）。色は 役目の 3つ（緑・からし・赤）だけ。
 * 役目の ない 色の ボタンが もう 一度 増えないように 見はる。
 */
const FILES = globSync("src/**/*.tsx").map((file) => [file, readFileSync(file, "utf8")] as const);
const CSS = readFileSync("src/styles/app.css", "utf8");

/** そのままの 色で よい 所（本物を まねた 画面・道具）。足す ときは 理由を 書く。 */
const REAL_THINGS =
  /PinPanel|KintaiPanel|ShitsumonPanel|TicketPanel|SeiriPanel|GeninSite|SaiyoPage/;

/** 1つずつ 許した 物: 抹茶カフェの サイトの 予約ボタン（お店の 色）・地球儀の 上の 図書館の 札。 */
const ALLOW = ["bg-[#2f7d4b] px-10", "bg-[#27517b]"];

describe("ボタンの 決まり", () => {
  it("やめた 色の クラスを 使わない", () => {
    const bad = FILES.filter(([, s]) => /\bbtn-(sky|gold|ghost|ok)\b/.test(s)).map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it("自分で 色と 段を 書いた 丸い ボタンを 作らない", () => {
    const bad: string[] = [];
    for (const [file, s] of FILES) {
      if (REAL_THINGS.test(file) || file.includes("/library/games/")) continue;
      for (const m of s.matchAll(/<button\b[^>]*?className="([^"]*)"/g))
        if (
          /rounded-full/.test(m[1]!) &&
          /bg-\[#/.test(m[1]!) &&
          /text-white/.test(m[1]!) &&
          !ALLOW.some((a) => m[1]!.includes(a))
        )
          bad.push(`${file}: ${m[1]!.slice(0, 80)}`);
    }
    expect(bad).toEqual([]);
  });

  it("3つの 役目と、切りかえ・台・見るだけの 札が ある", () => {
    for (const name of [".btn-primary", ".btn-coral", ".seg", ".dock", ".dock-solo", ".look-tag"])
      expect(CSS).toContain(`${name} {`);
  });
});
