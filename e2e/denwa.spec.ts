import { expect, test, type Page } from "@playwright/test";
import { micReady, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「会社の 電話：伝言メモを 書く」（docs/design/09_チケットと朝礼.md §11）を 最初から 最後まで 通す。
 * ヘンディさんに 先週の お礼 → 電話が 鳴る → 出る（名乗り）→ 保留 → 会議室を 見る → 電話に もどる →
 * 「会議中です」→ 聞いた 数を くり返す → ほかに 聞く（9人）→ 田中さんの メモを 見る（選ぶ）→
 * 伝言メモを 書く（だれから・何の 件・何が どう 変わるか）→ ヘンディさんの 机に 置く → ヘンディさんが もどる → 修了証。
 * 声の 会話（作り物の 声）は、はじめに 足りない 言い方を する。選ぶ 問題・書く 問題は、1回目に わざと まちがえる。
 * Gemini の キーは 無い（決まりで 判定する）。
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

async function dengon(page: Page) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`dengon-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("dengon")).toBeVisible();
  // 左に 電話で 聞いた こと（8人まで）と 山田さんの メモ。受けた 人は 自分の 名前
  await expect(page.getByTestId("dengon-call")).toContainText(/8人(にん)?までに/);
  // 名前の 札は、電話を くれた 小川店長
  await expect(page.getByTestId("dengon-call")).toContainText("店長");
  await expect(page.getByTestId("dengon-draft")).toContainText("ありました");
  await expect(page.locator('[data-testid^="dengon-input-"]')).toHaveCount(3);
  await expect(page.getByTestId("dengon-taken")).toContainText("ソク");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/denwa-memo-1-write.png` });
  // 1回目: 山田さんと 同じ「電話が ありました」＋ 数の 向きが 逆
  await fill({
    dare: "電話が ありました。",
    ken: "予約の 人数の 件",
    kawari: "8人から 10人",
  });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("dengon-verdict")).toContainText("不合格");
  await expect(page.getByTestId("dengon-item-dare")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("dengon-item-ken")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("dengon-item-kawari")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("dengon-fix")).toContainText("名前");
  await expect(page.getByTestId("dengon-source")).toHaveAttribute("data-source", "rule");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/denwa-memo-2-fail.png` });
  // 2回目: だれから・数を 直す（全角の 数字でも よい）
  await fill({ dare: "Aobaの 小川店長", kawari: "１０人から ８人に" });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("dengon-item-kawari")).toHaveAttribute("data-status", "ok");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/denwa-memo-3-pass.png` });
  await page.getByTestId("dengon-next").click();
}

/** 声の 会話の 代わり（はじめに 足りない 言い方 → 次で 合格）。 */
const FAKE: Record<string, { answers: string[]; reply: string }> = {
  "denwa-orei": {
    answers: ["おはようございます。", "おはようございます。先週はありがとうございました。"],
    reply: "いいえ。質問、よかったですよ。",
  },
  "denwa-nanori": {
    answers: ["もしもし", "お電話ありがとうございます。ネクストメイクのソクです。"],
    reply: "Aobaの小川です。",
  },
  "denwa-inai": {
    answers: ["いません。", "申し訳ございません。ヘンディは、会議中です。"],
    reply: "そうですか。",
  },
  "denwa-fukusho8": { answers: ["はい", "8人までですね。"], reply: "はい。8人までです。" },
  "denwa-hoka": {
    answers: ["9人の時は、どうしますか。"],
    reply: "お店に 電話を ください、と 書いて ください。",
  },
};

test("会社の 電話で 伝言メモを 書く ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(21 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // にせの DB（学生の 答えの 記録が ここに 足される）
  await page.addInitScript(() => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = { rows: [] } as never;
  });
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

  await page.goto("/stage/denwa?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 声で 電話に 出る（キーが ある 人だけに 出る）のは、作り物の 声で 通す
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 20 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/denwa-preview-${p.sectionId}.png` });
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
        case "certificate":
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/denwa-zz-certificate.png` });
          expect(panels).toEqual([
            "talk:denwa-orei",
            "talk:denwa-nanori",
            "talk:denwa-inai",
            "talk:denwa-fukusho8",
            "talk:denwa-hoka",
            "dengon:aoba-ogawa",
            "certificate:",
          ]);
          expect(tips).toEqual(["uchi-san"]);
          expect(waits).toEqual([
            "click:hendy",
            "click:phone",
            "click:phone",
            "click:door-a",
            "click:phone",
            "click:my-desk",
            "click:hendy-desk",
            "click:hendy",
          ]);
          expect(choices).toBe(1);
          // 9人の 時を 聞けたら、あとの ステージ（設計書）の ために 覚える
          expect(
            await page.evaluate(
              () =>
                JSON.parse(localStorage.getItem("nexmax-it-quest:yoyaku") ?? "{}").state?.kyunin,
            ),
          ).toBe(true);
          {
            // 答えの 記録: 声で 話した 分が「speak」で 入って いて、同じ 答えが 重なって いない
            await page.waitForTimeout(11000);
            const answers = await page.evaluate(
              () =>
                (
                  window as unknown as {
                    __fakeProgress?: {
                      answers?: {
                        kind: string;
                        item_id: string;
                        section_id: string;
                        try: number;
                      }[];
                    };
                  }
                ).__fakeProgress?.answers ?? [],
            );
            const spoken = answers.filter((a) => a.kind === "speak");
            expect(spoken.length).toBeGreaterThanOrEqual(2);
            // 「ほかの 用事」（denwa-hoka）は 正しい 答えが 無いので、free: が 付いた 名前で 入る
            expect(spoken.every((a) => /^(free:)?talk:denwa-/.test(a.item_id))).toBe(true);
            const keys = answers.map((a) => `${a.section_id}/${a.item_id}/${a.try}`);
            expect(new Set(keys).size).toBe(keys.length);
          }
          expect(errors).toEqual([]);
          return;
        case "dengon":
          await dengon(page);
          break;
        case "talk": {
          // 声で 話す（作り物の 声の 認識）
          await page.evaluate((f) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = f;
          }, FAKE[p.panel.mode!]!);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 50; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
            }
          }
          await page.screenshot({ path: `${SHOTS}/denwa-talk-${p.panel.mode}.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/denwa-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/denwa-choice-${choices}.png` });
        // 正しいのは 1つ目。わざと 2つ目を 選ぶ
        await page.getByTestId("choice-1").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await expect(page.getByText("不正解").first()).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/denwa-choice-${choices}-wrong.png` });
      } else {
        await page.getByTestId("choice-0").click();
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
        await page.screenshot({ path: `${SHOTS}/denwa-stage-${p.sectionId}.png` });
      }
      // 会議中の 札・電話・机の 上の 伝言メモ・もどった ヘンディさんを 写真に 残す
      for (const [mark, name] of [
        ["会議中です", "meeting"],
        ["少々 お待ち", "phone"],
        ["置きました", "memo"],
        ["メモで、すぐ 分かりました", "hendy-back"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/denwa-fx-${name}.png` });
        }
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const key = `${w}#${waits.filter((x) => x === w).length}`;
      if (!seen.has(`wait-${key}`)) {
        seen.add(`wait-${key}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/denwa-wait-${waits.length}-${w.replace(":", "-")}.png`,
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
