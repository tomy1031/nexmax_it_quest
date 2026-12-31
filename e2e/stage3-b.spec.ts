import { expect, test } from "@playwright/test";
import { STAGE_TEST_TIMEOUT, STAGE_TIME } from "./helpers";
import { expectWordsDone, PARTNER, runStage3, setupStage3 } from "./stage3-common";

/**
 * ステージ3 その2: リスニングの 場面（s03）から 始めて、コツの 5問 → 質問（2人で 交代）→ お礼 → おじぎ →
 * 報告 → お客さまへの メール（不合格 → 合格・返事。docs/design/09_チケットと朝礼.md §6）→ 修了証 → ステージ選択で「クリア」まで。
 * 前の 場面（e2e/stage3-a.spec.ts）で 決まる もの:
 * - チーム: a で 選ぶ 2人（自分＋ソピア）を、端末の 保存（nexmax-it-quest:team）に 入れて おく（a は 同じ 保存が 残る ことを 確かめる）
 * - メモ「Aobaの 仕事」「サイトで 分かった こと」: 途中から 始めると 台本が 先に 入れる（src/stages/runner.ts）
 */
test("ステージ3 その2: リスニングから 修了証まで（チームは 2人）", async ({ page }) => {
  // 日本の 3D 素材に 置きかえた 場面は、CI の 遅い 機械で 前の 2倍 ほど かかる（2026-12-12。確かめる 中身は 同じ）
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setupStage3(page);
  await page.evaluate((partner) => {
    localStorage.setItem(
      "nexmax-it-quest:team",
      JSON.stringify({
        state: {
          members: [
            { id: "local:me", name: "ソク", db: false, gender: "male", avatar: null },
            { id: partner.id, name: partner.name, db: true, gender: "female", avatar: null },
          ],
        },
        version: 1,
      }),
    );
  }, PARTNER);

  await page.goto("/stage/stage3?fast=1&from=s03-listen");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // 遅い 機械（CI）で 7分ほど。持ち時間は その 2倍
  const log = await runStage3(page, { minutes: STAGE_TIME / 60_000 });

  expect(log.sections).toEqual(["s03-listen", "s04-question"]);
  // 場面の 画面を 1つも 飛ばして いない
  expect(log.panels).toEqual([
    "listening:aoba-kickoff",
    "meeting:aoba-kickoff",
    "talk:yamamoto-close",
    "wrap-report:stage3-meeting",
    "mail:yamamoto-thanks",
    "certificate:",
  ]);
  await expectWordsDone(page, log.words);
  expect(errors).toEqual([]);
});
