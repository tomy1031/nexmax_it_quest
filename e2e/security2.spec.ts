import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 3週目の 仕事「見つけたら、伝えて、知らせる」（security2。docs/design/19_案件の構成.md §4）を 最初から 最後まで 通す。
 * Gemini の キーが 無い 学生の 道（声を 選んでも 自動で 書くに なる）。
 * 受信箱（1回目は 本物と する・リンクを 押す）→ となりの 席の パソコン → 全員の 画面の「！」→
 * 行動の 判断（1回目は まちがえる）→ ヘンディさんに 伝える（1回目は 足りない）→ NMチャットで 全員に 知らせる（1回目は 足りない）→
 * 「！」が 消える（前と あとの 写真）→ 前の 話（田中さん）→ 豆知識 → 約束の 1文（1回目は 足りない）→ 修了証。
 * 答えの 記録（伝え方・伝えた 文・知らせた 文・約束）が 残る ことも 見る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
type Ans = { item_id: string; kind: string; answer: string; result: string };

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );
const answers = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { answers?: Ans[] } }).__fakeProgress.answers ?? [],
  );

async function inbox(page: Page) {
  const verdict = page.getByTestId("sec-mail-verdict");
  await expect(page.getByTestId("sec-inbox")).toHaveAttribute("data-done", "false");
  // メールは 1通だけ。見分ける 点は 差出人・急がせる 言葉・リンクの 行き先の 3つ 出る
  await expect(page.locator('[data-testid^="sec-mail-item-"]')).toHaveCount(1);
  await expect(page.getByTestId("sec-found-from")).toBeVisible();
  await expect(page.getByTestId("sec-found-urgent")).toBeVisible();
  await expect(page.getByTestId("sec-found-link")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security2-inbox-1.png` });
  // 1回目: 本物と する → 不正解
  await page.getByTestId("sec-safe").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(verdict).toContainText("不正解");
  // 怪しい → あいさつ（怪しく ない 所）→ 差出人 → 件名 → リンク（見える 字と 行き先が ちがう）
  await page.getByTestId("sec-fake").click();
  await expect(page.getByTestId("sec-mark-left")).toContainText("3");
  await page.getByTestId("sec-part-body-0").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await page.getByTestId("sec-part-from").click();
  await expect(page.getByTestId("sec-found-from")).toHaveAttribute("data-found", "true");
  await page.getByTestId("sec-part-subject").click();
  await expect(page.getByTestId("sec-found-urgent")).toHaveAttribute("data-found", "true");
  await expect(page.getByTestId("sec-inbox")).toHaveAttribute("data-done", "false");
  await page.getByTestId("sec-part-link").click();
  await expect(page.getByTestId("sec-found-link")).toHaveAttribute("data-found", "true");
  await expect(page.getByTestId("sec-inbox")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("sec-inbox-count")).toContainText("1 ／ 1");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security2-inbox-2-done.png` });
  await page.getByTestId("sec-inbox-next").click();
}

async function tsutaeru(page: Page) {
  const panel = page.getByTestId("tsutaeru");
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security2-tsutaeru-1-pick.png` });
  // 声で 言う を 選ぶ → キーが 無いので 自動で 書くに
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(panel).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page.getByTestId("tsutaeru-input-nani").fill("怪しい メールを 見つけました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("tsutaeru-input-shita").fill("リンクは 押して いません。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(panel).toHaveAttribute("data-passed", "true");
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security2-tsutaeru-2-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page) {
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await page.getByTestId("renraku-post-input-dare").fill("みなさん、");
  await page.getByTestId("renraku-post-input-nani").fill("怪しい メールが 来て います。");
  await page.getByTestId("renraku-post-input-onegai").fill("気を つけて ください。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("renraku-post-input-onegai").fill("リンクを 押さないで ください。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-reply")).toHaveCount(3);
  await expect(page.getByTestId("renraku-post-done")).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/security2-post-ok.png` });
  await page.getByTestId("nmchat-close").click();
}

