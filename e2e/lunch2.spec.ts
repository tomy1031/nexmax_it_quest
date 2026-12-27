import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, FOOD_TOTAL, micReady, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活 2「食品サンプルの 店」（docs/design/08_ランチと飲み会.md §2-2）を 最初から 最後まで 通す。
 * ステージ選択の「生活 2」→ 入口の ケースの サンプル（3D）を 押して 料理を 選ぶ（ナポリタン）
 * → 声で「これを ください。」と 注文する → 料理が 来る → 食べながら 話す → 別々に 会計 → 食べ物ずかんに 入って いる。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: { text: string }[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  vars: Record<string, string>;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

const ANSWERS: Record<string, string[]> = {
  "lunch2-call": ["すみません"],
  // 1回目は「ください」が 無い（もう一度に なる）
  "lunch2-order": ["これ", "これをください"],
  "lunch2-eat": ["あまいです", "サンプルと同じですね"],
  "lunch2-pay": ["別々でお願いします"],
};

test("食品サンプルの 店を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(9 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.foods = [];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  // 町の 生活。セキュリティを クリアする 前は 開かない。開発の ?unlock=1 で 開く
  await page.goto("/stages");
  await enterPlanetArea(page, "town1");
  await page.getByTestId("stage-tab-life2").click();
  await expect(page.getByTestId("stage-card-life2")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("lunch2-start")).toBeDisabled();
  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "town1");
  await page.getByTestId("stage-tab-life2").click();
  await expect(page.getByTestId("lunch2-start")).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/lunch2-00-stages.png` });

  await page.goto("/stage/lunch2?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const deadline = Date.now() + 8 * 60 * 1000; // 遅い 機械（CI）で 4分ちかく。持ち時間は その 2倍
  let orderRetry = false;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/lunch2-preview-${p.sectionId}.png` });
      }
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      switch (p.panel.id) {
        case "talk": {
          const mode = p.panel.mode ?? "";
          await page.evaluate((a) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: a,
              reply: "かしこまりました",
            };
          }, ANSWERS[mode] ?? []);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 30; i += 1) {
            await page.waitForTimeout(500);
            // 言い直しの 文は、機械が 遅いと 少し あとに 出る。回る たびに 見る
            if (mode === "lunch2-order" && (await page.getByTestId("talk-retry").isVisible()))
              orderRetry = true;
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
              if (mode === "lunch2-order" && (await page.getByTestId("talk-retry").isVisible()))
                orderRetry = true;
            }
          }
          await page.screenshot({ path: `${SHOTS}/lunch2-talk-${mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "food-serve": {
          // サンプルの 料理は かくさない（すぐ 説明が 出る）
          await expect(page.getByTestId("food-ordered")).toContainText("ナポリタン");
          await expect(page.getByTestId("food-easy")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/lunch2-serve.png` });
          await page.getByTestId("food-serve-next").click();
          break;
        }
        case "food-book": {
          await expect(page.getByTestId("food-book-count")).toHaveText(`1 / ${FOOD_TOTAL}`);
          await expect(page.getByTestId("food-book-napolitan")).toHaveAttribute("data-got", "true");
          await page.screenshot({ path: `${SHOTS}/lunch2-zz-book.png` });
          await page.getByTestId("food-book-done").click();
          await page.waitForURL("**/stages");
          await enterPlanetArea(page, "town1");
          await page.getByTestId("stage-tab-life2").click();
          await expect(page.getByTestId("stage-card-life2")).toContainText("クリア");
          await expect(page.getByTestId("stage-tab-life2")).toHaveAttribute("data-cleared", "true");
          // コンビニ（入社の 日の エリア）は まだ クリアして いない
          expect(
            await page.evaluate(
              () =>
                (
                  window as unknown as {
                    __town: { allSpots: () => { id: string; cleared: boolean }[] };
                  }
                ).__town
                  .allSpots()
                  .find((x) => x.id === "konbini")?.cleared,
            ),
          ).toBe(false);
          await page.screenshot({ path: `${SHOTS}/lunch2-zz-town-map.png` });
          expect(panels).toEqual([
            "talk:lunch2-call",
            "talk:lunch2-order",
            "food-serve:",
            "talk:lunch2-eat",
            "talk:lunch2-pay",
            "food-book:",
          ]);
          expect(orderRetry).toBe(true);
          expect(seen.has("naze-sample")).toBe(true);
          await checkTownGrows(page);
          expect(errors).toEqual([]);
          return;
        }
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/lunch2-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // サンプルを 置く 理由の 予想。どれを 選んでも 進む（○✕は 出ない）
      expect(p.choice.prompt).toBe("どうして、入口に サンプルを 置くと 思いますか。");
      expect(seen.has("naze-sample")).toBe(false);
      seen.add("naze-sample");
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/lunch2-choice.png` });
      await page.getByTestId("choice-0").click();
      await page.waitForTimeout(500);
      expect((await play(page)).verdict).toBeNull();
      await page.screenshot({ path: `${SHOTS}/lunch2-choice-after.png` });
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      // 料理の 名前（%food%）と ヘンディさんの ひとこと（%senpai%）が、画面では 文に なって いる
      if (/%(food|senpai|price)%/.test(text))
        await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/lunch2-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (w === "food:chosen") {
        // ケースの サンプル（3D）を 押すと、名前と 説明の カードが 出る。「ほかも 見る」で もどれる
        await page.waitForTimeout(1500);
        await expect(page.getByTestId("sample-lead")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/lunch2-showcase.png` });
        // 日本の なぜ？: レジの 皿の 印を 押すと カードが 出て、ずかんに 入る。台本は 進まない
        // むらさきの 紙ふぶきと ネクマックス（cheer-why）が 出た 回数を ページの 中で 数える
        await page.evaluate(() => {
          const w = window as unknown as { __whyCheer: number };
          w.__whyCheer = 0;
          new MutationObserver((rs) => {
            for (const r of rs)
              r.addedNodes.forEach((n) => {
                if (n instanceof HTMLElement && n.dataset.testid === "cheer-why") w.__whyCheer += 1;
              });
          }).observe(document.body, { childList: true, subtree: true });
        });
        await quest(page, "emit", "click:why-okane-zara");
        await expect(page.getByTestId("why")).toContainText("皿");
        await expect(page.getByTestId("why-count")).toContainText(/1 \/ \d+/);
        // はじめて 見つけたので、むらさきの 紙ふぶきと ネクマックスが 出て、すぐ 消える（07 の G6）
        await page.waitForFunction(
          () => (window as unknown as { __whyCheer: number }).__whyCheer === 1,
        );
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/lunch2-why-card.png` });
        await page.getByTestId("why-close").click();
        await expect(page.getByTestId("why")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        await expect(page.getByTestId("cheer-why")).toHaveCount(0, { timeout: 20000 });
        await page.getByTestId("hud-menu").click();
        await page.getByTestId("menu-tips").click();
        await expect(page.getByTestId("why-shelf")).toHaveAttribute("data-found", "1");
        await page.screenshot({ path: `${SHOTS}/lunch2-why-shelf.png` });
        await page.getByTestId("why-open-okane-zara").click();
        await expect(page.getByTestId("why")).toBeVisible();
        // もう 見つけた なぜ？を もう一度 開いても、演出は 出ない
        await page.waitForTimeout(300);
        expect(
          await page.evaluate(() => (window as unknown as { __whyCheer: number }).__whyCheer),
        ).toBe(1);
        await page.getByTestId("why-close").click();
        // 「とじる」は、ずかん → 一覧 → 閉じる の 順（2回 押す）
        await page.getByTestId("menu-close").click();
        // メニューの 修了証の たな（07 の E3）。まだ 修了証は ない
        await page.getByTestId("menu-certs").click();
        await expect(page.getByTestId("cert-shelf")).toHaveAttribute("data-got", "0");
        await page.screenshot({ path: `${SHOTS}/lunch2-menu-cert-shelf.png` });
        await page.getByTestId("menu-close").click();
        await page.getByTestId("menu-close").click();
        await expect(page.getByTestId("menu")).toHaveCount(0);
        await quest(page, "emit", "click:sample-ramen");
        await expect(page.getByTestId("sample-name")).toContainText("ラーメン");
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/lunch2-sample-ramen.png` });
        await page.getByTestId("sample-back").click();
        await quest(page, "emit", "click:sample-napolitan");
        await expect(page.getByTestId("sample-easy")).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/lunch2-sample-napolitan.png` });
        await page.getByTestId("sample-choose").click();
        const v = (await play(page)).vars;
        expect(v.foodid).toBe("napolitan");
        expect(v.price).toBe("850");
        continue;
      }
      if (w === "emote:raise") {
        // 店員を 呼ぶ 前に、座った まま 手を あげる
        await page.getByTestId("emote-raise").click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/lunch2-emote-raise.png` });
        await page.waitForTimeout(900);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/lunch2-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

