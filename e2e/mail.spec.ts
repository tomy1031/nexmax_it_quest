import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「採用ページの 公開と、会議の メール」（docs/design/09_チケットと朝礼.md §13）を 最初から 最後まで 通す。
 * 自分の 席で 採用ページを 2つの 幅で 見る（「応募する」を 押して、ヘンディさんに 答える）→ 公開する →
 * ヘンディさんと 話す → かべの 画面 → 予定の 表で 空いて いる こまを 3つ（1回目は 予定の ある こまを 押す）→
 * 見本の メール（なぜ？を 1つ 開く）→ 選ぶ 問題 2つ → 自分の 席で メールを 書く（1回目は わざと まちがえる）→
 * 山田さんの メール → 選ぶ 問題 → 山本社長の 返事（候補日の 2つ目）→ 予定に 入れる（1回目は ちがう こま）→
 * 1行の 返信（1回目は「了解です」）→ ヘンディさん → 修了証。Gemini の キーは 無い（決まりで 判定する）。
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

/** ふりがな（rt）を のぞいた 字（「お休み」が「お休やすみ」に ならない ように）。 */
const plain = (page: Page, testid: string, nth = 0) =>
  page
    .getByTestId(testid)
    .nth(nth)
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll("rt, rp").forEach((x) => x.remove());
      return c.textContent ?? "";
    });

/** 6月30日の 次の 月曜日から day 日目（月曜日=1）。content/nittei.json の weekAfter と 同じ。 */
function day(n: number): { md: string; w: string } {
  const base = new Date(2027, 5, 30);
  const add = (8 - base.getDay()) % 7 || 7;
  const d = new Date(2027, 5, 30 + add + n - 1);
  return { md: `${d.getMonth() + 1}月${d.getDate()}日`, w: "日月火水木金土"[d.getDay()]! };
}
const slot = (n: number, time: string) => `${day(n).md}（${day(n).w}）${time}`;

/** 公開の 前に、PCの 幅と スマホの 幅で 見て、「応募する」を 押す。 */
async function miru(page: Page) {
  await expect(page.getByTestId("kokai")).toHaveAttribute("data-mode", "saiyo:miru");
  await expect(page.getByTestId("kokai-step-pc")).toHaveAttribute("data-done", "true");
  for (const id of ["sp", "obo"])
    await expect(page.getByTestId(`kokai-step-${id}`)).toHaveAttribute("data-done", "false");
  await expect(page.getByTestId("kokai-next")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-kokai-1-pc.png` });
  await page.getByTestId("kokai-haba-sp").click();
  await expect(page.getByTestId("kokai-phone")).toBeVisible();
  await expect(page.getByTestId("kokai-step-sp")).toHaveAttribute("data-done", "true");
  await page.getByTestId("kokai-obo").click();
  await expect(page.getByTestId("kokai-obo-done")).toBeVisible();
  await expect(page.getByTestId("kokai-step-obo")).toHaveAttribute("data-done", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-kokai-2-sp.png` });
  await page.getByTestId("kokai-obo-close").click();
  await expect(page.getByTestId("kokai-obo-done")).toHaveCount(0);
  // 3つ 見ても、ヘンディさんに 答えるまでは 先へ 行けない
  await expect(page.getByTestId("kokai-next")).toHaveCount(0);
  await page.getByTestId("kokai-say-input").fill("スマホです。");
  await page.getByTestId("kokai-say-send").click();
  expect(await plain(page, "kokai-reply")).toContain("スマホの 幅も 見ましょう");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-kokai-3-done.png` });
  await page.getByTestId("kokai-next").click();
}

/** 山本社長の チャット →「公開する」→ 見て いる 人が 3つ 出る。 */
async function kokai(page: Page) {
  await expect(page.getByTestId("kokai")).toHaveAttribute("data-mode", "saiyo:kokai");
  await expect(page.getByTestId("yoyaku-msg").first()).toHaveAttribute("data-who", "yamamoto");
  await page.getByTestId("kokai-press").click();
  await expect(page.getByTestId("kokai-done")).toBeVisible();
  for (const id of ["shacho", "gakusei", "kazu"]) {
    await expect(page.getByTestId("kokai-e")).toHaveAttribute("data-e", id);
    if (id === "kazu") await expect(page.getByTestId("kokai-counter")).toContainText("48");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/mail-kokai-4-${id}.png` });
    await page.getByTestId("kokai-next").click();
  }
}

