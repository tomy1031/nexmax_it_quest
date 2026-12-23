import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";
import { fixtureUser } from "../scripts/playwright_auth_fixture.mjs";

/**
 * 仕事「Aoba：整理と 見積もり」（docs/design/19_案件の構成.md §15）を 通す。Gemini の キーは 無い（決まりで 判定する）。
 * 1. ステージ3の 保存が 無い: 会議室の ホワイトボードで カードを 3つに 分ける（1回目は「相談中」の 写真を「必ず」に
 *    置いて 不正解）→ 理由を 1文（1回目は 理由が 無い）→ ヘンディさん → かべの 画面 → ページを 数える → 大きさ
 *    （1回目は まちがえる）→ 合計の 日数（1回目は 7日）→ 金額（1回目は「万」）→ 選ぶ 問題 → 自分の 席で メール
 *    （1回目は 似た 名前の 山元さんを 選んで 送れない）→ 山本社長の 返事 → 山田さんの 豆知識 → ヘンディさんに 報告
 *    （声で 言う → キーが 無いので 書く）→ NMチャットで 連絡 → 修了証。答えの 記録も 見る。
 * 2. ステージ3の 保存が ある: カードの「〇〇が 聞いた」が 自分に なる。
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
const expectText = (page: Page, testid: string, text: string) =>
  expect.poll(() => plain(page, testid), { timeout: 20_000 }).toContain(text.replace(/\s+/g, ""));

/** ステージ3の ミーティングの 保存（端末。ログインして いない 時の 名前）。 */
// テストは ログイン 済み（playwright.config.ts）なので、保存の 名前と「聞いた 人」は ログインの id
const ME = fixtureUser.id;
const STAGE3_SAVE_KEY = `nexmax-it-quest:team-save:stage3:${ME}:aoba-kickoff`;

