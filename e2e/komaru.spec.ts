import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passWordPreview } from "./helpers";
import { komaruResearch, komaruSort, komaruTyped, komaruVoice } from "./komaru-common";

/**
 * 練習の 相手が 困らせる 3つ（docs/design/24_レクチャーの時間.md §11）。
 * 1本目: キーが ある 人（声）で、ミーティングの 練習 → 本番で 予算を 聞く → 社内コンペの 練習。
 * 2本目: スマホの 幅（390×844）で、キーが 無い 人（書く）。面接の 新しい 所も 見る。
 * 最初から 最後までの 道は skillsheet・youken・ido-kikaku・ido-compe の spec で 通す。
 */
const SHOTS = process.env.SHOTS_KOMARU ?? "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  scene?: string;
  line: { who: string; text: string } | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  dream: unknown[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[
        f as string
      ]?.(...(a as string[])),
    [fn, args] as const,
  );

async function start(page: Page, url: string, key: boolean) {
  await page.goto("/");
  await page.evaluate((withKey) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: "low",
          ...(withKey ? { geminiKey: "test-key" } : {}),
        },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    localStorage.setItem(
      "nexmax-it-quest:youken-memo",
      JSON.stringify({
        state: {
          kotoba: {},
          keisanAsk: "",
          kizuki: [],
          shitsumon: {
            nagare: "シフトは、だれが Excelに 入れますか。",
            yosan: "予算は いくらですか。",
          },
        },
        version: 1,
      }),
    );
    if (withKey)
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
  }, key);
  await page.goto(url);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 場面 1つを 進める（until の 画面か 場面に 着いたら おわり）。セリフごとに 写真を 撮る。 */
async function run(page: Page, name: string, voice: boolean, until: (p: Play) => boolean) {
  const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${name}-${n}.png` });
  let n = 0;
  let last = "";
  const deadline = Date.now() + 8 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (until(p)) return;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.panel?.id === "talk") {
      await page.waitForTimeout(400);
      if (voice) await komaruVoice(page, p.panel.mode!, shot);
      else await komaruTyped(page, p.panel.mode!, shot);
    } else if (p.panel?.id === "marine") {
      await komaruSort(page, p.panel.mode!, `${SHOTS}/${name}-${p.panel.mode}`);
    } else if (p.panel) throw new Error(`知らない 画面: ${p.panel.id}`);
    else if (p.line) {
      if (p.line.text !== last) {
        last = p.line.text;
        n += 1;
        await page.waitForTimeout(1500);
        await shot(`line-${String(n).padStart(2, "0")}`);
      }
      await quest(page, "advance");
    } else if (p.dream) {
      await page.waitForTimeout(1200);
      await shot("day");
      await quest(page, "advance");
    } else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(200);
  }
  throw new Error("時間切れ");
}

const clientLines = (page: Page) =>
  page.getByTestId("meeting-log").evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return (c.textContent ?? "").replace(/\s+/g, "");
  });

test("キーが ある 人: 練習で 困る → 分ける → もう 1回 → 本番で 沢田部長が 答える", async ({
  page,
}) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page, "/stage/youken?fast=1&from=s04b-renshu", true);
  await run(page, "pc-mtg", true, (p) => p.sectionId === "s05-meeting");
  await run(page, "pc-mtg-honban", true, (p) => p.panel?.id === "meeting");
  await page.getByTestId("meeting-lesson-go").click();
  for (let i = 0; i < 3; i += 1) {
    await page.getByTestId("meeting-quiz-good").click();
    await page.getByTestId("meeting-quiz-next").click();
  }
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["予算はいくらですか。", "沢田部長、いつから使いますか。"],
      reply: "はい",
    };
  });
  await page.getByTestId("meeting-start").click();
  for (const n of [1, 3]) {
    const mic = page.getByTestId("meeting-mic");
    await expect(mic).toHaveAttribute("data-mic", /listen|partner/);
    await page.waitForTimeout(1000);
    await mic.click();
    await page.waitForTimeout(300);
    await mic.click();
    await expect(page.getByTestId("meeting-feedback")).toHaveCount(n);
  }
  await page.screenshot({ path: `${SHOTS}/pc-mtg-honban-asked.png` });
  const log = await clientLines(page);
  expect(log).toContain(
    "森本さんそれは、部長の沢田がお答えします。沢田部長予算は3,000,000円までです。",
  );
  expect(log).toContain("名前を呼んで聞けました！");

  await start(page, "/stage/ido-kikaku?fast=1&from=s04-renshu", true);
  await run(page, "pc-compe", true, (p) => p.panel?.id === "certificate");
  expect(errors).toEqual([]);
});

test("スマホの 幅・キーが 無い 人: 新しい 所を 書いて 進む", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  const shot = (n: string) => page.screenshot({ path: `${SHOTS}/sp-ses-${n}.png` });
  await start(page, "/stage/skillsheet?fast=1&from=s04-renshu", false);
  await passWordPreview(page);
  for (const [mode, text] of [
    ["mensetsu-renshu-kaisha", "いいえ、知りません。"],
    ["mensetsu-renshu-mou", "大きい モールの 会社です。"],
  ] as const) {
    await quest(page, "openPanel", "talk", mode);
    await expect(page.getByTestId("talk-write")).toBeVisible();
    await page.waitForTimeout(500);
    await shot(`${mode}-1`);
    await page.getByTestId("talk-write-input").fill(text);
    await page.getByTestId("talk-write-check").click();
    await expect(page.getByTestId("talk-write-ok")).toBeVisible();
    await shot(`${mode}-2`);
    await page.getByTestId("talk-write-next").click();
    if (mode === "mensetsu-renshu-kaisha") {
      await quest(page, "openPanel", "research", "neon");
      await komaruResearch(page, shot);
    }
  }
  await start(page, "/stage/youken?fast=1&from=s04b-renshu", false);
  await run(page, "sp-mtg", false, (p) => p.sectionId === "s05-meeting");
  await start(page, "/stage/ido-kikaku?fast=1&from=s04-renshu", false);
  await run(page, "sp-compe", false, (p) => p.panel?.id === "certificate");
  expect(errors).toEqual([]);
});
