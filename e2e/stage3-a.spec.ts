import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, micReady, tapMic } from "./helpers";
import {
  expectWordsDone,
  fakeLive,
  PARTNER,
  play,
  runStage3,
  setupStage3,
  SHOTS,
} from "./stage3-common";

/**
 * ステージ3 その1: ステージ選択の かぎ → 配属・朝礼・NMChat・イシュー・下調べ（s01）→ チームを 選ぶ・
 * 山本社長に あいさつ（1回 まちがえる）・おじぎ・席（s02）。リスニングの 場面（s03）に 入ったら 止める。
 * つづきは e2e/stage3-b.spec.ts（s03 から 修了証まで）。部品は e2e/stage3-common.ts。
 */
test("ステージ3 その1: 配属から 山本社長に あいさつして 席に 座るまで", async ({ page }) => {
  // 日本の 3D 素材に 置きかえた 場面は、CI の 遅い 機械で 前の 2倍 ほど かかる（2026-12-12。確かめる 中身は 同じ）
  test.setTimeout(38 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setupStage3(page);

  // ステージ選択（SES の 面接を クリアする 前は 3は 開かない。開発の ?unlock=1 で 開く）
  await page.goto("/stages");
  await enterPlanetArea(page, "aoba");
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage-card-3")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("stage3-start")).toBeDisabled();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/s3-stages-locked.png` });
  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "aoba");
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage3-start")).toBeEnabled();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/s3-stages-unlocked.png` });

  await page.goto("/stage/stage3?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // 朝礼の 報告を 声で 言う 会話は、声の 相手が いる 時だけ 出る。始めから にせの 相手を 置く
  await fakeLive(page, []);
  // 遅い 機械（CI）で 6分ほど。持ち時間は その 2倍
  const log = await runStage3(page, { stopAt: "s03-listen", minutes: 36 });

  expect(log.sections).toEqual(["s01-haizoku", "s01-taki", "s01-chizu", "s01-shirabe", "s02-team"]);
  // 場面の 画面を 1つも 飛ばして いない
  expect(log.panels).toEqual([
    "wrap-report:chorei-standup",
    "talk:chorei-standup",
    "taki:play",
    "taki:map",
    "nmchat:aoba-project",
    "tickets:aoba-take",
    "tickets:aoba-late",
    "research:aoba",
    "team:",
    "talk:yamamoto-greet",
  ]);
  expect(log.greetWrong).toBe(true);
  expect(log.standupRetry).toBe(true);
  await expectWordsDone(page, log.words);

  // メモと チームと 進み具合が 残って いる（その2は これを 前の 場面の 結果として 使う）
  const memos = (await play(page)).memos.map((m) => m.id);
  expect(memos).toEqual(expect.arrayContaining(["aoba-job", "aoba-site"]));
  const saved = await page.evaluate(() => ({
    team: JSON.parse(localStorage.getItem("nexmax-it-quest:team") ?? "{}").state?.members as
      { id: string; name: string }[] | undefined,
    done: JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state?.stages?.stage3
      ?.done as string[] | undefined,
  }));
  expect(saved.team?.map((m) => m.id)).toContain(PARTNER.id);
  expect(saved.team?.find((m) => m.id === PARTNER.id)?.name).toBe(PARTNER.name);
  expect(saved.done).toEqual(
    expect.arrayContaining(["s01-haizoku", "s01-taki", "s01-chizu", "s01-shirabe", "s02-team"]),
  );
  expect(errors).toEqual([]);
});

test("Gemini の キーが 無いときは、朝礼の 報告を 声で 言う 会話を 出さずに 先へ 進む", async ({
  page,
}) => {
  // 声の 判定は 上の テスト（にせの 相手）で 見る。ここは キーも にせの 相手も 無い ときだけ
  await setupStage3(page);
  await page.goto("/stage/stage3?fast=1");
  await page.waitForFunction(
    () => Boolean((window as unknown as { __quest?: unknown }).__quest),
    undefined,
    {
      timeout: 120000,
    },
  );
  const openTalk = (mode: string) =>
    page.evaluate(
      (m) =>
        (
          window as unknown as { __quest: { openPanel: (id: string, mode?: string) => void } }
        ).__quest.openPanel("talk", m),
      mode,
    );
  await openTalk("chorei-standup");
  await expect.poll(async () => (await play(page)).panel, { timeout: 5000 }).toBeNull();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  // 見本なしの 相談も、キーが 無い ときは 出ない（見本なしは キーが ある 人だけ）
  await openTalk("aoba-soudan");
  await expect.poll(async () => (await play(page)).panel, { timeout: 5000 }).toBeNull();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  // ほかの 声の 会話（optional で ない）は、今までどおり 出る
  await openTalk("yamamoto-close");
  await expect(page.getByTestId("talk-panel")).toBeVisible();
  // キーが 無い ときは「見本なしで 話す」は 出ない（今の 形だけ）
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
});

/** 声の 会話を 台本の 外から 開く（開発の 道具 window.__quest.openPanel）。 */
async function openTalkPanel(page: Page, mode: string) {
  await page.evaluate(
    (m) =>
      (
        window as unknown as { __quest: { openPanel: (id: string, mode?: string) => void } }
      ).__quest.openPanel("talk", m),
    mode,
  );
}

/**
 * 声の 会話を、会話が おわる（「つぎへ」が 出る）まで 進める。言うたびに 写真を とる。
 * 言う 前に 出て いた 相手の 質問（ふりがなを 除いた 字）を 返す（数が 往復の 数）。
 */
async function talkUntilDone(page: Page, shot: string): Promise<string[]> {
  const mic = page.getByTestId("talk-mic");
  const asks: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    if (await page.getByTestId("talk-next").isVisible()) return asks;
    if (await micReady(mic)) {
      await page.waitForTimeout(300);
      asks.push(
        await page.getByTestId("talk-partner").evaluate((el) => {
          const c = el.cloneNode(true) as HTMLElement;
          c.querySelectorAll("rt").forEach((r) => r.remove());
          return (c.lastElementChild?.textContent ?? "").replace(/\s/g, "");
        }),
      );
      await page.screenshot({ path: `${SHOTS}/${shot}-${asks.length}-ask.png` });
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
      await page.waitForTimeout(900);
    }
  }
  return asks;
}

