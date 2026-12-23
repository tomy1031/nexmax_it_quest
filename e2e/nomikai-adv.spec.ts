import { expect, test, type Page } from "@playwright/test";
import { micReady, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「飲み会（上級）」（docs/design/08_ランチと飲み会.md §3-1b・§3-5）を 最初から 最後まで 通す。
 * 座敷に 上がる（げた箱を 押して 札を 取る・札を どう するか・「足を くずして」の 意味・部長に お礼を 声で）→ 部長の グラスが 空 → お酌（声）→ 部長の 質問に 見本なしで 答える → ラストオーダー（意味を 選ぶ・声）
 * → 伝票を 見て 割り勘の 計算 → しめの あいさつ（声）→ 札の 番号で くつを 出す → 修了証。
 * 選ぶ 問題は、1回目に わざと まちがえる（不正解が はっきり 出て、やり直せる ことを 見る）。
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
 * 伝票が 出たら、学生が 伝票の 字の 言葉の 印を 押すまで 台本が 待つ（押すと 言葉の カードが 出て、閉じると 割り勘の 問題）。
 * 待って いる 間に、自分の 席の おしぼりの「なぜ？」も 押せる（押しても 台本の 待ちは 変わらない）。
 * （e2e/nomikai.spec.ts の 言葉の 印・e2e/lunch2.spec.ts の「なぜ？」と 同じ 形）。
 */
async function checkSpots(page: Page, before: Play): Promise<void> {
  expect(before.waitingFor).toBe("click:word-denpyo");
  expect(await targets(page)).toEqual(expect.arrayContaining(["word-denpyo", "why-oshibori"]));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-wait-receipt.png` });

  // おしぼり → 日本の なぜ？の カード。ずかんに 入る。台本は 伝票を 待った まま
  await quest(page, "emit", "click:why-oshibori");
  await expect(page.getByTestId("why")).toContainText("おしぼり");
  // 座敷で げた箱と 座布団の「なぜ？」を 先に 見たので 3つ目
  await expect(page.getByTestId("why-count")).toContainText("3 / ");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-why-oshibori.png` });
  await page.getByTestId("why-close").click();
  await expect(page.getByTestId("why")).toHaveCount(0);
  const mid = await play(page);
  expect(mid.sectionId).toBe(before.sectionId);
  expect(mid.waitingFor).toBe("click:word-denpyo");
  expect((await savedGame(page)).whys).toContain("oshibori");

  // 伝票の 字 → ことばの カード（伝票）。ことばノートに 入り、閉じると 割り勘の 問題
  await quest(page, "emit", "click:word-denpyo");
  await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "denpyo");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-word-denpyo.png` });
  await page.getByTestId("word-card-know").click();
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  expect((await savedGame(page)).words.denpyo).toBeTruthy();
  await expect(page.getByTestId("choice")).toBeVisible();
}

/**
 * 座敷の 入口で、げた箱を 押すまで 台本が 待つ（§3-5）。待って いる 間に、げた箱と 座布団の「なぜ？」も 押せる。
 * 押すと、げた箱の 札が 1つ ぬけて、手に 木の 札（12）を 持つ。
 */
async function checkGetabako(page: Page, before: Play): Promise<void> {
  expect(before.waitingFor).toBe("click:getabako");
  expect(await targets(page)).toEqual(
    expect.arrayContaining(["getabako", "why-getabako", "why-zabuton"]),
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-zashiki-wait-getabako.png` });
  for (const [why, word] of [
    ["getabako", "くつ"],
    ["zabuton", "座布団"],
  ] as const) {
    await quest(page, "emit", `click:why-${why}`);
    await expect(page.getByTestId("why")).toContainText(word);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/nomikaiadv-why-${why}.png` });
    await page.getByTestId("why-close").click();
    await expect(page.getByTestId("why")).toHaveCount(0);
    expect((await play(page)).waitingFor).toBe("click:getabako");
  }
  expect((await savedGame(page)).whys).toEqual(expect.arrayContaining(["getabako", "zabuton"]));
  await quest(page, "emit", "click:getabako");
}

/**
 * 空気読み（§3-7）の 3D の 物を 押す 所。1回目は わざと まちがえた 物を 押す（判定が はっきり 出て、やり直せる ことを 見る）。
 * 待って いる 合図 → [まちがえて 押す 物, 3D に 押せる 物として 出て いる はずの 物]。
 */
const PICKS: Record<string, { wrong: string; all: string[]; shot: string }> = {
  "click:toast-low": {
    wrong: "toast-high",
    all: ["toast-high", "toast-same", "toast-low"],
    shot: "toast",
  },
  "click:plate-b3": {
    wrong: "plate-a1",
    all: ["plate-a1", "plate-a2", "plate-a3", "plate-b1", "plate-b2", "plate-b3"],
    shot: "plates",
  },
  "click:glass-b2": {
    wrong: "glass-b3",
    all: ["glass-a2", "glass-a3", "glass-b1", "glass-b2", "glass-b3"],
    shot: "glasses",
  },
  "click:tablet-drinks": {
    wrong: "tablet-food",
    all: ["tablet-drinks", "tablet-food"],
    shot: "tablet-menu",
  },
  "click:tablet-ginger": {
    wrong: "tablet-beer",
    all: ["tablet-beer", "tablet-highball", "tablet-ginger", "tablet-oolong"],
    shot: "tablet",
  },
};

async function checkPick(page: Page, waiting: string): Promise<void> {
  const pick = PICKS[waiting]!;
  expect(await targets(page)).toEqual(expect.arrayContaining(pick.all));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-kuuki-${pick.shot}.png` });
  await quest(page, "emit", `click:${pick.wrong}`);
  // 判定（不正解・おしい）が 出るまで 待つ（重い ときに 見のがさないよう、毎回 確かめる）
  let verdict: unknown = null;
  for (let i = 0; i < 40 && !verdict; i += 1) {
    await page.waitForTimeout(150);
    verdict = (await play(page)).verdict;
  }
  expect(JSON.stringify(verdict)).toMatch(/不正解|おしい/);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/nomikaiadv-kuuki-${pick.shot}-wrong.png` });
}

const ANSWERS: Record<string, string[]> = {
  "nomikai-adv-zashiki": ["ありがとうございます。失礼します"],
  "nomikai-adv-oshaku": ["お注ぎします", "ウーロン茶をお願いします"],
  "nomikai-adv-boss": ["楽しいです", "すしが好きです", "サッカーをします"],
  "nomikai-adv-nomimono": ["ヘンディさん、何か飲みますか"],
  "nomikai-adv-lastorder": ["大丈夫です"],
  // 1回目は お礼だけ（あいさつが 足りないので、もう一度に なる）
  "nomikai-adv-close": [
    "楽しかったです",
    "ごちそうさまでした",
    "ごちそうさまでした。お疲れさまでした",
  ],
};

test("飲み会の 上級を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(28 * 60 * 1000);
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
  const wrongChoice = new Set<string>();
  let closeRetry = false;
  let bossLines = 0;
  const wrongPick = new Set<string>();
  // CI では ふつう 9〜13分。遅い 機械に 当たると ほかの テストも 1.6倍 ほど 遅く なり、15分を こえる ことが ある
  // （2026-12-10〜11 の 失敗 5回は ぜんぶ 15.3〜15.5分で 時間切れ）。持ち時間は 24分に する
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 27 * 60 * 1000;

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
          "talk:nomikai-adv-nomimono",
          "talk:nomikai-adv-lastorder",
          "talk:nomikai-adv-close",
          "certificate:",
        ]);
        expect(tips).toEqual([
          "zashiki",
          "oshaku",
          "glass-takasa",
          "toriwake",
          "nomimono-kiku",
          "last-order",
          "kanji-host",
        ]);
        // 空気読み（§3-7）の 3D の 物を 押す 所 4つで、1回ずつ わざと まちがえた
        expect([...wrongPick].sort()).toEqual(Object.keys(PICKS).sort());
        for (const k of ["toast-up", "salad-all", "refill"]) expect(seen.has(k), k).toBe(true);
        // 選ぶ 問題 6つ（座敷 2つ・お酌・ラストオーダー・割り勘・札の 番号）で 1回ずつ、わざと まちがえた
        expect(wrongChoice.size).toBe(6);
        // 座敷: 入口の げた箱を 押した・個室の 引き戸を 開けた・座った・帰りに くつを 出した
        for (const k of [
          "spots-getabako",
          "zashiki",
          "getabako-entrance",
          "getabako-tag",
          "room-open",
          "sit",
          "shoes-out",
        ])
          expect(seen.has(k), k).toBe(true);
        expect(closeRetry).toBe(true);
        expect(bossLines).toBeGreaterThan(0);
        // 初級で 見た 説明（居酒屋とは・上座）は 出ない
        expect(seen.has("basic-explain")).toBe(false);
        // 伝票の 言葉の 印と おしぼりの「なぜ？」を 押した
        expect(seen.has("spots-receipt")).toBe(true);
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
      // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解）。正解は いちばん 下
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/nomikaiadv-choice-${wrongChoice.size}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/nomikaiadv-choice-${wrongChoice.size}-wrong.png` });
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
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
        ["札の 番号は", "getabako-tag"],
        ["げた箱は、店の 入口", "getabako-entrance"],
        ["たたみに 上がります", "room-open"],
        ["座布団に 座りました", "sit"],
        ["足を くずして", "kuzusu"],
        ["くつを はきました", "shoes-out"],
        ["びんが あります", "bottle"],
        ["ラストオーダーです", "lastorder"],
        ["合計を 見て", "receipt"],
        ["グラスを 上げました", "toast-up"],
        ["同じくらい 入れました", "salad-all"],
        ["ジンジャーエールを お願い", "hendy-order"],
        ["乾杯。ありがとう", "toast-clink"],
        ["お待たせ しました。ジンジャー", "refill"],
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
      if (PICKS[p.waitingFor] && !wrongPick.has(p.waitingFor)) {
        wrongPick.add(p.waitingFor);
        await checkPick(page, p.waitingFor);
        continue;
      }
      if (p.waitingFor === "click:word-denpyo") {
        seen.add("spots-receipt");
        await checkSpots(page, p);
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
