import { expect, test, type Page } from "@playwright/test";
import { runKurashi } from "./kurashi-common";

/**
 * 日本の 生活「台風が 来る」（docs/design/25_生活のステージ2.md §4）。
 * 1本目は キーの 無い 人（先輩に 書いて 聞く）で 最初から 修了証まで。2本目は 先輩に 声で 聞く 場面だけ。
 */
const shot = (page: Page, n: string) => page.screenshot({ path: `e2e-screens/taifu-p-${n}.png` });

async function tellWrite(page: Page) {
  await shot(page, "tell-0");
  await page.getByTestId("tsutaeru-way-write").click();
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page.getByTestId("tsutaeru-input-nani").fill("あした、電車が 止まる かもしれません。");
  await page.getByTestId("tsutaeru-input-kiku").fill("家です。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("tsutaeru-input-kiku").fill("家で 仕事を しても いいですか。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true");
  await shot(page, "tell-1");
  await page.getByTestId("tsutaeru-next").click();
}

async function tellVoice(page: Page) {
  await page.getByTestId("tsutaeru-way-voice").click();
  const mic = page.getByTestId("tsutaeru-mic");
  await expect(mic).toBeEnabled();
  await expect(mic).toHaveAttribute("data-phase", "listen");
  await mic.click();
  await expect(mic).toHaveAttribute("data-phase", "talking");
  await mic.click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true");
  await shot(page, "voice");
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page) {
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await shot(page, "post-0");
  await page.getByTestId("renraku-post-input-aisatsu").fill("おはよう ございます。");
  await page.getByTestId("renraku-post-input-suru").fill("今日は 家で 仕事を します。");
  await page.getByTestId("renraku-post-input-riyu").fill("はい、そうです。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("renraku-post-input-riyu").fill("理由は、台風で 電車が 止まるからです。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-done")).toBeVisible({ timeout: 20_000 });
  await shot(page, "post-1");
  await page.getByTestId("nmchat-close").click();
}

test("台風を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "taifu",
    whys: { "click:mado": ["taifu-beranda"] },
    panel: async (p, id) => {
      if (id === "tsutaeru") await tellWrite(p);
      else if (id === "nmchat") await post(p);
      else return false;
      return true;
    },
  });
  expect(r.panels).toEqual([
    "listening-lines:taifu-news",
    "kurashi:taifu-level",
    "kurashi:taifu-junbi",
    "kurashi:taifu-kanosei",
    "tsutaeru:taifu-zaitaku",
    "kurashi:taifu-kettei",
    "nmchat:post:taifu-zaitaku",
    "certificate",
  ]);
  expect(r.tips).toEqual(["taifu-safety", "taifu-keikaku"]);
  expect(r.waits).toEqual([
    "click:tv",
    "click:hachi",
    "click:gomibako",
    "click:sao",
    "click:mado",
    "click:kami",
    "click:pc",
  ]);
  expect(r.todos).toEqual([["taifu", true]]);
});

test("台風の 前の 日、先輩に 声で 聞く", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: [
        "ヘンディさん、今 いいですか。あした、電車が 止まる かもしれません。家で 仕事を しても いいですか。",
      ],
    };
  });
  const r = await runKurashi(page, {
    id: "taifu",
    from: "s03-kaisha",
    until: "s03-kaisha",
    panel: async (p, id) => {
      if (id !== "tsutaeru") return false;
      await tellVoice(p);
      return true;
    },
  });
  expect(r.panels).toContain("tsutaeru:taifu-zaitaku");
});