async function openStage3(page: Page) {
  await setupStage3(page);
  await page.goto("/stage/stage3?fast=1");
  await page.waitForFunction(
    () => Boolean((window as unknown as { __quest?: unknown }).__quest),
    undefined,
    { timeout: 120000 },
  );
}

test("見本なしで 話す（上級）: 先輩が 答えに 合わせて もう1つ 聞き、見本なしの 相談も 出る", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openStage3(page);

  // 朝礼の 報告: 作り物の 答えで 2往復（報告 → 先輩の もう1つの 質問 → 答え）→ おわる
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: [
        "昨日はテストでバグを見つけました。今日はAobaのサイトを調べます。困っていることはありません。",
        "12時ごろ終わります。",
      ],
    };
  });
  await openTalkPanel(page, "chorei-standup");
  await expect(page.getByTestId("talk-deep-start")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s3-deep-01-choose.png` });
  await page.getByTestId("talk-deep-start").click();
  await expect(page.getByTestId("talk-deep")).toBeVisible({ timeout: 10000 });
  // 見本の 文は 出ない（話す ことの 名前だけ）
  await expect(page.getByTestId("talk-line")).toHaveCount(0);
  await expect(page.getByTestId("talk-deep-points")).toBeVisible();
  const asks = await talkUntilDone(page, "s3-deep-standup");
  // 先輩の もう1つの 質問は、答え（調べます）に 合わせた もの（困って いる ことは もう 言ったので 聞かない）
  expect(asks).toEqual(["では、ソクさん、報告をどうぞ。", "それは何時ごろ終わりそうですか。"]);
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/s3-deep-02-standup-done.png` });
  await page.getByTestId("talk-next").click();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  // 見本なしを えらんだ 人には、この あとの 見本なしの 相談（台本の ifVar "deep"）が 出る
  await expect.poll(async () => (await play(page)).vars?.deep).toBe("1");

  // 見本なしの 相談（下調べの あと）: はじめから 見本なし。3往復で おわる
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: [
        "新しい店のことを聞きたいです。",
        "いいえ、サイトに書いてありました。給料を聞きます。",
        "給料はいくらですか。",
      ],
    };
  });
  await openTalkPanel(page, "aoba-soudan");
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
  await page.getByTestId("talk-start").click();
  await expect(page.getByTestId("talk-deep")).toBeVisible({ timeout: 10000 });
  const soudanAsks = await talkUntilDone(page, "s3-deep-soudan");
  // 店の ことを 聞きたい → サイトに 書いて ありましたか → どうして（3往復）
  expect(soudanAsks).toEqual([
    "下調べ、おつかれさまです。山本社長に何を聞きたいですか。",
    "それはサイトに書いてありましたか。",
    "どうしてそれを聞きたいですか。",
  ]);
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/s3-deep-03-soudan-done.png` });
  await page.getByTestId("talk-next").click();
  expect(errors).toEqual([]);
});

test("見本なしの 会話に つながらない ときは、見本の ある 今の 形に もどる", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  await openStage3(page);
  // 1回だけ つながらない 作り物の 相手
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["昨日はテストでバグを見つけました"],
      fail: "network",
    };
  });
  await openTalkPanel(page, "chorei-standup");
  await page.getByTestId("talk-deep-start").click();
  await expect(page.getByTestId("talk-fallback")).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/s3-deep-04-fallback.png` });
  await page.getByTestId("talk-start").click();
  // 今の 形（見本の 文が 出る・見本なしの 印は 出ない）
  await expect(page.getByTestId("talk-line")).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("talk-deep")).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/s3-deep-05-fallback-basic.png` });
});
