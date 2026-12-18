import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ステージ1の 前の 日の 夜（s00-yoru）→ 次の 朝（s01-wake）の つなぎ（docs/design/21_行き方を調べる.md §1-1）。
 * tomy さん 2026-12-16「3/31の前日なのか4/1の当日なのか、終わった後寝て時間が経ったのかなどの演出がないと…理解できません」。
 * - はじめに「3月31日（〇曜日）」「夜 9時」「入社式の 前の 日」の 札が 出る。3D の カレンダーは 3月31日、目覚ましは 21:00
 * - 「おやすみなさい」の あと、明かりを 消して 寝る → 時計の 針が 21:30 から 7:00 へ 進む（Zzz）
 * - 「次の 日の 朝」「4月1日（〇曜日）」「朝 7時」「入社式の 日」の 札 → 明るい 部屋で 目覚まし。カレンダーは 4月1日、目覚ましは 7:00
 * 曜日は ゲームの 中の 年で かわる ので、NMChat と 同じ 計算で 確かめる（固定の 曜日を 書かない）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  panel: { id: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  tip: string | null;
  timeCard: { time: string } | null;
  sleep: { from: string; to: string } | null;
  curtain: boolean;
  chapterBanner: number | null;
};

type Q = {
  play: () => Play;
  advance: () => void;
  emit: (x: string) => void;
  probes: () => Record<string, string>;
};
const W = "__quest";
const play = (page: Page) =>
  page.evaluate((k) => (window as unknown as Record<string, Q>)[k]!.play(), W);
const probes = (page: Page) =>
  page.evaluate((k) => (window as unknown as Record<string, Q>)[k]!.probes(), W);
const advance = (page: Page) =>
  page.evaluate((k) => (window as unknown as Record<string, Q>)[k]!.advance(), W);

/** 見える 字（ふりがな なし・空白 なし）。 */
const plain = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return (c.textContent ?? "").replace(/\s/g, "");
  });

/** ゲームの 中の 4月1日（今日より 前なら 次の 年。src/lib/season.ts の gameDate と 同じ）。 */
function gameDay(): Date {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(now.getFullYear(), 3, 1);
  return d < today ? new Date(now.getFullYear() + 1, 3, 1) : d;
}
const WEEK = ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"];

async function setup(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {},
          words: {},
          whys: [],
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: "low",
          qualityChosen: true,
          qualityAuto: true,
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  });
}

