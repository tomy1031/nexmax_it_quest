import { expect, test, type Page } from "@playwright/test";
import { STAGE_TEST_TIMEOUT, STAGE_TIME, micReady, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「飲み会（上級）」（docs/design/08_ランチと飲み会.md §3-1b・§3-5）を 最初から 最後まで 通す。
 * 座敷に 上がる（げた箱を 押して 札を 取る・「足を くずして」に 部長へ お礼を 声で）→ 部長の グラスが 空（自分なら どう するか）
 * → 乾杯の グラス・サラダ（自分なら どう するか）→ 部長の 質問に 見本なしで 答える → タブレットで 自分の 飲み物を 頼む
 * → ラストオーダー（声）→ 伝票と「わたしが 少し 多く 払います」への 返事 → しめの あいさつ（声）→ くつを 出す → 修了証。
 * 選ぶ 所は どれも 正しい 答えが 無い（どれを 選んでも 進み、選んだ 物で 部長と ヘンディさんの 返事が 変わる）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string; who: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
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

/** 3D の 中の 押せる 物（印）の id。 */
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );

const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state as {
        words: Record<string, unknown>;
        whys: string[];
      },
  );

/**
 * 座敷の 入口で、げた箱を 押すまで 台本が 待つ（§3-5）。待って いる 間に、げた箱と おしぼりの「なぜ？」も 押せる。
 * 押すと、げた箱の 札が 1つ ぬけて、手に 木の 札（12）を 持つ。
 */
async function checkGetabako(page: Page, before: Play): Promise<void> {
  expect(before.waitingFor).toBe("click:getabako");
  expect(await targets(page)).toEqual(
    expect.arrayContaining(["getabako", "why-getabako", "why-oshibori"]),
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-zashiki-wait-getabako.png` });
  for (const [why, word] of [
    ["getabako", "くつ"],
    ["oshibori", "おしぼり"],
  ] as const) {
    await quest(page, "emit", `click:why-${why}`);
    await expect(page.getByTestId("why")).toContainText(word);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/nomikaiadv-why-${why}.png` });
    await page.getByTestId("why-close").click();
    await expect(page.getByTestId("why")).toHaveCount(0);
    expect((await play(page)).waitingFor).toBe("click:getabako");
  }
  expect((await savedGame(page)).whys).toEqual(expect.arrayContaining(["getabako", "oshibori"]));
  await quest(page, "emit", "click:getabako");
}

/**
 * タブレット（§3-7）。1ページ目で「食べ物」を 押すと ヘンディさんが ひとこと 言って、まだ 待つ。
 * 2ページ目は 4つの 飲み物の どれを 押しても 進み、選んだ 名前が セリフに 出る。
 */
