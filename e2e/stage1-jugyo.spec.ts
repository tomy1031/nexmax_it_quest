import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ステージ1の 入社式の あと（docs/design/12_1日目の流れ.md §1-2・§1-3）と、朝の 着がえ（服は どれでも 選べる）。
 * - s03-dress: 服は 自由。どれでも 止まらず、その 場では 判定しない（§1-1-2）
 * - s15-hall: スーツで ない（サンタ）と ヘンディさんが ツッコミ → スーツに 着がえる まで 進まない（鏡・メニュー）。スーツなら そのまま
 * - s16-jugyo: 授業の 受け方を 1つずつ やって みる（水色の 丸・オレンジの 印・💡・止まる・むらさきの 印）
 * - s17-fukuso: カレンダーに 服を 置く 謎解き → 理由を 1文で 書く → 修了証
 * 台本の 待ち（3D の クリック）は window.__quest.emit で 合図を 送る（stage1.spec.ts と 同じ）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string; who: string } | null;
  tip: string | null;
  dream: unknown[] | null;
  verdict: unknown;
  choice: unknown;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  wordCard: string | null;
  why: string | null;
  chapterBanner: number | null;
};
type Q = Record<string, (x?: unknown) => unknown> & { play: () => Play };

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Q }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(([f, a]) => (window as unknown as { __quest: Q }).__quest[f as string]?.(a), [
    fn,
    arg,
  ] as const);

