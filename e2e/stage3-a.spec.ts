import { expect, test } from "@playwright/test";
import { expectWordsDone, PARTNER, play, runStage3, setupStage3, SHOTS } from "./stage3-common";

/**
 * ステージ3 その1: ステージ選択の かぎ → 配属・朝礼・NMChat・イシュー・下調べ（s01）→ チームを 選ぶ・
 * 山本社長に あいさつ（1回 まちがえる）・おじぎ・席（s02）。リスニングの 場面（s03）に 入ったら 止める。
 * つづきは e2e/stage3-b.spec.ts（s03 から 修了証まで）。部品は e2e/stage3-common.ts。
 */
test("ステージ3 その1: 配属から 山本社長に あいさつして 席に 座るまで", async ({ page }) => {
  test.setTimeout(14 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setupStage3(page);

  // ステージ選択（ステージ2を クリアする 前は 3は 開かない。開発の ?unlock=1 で 開く）
  await page.goto("/stages");
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage-card-3")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("stage3-start")).toBeDisabled();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/s3-stages-locked.png` });
  await page.goto("/stages?unlock=1");
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage3-start")).toBeEnabled();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/s3-stages-unlocked.png` });

  await page.goto("/stage/stage3?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // 遅い 機械（CI）で 6分ほど。持ち時間は その 2倍
  const log = await runStage3(page, { stopAt: "s03-listen", minutes: 12 });

  expect(log.sections).toEqual(["s01-haizoku", "s02-team"]);
  // 場面の 画面を 1つも 飛ばして いない
  expect(log.panels).toEqual([
    "talk:morning",
    "talk:chorei",
    "wrap-report:chorei-standup",
    "talk:chorei-standup",
    "nmchat:aoba-project",
    "tickets:aoba-take",
    "tickets:aoba-late",
    "research:aoba",
    "tickets:aoba-done",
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
  expect(saved.done).toEqual(expect.arrayContaining(["s01-haizoku", "s02-team"]));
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
  // ほかの 声の 会話（optional で ない）は、今までどおり 出る
  await openTalk("chorei");
  await expect(page.getByTestId("talk-panel")).toBeVisible();
});
