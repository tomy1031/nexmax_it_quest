import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 第4週の 金曜の レクチャー「3つの 伝え方」（docs/design/19_案件の構成.md §5）を 最初から 最後まで 通す。
 * 会議室の ホワイトボード（3つの 絵）→ 前に 書いた 文を 3つの 箱に 分ける（1回 まちがえる・3段の ヒント）→
 * 箱の 札を めくって 名前（報告・連絡・相談・報連相）→ 第2週の まとめ → 4つの 場面で 選んで 最初の 1文を 書く → 修了証。
 * 前の 文が ある 学生（端末と にせの DB に 前の 答え）と、無い 学生（休んだ。全部 見本）の 2本。
 * 教室の 大きい 画面と 同じ 1280×720 で 撮る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};

type Horenso = {
  boxes: { id: string; name: string }[];
  cards: { id: string; box: string; sample: string }[];
  scenes: { id: string; box: string; keys: string[] }[];
};
const H = JSON.parse(
  readFileSync(new URL("../content/horenso.json", import.meta.url), "utf8"),
) as Horenso;
const NAMES = H.boxes.map((b) => b.name);
const nameOf = (box: string) => H.boxes.find((b) => b.id === box)!.name;
const boxOfCard = (id: string) => H.cards.find((c) => c.id === id)!.box;
const boxOfScene = (id: string) => H.scenes.find((c) => c.id === id)!.box;

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 前に 書いた 文（端末に 2つ・DB に 残りの 一部）。 */
const LOCAL = {
  "hajiticket:tsutaeru:mita": { a: "合計が 1210円に なります。正しくは 1100円です。", ok: true },
  "hajiticket:tsutaeru:kangaeta": { a: "税を 2回 計算して いると 思います。", ok: true },
  "report:delay:text": { a: "電車が おくれて います。15分 ほど おくれます。", ok: true },
};
const DB = [
  {
    item_id: "tsutaeru:ayashii-mail:write",
    answer: "ヘンディさん、変な メールが 来ました。",
    result: "ok",
  },
  {
    item_id: "nmchat-post:ayashii-mail",
    answer: "みなさん、メールの リンクを 押さないで ください。",
    result: "ok",
  },
];

