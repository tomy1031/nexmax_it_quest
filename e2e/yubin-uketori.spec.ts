import { expect, test, type Page } from "@playwright/test";
import { play, quest, runLife, SHOTS, startStage, stuckTell, voiceTell } from "./life-common";

/**
 * 不在票の ステージの 最後「置き配」（docs/design/08_ランチと飲み会.md §5-7）。
 * 置く 所 → 配達の 人への メモ → 紙の 番号 → 宅配ボックス → 荷物 → 修了証。
 * 1本目は キーの 無い 人が 書く 道、2本目は 声の 道と、3回 伝わらない ときの 見本。前の 3場面は e2e/yubin.spec.ts。
 */
const TELL = {
  ng: {
    riyu: "昼は 仕事で いません。",
    doko: "宅配ボックスです。",
    ippai: "いっぱいの ときは、また 来て ください。",
  },
  ok: {
    riyu: "昼は 会社に います。",
    doko: "宅配ボックスに 入れて ください。",
    ippai: "いっぱいの ときは、電話して ください。",
  },
};

const key = (page: Page, k: string) => quest(page, "emit", `click:key-${k}`);

/** 宅配ボックスの 番号を 打つ（1回目は ボックス番号、2回目は 暗証番号を まちがえる。最後は パソコンの キーで 打つ）。 */
async function openBox(page: Page): Promise<void> {
  const ng = async (keys: string[], text: string, shot: string) => {
    for (const k of keys) await key(page, k);
    await expect.poll(async () => (await play(page)).verdict?.text ?? "").toContain(text);
    await page.screenshot({ path: `${SHOTS}/${shot}.png` });
    await quest(page, "advance");
    await expect.poll(async () => (await play(page)).waitingFor).toBe("box-ok");
  };
  await ng(["5", "ok"], "ボックス番号が ちがいます", "yubin-box-ng-no");
  await ng(["3", "ok", "1", "2", "3", "4", "ok"], "暗証番号が ちがいます", "yubin-box-ng-pin");
  for (const k of "4826") await page.keyboard.press(k);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/yubin-box-pin.png` });
  await key(page, "ok");
  await expect.poll(async () => (await play(page)).waitingFor).not.toBe("box-ok");
}

test("置き配を 最後まで 通す", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/yubin?fast=1&from=s06-okihai");
  await page.setViewportSize({ width: 1280, height: 720 });
  let iriguchi = false;
  const r = await runLife(page, {
    id: "yubin",
    tell: TELL,
    act: async (w) => {
      // ほかの 所を えらぶと、言葉が 返って、また えらべる（不正解に しない）
      if (w === "click:oki-box" && !iriguchi) {
        iriguchi = true;
        await quest(page, "emit", "click:oki-iriguchi");
        await expect.poll(async () => (await play(page)).line?.text ?? "").toContain("入口は");
        expect((await play(page)).verdict).toBeNull();
        await page.screenshot({ path: `${SHOTS}/yubin-oki-iriguchi.png` });
        return true;
      }
      if (w !== "box-ok") return false;
      await openBox(page);
      return true;
    },
    lines: {
      "昼に 届きます": "okihai-phone",
      "4つ あります": "okihai-zenbu",
      "番号が 2つ": "okihai-kami",
      開きました: "okihai-tobira",
      "届いて いました": "okihai-hon",
    },
  });
  expect(r.panels).toEqual(["tsutaeru:yubin-okihai", "certificate"]);
  expect(r.tips).toEqual(["okihai"]);
  expect(errors).toEqual([]);
});

test("配達の 人への メモ: 声で 言う・3回 伝わらない ときは 見本で 進める", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  await startStage(page, "/stage/yubin?fast=1&from=s06-okihai");
  await page.setViewportSize({ width: 1280, height: 720 });
  await voiceTell(page, "yubin-okihai", {
    ng: "ひるは しごとです",
    ok: "ひるは しごとで いません たくはいぼっくすに いれて ください いっぱいの ときは また きて ください",
  });
  await stuckTell(page, "yubin-okihai", { riyu: "はい", doko: "はい", ippai: "はい" });
  expect((await play(page)).panel).toBeNull();
});
