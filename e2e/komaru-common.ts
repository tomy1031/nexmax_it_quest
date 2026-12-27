import { expect, type Page } from "@playwright/test";
import { sort } from "./marine-common";

/**
 * 練習の 相手が 困らせる 所（docs/design/24_レクチャーの時間.md §11）を 通す 共通の 手順。
 * 答えは 1つの 質問に いくつでも（はじめの 物は 足りない 答え。さいごの 物で 進む）。
 */
export const KOMARU_ANSWERS: Record<string, string[][]> = {
  "panya-kakunin": [
    ["パンを たくさん 作ります。", "何個 売れるか 分からなくて、困って いるんですね。"],
    ["作る 数が 知りたいんですね。"],
    ["明日の 天気と 売れた 数が 出る 画面です。"],
  ],
  "mtg-renshu": [["シフトは、だれが 作りますか。"], ["予算は 高いです。", "予算は いくらですか。"]],
  "mtg-renshu-mou": [["予算は いくらですか。", "沢田部長に お聞きします。予算は いくらですか。"]],
  "compe-renshu": [["1583年、豊臣秀吉が 城を 作り始めました。"], ["えっと、分かりません。"]],
  "compe-renshu-mou": [
    ["はい、本当です。", "事実の カードで 調べました。"],
    ["分かりません。", "歴史が 好きな 人は、楽しいと 思います。"],
  ],
};

type Shot = (name: string) => Promise<unknown>;

/** キーが 無い 人: 書いて 答える。 */
export async function komaruTyped(page: Page, mode: string, shot: Shot) {
  await page.getByTestId("talk-typed-start").click();
  await expect(page.getByTestId("talk-typed-input")).toBeVisible();
  await page.waitForTimeout(300);
  await shot(`${mode}-1`);
  for (const [i, tries] of KOMARU_ANSWERS[mode]!.entries())
    for (const [k, text] of tries.entries()) {
      await page.getByTestId("talk-typed-input").fill(text);
      await page.getByTestId("talk-typed-check").click();
      await page.waitForTimeout(400);
      if (k < tries.length - 1) {
        await expect(page.getByTestId("talk-retry")).toBeVisible();
        await shot(`${mode}-${i + 1}-retry`);
      }
    }
  await expect(page.getByTestId("talk-next")).toBeVisible();
  await shot(`${mode}-end`);
  await page.getByTestId("talk-next").click();
}

/** キーが ある 人: 声で 答える（__fakeLive が 聞きとった ことに する）。 */
export async function komaruVoice(page: Page, mode: string, shot: Shot) {
  await page.evaluate((a) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
  }, KOMARU_ANSWERS[mode]!.flat());
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    if ((await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false))) {
      await mic.click();
      await page.waitForTimeout(250);
      await mic.click();
      await page.waitForTimeout(700);
    }
  }
  await shot(`${mode}-voice-end`);
  await page.getByTestId("talk-next").click();
}

/** カードを 2つに 分ける（1回 まちがえる）。 */
export const komaruSort = (page: Page, shotPath?: string) =>
  sort(page, "shirabeta", "wakeru", { kirei: "shirabeta" }, shotPath);

/** 会社の サイトを 見て、3つの 答えの 文を 押す（はじめに 1回 まちがえる）。 */
export async function komaruResearch(page: Page, shot: Shot) {
  await expect(page.getByTestId("research")).toBeVisible();
  await page.waitForTimeout(400);
  await shot("research-1");
  await page.getByTestId("research-block-honsha").click();
  await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("research-block-mall").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "1");
  await page.getByTestId("research-page-mise").click();
  await page.getByTestId("research-block-pp").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "2");
  await page.getByTestId("research-page-service").click();
  await page.getByTestId("research-block-point").click();
  await expect(page.getByTestId("research-done")).toBeVisible();
  await shot("research-2-done");
  await page.getByTestId("research-close").click();
}
