import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「会社の 電話（上級）：聞いて メモする」（docs/design/09_チケットと朝礼.md §11-7）を 最初から 最後まで 通す。
 * 行き先 ボード → 電話に 出る → 相手（Aoba 青山店の 小川店長）の 声を 聞いて 答える（書く／言う）→
 * 番号を 復唱（相手が 1回 数字を 直す）→ 時間が 6時に 変わる → 見本なしで 伝言メモ → 机に 置く →
 * 次の 日: 自分から 電話を かける（番号を 打つ → 名乗る → 店長を 呼んで もらう → 用件 → お礼 → 切る。§11-8）→ 修了証。
 * 1本目: キーが 無い（ブラウザの 声。作り物の __fakeSpeak）。字は かくれて いて、2回 聞き直すと 字を 見られる。
 * 2本目: キーが ある（作り物の Gemini Live）。マイクで 言う。
 * どちらも 1回目は わざと まちがえる。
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
  hintLevel: number;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 学生の 答え（番ごと。1回目は まちがい、2回目で 合格）。 */
const ANSWERS: [string, string][] = [
  ["もしもし。", "お電話 ありがとうございます。ネクストメイクで ございます。"],
  ["ヘンディさんは 外出して おります。", "申し訳ございません。ヘンディは 外出して おります。"],
  ["090-0246-1357", "090-0246-1357ですね。"],
  ["分かりました。", "1375ですね。"],
  ["かしこまりました。ヘンディさんに 伝えます。", "かしこまりました。ヘンディに 伝えます。"],
];

async function waitYou(page: Page, turn: number) {
  await expect(page.getByTestId("call")).toHaveAttribute("data-turn", String(turn));
  await expect(page.getByTestId("call")).toHaveAttribute("data-phase", "you", { timeout: 8000 });
}