test("前の 日の 夜と 次の 朝に、日付と 時間の 札が 出て、3D の カレンダーと 時計が かわる", async ({
  page,
}) => {
  test.setTimeout(8 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto("/stage/stage1?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const day = gameDay();
  const eve = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1);

  // ① 夜の 札（場面の いちばん 始め。章の 札・ことばの 予告より 前）
  const card = page.getByTestId("time-card");
  // CI が 重い ときは「よみこんで います」が 30秒を こえる ことが ある（2026-12-18）
  await expect(card).toBeVisible({ timeout: 120_000 });
  await expect(card).toHaveAttribute("data-night", "1");
  expect(await plain(page, "time-card-date")).toBe(`3月31日（${WEEK[eve.getDay()]}）`);
  expect(await plain(page, "time-card-time")).toBe("夜9時");
  expect(await plain(page, "time-card-note")).toBe("入社式の前の日");
  // 字と ふりがなは 白（こい 紺の 幕の 上）
  const colors = await page.getByTestId("time-card-date").evaluate((el) => {
    const rt = el.querySelector("rt");
    return [getComputedStyle(el).color, rt ? getComputedStyle(rt).color : ""];
  });
  expect(colors).toEqual(["rgb(255, 255, 255)", "rgb(255, 255, 255)"]);
  // 読む 時間を とってから「つぎへ」が 押せる
  await expect(page.getByTestId("time-card-next")).toBeEnabled({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/yoru-1-card-night.png` });
  expect((await play(page)).sectionId).toBe("s00-yoru");
  await page.getByTestId("time-card-next").click();
  await expect(card).toHaveCount(0);

  // ② 夜の 部屋: 3D の カレンダーは 3月31日、目覚ましは 21:00
  await expect.poll(async () => (await probes(page)).calendar, { timeout: 15000 }).toBe("3-31");
  await expect.poll(async () => (await probes(page)).clock, { timeout: 15000 }).toBe("21:00");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/yoru-2-room-night.png` });

  // ③ 夜の 場面を 進める（地図は 天王寺 → 本町 → 8:00）
  let sleepShot = false;
  const deadline = Date.now() + 4 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.sectionId === "s01-wake" && p.timeCard) break;
    if (p.wordPreview) {
      await page.getByTestId("word-preview-go").click();
      continue;
    }
    if (p.wordCheck) {
      for (let i = 0; i < p.wordCheck.length; i++) {
        await page.locator('[data-testid^="word-check-option-"]').first().click();
        await page.getByTestId("word-check-next").click();
      }
      await page.getByTestId("word-check-done").click();
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.panel?.id === "nmchat") {
      await page.getByTestId("channel-onboarding").click();
      await page.getByTestId("nmchat-close").click();
      continue;
    }
    if (p.panel?.id === "route-search") {
      await page.getByTestId("route-pin-tennoji").click();
      await expect(page.getByTestId("route-verdict")).toHaveAttribute("data-ok", "1");
      await expect(page.getByTestId("route-verdict")).toHaveCount(0, { timeout: 4000 });
      await page.getByTestId("route-pin-hommachi").click();
      await expect(page.getByTestId("route-decide")).toBeVisible({ timeout: 4000 });
      await page.getByTestId("route-leave-800").click();
      await page.getByTestId("route-decide").click();
      await page.getByTestId("route-close").click();
      continue;
    }
    if (p.line) {
      if (p.line.text.startsWith("今日は もう 寝よう")) {
        await advance(page);
        // 明かりを 消して ベッドで 寝る → 暗く なって Zzz、時計の 針が 進む
        const ov = page.getByTestId("sleep-overlay");
        await expect(ov).toBeVisible({ timeout: 5000 });
        await expect(ov).toHaveAttribute("data-from", "21:30");
        await expect(ov).toHaveAttribute("data-to", "7:00");
        await page.screenshot({ path: `${SHOTS}/yoru-3-sleep.png` });
        // 時計の 針は 7:00 まで 進む。CI が 重いと 写真を とる 間に 幕が 閉じる ことが あるので、
        // 幕が もう 無い ときは 台本の 時計（幕の あとに 7:00 に なる）で 確かめる
        await expect
          .poll(
            async () => {
              const shown = await page
                .getByTestId("sleep-clock")
                .textContent({ timeout: 200 })
                .catch(() => null);
              if (shown === "7:00") return shown;
              return page.evaluate(
                () =>
                  (
                    window as unknown as { __quest: { play: () => { clock: string | null } } }
                  ).__quest.play().clock,
              );
            },
            { timeout: 10_000 },
          )
          .toBe("7:00");
        sleepShot = true;
        continue;
      }
      await advance(page);
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      await page.evaluate((name) => (window as unknown as { __quest: Q }).__quest.emit(name), w);
      continue;
    }
    await page.waitForTimeout(120);
  }
  expect(sleepShot).toBe(true);

  // ④ 朝の 札
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-night", "0");
  expect(await plain(page, "time-card-lead")).toBe("次の日の朝");
  expect(await plain(page, "time-card-date")).toBe(`4月1日（${WEEK[day.getDay()]}）`);
  expect(await plain(page, "time-card-time")).toBe("朝7時");
  expect(await plain(page, "time-card-note")).toBe("入社式の日");
  await expect(page.getByTestId("time-card-next")).toBeEnabled({ timeout: 15_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/yoru-4-card-morning.png` });
  // 札の 時刻と 3D の 目覚ましが そろう・カレンダーは 4月1日に めくれて いる
  await expect.poll(async () => (await probes(page)).clock, { timeout: 15000 }).toBe("7:00");
  await expect.poll(async () => (await probes(page)).calendar, { timeout: 15000 }).toBe("4-1");
  await page.getByTestId("time-card-next").click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("night-curtain")).toHaveCount(0);

  // ⑤ 明るい 部屋で 目覚まし
  // 「うーん…… 何の 音？」の あと、目覚ましを 止める 待ち
  const until = Date.now() + 30000;
  for (;;) {
    const p = await play(page);
    if (p.waitingFor === "click:alarm") break;
    if (Date.now() > until) throw new Error("目覚ましの 待ちに ならない");
    if (p.line) await advance(page);
    await page.waitForTimeout(150);
  }
  expect((await probes(page)).clock).toBe("7:00");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/yoru-5-wake.png` });
  expect(errors).toEqual([]);
});
