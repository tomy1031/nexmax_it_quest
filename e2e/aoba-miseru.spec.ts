import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fixtureUser } from "../scripts/playwright_auth_fixture.mjs";
import { openStage, passListening, passWordPreview } from "./helpers";

/**
 * 仕事「Aoba：ページを 見せる」（docs/design/26_ページを見せる.md）を 通す。
 * 1. 何も 聞けて いない 学生（キー 無し・パソコン）: 空いた ページ → 聞いて 直す →「うーん」を 見のがす → 社長が 帰る →
 *    画面を 開き直しても 直した 所が 残る → もう 一度 聞く → OK → 奥田さん。
 * 2. 半分 聞けた 学生（キー 無し・スマホの 縦）。
 * 3. 全部 聞けた 学生（スマホの 横。AI は にせの 相手: ページ直しの 関数・社長の 声）。
 * 社長の 反応が 3人で ちがう ことも 見る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** ふりがな（rt）を のぞいた 字。 */
const plain = (page: Page, testid: string) =>
  page
    .getByTestId(testid)
    .first()
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll("rt, rp").forEach((x) => x.remove());
      return (c.textContent ?? "").replace(/\s+/g, "");
    });
const expectTalk = async (page: Page, text: string) => {
  await expect
    .poll(() => plain(page, "miseru-talk"), { timeout: 30_000 })
    .toContain(text.replace(/\s+/g, ""));
  await talked(page);
};

/** 社長が 話しおわる まで 待つ。 */
const talked = (page: Page) =>
  expect(page.getByTestId("miseru-talk")).toHaveAttribute("data-playing", "false", {
    timeout: 30_000,
  });

const STAGE3_SAVE_KEY = `nexmax-it-quest:team-save:stage3:${fixtureUser.id}:aoba-kickoff`;

async function open(page: Page, facts: string[]) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(
    ([key, ids, me]) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
      );
      const raw = localStorage.getItem("nexmax-it-quest:game");
      const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
      g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
      localStorage.setItem(
        key as string,
        JSON.stringify({
          opened: Object.fromEntries((ids as string[]).map((id) => [id, { by: me, q: "q" }])),
          undecided: ["photo"],
        }),
      );
    },
    [STAGE3_SAVE_KEY, facts, fixtureUser.id] as const,
  );
  await openStage(page, "/stage/aoba-miseru?fast=1");
}

/** 台本を、つぎの パネル（id:mode）まで 進める。 */
async function until(page: Page, want: string, shot?: string) {
  let n = 0;
  const seen = new Set<string>();
  for (let i = 0; i < 700; i += 1) {
    const s = await play(page);
    if (s.wordPreview) {
      await passWordPreview(page);
      continue;
    }
    if (s.wordCheck) {
      await quest(page, "closeWords");
      continue;
    }
    if (s.panel) {
      if (`${s.panel.id}:${s.panel.mode ?? ""}` === want) return;
      await page.waitForTimeout(100);
      continue;
    }
    if (s.waitingFor) {
      if (shot && !seen.has(s.waitingFor)) {
        seen.add(s.waitingFor);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${shot}-wait-${s.waitingFor.slice(6)}.png` });
      }
      await quest(page, "emit", s.waitingFor);
    } else if (s.line) {
      if (shot && !seen.has(s.line.text)) {
        seen.add(s.line.text);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/${shot}-say-${String((n += 1)).padStart(2, "0")}.png`,
        });
      }
      await quest(page, "advance");
    }
    await page.waitForTimeout(60);
  }
  throw new Error(`${want} まで 進めない: ${JSON.stringify(await play(page))}`);
}

const shoot = async (page: Page, name: string, ms = 1800) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const tab = (page: Page, id: string) => page.getByTestId(`miseru-tab-${id}`).click();
async function say(page: Page, text: string) {
  if (await page.getByTestId("miseru-mode-shacho").count())
    await page.getByTestId("miseru-mode-shacho").click();
  await page.getByTestId("miseru-say-input").fill(text);
  await page.getByTestId("miseru-say-send").click();
}
async function fix(page: Page, text: string) {
  await page.getByTestId("miseru-mode-ai").click();
  await page.getByTestId("miseru-ask-input").fill(text);
  await page.getByTestId("miseru-ask-send").click();
}
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:miseru") ?? "{}").state);