/** キーが 無い 電話（ブラウザの 声）。書いて 答える。 */
async function callSpeech(page: Page, tag: string) {
  await expect(page.getByTestId("call")).toHaveAttribute("data-phase", "ring");
  await expect(page.getByTestId("call-number")).toContainText("03-6345-0123");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${tag}-call-0-ring.png` });
  await page.getByTestId("call-pickup").click();
  await expect(page.getByTestId("call")).toHaveAttribute("data-mode", "speech");
  for (let i = 0; i < ANSWERS.length; i += 1) {
    await waitYou(page, i);
    if (i === 1) {
      // 字は かくれて いる。声で 読んだ
      await expect(page.getByTestId("call-line-hidden").first()).toBeVisible();
      await expect(page.getByTestId("call-line")).toHaveCount(0);
      const said = await page.evaluate(
        () => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak,
      );
      expect(said.join(" ")).toContain("おがわ");
      await page.screenshot({ path: `${SHOTS}/${tag}-call-1-hidden.png` });
      // 2回 聞き直すと「字を 見る」が 出る。見ると ヒントの 段が 上がる
      await expect(page.getByTestId("call-show-text")).toHaveCount(0);
      await page.getByTestId("call-replay").click();
      await waitYou(page, i);
      await expect(page.getByTestId("call-show-text")).toHaveCount(0);
      await page.getByTestId("call-replay").click();
      await waitYou(page, i);
      await expect(page.getByTestId("call-replay")).toHaveAttribute("data-count", "2");
      expect((await play(page)).hintLevel).toBe(0);
      await page.getByTestId("call-show-text").click();
      await expect(page.getByTestId("call-line").first()).toBeVisible();
      expect((await play(page)).hintLevel).toBe(1);
    }
    if (i === 2) {
      // 番号は ブラウザの 声で 1けたずつ 読む
      const said = await page.evaluate(
        () => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak,
      );
      expect(said.join(" ")).toContain("ぜろきゅうぜろぜろにいよんろくいちさんごおなな");
      // 番号を 自分の メモに 書く（次の 伝言メモの 画面に 出る）
      await page
        .getByTestId("call-notes")
        .fill("青山店 店長\nメニュー 写真\n5時 携帯\n090-0246-1357");
    }
    const [wrong, right] = ANSWERS[i]!;
    await page.getByTestId("call-input").fill(wrong);
    await page.getByTestId("call-send").click();
    await expect(page.getByTestId("call-verdict")).toHaveAttribute("data-ok", "false");
    // 「さん」を 付けた ときは「不正解です。」と はっきり 言う
    if (i === 1) await expect(page.getByTestId("call-verdict")).toContainText("不正解");
    if (i === 1 || i === 2) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/${tag}-call-${i}-wrong.png` });
    }
    await page.getByTestId("call-input").fill(right);
    await page.getByTestId("call-send").click();
    await expect(page.getByTestId("call-me")).toHaveCount(i + 1);
  }
  // 時間が 変わった → メモを 直す
  await page
    .getByTestId("call-notes")
    .fill("青山店 店長\nメニュー 写真\n6時まで 携帯\n090-0246-1375");
  await expect(page.getByTestId("call")).toHaveAttribute("data-phase", "end", { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${tag}-call-9-end.png` });
  await page.getByTestId("call-done").click();
}

/** キーが ある 電話（作り物の Gemini Live）。マイクで 言う。 */
async function callLive(page: Page, tag: string) {
  await page.evaluate((a) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい。" };
  }, ANSWERS.flat());
  await page.getByTestId("call-pickup").click();
  await expect(page.getByTestId("call")).toHaveAttribute("data-mode", "live");
  for (let i = 0; i < ANSWERS.length; i += 1) {
    for (const ok of [false, true]) {
      await waitYou(page, i);
      if (i === 2 && !ok) {
        await expect(page.getByTestId("call-line-hidden").first()).toBeVisible();
        await page
          .getByTestId("call-notes")
          .fill("青山店 店長 メニュー写真 6時 携帯 090-0246-1375");
        await page.screenshot({ path: `${SHOTS}/${tag}-call-2-live.png` });
      }
      await page.getByTestId("call-mic").click();
      await expect(page.getByTestId("call")).toHaveAttribute("data-phase", "talking");
      await page.getByTestId("call-mic").click();
      if (!ok) {
        await expect(page.getByTestId("call-verdict")).toHaveAttribute("data-ok", "false");
        await expect(page.getByTestId("call-heard")).toBeVisible();
      } else {
        await expect(page.getByTestId("call-me")).toHaveCount(i + 1);
      }
    }
  }
  await expect(page.getByTestId("call")).toHaveAttribute("data-phase", "end", { timeout: 8000 });
  await page.screenshot({ path: `${SHOTS}/${tag}-call-9-end.png` });
  await page.getByTestId("call-done").click();
}

/** 自分から かける 電話の 答え（番ごと。人が 代わる 番は 学生の 番では ない）。 */
const OUT_ANSWERS: [turn: number, wrong: string, right: string][] = [
  [0, "もしもし、ソクです。", "お世話に なって おります。ネクストメイクの ソクです。"],
  [1, "写真の 件です。", "小川店長は いらっしゃいますか。"],
  [3, "写真の 件です。", "ネクストメイクの ソクです。写真の 件で お電話しました。"],
  [4, "15枚 お願いします。", "写真は 5枚 お願いします。"],
  [5, "ありがとう ございます。", "ありがとう ございます。失礼します。"],
];

/** 番号を 打つ（1回目は きのうの 携帯の 番号）。 */
async function dial(page: Page, tag: string) {
  const call = page.getByTestId("call");
  await expect(call).toHaveAttribute("data-phase", "ring");
  await expect(page.getByTestId("call-prep")).toContainText("03-6345-0123");
  await expect(page.getByTestId("call-prep")).toContainText("小川");
  await expect(page.getByTestId("call-pickup")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${tag}-out-0-dial.png` });
  await page.getByTestId("call-dial-input").fill("090-0246-1375");
  await page.getByTestId("call-dial-go").click();
  await expect(page.getByTestId("call-dial-ng")).toBeVisible();
  await expect(call).toHaveAttribute("data-phase", "ring");
  await page.getByTestId("call-dial-input").fill("03-6345-0123");
  await page.getByTestId("call-dial-input").press("Enter");
}

