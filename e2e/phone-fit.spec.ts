import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { SETTLE_TIMEOUT } from "./helpers";

/**
 * スマホの どの 大きさ・向きでも、字と 押す 物が 切れない・はみ出さない・ほかの 物に かくれない こと
 * （決め方は src/lib/viewport.ts。docs/決まり/画面と3D.md の「スマホの 画面」）。
 * 画面を 1回 開いて、窓の 大きさだけを かえて 見る（向きを 変えた ときも くずれない ことを いっしょに 見る）。
 */
const SIZES = [
  [390, 844],
  [320, 568],
  [360, 640],
  [430, 932],
  [844, 390],
  [568, 320],
  [932, 430],
] as const;
/** 指で 押す 物の いちばん 小さい 高さ（44px。小数の 分だけ ゆるす）。 */
const FINGER = 43.5;

test.use({ hasTouch: true, reducedMotion: "reduce", viewport: { width: 390, height: 844 } });

/** whole = ぜんぶ 見えて いる 物、press = そのうち 指で 押す 物（data-testid）。 */
interface Look {
  whole: string[];
  press: string[];
}

const problemsOf = (page: Page, look: Look) =>
  page.evaluate(
    ({ whole, press, finger }) => {
      const [W, H] = [window.innerWidth, window.innerHeight];
      const out: string[] = [];
      const over = document.documentElement.scrollWidth - W;
      if (over > 0) out.push(`画面が 横に ${over}px はみ出す`);
      const bar =
        document.querySelector("[data-stage-toolbar]")?.getBoundingClientRect().height ?? 0;
      if (bar > 60) out.push(`ステージの 上の ボタンが 2段に 折れる（${Math.round(bar)}px）`);
      const at = (el: Element) => {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`;
      };
      const find = (id: string) =>
        Array.from(document.querySelectorAll(`[data-testid="${id}"]`)).find(
          (el) => el.getClientRects().length > 0,
        );
      for (const id of [...whole, ...press]) {
        const el = find(id);
        if (!el) {
          out.push(`${id} が 出て いない`);
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)
          out.push(`${id} が 切れる（${at(el)}）`);
        if (!press.includes(id)) continue;
        if (Math.min(r.width, r.height) < finger) out.push(`${id} が 小さい（${at(el)}）`);
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!top || !(el.contains(top) || top.contains(el)))
          out.push(
            `${id} が ${top?.closest("[data-testid]")?.getAttribute("data-testid")} に かくれる`,
          );
      }
      // 名前を 書いて いない ボタンも、横には 切れない（横に 動く 列の 中は 別）
      const slides = (el: Element | null): boolean =>
        el !== null &&
        ((/auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth) ||
          slides(el.parentElement));
      for (const el of Array.from(document.querySelectorAll("button, a[href], input, textarea"))) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > H) continue;
        if (getComputedStyle(el).visibility === "hidden" || el.closest("[inert]")) continue;
        if ((r.left < -1 || r.right > W + 1) && !slides(el.parentElement))
          out.push(
            `「${el.textContent.trim().slice(0, 12) || el.getAttribute("aria-label")}」が 横に 切れる（${at(el)}）`,
          );
      }
      return out;
    },
    { ...look, finger: FINGER },
  );

/** 全部の 大きさで 見る。描き直しの とちゅうを 測らない ように、落ち着くまで 待つ。 */
async function fits(page: Page, name: string, look: Look, sizes: readonly (readonly number[])[]) {
  // 重い 機械では、3D の 読みこみ中の おおいが 8秒より 長く 出る。消えてから 測る
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 60_000 });
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect
      .poll(() => problemsOf(page, look), {
        message: `${name} ${width}x${height}`,
        timeout: SETTLE_TIMEOUT,
      })
      .toEqual([]);
  }
}

async function ready(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false } },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", qualityChosen: true },
        version: 1,
      }),
    );
  });
}

test("タイトル・ストーリー・地球儀は、どの スマホでも 切れない", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  await ready(page);
  await page.goto("/");
  await expect(page.getByTestId("title-start")).toBeVisible({ timeout: 60_000 });
  const title = ["title-start", "title-story", "title-settings", "title-library"];
  // 横長の 絵には ロゴが かいて ある。縦長は ロゴを 別の 絵で 重ねる
  const tall = SIZES.filter(([w, h]) => h > w);
  await fits(page, "タイトル（縦）", { whole: ["title-logo", "title-sub"], press: title }, tall);
  await fits(
    page,
    "タイトル（横）",
    { whole: ["title-sub"], press: title },
    SIZES.filter(([w, h]) => w > h),
  );

  await page.goto("/story");
  await page.getByTestId("story-movie-skip").click();
  await expect(page.getByTestId("story-next")).toBeVisible();
  await fits(
    page,
    "ストーリー",
    { whole: ["story-picture", "story-text"], press: ["story-next"] },
    SIZES,
  );

  await page.goto("/stages");
  await expect(page.getByTestId("osaka-planet-canvas").locator("canvas")).toBeVisible();
  await fits(
    page,
    "地球儀",
    { whole: ["osaka-planet-canvas"], press: ["area-tab-join", "select-avatar"] },
    SIZES,
  );

  // 横では、ステージの 一覧が 列の 中に 入る（上が 切れると、閉じる ボタンと はじめの エリアに とどかない）
  await page.setViewportSize({ width: 844, height: 390 });
  // 1回目で 回り、2回目で 入る
  await page.getByTestId("area-tab-join").click();
  await page.getByTestId("area-tab-join").click();
  await page.getByTestId("toggle-all-list").click();
  await fits(
    page,
    "ステージの 一覧（横）",
    { whole: ["town-map"], press: ["town-map-close"] },
    SIZES.filter(([w, h]) => w > h),
  );
});

test("ステージの 中の セリフ・選択肢・判定・パネルは、どの スマホでも 切れない", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  await ready(page);
  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await expect(page.getByTestId("hud-menu")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId("word-preview")).toBeVisible({ timeout: 20_000 });
  await fits(page, "ことばの 予告", { whole: ["word-preview"], press: ["hud-menu"] }, SIZES);

  const put = (patch: Record<string, unknown>) =>
    page.evaluate(async (next) => {
      const path = "/src/stages/play-store.ts";
      const { usePlay } = await import(/* @vite-ignore */ path);
      usePlay.setState({ wordPreview: null, line: null, choice: null, panel: null, ...next });
    }, patch);
  const line = {
    who: "hendy",
    text: "おはようございます。今日は 入社式です。会場は 7階です。いっしょに 行きましょう。",
  };
  const small = ["hud-menu", "hud-nippo"];

  await put({ line });
  await fits(
    page,
    "セリフ",
    { whole: ["dialogue"], press: [...small, "dialogue-next", "dialogue-speak"] },
    SIZES,
  );
  await put({
    choice: {
      prompt: "電光掲示板を 読みましょう。電車は どう なって いますか？",
      options: ["いつもの 時刻に 来る。", "今日は 電車が 来ない。", "約15分 おくれて 来る。"],
    },
  });
  await fits(
    page,
    "選択肢",
    { whole: ["choice"], press: [...small, "choice-0", "choice-1", "choice-2"] },
    SIZES,
  );
  await put({ verdict: { ok: false, text: "不正解。「遅延」と 出て います。" } });
  await fits(page, "判定", { whole: ["verdict"], press: ["verdict-speak"] }, SIZES);
  await put({ verdict: null, panel: { id: "avatar" } });
  // はじめに 男性・女性・どちらもを 選ぶ
  await expect(page.getByTestId("avatar-who-picker")).toBeVisible({ timeout: 30_000 });
  const who = ["avatar-who-m", "avatar-who-f", "avatar-who-any"];
  await fits(
    page,
    "着がえの はじめ",
    { whole: ["avatar-editor"], press: [...small, ...who] },
    SIZES,
  );
  await page.getByTestId("avatar-who-any").click();
  await expect(page.getByTestId("avatar-done")).toBeVisible({ timeout: 30_000 });
  await fits(
    page,
    "着がえ",
    {
      whole: ["avatar-editor"],
      press: [...small, "avatar-done", "avatar-who", "avatar-cat-presets", "avatar-cat-items"],
    },
    SIZES,
  );
  await put({ panel: { id: "mail", mode: "kouho" } });
  await expect(page.getByTestId("mail")).toBeVisible();
  await fits(page, "メール", { whole: ["mail"], press: small }, SIZES);
  // チャンネルが いちばん 多い とき（列は 折り返さずに 横へ 動く）
  await page.evaluate(async () => {
    const path = "/src/lib/store.ts";
    const { useGame } = await import(/* @vite-ignore */ path);
    const ids = ["stage1", "stage2", "stage3", "shogai", "youken", "card"];
    useGame.setState({ stages: Object.fromEntries(ids.map((id) => [id, {}])) });
  });
  await put({ panel: { id: "nmchat", mode: "aoba-support" } });
  await expect(page.getByTestId("channel-aoba-support")).toBeVisible();
  await expect(page.getByTestId("channel-mg-project")).toBeAttached();
  await fits(
    page,
    "NMChat（読む 前）",
    { whole: ["nmchat"], press: [...small, "channel-aoba-support", "nmchat-open-required"] },
    SIZES,
  );
  await page.getByTestId("nmchat-open-required").click();
  await fits(
    page,
    "NMChat（読む）",
    { whole: ["nmchat"], press: [...small, "channel-aoba-support", "nmchat-close"] },
    SIZES,
  );
  // スタンプも 指で 押す（下の ほうで 押しても、選ぶ 列が 見える 所に 出る）
  const stamp = page.getByTestId("chat-stamp-add").last();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width: width!, height: height! });
    await stamp.click();
    const pick = page.getByTestId("chat-stamp-pick").last();
    await expect(pick).toBeInViewport({ ratio: 1 });
    for (const x of [stamp, pick])
      expect((await x.boundingBox())!.height, `スタンプ ${width}x${height}`).toBeGreaterThan(
        FINGER - 1,
      );
    await stamp.click();
  }
  await put({});
  await page.getByTestId("hud-menu").click();
  const cards = ["nmchat", "navigation", "tips", "words", "foods", "certs", "avatar", "quit"];
  await fits(
    page,
    "メニュー",
    { whole: ["menu"], press: ["menu-close", ...cards.map((id) => `menu-${id}`)] },
    SIZES,
  );
});

test("「この 体験は あとで」が ある ときも、メニューの カードは 全部 1画面に 入る", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  await ready(page);
  await page.goto("/stage/konbini?fast=1");
  await expect(page.getByTestId("hud-menu")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 60_000 });
  await page.getByTestId("hud-menu").click();
  await expect(page.getByTestId("skip-stage-experience")).toBeVisible();
  const cards = ["nmchat", "navigation", "tips", "words", "foods", "certs", "avatar", "quit"].map(
    (id) => `menu-${id}`,
  );
  await fits(
    page,
    "メニュー（あとで）",
    { whole: ["menu"], press: ["menu-close", "skip-stage-experience", ...cards] },
    SIZES,
  );
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width: width!, height: height! });
    const cut = () =>
      page.evaluate((ids) => {
        const box = document.querySelector(".mbook-pages")!.getBoundingClientRect();
        return ids.filter((id) => {
          const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
          return r.bottom > box.bottom + 1 || r.top < box.top - 1;
        });
      }, cards);
    await expect
      .poll(cut, { message: `動かさないと 見えない カード ${width}x${height}` })
      .toEqual([]);
  }
});

test("聞く 練習の「はじめる」「問題へ」「つぎへ」は、低い スマホでも 画面の 中に ある", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  // 800x300 は、横の スマホで ブラウザの 帯が 出て いる ときの 低さ
  const sizes = [...SIZES, [800, 300]] as const;
  const open = (mode: string) =>
    page.evaluate(async (mode) => {
      const path = "/src/stages/play-store.ts";
      const { usePlay } = await import(/* @vite-ignore */ path);
      const panel = { id: "listening-lines", mode };
      usePlay.setState({ wordPreview: null, line: null, choice: null, panel });
    }, mode);
  const typeAll = async (mode: string) => {
    const talk = JSON.parse(readFileSync(`content/listenings/${mode}.json`, "utf8")) as {
      script: { text: string }[];
    };
    for (const line of talk.script) {
      await page.getByTestId("lines-input").fill(line.text);
      await page.getByTestId("lines-submit").click();
    }
    await expect(page.getByTestId("lines-to-questions")).toBeEnabled();
  };
  await ready(page);
  await page.goto("/stage/ido-compe?fast=1");
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 60_000 });
  await open("shacho-compe");
  await expect(page.getByTestId("lines-intro")).toBeVisible({ timeout: 30_000 });
  await fits(page, "聞く 前", { whole: ["lines-intro"], press: ["lines-start"] }, sizes);

  await page.getByTestId("lines-start").click();
  await expect(page.getByTestId("lines-stage-hear")).toBeVisible();
  await fits(page, "聞いて 書く", { whole: ["lines-input"], press: ["lines-submit"] }, sizes);
  await typeAll("shacho-compe");
  // 短い 縦（320x568・360x640）は、わくの 中を 送って 押す
  const roomy = sizes.filter(([w, h]) => w > h || h > 700);
  await fits(page, "聞けた あと", { whole: [], press: ["lines-to-questions"] }, roomy);

  // 答えた すぐ 後に、答えの 所が「つぎへ」の 段に かくれないで 見える
  const seen = (selector: string) =>
    expect
      .poll(() =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 12));
          }),
      )
      .toBe(true);
  // 「どう する？」の 問い（社長の 話）
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByTestId("lines-to-questions").click();
  const right = 'button[data-testid^="lines-action-"][data-correct]';
  await page.locator(right).first().click();
  await seen(right);
  await fits(page, "どう するかの 答え", { whole: [], press: ["lines-next"] }, sizes);

  // 話の 中身の 問い（絵の ある 問いが 残る、朝礼の 話）
  await page.setViewportSize({ width: 800, height: 300 });
  await open("chorei-neon");
  await page.getByTestId("lines-start").click();
  await typeAll("chorei-neon");
  await page.getByTestId("lines-to-questions").click();
  await page.locator('[data-testid^="lines-picture-"][data-correct]').first().click();
  await expect(page.getByTestId("lines-answer-text")).toBeVisible();
  await seen('[data-testid="lines-answer-text"]');
  await fits(page, "話の 中身の 答え", { whole: [], press: ["lines-next"] }, sizes);
});