/** 第3章（奥田さんの ページ）→ 修了証。 */
async function kurabe(page: Page, shot: string, reason: string) {
  await until(page, "miseru:kurabe", shot);
  await shoot(page, `${shot}-7-kurabe`);
  await tab(page, "cond");
  await say(page, "どうして、給料を 下に しましたか。");
  await expectTalk(page, "だから、給料は その 下です。");
  await shoot(page, `${shot}-7-kurabe-kiku`);
  await page.getByTestId("miseru-next-kiku").click();
  await expectTalk(page, "どうして こう しましたか。");
  await say(page, "はい。");
  await expectTalk(page, "見た 人は、どう 思いますか。");
  await say(page, reason);
  await expectTalk(page, "よく 分かりました。");
  await shoot(page, `${shot}-7-kurabe-riyu`);
  await page.getByTestId("miseru-next-riyu").click();
  await shoot(page, `${shot}-7-kurabe-mane`);
}

test.describe("Aoba：ページを 見せる", () => {
  test.describe.configure({ timeout: 600_000 });
  test.use({ actionTimeout: 30_000 });

  test("何も 聞けて いない 学生: 聞いて 直す・「うーん」を 見のがしても 続きから・キー 無し", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, []);
    await until(page, "miseru:tsutaeru", "miseru-a");
    // 第1章: メモは 色だけ
    await expect(page.getByTestId("miseru-memos").locator("button")).toHaveCount(1);
    await shoot(page, "miseru-a-1-tsutaeru");
    await page.getByTestId("miseru-memo-design").click();
    await expect(page.getByTestId("miseru-memo-design")).toHaveAttribute("data-given", "true");
    await shoot(page, "miseru-a-1-tsutaeru-iro");
    await page.getByTestId("miseru-go").click();

    // 第2章: 空いた ページを 見せる
    await until(page, "miseru:miseru", "miseru-a-2");
    await expectTalk(page, "うーん、分かりました。");
    await expect(page.getByTestId("miseru-kao")).toBeVisible();
    await shoot(page, "miseru-a-3-kao", 100);
    await shoot(page, "miseru-a-3-top", 3000);
    await tab(page, "jobs");
    await expectTalk(page, "まだ 空いて いますね。");
    await shoot(page, "miseru-a-3-jobs");
    // ぼんやりした 聞き方では、新しい 話は 出ない
    await say(page, "どうですか。");
    await expectTalk(page, "いいと 思います。");
    expect((await saved(page)).heard).toEqual(["design"]);
    await say(page, "どんな 仕事ですか。");
    await expectTalk(page, "茶道を 教えます");
    for (const id of ["job1", "job2"]) {
      const memo = page.getByTestId(`miseru-memo-${id}`);
      if (!(await memo.count())) await say(page, "店長は どんな 仕事を しますか。");
      await talked(page);
      await memo.click();
      await talked(page);
    }
    await shoot(page, "miseru-a-3-jobs-naosu");
    await tab(page, "cond");
    await expectTalk(page, "まだ 空いて いますね。");
    for (const q of [
      "給料は いくらですか。",
      "どんな 人が ほしいですか。",
      "いつから 働きますか。",
    ]) {
      await say(page, q);
      await talked(page);
    }
    for (const id of ["pay", "cond", "start"]) {
      await page.getByTestId(`miseru-memo-${id}`).click();
      await talked(page);
    }
    await shoot(page, "miseru-a-3-cond");
    await tab(page, "look");
    await talked(page);
    await tab(page, "apply");
    await expectTalk(page, "どこで 仕事を さがしますか。");
    await shoot(page, "miseru-a-3-apply");
    await say(page, "学生は テレグラムで さがします。");
    await expectTalk(page, "知りませんでした。");
    await shoot(page, "miseru-a-3-apply-ok");

    // 「うーん」の 所を 残した まま、終わろうと する → 社長は 帰る
    await page.getByTestId("miseru-close").click();
    await expectTalk(page, "ここで、少し 止まりましたね。");
    await shoot(page, "miseru-a-4-kaeru");
    await expect(page.getByTestId("miseru-next-modoru")).toBeVisible();

    // ここで 閉じて、続きから: 直した 所も 送る 所も 残って いる
    const before = await saved(page);
    await openStage(page, "/stage/aoba-miseru?fast=1&from=s02-miseru");
    await until(page, "miseru:miseru");
    await talked(page);
    const after = await saved(page);
    expect(after.page).toEqual(before.page);
    expect(after.heard).toEqual(before.heard);
    await page.getByTestId("miseru-close").click();
    await expect(page.getByTestId("miseru-next-modoru")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("miseru-next-modoru").click();
    await expectTalk(page, "何でしょうか。");
    await shoot(page, "miseru-a-4-modoru");
    await say(page, "どこが 気に なりますか。");
    await expectTalk(page, "仕事の 条件だけに 見えます。");
    await say(page, "学生に、何を 伝えたいですか。");
    await expectTalk(page, "笑顔が 忘れられません。");
    await shoot(page, "miseru-a-5-omoi");
    await fix(page, "笑顔の 話を 入れて ください");
    await talked(page);
    await fix(page, "笑顔の 話を いちばん 上に して ください");
    await expectTalk(page, "私が 言いたかった ことです。");
    await shoot(page, "miseru-a-5-kore");
    await page.getByTestId("miseru-next-kiku").click();

    // その 日の 話を 聞いて 打つ
    await until(page, "listening-lines:aoba-egao");
    await passListening(page, "aoba-egao", { shots: `${SHOTS}/miseru-a-6` });
    await until(page, "miseru:naosu");
    await page.getByTestId("miseru-memo-mata").click();
    await talked(page);
    await shoot(page, "miseru-a-6-mata");
    await page.getByTestId("miseru-close").click();
    await expectTalk(page, "これで お願いします。");
    await shoot(page, "miseru-a-6-ok");
    await page.getByTestId("miseru-next-ok").click();

    await kurabe(page, "miseru-a", "はじめに 笑顔の 話を 見て ほしいからです。");
    await page.locator("[data-testid^=miseru-mane-]").first().click();
    await until(page, "certificate:");
    await expect(page.getByTestId("certificate")).toBeVisible();
    await shoot(page, "miseru-a-8-certificate", 600);
    expect((await saved(page)).wall).toBeTruthy();

    // この あとの ステージの 会社の かべに、自分の ページが 出る
    await openStage(page, "/stage/sekkei?fast=1");
    await passWordPreview(page);
    await shoot(page, "miseru-a-9-kabe", 4000);
  });

  test("半分 聞けた 学生: 自分の 言葉を いちばん 上に 置く・スマホの 縦・キー 無し", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, ["job1", "job2", "pay"]);
    await until(page, "miseru:tsutaeru");
    await shoot(page, "miseru-b-1-tsutaeru");
    for (const id of ["design", "job1", "job2", "pay"])
      await page.getByTestId(`miseru-memo-${id}`).click();
    await page.getByTestId("miseru-own-open").click();
    await page.getByTestId("miseru-own-input").fill("カンボジアで 茶道を 広めよう");
    await page.getByTestId("miseru-own-set").click();
    await shoot(page, "miseru-b-1-tsutaeru-own");
    await page.getByTestId("miseru-go").click();

    await until(page, "miseru:miseru", "miseru-b-2");
    await expectTalk(page, "ソクさんの 言葉ですか。");
    await shoot(page, "miseru-b-3-top");
    await tab(page, "jobs");
    await expectTalk(page, "これで 分かりますね。");
    await shoot(page, "miseru-b-3-jobs");
    await tab(page, "cond");
    await expectTalk(page, "まだ 空いて いますね。");
    await shoot(page, "miseru-b-3-cond");
    await say(page, "応募の 条件は 何ですか。");
    await expectTalk(page, "資格が 要ります。");
    await page.getByTestId("miseru-memo-cond").click();
    await talked(page);
    await say(page, "いつから 働きますか。");
    await expectTalk(page, "8月ごろから");
    await page.getByTestId("miseru-memo-start").click();
    await expectTalk(page, "これで 分かりますね。");
    await tab(page, "look");
    await expectTalk(page, "店と 同じ 色ですね。");
    await say(page, "写真は ありますか。");
    await expectTalk(page, "まだ 相談中です。");
    await shoot(page, "miseru-b-3-look");
    await tab(page, "apply");
    await expectTalk(page, "どこで 仕事を さがしますか。");
    // 分からなくても 進める
    await say(page, "分かりません。");
    await expectTalk(page, "聞いて みて ください。");
    await tab(page, "top");
    await talked(page);
    await say(page, "どうして、カンボジアに 店を 作りますか。");
    await expectTalk(page, "笑顔が 忘れられません。");
    await shoot(page, "miseru-b-4-omoi");
    await page.getByTestId("miseru-memo-why").click();
    await talked(page);
    await fix(page, "笑顔の 話を 上に して");
    await expectTalk(page, "私が 言いたかった ことです。");
    await shoot(page, "miseru-b-4-kore");
    await page.getByTestId("miseru-next-kiku").click();
    await until(page, "listening-lines:aoba-egao");
    await passListening(page, "aoba-egao", { shots: `${SHOTS}/miseru-b-5` });
    await until(page, "miseru:naosu");
    await talked(page);
    // その 日の 話を 聞いた あとなら、その 日の 写真が もらえる
    await say(page, "その 日の 写真は ありますか。");
    await expectTalk(page, "今、送りますね。");
    await page.getByTestId("miseru-memo-photo").click();
    await expectTalk(page, "あの 日の 写真ですね。");
    await shoot(page, "miseru-b-5-shashin");
    await say(page, "これで よろしいですか。");
    await expectTalk(page, "これで お願いします。");
    await page.getByTestId("miseru-next-ok").click();
    await kurabe(page, "miseru-b", "笑顔の 話を 見ると、会って みたく なるからです。");
    await page.getByTestId("miseru-mane-nashi").click();
    await until(page, "certificate:");
  });

  test("全部 聞けた 学生: AIと 声（にせの 相手）・スマホの 横", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await open(page, ["job1", "job2", "pay", "cond", "start", "apply", "heart", "why"]);
    await page.evaluate(() => {
      const w = window as unknown as { __fakeDecision: unknown; __fakeLive: unknown };
      // ページを 直す AI: 決まりでは 読めない 言い方も、関数で 直る。知らない 関数・聞いて いない 話は 使わない
      w.__fakeDecision = {
        edit: [
          [
            { name: "move", args: { target: "story", to: "top" } },
            { name: "delete_everything", args: {} },
          ],
          [{ name: "add", args: { items: ["mata", "uso"] } }],
        ],
      };
      w.__fakeLive = {
        answers: ["あの ころは、何が 好きでしたか。", "友だちは、Facebookで さがします。"],
        tool: "told",
        toolArgs: [{ factId: "uso" }, {}],
        reply: "わたしは 犬が 好きです。",
      };
    });
    await until(page, "miseru:tsutaeru");
    for (const id of ["job1", "job2", "pay", "cond", "start", "apply", "heart", "why", "design"])
      await page.getByTestId(`miseru-memo-${id}`).click();
    await shoot(page, "miseru-c-1-tsutaeru");
    // AI は 思いの 話を 下に 小さく 置く
    expect((await saved(page)).page.storyAt).not.toBe("top");
    await page
      .getByTestId("miseru-ask-input")
      .fill("あれを、みんなが はじめに 見る 所へ お願いします。");
    await page.getByTestId("miseru-ask-send").click();
    await expect.poll(async () => (await saved(page)).page.storyAt).toBe("top");
    await page.getByTestId("miseru-ask-input").fill("犬の 話も お願いします。");
    await page.getByTestId("miseru-ask-send").click();
    await expect.poll(() => plain(page, "miseru-ai")).toContain("まだ聞いていません");
    expect((await saved(page)).page.given).not.toContain("mata");
    await page.getByTestId("miseru-go").click();

    await until(page, "miseru:miseru", "miseru-c-2");
    await expectTalk(page, "覚えて いて くれたんですね。");
    await shoot(page, "miseru-c-3-top");
    // 笑顔の 話が もう 上に あるので、社長は すぐに つづきを 話す
    await page.getByTestId("miseru-next-kiku").click();
    await until(page, "listening-lines:aoba-egao");
    await passListening(page, "aoba-egao", { shots: `${SHOTS}/miseru-c-5` });
    await until(page, "miseru:naosu");
    await talked(page);
    // 声で 話す: AI が 作った 事実は 出ない・保存に 入らない
    const heard = (await saved(page)).heard;
    await tab(page, "look");
    await expectTalk(page, "店と 同じ 色ですね。");
    await page.getByTestId("miseru-say-voice").click();
    const mic = page.getByTestId("miseru-say-mic");
    await expect(mic).toHaveAttribute("data-mic", "listen");
    await mic.click();
    await mic.click();
    await expectTalk(page, "まだ 決まって いません。");
    expect(await plain(page, "miseru-talk")).not.toContain("犬");
    expect((await saved(page)).heard).toEqual(heard);
    await shoot(page, "miseru-c-6-koe");
    await tab(page, "jobs");
    await expectTalk(page, "これで 分かりますね。");
    await tab(page, "cond");
    await expectTalk(page, "これで 分かりますね。");
    await shoot(page, "miseru-c-6-cond");
    await tab(page, "apply");
    await expectTalk(page, "どこで 仕事を さがしますか。");
    await expect(mic).toHaveAttribute("data-mic", "listen");
    await mic.click();
    await mic.click();
    await expectTalk(page, "知りませんでした。");
    expect((await saved(page)).page.send[0].text).toContain("Facebook");
    await shoot(page, "miseru-c-6-apply");
    await page.getByTestId("miseru-close").click();
    await expectTalk(page, "これで お願いします。");
    await shoot(page, "miseru-c-7-ok");
    await page.getByTestId("miseru-next-ok").click();
    await kurabe(page, "miseru-c", "学生は Facebookで 仕事を さがすからです。");
    await page.getByTestId("miseru-mane-nashi").click();
    await until(page, "certificate:");
  });
});