async function open(page: Page, from: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stages");
  await page.goto(`/stage/stage1?fast=1&from=${from}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 朝の 着がえで 選ぶ 服（docs/design/12_1日目の流れ.md §1-1-2。選んだ 時点では 判定しない）。 */
const MORNING: { outfit: string; omakase?: boolean }[] = [
  { outfit: "aloha", omakase: true },
  { outfit: "kigurumi" },
  { outfit: "suit" },
];

for (const m of MORNING) {
  test(`朝の 着がえ: ${m.outfit} を 選んでも その 場では 判定も ツッコミも 出ない`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await open(page, "s03-dress");
    const end = Date.now() + 240_000; // CI が 重い ときの 分も 見こむ
    let chose = false;
    while (Date.now() < end) {
      const p = await play(page);
      if (p.wordPreview || p.wordCheck) {
        await quest(page, "closeWords");
        continue;
      }
      if (p.panel?.id === "avatar") {
        // 案内は「スーツで 来て ください。」（選ぶのは 自由）
        await expect(page.getByTestId("avatar-today-note")).toContainText("スーツ");
        if (m.omakase) {
          // おまかせは 服だけ 変える（体の 形は そのまま）。何回か 押して 写真を 撮る
          const figure = await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.avatar.figure,
          );
          for (let i = 0; i < 4; i += 1) {
            await page.getByTestId("avatar-random").click();
            await page.waitForTimeout(900);
            await page.screenshot({ path: `${SHOTS}/dress-omakase-${i + 1}.png` });
            const now = await page.evaluate(
              () =>
                JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.avatar
                  .figure,
            );
            expect(now).toBe(figure);
          }
        }
        await page.getByTestId("avatar-cat-outfit").click();
        await page.getByTestId(`avatar-outfit-${m.outfit}`).click();
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/dress-avatar-${m.outfit}.png` });
        await page.getByTestId("avatar-done").click();
        await expect(page.getByTestId("avatar-warn")).toHaveCount(0);
        await expect(page.getByTestId("avatar-editor")).toHaveCount(0);
        chose = true;
        continue;
      }
      // 選んだ あとに 判定（正解・不正解）を 出さない（tomy さん 2026-12-15）
      if (chose) expect(p.verdict).toBeFalsy();
      if (chose && p.line) {
        // どの 服でも 同じ 一言（服で 変わる ツッコミは 会場で ヘンディさんが 言う）
        expect(p.line.who).toBe("nexmax");
        expect(p.line.text).not.toContain("スーツの 日");
        if (p.line.text.includes("出かけましょう")) {
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/dress-line-${m.outfit}.png` });
          const outfit = await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.avatar.outfit,
          );
          expect(outfit).toBe(m.outfit);
          expect(errors).toEqual([]);
          return;
        }
        await quest(page, "advance");
        await page.waitForTimeout(80);
        continue;
      }
      if (p.line || p.tip) {
        if (p.tip) await page.getByTestId("tip-close").click();
        else await quest(page, "advance");
        await page.waitForTimeout(80);
        continue;
      }
      if (p.waitingFor) {
        await quest(page, "emit", p.waitingFor);
        await page.waitForTimeout(200);
        continue;
      }
      await page.waitForTimeout(150);
    }
    throw new Error("時間切れ");
  });
}

/** 会場から 始める（服を 決めて おく）。 */
async function openHall(page: Page, avatar: Record<string, unknown>) {
  await page.goto("/");
  await page.evaluate((av) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.avatar = { ...(g.state.avatar ?? {}), ...av };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, avatar);
  await page.goto("/stages");
  await page.goto(`/stage/stage1?fast=1&from=s15-hall`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

const outfitNow = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.avatar.outfit,
  ) as Promise<string>;

for (const route of ["mirror", "menu"] as const) {
  test(`入社式の 会場: サンタで 来ると ヘンディさんが ツッコミ → スーツに 着がえる まで 進まない（${route === "mirror" ? "鏡" : "メニュー"}で 着がえる）`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openHall(page, { outfit: "santa", figure: "f", bottom: "skirt" });
    const end = Date.now() + 300_000; // CI が 重い ときの 分も 見こむ
    const said: string[] = [];
    let tries = 0;
    let menuDone = false;
    while (Date.now() < end) {
      const p = await play(page);
      if (p.wordPreview || p.wordCheck) {
        await quest(page, "closeWords");
        continue;
      }
      if (p.panel?.id === "avatar") {
        // 鏡を 押すと、入社式の 日の 着がえの 画面（案内「スーツで 来て ください。」つき）
        await expect(page.getByTestId("avatar-today-note")).toContainText("スーツ");
        tries += 1;
        // 1回目は ふだんの 服を 選んで みる → まだ スーツでは ない、と 言われる
        await page.getByTestId("avatar-cat-outfit").click();
        await page.getByTestId(`avatar-outfit-${tries === 1 ? "casual" : "suit"}`).click();
        await page.waitForTimeout(600);
        await page.getByTestId("avatar-done").click();
        await page.waitForTimeout(200);
        continue;
      }
      if (p.panel) {
        await quest(page, "closePanel");
        await page.waitForTimeout(200);
        continue;
      }
      if (p.line) {
        if (said[said.length - 1] !== p.line.text) said.push(p.line.text);
        if (p.line.text.includes("4月 なのに")) {
          expect(p.line.who).toBe("hendy");
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${SHOTS}/dress-hall-santa.png` });
        }
        if (p.line.text.includes("鏡の 前で、着がえられます")) {
          expect(p.line.who).toBe("hendy");
          await page.waitForTimeout(900);
          await page.screenshot({ path: `${SHOTS}/dress-hall-mirror.png` });
        }
        if (p.line.text.includes("いいですね！ よく にあって")) {
          // ツッコミ → スーツの 日 → 着がえて → 着がえた → ほめる、の 順
          const i = (x: string) => said.findIndex((t) => t.includes(x));
          expect(i("4月 なのに")).toBeGreaterThanOrEqual(0);
          expect(i("今日は スーツの 日です")).toBeGreaterThan(i("4月 なのに"));
          expect(i("スーツに 着がえて ください")).toBeGreaterThan(i("今日は スーツの 日です"));
          if (route === "mirror") expect(i("まだ スーツでは")).toBeGreaterThan(0);
          expect(await outfitNow(page)).toBe("suit");
          expect(p.verdict).toBeFalsy();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/dress-hall-changed-${route}.png` });
        }
        if (p.line.text.includes("前の 席と")) {
          expect(said.some((t) => t.includes("いいですね！ よく にあって"))).toBe(true);
          expect(errors).toEqual([]);
          return;
        }
        await quest(page, "advance");
        await page.waitForTimeout(60);
        continue;
      }
      if (p.tip) {
        await page.getByTestId("tip-close").click();
        continue;
      }
      if (p.waitingFor === "outfit:suit") {
        // スーツに なるまで 進まない（合図の 札・矢印は 鏡）
        expect(await outfitNow(page)).not.toBe("suit");
        if (route === "mirror") {
          // 鏡を 押す（3D の クリックの 合図）
          await quest(page, "emit", "click:kigae");
        } else if (!menuDone) {
          // メニューの「着がえ」から スーツに して 決定 → メニューごと 閉じて 話に もどる
          await page.screenshot({ path: `${SHOTS}/dress-hall-objective.png` });
          await page.getByTestId("hud-menu").click();
          await page.getByTestId("menu-avatar").click();
          await page.getByTestId("avatar-cat-outfit").click();
          await page.getByTestId("avatar-outfit-suit").click();
          await page.waitForTimeout(400);
          await page.getByTestId("avatar-done").click();
          await expect(page.getByTestId("menu")).toHaveCount(0);
          menuDone = true;
        }
        await page.waitForTimeout(300);
        continue;
      }
      if (p.waitingFor) {
        await quest(page, "emit", p.waitingFor);
        await page.waitForTimeout(250);
        continue;
      }
      await page.waitForTimeout(150);
    }
    throw new Error(`時間切れ ${said.slice(-3).join(" / ")}`);
  });
}

test("入社式の 会場: スーツで 来ると ほめられて、そのまま 席へ", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openHall(page, { outfit: "suit" });
  const end = Date.now() + 240_000; // CI が 重い ときの 分も 見こむ
  const said: string[] = [];
  while (Date.now() < end) {
    const p = await play(page);
    expect(p.waitingFor).not.toBe("outfit:suit");
    if (p.wordPreview || p.wordCheck) {
      await quest(page, "closeWords");
      continue;
    }
    if (p.panel) {
      await quest(page, "closePanel");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.line) {
      if (said[said.length - 1] !== p.line.text) said.push(p.line.text);
      if (p.line.text.includes("前の 席と")) {
        expect(said.some((t) => t.includes("スーツ、いいですね！"))).toBe(true);
        expect(said.some((t) => t.includes("着がえて"))).toBe(false);
        expect(errors).toEqual([]);
        return;
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(250);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`時間切れ ${said.slice(-3).join(" / ")}`);
});

test("入社式の あと: 授業の 受け方を やって みて、服の きまりの 謎解きで 修了証まで", async ({
  page,
}) => {
  // CI が 重い ときは 6分では 終わらない ことが あった（2026-12-18）
  test.setTimeout(15 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, "s16-jugyo");
  const done = new Set<string>();
  const end = Date.now() + 12 * 60 * 1000; // CI が 重い ときの 分も 見こむ

  while (Date.now() < end) {
    const p = await play(page);
    if (p.wordPreview || p.wordCheck) {
      await page.waitForTimeout(300);
      if (!done.has(`words-${p.sectionId}`)) {
        done.add(`words-${p.sectionId}`);
        await page.screenshot({ path: `${SHOTS}/jugyo-words-${p.sectionId}.png` });
      }
      await quest(page, "closeWords");
      continue;
    }
    if (p.chapterBanner) {
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCard) {
      await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "nyushashiki");
      await page.screenshot({ path: `${SHOTS}/jugyo-2-word.png` });
      await page.getByTestId("word-card-know").click();
      continue;
    }
    if (p.why) {
      await expect(page.getByTestId("why")).toContainText("スーツ");
      await page.screenshot({ path: `${SHOTS}/jugyo-5-why.png` });
      await page.getByTestId("why-close").click();
      continue;
    }
    if (p.panel) {
      await page.waitForTimeout(400);
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      switch (key) {
        case "jugyo:hint": {
          // 💡を 押すまで 答えは 選べない
          await expect(page.getByTestId("jugyo-option-1")).toBeDisabled();
          await page.screenshot({ path: `${SHOTS}/jugyo-3-hint-start.png` });
          const btn = page.getByTestId("hint-ladder-btn");
          await btn.click();
          await expect(page.getByTestId("hint-step-1")).toBeVisible();
          await expect(page.getByTestId("hint-word-nyushashiki")).toBeVisible();
          await expect(btn).toBeEnabled();
          await btn.click();
          await expect(page.getByTestId("hint-step-2")).toBeVisible();
          // 2段目: お知らせの 1行目（日時）が 光る
          await expect(page.locator('[data-hint-target="q-date"]')).toHaveAttribute(
            "data-hint-on",
            "1",
          );
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/jugyo-3-hint-look.png` });
          await page.getByTestId("jugyo-option-0").click();
          await expect(page.getByTestId("jugyo-verdict")).toHaveAttribute("data-ok", "false");
          await expect(page.getByTestId("jugyo-verdict")).toContainText("不正解");
          await page.getByTestId("jugyo-option-1").click();
          await expect(page.getByTestId("jugyo-verdict")).toHaveAttribute("data-ok", "true");
          await page.screenshot({ path: `${SHOTS}/jugyo-3-hint-ok.png` });
          await page.getByTestId("jugyo-next").click();
          break;
        }
        case "jugyo:stop":
          await page.screenshot({ path: `${SHOTS}/jugyo-4-stop.png` });
          await page.getByTestId("jugyo-stop-done").click();
          break;
        case "dress-code:": {
          await page.screenshot({ path: `${SHOTS}/dress-code-start.png` });
          const put = async (card: string, day: string) => {
            await page.getByTestId(`dress-card-${card}`).click();
            await page.getByTestId(`dress-day-${day}`).click();
            await expect(page.getByTestId(`dress-day-${day}`)).toHaveAttribute("data-card", card);
          };
          await expect(page.getByTestId("dress-check")).toBeDisabled();
          await put("hoodie", "day-normal");
          await put("oc", "day-come");
          await put("jacket", "day-visit");
          await page.getByTestId("dress-check").click();
          const verdict = page.getByTestId("dress-verdict");
          await expect(verdict).toHaveAttribute("data-ok", "false");
          await expect(verdict).toContainText("不正解");
          // まちがえた 日の カードは 外れる。合って いた 日は そのまま
          await expect(page.getByTestId("dress-day-day-come")).toHaveAttribute("data-card", "");
          await expect(page.getByTestId("dress-day-day-normal")).toHaveAttribute(
            "data-card",
            "hoodie",
          );
          await page.screenshot({ path: `${SHOTS}/dress-code-ng.png` });
          // 3段の ヒント（言葉 → 見る 所 → 答えに 近い）
          const hint = page.getByTestId("hint-ladder-btn");
          await hint.click();
          await expect(page.getByTestId("hint-step-1")).toBeVisible();
          await expect(page.getByTestId("hint-word-fukuso")).toBeVisible();
          await expect(hint).toBeEnabled();
          await hint.click();
          await expect(page.getByTestId("hint-step-2")).toBeVisible();
          await expect(page.getByTestId("dress-rule-rule-visit")).toHaveAttribute(
            "data-hint-on",
            "1",
          );
          await expect(hint).toBeEnabled();
          await hint.click();
          await expect(page.getByTestId("hint-step-3")).toBeVisible();
          await expect(page.getByTestId("hint-ladder")).toHaveAttribute("data-level", "3");
          await page.screenshot({ path: `${SHOTS}/dress-code-hint.png` });
          await put("jacket", "day-come");
          await put("suit", "day-visit");
          await page.getByTestId("dress-check").click();
          await expect(verdict).toHaveAttribute("data-ok", "true");
          await page.screenshot({ path: `${SHOTS}/dress-code-ok.png` });
          // 理由を 1文で 書く（選ぶ 形に しない）
          await expect(page.getByTestId("dress-write")).toBeVisible();
          await page.getByTestId("dress-input").fill("スーツが すきだから。");
          await page.getByTestId("dress-send").click();
          await expect(page.getByTestId("dress-write-ng")).toContainText("お客");
          await page.getByTestId("dress-input").fill("お客さまの 会社へ 行くから、スーツです。");
          await page.getByTestId("dress-send").click();
          await expect(page.getByTestId("dress-write-ok")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/dress-code-write-ok.png` });
          await page.getByTestId("dress-done").click();
          break;
        }
        case "certificate:":
          await page.waitForTimeout(800);
          await page.screenshot({ path: `${SHOTS}/jugyo-zz-certificate.png` });
          expect(errors).toEqual([]);
          return;
        default:
          throw new Error(`思って いない 画面 ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.dream && !done.has("dream")) {
      done.add("dream");
      // 「今日の 流れ」は 1日の 時計（12 §7-2）。今の ステージ1に「今」、7つの ステップ
      await expect(page.getByTestId("day-clock-overlay")).toHaveAttribute("data-mode", "today");
      await expect(page.getByTestId("day-clock-big-now")).toHaveAttribute("data-stage", "stage1");
      await expect(page.getByTestId("day-clock-big")).toHaveAttribute("data-total", "4");
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/jugyo-flow.png` });
    }
    if (p.line || p.dream || p.verdict) {
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!done.has(w)) {
        done.add(w);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/jugyo-wait-${w.replace(/[:]/g, "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(250);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