/** ステージカードと 左下の 札が 重ならない（1280×720）。 */
async function checkNoOverlap(page: Page, card: string) {
  const c = await page.getByTestId(card).boundingBox();
  const whys = await page.getByTestId("select-whys").boundingBox();
  expect(c && whys).toBeTruthy();
  expect(whys!.x + whys!.width).toBeLessThanOrEqual(c!.x + 1);
}

/**
 * 町の 地図が 育つ（docs/design/07 の A6・A8・E1・E3。docs/design/00_全体設計.md「町の 地図が 育つ」）。
 * ランチ 2を クリアした ところから 始めて、保存の データを 書きかえて 先の 様子も 見る。
 */
async function checkTownGrows(page: Page) {
  // 全ステージ一覧を開いて A6・E1 を 確かめる（炎アイコンは 2026-12-21 #2 で廃止し星評価に置換）
  await page.getByTestId("toggle-all-list").click();
  await expect(page.getByTestId("town-map")).toBeVisible();
  await expect(page.getByTestId("town-adv-life")).toHaveCount(0);
  await expect(page.getByTestId("town-adv-nomikai")).toHaveCount(0);
  await expect(page.getByTestId("town-adv-life2")).toHaveCount(0);
  await expect(page.getByTestId("town-nexmax-life2")).toBeVisible();
  await expect(page.getByTestId("town-nexmax-konbini")).toHaveCount(0);
  await expect(page.getByTestId("town-map")).toHaveAttribute("data-night", "false");
  await expect(page.getByTestId("town-map")).toHaveAttribute("data-season", "spring");
  await page.getByTestId("town-map-close").click();
  // A8: お店で 見つけた 日本の なぜ？（皿）の 数
  await expect(page.getByTestId("select-whys")).toHaveAttribute("data-found", "1");
  await expect(page.getByTestId("select-whys")).toContainText(/1 \/ \d+/);
  await checkNoOverlap(page, "stage-card-life2");
  // E3: 修了証の たな。サンプルの 店は 修了証が ない（食べ物ずかんが 代わり）ので、まだ 全部「？」
  await page.getByTestId("select-certs").click();
  await expect(page.getByTestId("cert-shelf")).toHaveAttribute("data-got", "0");
  await expect(page.getByTestId("cert-shelf-stage1")).toHaveText("？");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/lunch2-zz-cert-shelf-empty.png` });
  await page.getByTestId("select-certs-close").click();

  // ステージ1と 飲み会の 上級を クリアした ことに する → たなに 修了証が 2まい
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("nexmax-it-quest:game")!);
    const at = "2027-04-01T09:00:00.000Z";
    g.state.stages.stage1 = { cleared: true, clearedAt: at };
    g.state.stages["nomikai-adv"] = { cleared: true, clearedAt: at };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  // 飲み会は 町の 生活1の エリア、ランチは 入社の 日の エリア
  await page.goto("/stages?area=town1");
  await expect(page.getByTestId("town-adv-nomikai")).toHaveCount(0);
  await page.getByTestId("stage-tab-nomikai").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/lunch2-zz-town-map-adv.png` });
  await page.getByTestId("area-tab-join").click();
  await expect(page.getByTestId("town-adv-life")).toHaveCount(0);
  await page.getByTestId("select-certs").click();
  await expect(page.getByTestId("cert-shelf")).toHaveAttribute("data-got", "2");
  await expect(page.getByTestId("cert-shelf-stage2")).toHaveText("？");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/lunch2-zz-cert-shelf.png` });
  await page.getByTestId("cert-shelf-nomikai-adv").click();
  await expect(page.getByTestId("certificate")).toContainText("上級");
  await expect(page.getByTestId("cert-close")).toContainText("もどる");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/lunch2-zz-cert-from-shelf.png` });
  await page.getByTestId("cert-close").click();
  await expect(page.getByTestId("cert-shelf")).toBeVisible();
  await page.getByTestId("select-certs-close").click();
  await expect(page.getByTestId("select-certs-panel")).toHaveCount(0);

  // E1: 全部の 建物を クリアすると 夜に なる
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("nexmax-it-quest:game")!);
    for (const id of [
      "stage1",
      "stage2",
      "stage3",
      "lunch",
      "nomikai",
      "lunch2",
      "konbini",
      "supermarket",
      "kaerimichi",
      "kusuri",
      "byoin",
      "ame",
      "ticket",
      "ticket2",
      "mittsu",
      "shogai",
      "nippo",
      "yakusho",
      "ginko",
      "gomi",
      "kyoto",
      "nara",
      "hanami",
      "kobe",
      "yubin",
      "ems",
      "bosai",
      "taifu",
      "shucho",
      "nenmatsu",
      "kyuryo",
      "kintai",
      "horenso",
      "aoba-uchiawase",
      "aoba-kokai",
      "yukyu",
      "irai",
      "security",
      "security2",
      "review",
      "denwa",
      "shitsumon",
      "mail",
      "aoba-seiri",
      "aoba-miseru",
      "sekkei",
      "test",
      "skillsheet",
      "ido-shiru",
      "hajimete",
      "ido-chosa",
      "shiyosho",
      "shokudo",
      "card",
      "kisha",
      "ido-kikaku",
      "ido-compe",
      "ido-release",
      "youken",
      "mitsumori",
      "kenshin",
      "keihi",
      "heya",
      "hyakkin",
      "hanko",
      "matsuri",
      "bonenkai",
      "hatsumode",
    ])
      g.state.stages[id] = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stages?view=area");
  await expect(page.getByTestId("stage-select-screen")).toHaveAttribute("data-night", "true");
  await expect(page.getByTestId("town-night")).toBeVisible();
  // 全部 クリアした 人は 仕事の いちばん 後ろの エリア（自社開発 IDO）が 開く。ステージ3の カードを 選んで 重なりを 見る
  await expect(page.getByTestId("area-tab-ido")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("area-tab-aoba").click();
  await page.getByTestId("stage-tab-3").click();
  await page.waitForTimeout(1200);
  await checkNoOverlap(page, "stage-card-3");
  await page.screenshot({ path: `${SHOTS}/lunch2-zz-town-map-night.png` });
  // 季節で 木の 色が かわる（?season= で 見た目を 確かめる）
  for (const season of ["autumn", "winter"]) {
    await page.goto(`/stages?area=join&season=${season}`);
    await expect(page.getByTestId("stage-select-screen")).toHaveAttribute("data-season", season);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/lunch2-zz-town-map-${season}.png` });
  }
}