async function setup(page: Page, withPast: boolean) {
  await page.addInitScript(
    ([local, db, past]) => {
      (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
        rows: [],
        answers: past
          ? (db as { item_id: string; answer: string; result: string }[]).map((r) => ({
              stage_id: "security2",
              section_id: "s01",
              kind: "write",
              label: "x",
              try: 1,
              judge: "rule",
              ...r,
            }))
          : [],
      };
      if (!sessionStorage.getItem("horenso-init")) {
        sessionStorage.setItem("horenso-init", "1");
        localStorage.setItem(
          "nexmax-it-quest:settings",
          JSON.stringify({
            state: { sound: false, furigana: true, quality: "low", qualityChosen: true },
            version: 1,
          }),
        );
        localStorage.setItem(
          "nexmax-it-quest:game",
          JSON.stringify({
            state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false } },
            version: 7,
          }),
        );
        if (past) {
          const at = "2027-01-27T09:00:00.000Z";
          const mine = Object.fromEntries(
            Object.entries(local as Record<string, { a: string; ok: boolean }>).map(([k, v]) => [
              k,
              { ...v, at },
            ]),
          );
          localStorage.setItem("nexmax-it-quest:my-answers", JSON.stringify(mine));
        } else localStorage.removeItem("nexmax-it-quest:my-answers");
      }
    },
    [LOCAL, DB, withPast] as const,
  );
  await page.goto("/stage/horenso?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 3段の ヒント（押した ときだけ 1段ずつ）。 */
async function ladder(page: Page, tag: string) {
  const box = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await expect(box).toHaveAttribute("data-level", "0");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "1");
  for (const lv of ["2", "3"]) {
    await expect(box).toHaveAttribute("data-ready", "1", { timeout: 20000 });
    await btn.click();
    await expect(box).toHaveAttribute("data-level", lv);
  }
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-hint-3.png` });
}

async function wakeru(page: Page, tag: string, withPast: boolean) {
  await expect(page.getByTestId("horenso-card")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-wakeru-0.png` });
  // 名前は まだ 出さない
  for (const n of NAMES) await expect(page.getByTestId("horenso")).not.toContainText(n);
  if (tag === "past") await ladder(page, tag);
  const mine: Record<string, string> = {};
  for (let n = 0; n < H.cards.length; n += 1) {
    const card = page.getByTestId("horenso-card");
    const id = (await card.getAttribute("data-card"))!;
    mine[id] = (await card.getAttribute("data-mine"))!;
    const right = boxOfCard(id);
    if (n === 0) {
      const wrong = H.boxes.find((b) => b.id !== right)!.id;
      await page.getByTestId(`horenso-box-${wrong}`).click();
      await expect(page.getByTestId("horenso-fb")).toHaveAttribute("data-ok", "0");
      await expect(page.getByTestId("horenso-fb")).toContainText("不正解");
      await page.screenshot({ path: `${SHOTS}/horenso-${tag}-wakeru-wrong.png` });
    }
    await page.getByTestId(`horenso-box-${right}`).click();
    await expect(page.getByTestId("horenso-fb")).toHaveAttribute("data-ok", "1");
    if (n === 1) await page.screenshot({ path: `${SHOTS}/horenso-${tag}-wakeru-ok.png` });
    await page.getByTestId("horenso-next").click();
  }
  await expect(page.getByTestId("horenso-sorted")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-wakeru-done.png` });
  await page.getByTestId("horenso-next").click();
  if (withPast)
    expect(mine).toEqual({
      ticket: "1",
      "ayashii-tell": "1",
      "ayashii-post": "1",
      shitsumon: "0",
      ame: "1",
    });
  else expect(Object.values(mine)).toEqual(H.cards.map(() => "0"));
}

async function namae(page: Page, tag: string) {
  await expect(page.getByTestId("horenso-all")).toHaveCount(0);
  for (const b of H.boxes) {
    await page.getByTestId(`horenso-flip-${b.id}`).click();
    await expect(page.getByTestId(`horenso-flip-${b.id}`)).toContainText(b.name);
  }
  await expect(page.getByTestId("horenso-all")).toContainText("報連相");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-namae.png` });
  await page.getByTestId("horenso-next").click();
}

async function kotoba(page: Page, tag: string) {
  for (let n = 0; n < H.scenes.length; n += 1) {
    const id = (await page.getByTestId("horenso-scene").getAttribute("data-scene"))!;
    const right = boxOfScene(id);
    if (n === 0) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/horenso-${tag}-kotoba-0.png` });
      const wrong = H.boxes.find((b) => b.id !== right)!.id;
      await page.getByTestId(`horenso-pick-${wrong}`).click();
      await expect(page.getByTestId("horenso-fb")).toContainText("不正解");
    }
    await page.getByTestId(`horenso-pick-${right}`).click();
    const text = page.getByTestId("horenso-text");
    await expect(text).toBeVisible();
    if (n === 0) {
      // 1回目は 名前も だれにも 無い
      await text.fill("電車が おくれます。");
      await page.getByTestId("horenso-check").click();
      await expect(page.getByTestId("horenso-fb").last()).toContainText("不正解");
      await page.screenshot({ path: `${SHOTS}/horenso-${tag}-kotoba-miss.png` });
    }
    const who = id === "heya" ? "みなさん" : "ヘンディさん、今 いいですか";
    const topic = H.scenes.find((x) => x.id === id)!.keys[0]!;
    await text.fill(`${who}。${topic}の ${nameOf(right)}です。`);
    await page.getByTestId("horenso-check").click();
    await expect(page.getByTestId("horenso-pass")).toBeVisible();
    if (n === 0) await page.screenshot({ path: `${SHOTS}/horenso-${tag}-kotoba-pass.png` });
    await page.getByTestId("horenso-next").click();
  }
  // おわりの 1枚: 文を 押すと 名前の 札が 付く。全部 付くまで 次へは 出ない（docs/design/24 §12-1）
  const fuda = page.getByTestId("horenso-fuda").locator("button");
  await expect(fuda).toHaveCount(6);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-fuda-0.png` });
  for (let n = 0; n < 6; n += 1) {
    await expect(page.getByTestId("horenso-next")).toHaveCount(0);
    await fuda.nth(n).click();
    await expect(fuda.nth(n)).toHaveAttribute("data-open", "1");
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-fuda-1.png` });
  // スマホの 幅でも 6枚 ぜんぶと 次への ボタンに とどく
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("horenso-next")).toBeInViewport();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-fuda-sp.png` });
  await page.getByTestId("horenso-next").scrollIntoViewIfNeeded();
  await fuda.nth(5).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/horenso-${tag}-fuda-sp-2.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByTestId("horenso-next").click();
}