async function promise(page: Page) {
  await expect(page.getByTestId("sec-promise")).toBeVisible();
  await page.getByTestId("sec-input-yakusoku").fill("がんばります。");
  await page.getByTestId("sec-promise-send").click();
  await expect(page.getByTestId("sec-promise-verdict")).toHaveAttribute("data-ok", "false");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security2-promise-1-fail.png` });
  await page
    .getByTestId("sec-input-yakusoku")
    .fill("怪しい メールを 見つけたら、全員に 知らせます。");
  await page.getByTestId("sec-promise-send").click();
  await expect(page.getByTestId("sec-promise-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sec-promise-reply")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security2-promise-2-pass.png` });
  await page.getByTestId("sec-promise-next").click();
}

/** 3D の 場面を 写真に 残す セリフ（文の はじめ → 写真の 名前）。 */
const SHOT_LINES: [string, string, number][] = [
  ["「至急」の メールです。", "my-pc", 1500],
  ["同じ メールです！", "next", 1500],
  ["「！」が 見えますか。", "room-before", 2000],
  ["オフィスを 見て", "room-before2", 1500],
  ["「！」が 消えました！", "room-after", 2500],
  ["これは 前の 話です。", "kako", 1500],
];

test("見つけたら、伝えて、知らせる を 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(24 * 60 * 1000);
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
  await page.goto("/stage/security2?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 答えの 記録を にせの DB に ためる
  await page.evaluate(() => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
    };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  let wrongDone = false;
  const deadline = Date.now() + 23 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/security2-preview-${p.sectionId}.png` });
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
      if (key === "certificate:") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/security2-zz-certificate.png` });
        break;
      }
      switch (key) {
        case "security:inbox:security2":
          await inbox(page);
          break;
        case "tsutaeru:ayashii-mail":
          await tsutaeru(page);
          break;
        case "nmchat:post:ayashii-mail":
          await post(page);
          break;
        case "security:promise:security2":
          await promise(page);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/security2-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongDone) {
        wrongDone = true;
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/security2-choice.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId("choice-1").click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/security2-stage-${p.sectionId}.png` });
      }
      for (const [mark, name, wait] of SHOT_LINES) {
        if (text.replace(/\s+/g, "").startsWith(mark.replace(/\s+/g, "")) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(wait);
          await page.screenshot({ path: `${SHOTS}/security2-fx-${name}.png` });
        }
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/security2-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }

  expect(panels).toEqual([
    "security:inbox:security2",
    "tsutaeru:ayashii-mail",
    "nmchat:post:ayashii-mail",
    "security:promise:security2",
    "certificate:",
  ]);
  expect(tips).toEqual(["zenin-ni-shiraseru"]);
  expect(waits).toEqual(["click:my-desk", "click:sec2-next", "click:hendy", "click:my-desk"]);
  for (const name of ["next", "room-before", "room-after", "kako"])
    expect(seen.has(name)).toBe(true);
  expect(errors).toEqual([]);

  // 答えの 記録: 選んだ 伝え方・伝えた 文・チャットの 文・約束の 文（不合格と 合格）
  await expect
    .poll(async () => (await answers(page)).map((a) => `${a.item_id}=${a.result}`), {
      timeout: 20_000,
    })
    .toEqual(
      expect.arrayContaining([
        "free:tsutaeru:ayashii-mail:way=ok",
        "tsutaeru:ayashii-mail:write=ng",
        "tsutaeru:ayashii-mail:write=ok",
        "nmchat-post:ayashii-mail=ng",
        "nmchat-post:ayashii-mail=ok",
        "security2:promise=ng",
        "security2:promise=ok",
      ]),
    );
  const all = await answers(page);
  expect(all.find((a) => a.item_id === "security2:promise" && a.result === "ok")?.answer).toContain(
    "知らせます",
  );
});