async function find(page: Page) {
  await expect(page.getByTestId("nittei")).toHaveAttribute("data-step", "find");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-find-1.png` });
  // 1回目: 月曜日の 13時（ヘンディさんは 空き、山本社長は お休み）
  await page.getByTestId("nittei-cell-1-pm1").click();
  await expect(page.getByTestId("nittei-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("nittei-verdict")).toContainText("不正解");
  expect(await plain(page, "nittei-verdict")).toContain("お休み");
  await expect(page.getByTestId("nittei-next")).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/mail-find-2-wrong.png` });
  for (const c of ["2-am", "2-pm2", "4-am"]) await page.getByTestId(`nittei-cell-${c}`).click();
  await expect(page.getByTestId("nittei-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("nittei-count")).toContainText("3 / 3");
  await expect(page.getByTestId("nittei-cell-2-am")).toHaveAttribute("data-found", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-find-3-done.png` });
  await page.getByTestId("nittei-next").click();
}

async function sample(page: Page) {
  await expect(page.getByTestId("nittei")).toHaveAttribute("data-step", "sample");
  await expect(page.getByTestId("nittei-part-atena")).toContainText("様");
  await expect(page.getByTestId("nittei-part-aisatsu")).toContainText("おります");
  await expect(page.getByTestId("nittei-part-kouho")).toContainText("10:00〜11:00");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-sample.png` });
  // なぜ？（候補日を 3つ）を 開く → ずかんの カードが 上に 出る
  await page.getByTestId("nittei-why-kouho").click();
  await expect(page.getByTestId("why")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-sample-why.png` });
  await page.getByTestId("why-close").click();
  await page.getByTestId("nittei-next").click();
}

async function write(page: Page) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`mail-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("mail")).toBeVisible();
  // 左に 予定の 表（見つけた こまに ○）、右に 決まった 行（あいさつ・名乗り・用件）
  await expect(page.getByTestId("mail-calendar")).toBeVisible();
  await expect(page.getByTestId("mail-draft")).toHaveCount(0);
  expect(await plain(page, "mail-preset")).toContain("お世話に なって おります");
  await expect(page.getByTestId("mail-preset").nth(1)).toContainText("ソク");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-write-1.png` });
  // 1回目: 件名に 用件が 無い・宛名が「さん」・曜日の まちがい・予定の ある 日・おわりの 時間 なし
  await fill({
    subject: "こんにちは",
    atena: "山本さん",
    kouho1: `${day(2).md}（${day(3).w}）10:00〜11:00`,
    kouho2: slot(4, "15:00〜16:00"),
    kouho3: slot(5, "13:00"),
    musubi: "よろしく お願いします。",
  });
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("mail-verdict")).toContainText("不合格");
  for (const id of ["subject", "atena", "kouho1", "kouho2", "kouho3"])
    await expect(page.getByTestId(`mail-item-${id}`)).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("mail-item-musubi")).toHaveAttribute("data-status", "partial");
  await expect(page.getByTestId("mail-fix")).toContainText("件名");
  await expect(page.getByTestId("mail-source")).toHaveAttribute("data-source", "rule");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-write-2-fail.png` });
  // 2回目: 件名・宛名・候補日を 直す（候補日の 2つ目が 予定の ある 日の まま → その 欄だけ 直す ことが 出る）
  await fill({
    subject: "予約の ページの 打ち合わせの 日程の ご相談",
    atena: "Aoba株式会社 山本様",
    kouho1: slot(2, "10:00〜11:00"),
    kouho3: `${day(5).md.replace("月", "/").replace("日", "")}(${day(5).w}) 13:00-14:00`,
  });
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("mail-item-kouho1")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("mail-item-kouho3")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("mail-item-kouho2")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("mail-fix")).toContainText("ヘンディさん");
  await expect(page.getByTestId("mail-fix")).toContainText("会議");
  await page.screenshot({ path: `${SHOTS}/mail-write-3-fail2.png` });
  // 3回目: 2つ目を 火曜日の 15時に（火曜日が 2つ。山本社長は 火曜日を 断って、金曜日を えらぶ）
  await fill({ kouho2: slot(2, "15:00〜16:00"), musubi: "よろしく お願いいたします。" });
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
  expect(await plain(page, "mail-sent")).toContain(slot(2, "15:00〜16:00"));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-write-4-pass.png` });
  await page.getByTestId("mail-next").click();
}

async function yamada(page: Page) {
  await expect(page.getByTestId("nittei")).toHaveAttribute("data-step", "yamada");
  expect(await plain(page, "nittei-yamada-0")).toContain("件名 なし");
  await expect(page.getByTestId("nittei-yamada-0")).toContainText("いつが いいですか");
  await expect(page.getByTestId("nittei-yamada-count")).toContainText("4回");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-yamada.png` });
  await page.getByTestId("nittei-next").click();
}

