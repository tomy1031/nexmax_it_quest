import { expect, test } from "@playwright/test";
import { playLines } from "./kiku-common";
import {
  fakeRate,
  play,
  quest,
  RATE_OK,
  runLife,
  SHOTS,
  startStage,
  voiceTalk,
  writeTalk,
} from "./life-common";

/**
 * 日本の 生活「100円ショップ」（docs/design/27_買い物と印鑑.md）。
 * 1. キーが 無い 道: 100円の 札 → 放送を 聞いて 打つ → 3つ さがす → はんこの たな → 合計を 打つ →
 *    日本と カンボジアの 値段を くらべて 書く → 修了証。
 * 2. 声の 道（にせの 相手）と、レートの サービスに つながらない とき。
 */
const SAID: Record<string, { ng: string; ok: string }> = {
  "hyakkin-ask": { ng: "どこですか。", ok: "すみません、スポンジは どこに ありますか。" },
  "hyakkin-hanko": { ng: "ありますか。", ok: "わたしの 名前の はんこは ありますか。" },
  "hyakkin-tomo": { ng: "カンボジアの ほうが 安いです。", ok: "日本の ほうが 安いです。" },
};

test("100円ショップの ステージを 最初から 最後まで 通す（キーが 無い 人）", async ({ page }) => {
  test.setTimeout(33 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const rate = await fakeRate(page, RATE_OK);
  await startStage(page, "/stage/hyakkin?fast=1");
  const r = await runLife(page, {
    id: "hyakkin",
    extra: {
      "click:fuda": ["word-hyakkin"],
      "click:tana-1": ["word-tsuro"],
    },
    wrong: {
      "click:tana-1": "click:tana-2",
      "click:tana-2": "click:tana-3",
      "click:tana-3": "click:tana-1",
    },
    lines: {
      "ここは 100円": "door",
      "1番の 通路です": "tenin",
      名字が: "hanko-tana",
      "はんこの 店で": "hanko-tenin",
      "3つですね": "regi",
      "550円です。": "total",
      "カンボジアでは 1.9": "kuraberu",
      "わたしも 行きたい": "tomo",
    },
    panel: async (id, mode) => {
      if (id === "listening-lines") {
        // 値段を くらべる 画面の 前は、レートを 読まない
        expect(rate.count).toBe(0);
        await playLines(page, mode, (n) =>
          page.screenshot({ path: `${SHOTS}/hyakkin-kiku-${n}.png` }),
        );
        await page.evaluate(() => {
          delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
        });
        return true;
      }
      if (id !== "talk") return false;
      await writeTalk(page, SAID[mode]!, (n) =>
        page.screenshot({ path: `${SHOTS}/hyakkin-write-${mode}-${n}.png` }),
      );
      return true;
    },
  });
  expect(r.panels).toEqual([
    "listening-lines:hyakkin-hoso",
    "talk:hyakkin-ask",
    "talk:hyakkin-hanko",
    "seikatsu:hyakkin:regi",
    "talk:hyakkin-tomo",
    "certificate",
  ]);
  expect(r.choices).toBe(3);
  expect(rate.count).toBe(1);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:rate")!) as object),
  ).toMatchObject({ yen: 161.68, date: "2026-12-22" });
  expect(errors).toEqual([]);
});

test("店員さんと 友だちに 声で 話す・レートに つながらなくても 進める", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const rate = await fakeRate(page, "down");
  await startStage(page, "/stage/hyakkin?fast=1");
  for (const [id, said] of Object.entries(SAID)) await voiceTalk(page, id, said);
  await quest(page, "emit", "fx:kuraberu");
  await expect.poll(() => rate.count).toBe(1);
  // 決まった 値（161円）で 出る。保存は しない
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => localStorage.getItem("nexmax-it-quest:rate"))).toBeNull();
  expect((await play(page)).panel).toBeNull();
  expect(errors).toEqual([]);
});
