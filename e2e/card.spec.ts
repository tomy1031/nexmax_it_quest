import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { STAGE_TEST_TIMEOUT, STAGE_TIME, passWordPreview } from "./helpers";
import { passHanasu, passNeon } from "./neon-common";

/**
 * SES「カードが ない！」（docs/design/19_案件の構成.md §13）を 最初から 最後まで 通す。キーが 無い 人の 道（書いて 伝える）。
 * ドアの 前（機械を 押しても 開かない → 胸に カードが 無い・金具が 外れた）→ 何から するかを 決める（1か所 さがして から 奥田さんに 言う）→
 * 奥田さんに 報告（声を 選ぶ → キーが 無いので 書くに → 1回目は 気づいた 時間が 無い → 書き足す）→ 木村さんが 止める（停止）→
 * カードが 使えた 時間（6分）→ 記録を 見て、なくした 所を 言う（1回目は ちがう 所）→
 * 32階の 食堂で レジの 下の カードを 拾う → NMチャットで りささんと ヘンディさんに 連絡（1回目は 今 どう なって いるかが 無い）→
 * 報告書（1回目は です・ます が 無い）→ 豆知識（田中さん）→ 修了証。答えの 記録（先生の 画面）も 確かめる。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  scene: string | null;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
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

type Ans = { item_id: string; answer: string; result: string };

async function setup(page: Page, from?: string) {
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
    g.state.stages = {
      skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" },
      hajimete: { cleared: true, clearedAt: "2026-06-01T12:00:00.000Z" },
      shiyosho: { cleared: true, clearedAt: "2026-06-02T12:00:00.000Z" },
      shokudo: { cleared: true, clearedAt: "2026-07-05T12:00:00.000Z" },
    };
    g.state.inventory = ["nyukansho"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto(`/stage/card?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

async function tellOkuda(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  const panel = page.getByTestId("tsutaeru");
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  await shot("tell-pick", 400);
  // 声で 言う を 選ぶ → キーが 無いので 自動で 書くに
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(panel).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();
  // 1回目: 気づいた 時間が 無い → 足りない
  await page.getByTestId("tsutaeru-input-yobikake").fill("奥田さん、すみません。");
  await page.getByTestId("tsutaeru-input-nani").fill("入館証が ありません。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("tsutaeru-item-itsu")).toHaveAttribute("data-status", "missing");
  // 「次は」の 文と ボタンが 画面の 中に ある（下で 切れない）
  await expect(page.getByTestId("tsutaeru-fix")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("tsutaeru-send")).toBeInViewport({ ratio: 1 });
  await shot("tell-ng", 300);
  // 2回目: 書き足す → 伝わる
  await page.getByTestId("tsutaeru-input-itsu").fill("12時55分に 気づきました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(panel).toHaveAttribute("data-passed", "true");
  await expect(page.getByTestId("tsutaeru-reply")).toContainText("ありがとう");
  await shot("tell-ok", 300);
  await page.getByTestId("tsutaeru-next").click();
}

async function postRisa(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  await expect(page.getByTestId("nmchat")).toBeVisible();
  await expect(page.getByTestId("channel-ses-neon")).toBeVisible();
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await shot("post", 400);
  await page.getByTestId("renraku-post-input-dare").fill("りささん、ヘンディさん、");
  await page.getByTestId("renraku-post-input-nani").fill("12時55分に、入館証が なく なりました。");
  await page.getByTestId("renraku-post-input-ima").fill("木村さんに 止めて もらいました。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("renraku-post-fix")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("renraku-post-send")).toBeInViewport({ ratio: 1 });
  await shot("post-ng", 300);
  await page
    .getByTestId("renraku-post-input-ima")
    .fill("木村さんに 止めて もらいました。もう 見つかりました。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-reply")).toHaveCount(3, { timeout: 20_000 });
  await expect(page.getByTestId("renraku-post-reply").first()).toContainText("電話");
  await expect(page.getByTestId("renraku-post-done")).toBeVisible({ timeout: 20_000 });
  await shot("post-ok", 1200);
  await page.getByTestId("nmchat-close").click();
}

async function writeReport(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  await expect(page.getByTestId("yform")).toHaveAttribute("data-mode", "card-report");
  // いつ・どこで・何が・した こと は 奥田さんが 書いて ある
  // （画面の 字には ふりがなが 入る ので、ふりがなを のぞいて くらべる）
  const written = await page.getByTestId("yform").evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return c.textContent ?? "";
  });
  expect(written).toContain("12時55分");
  expect(written).toContain("食堂の レジの 下で 見つけました");
  // 1回目: です・ます が 無い
  await page.getByTestId("yform-tsugi").fill("毎朝 金具を 確かめる");
  await page.getByTestId("yform-check").click();
  await expect(page.getByTestId("yform-mark-tsugi")).toHaveText("✕");
  await expect(page.getByTestId("yform-fix-tsugi")).toBeVisible();
  await shot("report-ng", 300);
  await page.getByTestId("yform-tsugi").fill("毎朝 金具を 確かめます。");
  await page.getByTestId("yform-check").click();
  await expect(page.getByTestId("yform")).toHaveAttribute("data-passed", "1");
  await shot("report-ok", 300);
  await page.getByTestId("yform-done").click();
}

test("SES カードが ない！を キーが 無い 人の 道（書いて 伝える）で 通す", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const tag = "card";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  const said: Record<string, string[]> = {
    doko: ["30階の ドアです。", "食堂の レジの あとです。"],
  };
  const deadline = Date.now() + STAGE_TIME;
  const shot = async (name: string, wait = 1500) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` });
  };

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await shot(`preview-${p.sectionId}`, 300);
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
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "neon:tokei",
          "tsutaeru:card",
          "neon:tomatta",
          "hanasu:doko",
          "nmchat:post:card",
          "form:card-report",
          "certificate:",
        ]);
        expect(tips).toEqual(["okureta-tanaka"]);
        expect(verdicts).toEqual([
          "ng:不正解。いちばん 下の 時間を 見ましょう。",
          "ok:正解。最後は 食堂の レジです。",
        ]);
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        expect(game.state.inventory).toContain("nyukansho");
        expect(game.state.stages.card.cleared).toBe(true);
        // 先生の 画面へ: 伝えた 文・チャットの 文・報告書
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as Ans[];
        expect(
          sent
            .filter((r) => /^(free:)?tsutaeru:|^nmchat-post:/.test(r.item_id))
            .map((r) => `${r.item_id}=${r.result}`),
        ).toEqual([
          "free:tsutaeru:card:way=ok",
          "tsutaeru:card:write=ng",
          "tsutaeru:card:write=ok",
          "nmchat-post:card=ng",
          "nmchat-post:card=ok",
        ]);
        const told = sent.find((r) => r.item_id === "tsutaeru:card:write" && r.result === "ok");
        expect(told?.answer).toContain("55分");
        const form = sent.filter((r) => r.item_id.startsWith("form:card-report:"));
        expect(form.at(-1)?.result).toBe("ok");
        expect(form.some((r) => r.answer.includes("金具"))).toBe(true);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "tsutaeru") {
        await tellOkuda(page, shot);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "nmchat") {
        await postRisa(page, shot);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "form") {
        await writeReport(page, shot);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "hanasu") {
        await passHanasu(page, p.panel.mode ?? "", said, shot);
        continue;
      }
      if (p.panel.id === "neon") {
        await passNeon(page, p.panel.mode ?? "", shot);
        continue;
      }
      throw new Error(`知らない 画面: ${key}`);
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(`tip-${p.tip}`, 300);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      const text = p.line.text;
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      for (const [mark, name] of [
        ["入館証が ありません", "door-ng"],
        ["金具が 外れて", "my-chest"],
        ["だれも 使えません", "pass-stopped"],
        ["ありました！", "lost-card"],
        ["だれも 使って いません", "picked"],
      ] as const)
        if (text.includes(mark)) await shot(name, 1500);
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await shot(`wait-${p.waitingFor.replace(":", "-")}`, 2000);
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

test("SES カードが ない！を 場面4から 始めても、食堂で 続きが できる", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "s04-renraku");
  const deadline = Date.now() + 90 * 1000;
  let p = await play(page);
  while (Date.now() < deadline) {
    p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.waitingFor === "click:lost-card") break;
    if (p.line) await quest(page, "advance");
    await page.waitForTimeout(200);
  }
  expect(p.scene).toBe("neon-shokudo");
  expect(p.waitingFor).toBe("click:lost-card");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/card-from-s04.png` });
  expect(errors).toEqual([]);
});