async function reply(page: Page) {
  const picked = slot(5, "13:00〜14:00");
  await expect(page.getByTestId("nittei")).toHaveAttribute("data-step", "reply");
  expect(await plain(page, "nittei-picked")).toContain(picked);
  await expect(page.getByTestId("nittei-reply-mail")).toHaveAttribute("data-change", "not-tuesday");
  await expect(page.getByTestId("nittei-reply-mail")).toContainText("すみません");
  await expect(page.getByTestId("nittei-send")).toBeDisabled();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mail-reply-1.png` });
  // 1回目: 断られた 火曜日を 押す → 不正解
  await page.getByTestId("nittei-cell-2-am").click();
  await expect(page.getByTestId("nittei-add-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("nittei-cell-5-pm1").click();
  await expect(page.getByTestId("nittei-add-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("nittei-cell-5-pm1")).toHaveAttribute("data-added", "true");
  // 1行の 返信: 1回目は「了解です」
  await page.getByTestId("nittei-input").fill(`了解です。${picked}で。`);
  await page.getByTestId("nittei-send").click();
  await expect(page.getByTestId("nittei-reply-verdict")).toHaveAttribute("data-ok", "false");
  expect(await plain(page, "nittei-reply-fix")).toContain("承知いたしました");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-reply-2-fail.png` });
  await page.getByTestId("nittei-input").fill(`承知いたしました。${picked}に うかがいます。`);
  await page.getByTestId("nittei-send").click();
  await expect(page.getByTestId("nittei-reply-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mail-reply-3-pass.png` });
  await page.getByTestId("nittei-next").click();
}

test("日程の メールの ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(18 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // にせの DB（答えの 記録が ここに 入る）
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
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

  await page.goto("/stage/mail?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 17 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/mail-preview-${p.sectionId}.png` });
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
      switch (key) {
        case "certificate:":
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/mail-zz-certificate.png` });
          expect(panels).toEqual([
            "kokai:saiyo:miru",
            "kokai:saiyo:kokai",
            "nittei:aoba-meeting:find",
            "nittei:aoba-meeting:sample",
            "mail:aoba-nittei",
            "nittei:aoba-meeting:yamada",
            "nittei:aoba-meeting:reply",
            "certificate:",
          ]);
          expect(tips).toEqual(["nittei-mail"]);
          expect(waits).toEqual([
            "click:my-desk",
            "click:hendy",
            "click:cal-screen",
            "click:my-desk",
            "click:hendy",
          ]);
          expect(choices).toBe(3);
          // 先生の 画面へ 送る 答えの 記録（10秒に 1回 まとめて 送る）
          await page.waitForTimeout(11000);
          {
            const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
              kind: string;
              item_id: string;
              result: string;
              try: number;
            }[];
            const writes = rows.filter((r) => r.kind === "write");
            expect(writes.length).toBeGreaterThan(0);
            // 公開の 前の「学生さんは、何を 使って 見ますか。」の 答え
            expect(rows.filter((r) => r.item_id === "free:kokai:saiyo:kiku")).toHaveLength(1);
            // メールの 欄ごとに 1行（わざと 2回 まちがえて、3回目で 合格）
            const subject = rows.filter((r) => r.item_id === "mail:aoba-nittei:subject");
            expect(subject.map((r) => r.try)).toEqual([1, 2, 3]);
            expect(subject.at(-1)?.result).toBe("ok");
            expect(
              rows.some((r) => r.item_id.startsWith("mail:aoba-nittei:") && r.result === "ng"),
            ).toBe(true);
            // 予定の 表で こまを 選ぶ（1回 まちがえて 3つ 見つける）・予定に 入れる・1行の 返信
            expect(rows.filter((r) => r.item_id === "nittei:aoba-meeting:find")).toHaveLength(4);
            expect(
              rows.filter((r) => r.item_id === "nittei:aoba-meeting:add").map((r) => r.result),
            ).toEqual(["ng", "ok"]);
            const replies = rows.filter((r) => r.item_id === "nittei:aoba-meeting:reply");
            expect(replies.length).toBeGreaterThanOrEqual(2);
            expect(replies.at(-1)?.kind).toBe("write");
            expect(replies.at(-1)?.result).not.toBe("ng");
            // 同じ 答えが 重なって 入って いない（問題ごとの 回数が 1,2,3…と 続く）
            const byItem = new Map<string, number[]>();
            for (const r of rows) byItem.set(r.item_id, [...(byItem.get(r.item_id) ?? []), r.try]);
            for (const [, tries] of byItem) tries.forEach((n, i) => expect(n).toBe(i + 1));
          }
          expect(errors).toEqual([]);
          return;
        case "kokai:saiyo:miru":
          await miru(page);
          break;
        case "kokai:saiyo:kokai":
          await kokai(page);
          break;
        case "nittei:aoba-meeting:find":
          await find(page);
          break;
        case "nittei:aoba-meeting:sample":
          await sample(page);
          break;
        case "mail:aoba-nittei":
          await write(page);
          break;
        case "nittei:aoba-meeting:yamada":
          await yamada(page);
          break;
        case "nittei:aoba-meeting:reply":
          await reply(page);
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
      await page.screenshot({ path: `${SHOTS}/mail-tip-${p.tip}.png` });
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
        await page.screenshot({ path: `${SHOTS}/mail-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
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
        await page.screenshot({ path: `${SHOTS}/mail-stage-${p.sectionId}.png` });
      }
      // かべの 画面（予定の 表 → 見つけた ○ → 決まった 打ち合わせ）を 写真に 残す
      for (const [mark, name] of [
        ["来週の 月曜日から", "screen-1"],
        ["見つけました", "screen-2-found"],
        ["かべの 予定にも", "screen-3-added"],
        ["1回の 返事で", "hendy"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/mail-fx-${name}.png` });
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
          path: `${SHOTS}/mail-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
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