async function callOut(page: Page, tag: string, live: boolean) {
  const call = page.getByTestId("call");
  if (live)
    await page.evaluate(
      (a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい。" };
      },
      OUT_ANSWERS.flatMap(([, wrong, right]) => [wrong, right]),
    );
  await dial(page, tag);
  await expect(call).toHaveAttribute("data-mode", live ? "live" : "speech");
  const say = async (text: string) => {
    if (live) {
      await page.getByTestId("call-mic").click();
      await expect(call).toHaveAttribute("data-phase", "talking");
      await page.getByTestId("call-mic").click();
    } else {
      await page.getByTestId("call-input").fill(text);
      await page.getByTestId("call-send").click();
    }
  };
  for (const [n, [turn, wrong, right]] of OUT_ANSWERS.entries()) {
    await expect(call).toHaveAttribute("data-turn", String(turn), { timeout: 12000 });
    await waitYou(page, turn);
    // 枚数の 所では、3回 だめなら 見本が 出て 進める（声が 無い とき）
    const stuck = turn === 4 && !live;
    for (let i = 0; i < (stuck ? 3 : 1); i += 1) {
      await expect(page.getByTestId("call-stuck")).toHaveCount(0);
      await say(wrong);
      await expect(page.getByTestId("call-verdict")).toHaveAttribute("data-ok", "false");
      await waitYou(page, turn);
    }
    if (stuck) {
      await expect(page.getByTestId("call-stuck")).toContainText("5枚");
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/${tag}-out-4-stuck.png` });
      await page.getByTestId("call-skip").click();
    } else await say(right);
    await expect(page.getByTestId("call-me")).toHaveCount(n + 1);
    if (turn === 3) await page.screenshot({ path: `${SHOTS}/${tag}-out-3-tencho.png` });
  }
  await expect(call).toHaveAttribute("data-phase", "end", { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${tag}-out-9-end.png` });
  await page.getByTestId("call-done").click();
}

async function memo(page: Page, tag: string, notes: string) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`dengon-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("dengon")).toBeVisible();
  // 左は 自分の メモだけ（アプリの 見本・電話の 文は 出さない）
  await expect(page.getByTestId("dengon-notes")).toContainText(notes);
  await expect(page.getByTestId("dengon-call")).toHaveCount(0);
  await expect(page.getByTestId("dengon-draft")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${tag}-memo-1-write.png` });
  // 1回目: 画面に 出た 会社の 番号・最初の 時間（どちらも 古い）
  await fill({
    dare: "Aobaの 店長",
    ken: "メニューの 写真の 件",
    bango: "03-6345-0123",
    jikan: "5時までに",
  });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("dengon-verdict")).toContainText("不合格");
  await expect(page.getByTestId("dengon-item-dare")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("dengon-item-ken")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("dengon-item-bango")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("dengon-item-jikan")).toHaveAttribute("data-status", "missing");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${tag}-memo-2-fail.png` });
  await fill({ dare: "Aoba 青山店の 小川店長", bango: "携帯 090-0246-1375", jikan: "6時までに" });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${tag}-memo-3-pass.png` });
  await page.getByTestId("dengon-next").click();
}

async function run(page: Page, tag: string, live: boolean) {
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
  await page.goto("/stage/denwa-adv?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (!live)
    await page.evaluate(() => {
      (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak = [];
    });

  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 15 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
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
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "dengon:call:umeda-tencho",
          "dengon:umeda-tencho",
          "dengon:call:aoyama-orikaeshi",
          "certificate:",
        ]);
        expect(waits).toEqual([
          "click:ikisaki",
          "click:phone",
          "click:my-desk",
          "click:hendy-desk",
          "click:hendy",
          "click:hendy",
          "click:orikaeshi-memo",
          "click:phone",
        ]);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "dengon") throw new Error(`知らない 画面: ${key}`);
      if (p.panel.mode === "call:aoyama-orikaeshi") await callOut(page, tag, live);
      else if (p.panel.mode?.startsWith("call:")) {
        if (live) await callLive(page, tag);
        else await callSpeech(page, tag);
      } else await memo(page, tag, live ? "090-0246-1375" : "6時まで");
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.verdict || p.line) {
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${tag}-stage-${p.sectionId}.png` });
      }
      const text = p.line?.text ?? "";
      if (text.includes("先に 見ます") && !seen.has("prep")) {
        seen.add("prep");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${tag}-fx-prep.png` });
      }
      if (text.includes("行き先") && !seen.has("board")) {
        seen.add("board");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${tag}-fx-board.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const at = p.sectionId === "s04-orikaeshi" ? "s04-" : "";
      if (!seen.has(`${at}wait-${w}`)) {
        seen.add(`${at}wait-${w}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/${tag}-${at}wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("電話の 上級（キーなし・ブラウザの 声）を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(16 * 60 * 1000);
  await run(page, "denwa-adv", false);
  // ステージを 選ぶ 画面の「上級に 挑戦する」に ✓
  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "aoba");
  await page.getByTestId("stage-tab-denwa").click();
  await expect(page.getByTestId("denwa-adv-start")).toBeEnabled();
  await expect(page.getByTestId("denwa-adv-start")).toContainText("✓");
  await page.getByTestId("denwa-adv-start").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/denwa-adv-select.png` });
});

test("電話の 上級（キーあり・作り物の Gemini Live）を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(16 * 60 * 1000);
  await run(page, "denwa-adv-live", true);
});