async function checkTabletMenu(page: Page): Promise<void> {
  expect(await targets(page)).toEqual(expect.arrayContaining(["tablet-drinks", "tablet-food"]));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-tablet-menu.png` });
  await quest(page, "emit", "click:tablet-food");
  await expect
    .poll(async () => (await play(page)).line?.text ?? "")
    .toContain("たくさん ありますよ");
  await quest(page, "advance");
  await expect.poll(async () => (await play(page)).waitingFor).toBe("click:tablet-drinks");
  await quest(page, "emit", "click:tablet-drinks");
}
async function checkTabletDrinks(page: Page): Promise<void> {
  expect(await targets(page)).toEqual(
    expect.arrayContaining(["tablet-beer", "tablet-highball", "tablet-ginger", "tablet-oolong"]),
  );
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-tablet-drinks.png` });
  await quest(page, "emit", "click:tablet-oolong");
  await expect.poll(async () => (await play(page)).line?.text ?? "").toContain("%nomimono%に");
  await expect(page.getByTestId("dialogue")).toContainText("ウーロン茶");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-tablet-done.png` });
}

/** 自分なら どう するか（どれを 選んでも 進む）。問いの はじめの 字 → 選ぶ 番号。 */
const PICK: [string, number, string][] = [
  ["「足を くずして", 2, "kuzushite"],
  ["部長の グラスが 空", 0, "oshaku"],
  ["自分の グラスを", 1, "toast"],
  ["あなたなら、この サラダ", 1, "salad"],
  ["部長に、何と", 0, "gochiso"],
];

const ANSWERS: Record<string, string[]> = {
  "nomikai-adv-zashiki": ["ありがとうございます。失礼します"],
  "nomikai-adv-oshaku": ["お注ぎします", "ウーロン茶をお願いします"],
  "nomikai-adv-boss": ["楽しいです", "すしが好きです", "サッカーをします"],
  "nomikai-adv-lastorder": ["大丈夫です"],
  // 1回目は お礼だけ（あいさつが 足りないので、もう一度に なる）
  "nomikai-adv-close": [
    "楽しかったです",
    "ごちそうさまでした",
    "ごちそうさまでした。お疲れさまでした",
  ],
};

test("飲み会の 上級を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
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
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/nomikai-adv?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const picked: string[] = [];
  let closeRetry = false;
  let bossLines = 0;
  // CI では ふつう 9〜13分。遅い 機械に 当たると ほかの テストも 1.6倍 ほど 遅く なり、15分を こえる ことが ある
  // （2026-12-10〜11 の 失敗 5回は ぜんぶ 15.3〜15.5分で 時間切れ）。持ち時間は 24分に する
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + STAGE_TIME;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/nomikaiadv-preview-${p.sectionId}.png` });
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
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/nomikaiadv-zz-certificate.png` });
        expect(panels).toEqual([
          "talk:nomikai-adv-zashiki",
          "talk:nomikai-adv-oshaku",
          "talk:nomikai-adv-boss",
          "talk:nomikai-adv-lastorder",
          "talk:nomikai-adv-close",
          "certificate:",
        ]);
        expect(tips).toEqual(["zashiki", "oshaku", "last-order", "kanji-host"]);
        for (const k of ["toast-up", "toast-clink", "salad-all", "refill", "receipt"])
          expect(seen.has(k), k).toBe(true);
        // 自分なら どう するかを 5回 選んだ。○✕は 1回も 出ない
        expect(picked).toEqual(PICK.map((x) => x[2]));
        expect(seen.has("verdict")).toBe(false);
        expect(seen.has("tablet")).toBe(true);
        // 座敷: 入口の げた箱を 押した・個室の 引き戸を 開けた・座った・帰りに くつを 出した
        for (const k of [
          "spots-getabako",
          "zashiki",
          "getabako-entrance",
          "room-open",
          "sit",
          "shoes-out",
        ])
          expect(seen.has(k), k).toBe(true);
        expect(closeRetry).toBe(true);
        expect(bossLines).toBeGreaterThan(0);
        // 初級で 見た 説明（居酒屋とは・上座）は 出ない
        expect(seen.has("basic-explain")).toBe(false);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = {
          answers: a,
          reply: "いいですね",
        };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 40; i += 1) {
        await page.waitForTimeout(500);
        // 重い ときに 見のがさないよう、毎回 「やり直し」の 表示を 確かめる
        if (mode === "nomikai-adv-close" && (await page.getByTestId("talk-retry").isVisible()))
          closeRetry = true;
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        if (await micReady(mic)) {
          await tapMic(mic);
          await page.waitForTimeout(300);
          await tapMic(mic);
          await page.waitForTimeout(900);
          if (mode === "nomikai-adv-close" && (await page.getByTestId("talk-retry").isVisible()))
            closeRetry = true;
        }
      }
      await page.screenshot({ path: `${SHOTS}/nomikaiadv-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/nomikaiadv-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const prompt = p.choice.prompt;
      const [, n, name] = PICK.find((x) => prompt.startsWith(x[0]))!;
      await expect(page.getByTestId("choice")).toBeVisible();
      picked.push(name);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/nomikaiadv-choice-${name}.png` });
      await page.getByTestId(`choice-${n}`).click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict) seen.add("verdict");
      const text = p.line?.text ?? "";
      if (p.line?.who === "boss") {
        bossLines += 1;
        await expect(page.getByTestId("dialogue")).toContainText("部長");
      }
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (text.includes("居酒屋は") || text.includes("上座")) seen.add("basic-explain");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/nomikaiadv-stage-${p.sectionId}.png` });
      }
      // 3D の 見どころ（空の グラスと びん・店員・伝票）を 写真に 残す
      for (const [mark, name] of [
        ["お座敷です", "zashiki"],
        ["木の 札を 取りました", "getabako-tag"],
        ["げた箱は、店の 入口", "getabako-entrance"],
        ["たたみに 上がります", "room-open"],
        ["座布団に 座りました", "sit"],
        ["楽に 座る ことですよ", "kuzusu"],
        ["くつを はきました", "shoes-out"],
        ["びんが あります", "bottle"],
        ["ラストオーダーです", "lastorder"],
        ["18,000円です", "receipt"],
        ["グラスを 上げました", "toast-up"],
        ["この サラダ、おいしい", "salad-all"],
        ["ジンジャーエールに", "hendy-order"],
        ["乾杯！ いつも", "toast-clink"],
        ["お待たせ しました。お飲み物", "refill"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1800);
          await page.screenshot({ path: `${SHOTS}/nomikaiadv-fx-${name}.png` });
        }
      // 伝票の 言葉の 印は、伝票が 出る 前は 無い。おしぼりの「なぜ？」は 始めから ある
      if (!seen.has("spots-before")) {
        seen.add("spots-before");
        const spots = await targets(page);
        expect(spots).not.toContain("word-denpyo");
        expect(spots).toContain("why-oshibori");
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      if (p.waitingFor === "click:getabako") {
        seen.add("spots-getabako");
        await checkGetabako(page, p);
        continue;
      }
      if (p.waitingFor === "click:tablet-drinks") {
        await checkTabletMenu(page);
        continue;
      }
      if (p.waitingFor === "tablet:chosen") {
        seen.add("tablet");
        await checkTabletDrinks(page);
        continue;
      }
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