async function open(page: Page, withSave: boolean) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(
    ([key, save, me]) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
      );
      const raw = localStorage.getItem("nexmax-it-quest:game");
      const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
      g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
      if (save)
        localStorage.setItem(
          key!,
          JSON.stringify({
            opened: { job1: { by: me, q: "q1" }, cond: { by: me, q: "q2" } },
            undecided: ["photo"],
          }),
        );
    },
    [STAGE3_SAVE_KEY, withSave, ME] as const,
  );
  await page.goto("/stage/aoba-seiri?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** カードを 押して 列を 押す。 */
async function put(page: Page, card: string, col: "must" | "nice" | "later") {
  await page.getByTestId(`seiri-card-${card}`).click();
  await expect(page.getByTestId(`seiri-card-${card}`)).toHaveAttribute("data-selected", "true");
  await page.getByTestId(`seiri-col-${col}`).click();
}

async function board(page: Page, shot: string, useModel = false) {
  await expect(page.getByTestId("seiri")).toHaveAttribute("data-mode", "board");
  await expect(page.getByTestId("seiri-replay-0")).toBeVisible();
  await expect(page.getByTestId("seiri-decide")).toBeDisabled();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${shot}-board-1.png` });
  // 1回目:「相談中」の 写真を「必ず」に 置く
  for (const c of ["form", "jobs", "cond", "pay"]) await put(page, c, "must");
  await put(page, "design", "nice");
  // 会社の 話を「必ず」に しても 不正解に しない（useModel の 回で ためす）
  await put(page, "why", useModel ? "must" : "nice");
  await put(page, "english", "later");
  await put(page, "photo", "must");
  await expect(page.getByTestId("seiri-decide")).toBeEnabled();
  await page.getByTestId("seiri-decide").click();
  await expect(page.getByTestId("seiri-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "seiri-verdict", "不正解");
  await expect(page.getByTestId("seiri-card-photo")).toHaveAttribute("data-mark", "ng");
  await expect(page.getByTestId("seiri-card-form")).toHaveAttribute("data-mark", "ok");
  await expect(page.getByTestId("seiri-fix")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${shot}-board-2-ng.png` });
  // 写真を「あとで」に 置き直す（できれば・あとでは どちらでも よい）
  await put(page, "photo", "later");
  await expect(page.getByTestId("seiri-card-photo")).toHaveAttribute("data-mark", "");
  await page.getByTestId("seiri-decide").click();
  // 理由を 1文: 1回目は 理由が 無い
  await expect(page.getByTestId("seiri-reason")).toBeVisible();
  await expect(page.getByTestId("seiri-kakunin")).toHaveCount(useModel ? 1 : 0);
  await expect(page.getByTestId("seiri-reason-card-photo")).toHaveCount(0);
  await page.getByTestId("seiri-reason-card-form").click();
  await page.getByTestId("seiri-reason-input").fill("必ずです。");
  await page.getByTestId("seiri-reason-send").click();
  await expect(page.getByTestId("seiri-reason-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: `${SHOTS}/${shot}-board-3-reason-ng.png` });
  if (useModel) {
    // 3回 続けて 合格できない（理由が 無い・関係の ない 理由）→ 見本と「つぎへ」が 出る → 見本で 先へ
    await expect(page.getByTestId("seiri-reason-model")).toHaveCount(0);
    // 1回目（上の「必ずです。」）と 2回目まで は 見本が 出ない
    for (const bad of ["8月から 働きます。"]) {
      await page.getByTestId("seiri-reason-input").fill(bad);
      await page.getByTestId("seiri-reason-send").click();
      await expect(page.getByTestId("seiri-reason-verdict")).toHaveAttribute("data-ok", "false");
      await expect(page.getByTestId("seiri-reason-model")).toHaveCount(0);
    }
    await page.getByTestId("seiri-reason-input").fill("きれいだから、必ず 要ります。");
    await page.getByTestId("seiri-reason-send").click();
    await expect(page.getByTestId("seiri-reason-model")).toBeVisible();
    await expectText(page, "seiri-reason-model", "応募フォームが ないと");
    await page.screenshot({ path: `${SHOTS}/${shot}-board-3b-reason-model.png` });
    await page.getByTestId("seiri-reason-skip").click();
  } else {
    await page.getByTestId("seiri-reason-input").fill("応募が できないから、必ず 要ります。");
    await page.getByTestId("seiri-reason-send").click();
  }
  await expect(page.getByTestId("seiri-reason-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${shot}-board-4-ok.png` });
  await page.getByTestId("seiri-next").click();
}

async function kazoeru(page: Page) {
  await expect(page.getByTestId("seiri")).toHaveAttribute("data-mode", "kazoeru");
  await expect(page.getByTestId("seiri-base")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/seiri-kazoeru-1.png` });
  for (const p of ["top", "sado", "tencho", "form"])
    await page.getByTestId(`seiri-page-count-${p}`).click();
  await expectText(page, "seiri-count", "4");
  // 大きさ: 1回目は トップを「同じ」に する
  await page.getByTestId("seiri-size-top-same").click();
  await expect(page.getByTestId("seiri-size-verdict")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/seiri-kazoeru-2-size-ng.png` });
  for (const [p, s] of [
    ["top", "big"],
    ["sado", "same"],
    ["tencho", "same"],
    ["form", "small"],
  ] as const)
    await page.getByTestId(`seiri-size-${p}-${s}`).click();
  await expect(page.getByTestId("seiri-page-top")).toHaveAttribute("data-size", "big");
  // 合計の 日数: 1回目は 7日
  await page.getByTestId("seiri-days-input").fill("7");
  await page.getByTestId("seiri-total-check").click();
  await expect(page.getByTestId("seiri-total-verdict")).toBeVisible();
  await page.getByTestId("seiri-days-input").fill("8");
  await page.getByTestId("seiri-total-check").click();
  // 金額: 1回目は「40万」→ 数字で 書く ように 言う
  await page.getByTestId("seiri-amount-input").fill("40万");
  await page.getByTestId("seiri-total-check").click();
  await expect(page.getByTestId("seiri-total-verdict")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/seiri-kazoeru-3-man.png` });
  await page.getByTestId("seiri-amount-input").fill("400,000");
  await page.getByTestId("seiri-total-check").click();
  await expect(page.getByTestId("seiri-total-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "seiri-total-verdict", "400,000");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/seiri-kazoeru-4-done.png` });
  await page.getByTestId("seiri-next").click();
}

async function mail(page: Page) {
  await expect(page.getByTestId("mail")).toBeVisible();
  await expect(page.getByTestId("mail-attach")).toBeVisible();
  await expectText(page, "mail-attach", "400,000");
  await page.getByTestId("mail-input-subject").fill("採用ページの お見積もり");
  await page.getByTestId("mail-input-atena").fill("Aoba株式会社 山本様");
  await page.getByTestId("mail-input-musubi").fill("よろしく お願いいたします。");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/seiri-mail-1.png` });
  // 1回目: 似た 名前の 山元さん（ちがう 会社）→ 送らない
  await page.getByTestId("mail-to-choice-0").click();
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-to-verdict")).toBeVisible();
  await expectText(page, "mail-to-verdict", "ミドリ印刷");
  await expect(page.getByTestId("mail-sent")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/seiri-mail-2-to-ng.png` });
  await page.getByTestId("mail-to-choice-1").click();
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "mail-reply", "これでお願いします");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/seiri-mail-3-reply.png` });
  await page.getByTestId("mail-next").click();
}

async function tsutaeru(page: Page) {
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/seiri-tsutaeru-1.png` });
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page.getByTestId("tsutaeru-input-nani").fill("宛先に 似た 名前が あります。");
  await page.getByTestId("tsutaeru-input-shita").fill("山本社長を 選んで 送りました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/seiri-tsutaeru-2-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page) {
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await page.getByTestId("renraku-post-input-dare").fill("みなさん、");
  await page.getByTestId("renraku-post-input-nani").fill("宛先に 似た 名前が あります。");
  await page
    .getByTestId("renraku-post-input-onegai")
    .fill("送る 前に 会社の 名前を 確かめて ください。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-done")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/seiri-post.png` });
  await page.getByTestId("nmchat-close").click();
}

test("整理と 見積もりの ステージを 最初から 最後まで 通す（ステージ3の 保存 なし）", async ({
  page,
}) => {
  test.setTimeout(14 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, false);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + 13 * 60 * 1000;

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
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/seiri-zz-certificate.png` });
          expect(panels).toEqual([
            "seiri:board",
            "seiri:kazoeru",
            "mail:aoba-mitsumori",
            "tsutaeru:atesaki",
            "nmchat:post:atesaki",
            "certificate:",
          ]);
          expect(tips).toEqual(["seiri-yusen", "atesaki-yamada"]);
          expect(waits).toEqual([
            "click:board",
            "click:hendy",
            "click:page-screen",
            "click:my-desk",
            "click:hendy",
          ]);
          // 先生の 画面へ 送る 答えの 記録（10秒に 1回 まとめて 送る）
          await page.waitForTimeout(11000);
          const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
            kind: string;
            item_id: string;
            answer: string;
            result: string;
          }[];
          const of = (id: string) => rows.filter((r) => r.item_id === id).map((r) => r.result);
          expect(of("seiri:board")).toEqual(["ng", "ok"]);
          expect(of("seiri:reason")).toEqual(["ng", "ok"]);
          expect(rows.find((r) => r.item_id === "seiri:reason" && r.result === "ok")?.answer).toBe(
            "応募が できないから、必ず 要ります。",
          );
          expect(of("seiri:count")).toEqual(["ok"]);
          expect(of("seiri:size:top")).toEqual(["ng", "ok"]);
          expect(of("seiri:days")).toEqual(["ng", "ok"]);
          expect(of("seiri:amount")).toEqual(["ng", "ok"]);
          expect(of("mail:aoba-mitsumori:to")).toEqual(["ng", "ok"]);
          expect(of("mail:aoba-mitsumori:subject")).toEqual(["ok"]);
          expect(of("tsutaeru:atesaki:write")).toEqual(["ok"]);
          expect(of("nmchat-post:atesaki")).toEqual(["ok"]);
          expect(errors).toEqual([]);
          return;
        }
        case "seiri:board":
          await board(page, "seiri");
          break;
        case "seiri:kazoeru":
          await kazoeru(page);
          break;
        case "mail:aoba-mitsumori":
          await mail(page);
          break;
        case "tsutaeru:atesaki":
          await tsutaeru(page);
          break;
        case "nmchat:post:atesaki":
          await post(page);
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
      await page.screenshot({ path: `${SHOTS}/seiri-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/seiri-choice.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/seiri-stage-${p.sectionId}.png` });
      }
      // 3D の ホワイトボード（分けた あと）と かべの 画面（数えた あと）を 写真に 残す
      for (const [mark, name] of [
        ["優先が", "fx-board"],
        ["4枚で", "fx-screen"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/seiri-${name}.png` });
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
          path: `${SHOTS}/seiri-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

test("ステージ3の 保存が あると、カードの「聞いた 人」が 自分に なる", async ({ page }) => {
  test.setTimeout(8 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, true);
  const deadline = Date.now() + 7 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      expect(`${p.panel.id}:${p.panel.mode ?? ""}`).toBe("seiri:board");
      // 自分が 聞いた カード（ステージ3で 開いた・相談中と 言われた）
      // 色と 英語の ページは、はじめの 聞く 練習で 全員が 聞いて いる
      for (const c of ["jobs", "cond", "photo", "design", "english"])
        await expect(page.getByTestId(`seiri-heard-${c}`)).toHaveAttribute("data-mine", "true");
      // はじめから 分かって いる こと・だれも 聞いて いない カード
      for (const c of ["form", "pay", "why"])
        await expect(page.getByTestId(`seiri-heard-${c}`)).toHaveAttribute("data-mine", "false");
      await expectText(page, "seiri-heard-pay", "まだ 聞いて いません");
      await expect(page.getByTestId("seiri-mada")).toBeVisible();
      await expectText(page, "seiri-heard-form", "ヘンディ");
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/seiri-board-saved.png` });
      await board(page, "seiri-saved", true);
      await expect.poll(async () => (await play(page)).panel).toBeNull();
      expect(errors).toEqual([]);
      return;
    }
    if (p.line) {
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