async function runStage(page: Page, tag: string, withPast: boolean) {
  const panels: string[] = [];
  const seen = new Set<string>();
  const deadline = Date.now() + 19 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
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
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/horenso-${tag}-zz-certificate.png` });
        return { panels, seen };
      }
      if (p.panel.id !== "horenso") throw new Error(`知らない 画面: ${key}`);
      await expect(page.getByTestId("horenso")).toHaveAttribute("data-mode", p.panel.mode ?? "");
      if (p.panel.mode === "wakeru") await wakeru(page, tag, withPast);
      else if (p.panel.mode === "namae") await namae(page, tag);
      else if (p.panel.mode === "matome") {
        await expect(page.getByTestId("horenso-matome")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/horenso-${tag}-matome.png` });
        await page.getByTestId("horenso-next").click();
      } else if (p.panel.mode === "kotoba") await kotoba(page, tag);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.line || p.verdict) {
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/horenso-${tag}-stage-${p.sectionId}.png` });
      }
      // 名前は 場面3から
      if (p.sectionId === "s01-omoidasu" || p.sectionId === "s02-wakeru")
        for (const n of NAMES) expect(p.line?.text ?? "", p.line?.text).not.toContain(n);
      if (p.line?.text.includes("報連相") && !seen.has("names")) {
        seen.add("names");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/horenso-${tag}-board-names.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      if (!seen.has(`wait-${p.waitingFor}`)) {
        seen.add(`wait-${p.waitingFor}`);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/horenso-${tag}-wait-${p.waitingFor.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

const EXPECT_PANELS = [
  "horenso:wakeru",
  "horenso:namae",
  "horenso:matome",
  "horenso:kotoba",
  "certificate:",
];

test("3つの 伝え方: 前に 書いた 文が ある 学生（端末と DB の 文を 分ける）", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, true);
  const r = await runStage(page, "past", true);
  expect(r.panels).toEqual(EXPECT_PANELS);
  expect(r.seen.has("wait-click:horenso-board")).toBe(true);
  // 書いた 文と 選んだ 箱は 答えの 記録へ（先生の 画面で 見える）
  const sent = await page.evaluate(
    () =>
      (
        window as unknown as {
          __fakeProgress: { answers: { item_id: string; answer: string; result: string }[] };
        }
      ).__fakeProgress.answers,
  );
  const ids = sent.map((a) => a.item_id);
  for (const id of ["horenso:wakeru:ticket", "horenso:kotoba:densha:pick"])
    expect(ids, id).toContain(id);
  const texts = sent.filter((a) => a.item_id === "horenso:kotoba:densha:text");
  expect(texts.map((a) => a.result)).toEqual(["ng", "ok"]);
  expect(errors).toEqual([]);
});

test("3つの 伝え方: 前の 文が 無い 学生（休んだ）は 見本の 文で 最後まで 進む", async ({
  page,
}) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, false);
  const r = await runStage(page, "none", false);
  expect(r.panels).toEqual(EXPECT_PANELS);
  expect(errors).toEqual([]);
});
