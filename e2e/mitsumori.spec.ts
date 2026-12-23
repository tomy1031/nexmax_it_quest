import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import marine from "../content/marine.json" with { type: "json" };
import stage from "../content/stages/mitsumori.json" with { type: "json" };
import { passWordPreview } from "./helpers";
import { playLines } from "./lines-common";
import { atStep, next, number, quiz, show, sort, stepsOf, verdict, write } from "./marine-common";

/**
 * 仕事「受託：見積もり」（docs/design/19_案件の構成.md §20）を 最初から 最後まで 通す。Gemini の キーは 無い（決まりで 判定する）。
 * 要件定義書を 読み直す → 画面を 出す → 画面を つなぐ → 試作を さわる → 質問の メール → 範囲を 決める → 基準 →
 * カードで 日数 → 金額 → 予算を 超える → 留守番電話を 聞いて 書く → 目的に 戻る → 宛先 → 3つの 案を 送る → 修了証。答えの 記録も 見る。
 * 2本目は、要件定義の ステージで 自分で 書いた 目的が ある 時（保存が ある 道）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });
const S = (n: string) => `${SHOTS}/mitsumori-${n}.png`;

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
type Beat = { t: string; id?: string; mode?: string; event?: string };
const beats = stage.sections.flatMap((s) => s.beats as Beat[]);

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );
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

async function open(page: Page, query: string, save?: object) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate((marineSave) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    if (marineSave) localStorage.setItem("nexmax-it-quest:marine", JSON.stringify(marineSave));
  }, save ?? null);
  // CI の 機械では、事務所の 3D が 動いて いる 間の 写真 1枚に 20秒 近く かかる（2026-12-23 に 2回 20秒を こえた）
  page.setDefaultTimeout(60_000);
  await page.goto(`/stage/mitsumori?${query}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 画面を 出す（1つ目は 1回 まちがえる。2つ 要る 行は、1つだけだと「あと 1つ」）。 */
async function gamen(page: Page) {
  await atStep(page, "gamen", "dasu");
  await page.screenshot({ path: S("gamen-1") });
  const rows = stepsOf("gamen")[0]!.rows as { id: string; answers: string[] }[];
  await page.getByTestId("marine-gamen-kyuyo").click();
  await page.getByTestId("marine-check").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: S("gamen-2-ng") });
  await page.getByTestId("marine-gamen-kyuyo").click();
  for (const r of rows) {
    for (const [i, a] of r.answers.entries()) {
      await page.getByTestId(`marine-gamen-${a}`).click();
      if (i === 0 && r.answers.length > 1) {
        await page.getByTestId("marine-check").click();
        await expect(verdict(page)).toHaveAttribute("data-ok", "false");
      }
    }
    await page.getByTestId("marine-check").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "true");
    await next(page);
  }
  await expect(page.getByTestId("marine-gamen-count")).toContainText("7");
  await page.screenshot({ path: S("gamen-3-ok") });
  await next(page);
  await sort(page, "gamen", "wakeru", { staff: "tsukau" }, S("gamen-4-wakeru").replace(".png", ""));
}

async function tsunagu(page: Page) {
  await atStep(page, "tsunagu", "zu");
  await page.screenshot({ path: S("tsunagu-1") });
  const all = await page
    .locator('[data-testid^="marine-slot-"]')
    .evaluateAll((xs) => xs.map((x) => x.getAttribute("data-testid")!.replace("marine-slot-", "")));
  // ログインは はじめから 置いて ある
  const ids = all.filter((x) => x !== "login");
  const put = async (card: string, slot: string) => {
    await page.getByTestId(`marine-card-${card}`).click();
    await page.getByTestId(`marine-slot-${slot}`).click();
  };
  // はじめは 2枚を 入れかえて 置く
  const swap: Record<string, string> = { shift: "kyuyo", kyuyo: "shift" };
  for (const id of ids) await put(id, swap[id] ?? id);
  await page.getByTestId("marine-check").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: S("tsunagu-2-ng") });
  for (const id of ["shift", "kyuyo"]) {
    if ((await page.getByTestId(`marine-card-${id}`).count()) === 0)
      await page.getByTestId(`marine-slot-${swap[id]}`).click();
  }
  for (const id of ["shift", "kyuyo"]) await put(id, id);
  await page.getByTestId("marine-check").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: S("tsunagu-3-ok") });
  await next(page);
  await quiz(page, "tsunagu", "jun", 0, S("tsunagu-4-jun"));
}

async function shisaku(page: Page) {
  await atStep(page, "shisaku", "sawaru");
  for (const id of ["touroku", "shift", "jisseki", "kyuyo"]) {
    await page.getByTestId(`marine-tab-${id}`).click();
    await page.screenshot({ path: S(`shisaku-1-${id}`) });
    await page.getByTestId(`marine-op-${id}`).click();
  }
  await page.getByTestId("marine-row-jisseki").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "false");
  for (const id of ["shonin", "jibun", "wakeru"]) {
    await page.getByTestId(`marine-row-${id}`).click();
    await expect(page.getByTestId(`marine-row-${id}`)).toHaveAttribute("data-found", "true");
  }
  await page.screenshot({ path: S("shisaku-2-found") });
  await page.getByTestId("marine-viewer-staff").click();
  await page.getByTestId("marine-wage-0").click();
  await expectText(page, "marine-verdict", "全員の時給が見えます");
  await page.screenshot({ path: S("shisaku-3-jikyu") });
  await next(page);
  await write(
    page,
    "shisaku",
    "kizuki",
    "リーダーの 承認は、どこで しますか。",
    "承認が ありません",
    S("shisaku-4-ng"),
  );
}

async function hani(page: Page) {
  await sort(page, "hani", "naosu", { shain: "suru" }, S("hani-1").replace(".png", ""));
  await quiz(page, "hani", "gamen", 0, S("hani-2-gamen"));
}

/** 1回分の カード（mine = null は 見本の 回）。 */
async function card(page: Page, id: string, mine: number | null, reason?: string) {
  await expect(page.getByTestId("marine-poker")).toHaveAttribute("data-round", id);
  if (mine !== null) {
    if (id === "kyuyo") await page.screenshot({ path: S("poker-1-pick") });
    await page.getByTestId(`marine-poker-${mine}`).click();
  }
  await expect(page.getByTestId("marine-seno")).toBeVisible();
  if (id === "kyuyo") await page.screenshot({ path: S("poker-2-down") });
  await page.getByTestId("marine-seno").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: S(`poker-3-open-${id}`) });
  await next(page);
  if (id === "kyuyo") {
    // だまって 先輩の 数字に 合わせるのは 不正解
    await page.getByTestId("marine-awaseru").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
    await page.screenshot({ path: S("poker-4-awaseru") });
    await page.getByTestId("marine-kiku").click();
  }
  if (reason) {
    await page.getByTestId("marine-input").fill(reason);
    await page.getByTestId("marine-check").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "true");
    await next(page);
  }
  await expect(page.getByTestId("marine-final")).toBeVisible();
  await page.screenshot({ path: S(`poker-5-final-${id}`) });
  await next(page);
}

async function marinePanel(page: Page, mode: string) {
  await expect(page.getByTestId("marine")).toHaveAttribute("data-mode", mode);
  await expect(page.getByTestId("marine")).not.toContainText("%client%");
  switch (mode) {
    case "yominaosu":
      await quiz(page, mode, "mokuteki", 1, S("yominaosu-1"));
      await quiz(page, mode, "must", 0, S("yominaosu-2"));
      return quiz(page, mode, "kimari", 0);
    case "gamen":
      return gamen(page);
    case "tsunagu":
      return tsunagu(page);
    case "shisaku":
      return shisaku(page);
    case "hani":
      return hani(page);
    case "hani-in":
      return show(page, mode, "kyu", S("hani-3-kyu"));
    case "kijun":
      await show(page, mode, "rule", S("kijun-1"));
      await card(page, "kijun", 3);
      return card(page, "login", null);
    case "poker":
      await card(page, "kyuyo", 4, "どうして 10日ですか。");
      await card(page, "shift", 8, "人が 多いから、8日です。");
      await card(page, "jisseki", 8, "基準より 大変だから、8日です。");
      return show(page, mode, "nokori", S("poker-6-nokori"));
    case "kingaku":
      await number(page, mode, "goukei", "59", S("kingaku-1-ng"));
      for (const id of ["kanri", "sekkei", "test"]) await number(page, mode, id);
      await number(page, mode, "zenbu", undefined);
      await atStep(page, mode, "yen");
      await page.screenshot({ path: S("kingaku-2-bou") });
      await write(page, mode, "yen", "4,650,000円", "465,000", S("kingaku-3-ng"));
      return;
    case "koeta":
      await sort(page, mode, "must", { yukyu: "nokosu" }, S("koeta-1").replace(".png", ""));
      await number(page, mode, "goukei", "41", S("koeta-2-hyo"));
      for (const id of ["igai", "yen", "koeru"]) await number(page, mode, id);
      return;
    case "modoru":
      await sort(page, mode, "nokosu", { kyuyo: "saki" }, S("modoru-1-nokosu").replace(".png", ""));
      await number(page, mode, "yen", "2325", S("modoru-2-hyo"));
      await sort(page, mode, "zentei", { iro: "kaku" }, S("modoru-3-zentei").replace(".png", ""));
      return show(page, mode, "mittsu", S("modoru-4-an"));
    case "atesaki":
      return quiz(page, mode, "dare", 1, S("atesaki"));
    default:
      throw new Error(`知らない 作業: ${mode}`);
  }
}

async function tell(page: Page, id: string, nani: string) {
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-way", "write");
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page.getByTestId("tsutaeru-input-nani").fill(nani);
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: S(`tsutaeru-${id}`) });
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page, id: string, texts: Record<string, string>) {
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  for (const [k, v] of Object.entries(texts))
    await page.getByTestId(`renraku-post-input-${k}`).fill(v);
  await page.screenshot({ path: S(`post-${id}`) });
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-done")).toBeVisible();
  await page.getByTestId("nmchat-close").click();
}

async function mail(page: Page, id: string, texts: Record<string, string>, reply: string) {
  await expect(page.getByTestId("mail")).not.toContainText("%client%");
  await page.waitForTimeout(400);
  for (const [k, v] of Object.entries(texts)) await page.getByTestId(`mail-input-${k}`).fill(v);
  await page.getByTestId("mail-input-atena").fill("森本さん");
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: S(`mail-${id}-1-ng`) });
  await page.getByTestId("mail-input-atena").fill("森本様");
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "mail-reply", reply);
  await page.screenshot({ path: S(`mail-${id}-2-reply`) });
  await page.getByTestId("mail-next").click();
}

async function report(page: Page, id: string, text: string) {
  await page.getByTestId("wrap-choose-one").click();
  await page.getByTestId("wrap-one-input").fill(text);
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: S(`report-${id}`) });
  await page.getByTestId("wrap-next").click();
}

/** 台本を 進める。stop が true を 返したら おわる。 */
async function run(page: Page, stop: (key: string) => Promise<boolean>) {
  const seen = new Set<string>();
  const out = { panels: [] as string[], waits: [] as string[], tips: [] as string[] };
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + 19 * 60 * 1000;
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
      out.panels.push(key);
      if (await stop(key)) return out;
      if (p.panel.id === "marine") await marinePanel(page, p.panel.mode!);
      else if (key === "tsutaeru:hani-mg")
        await tell(page, "hani", "試作で、スタッフにも 全員の 時給が 見えます。");
      else if (key === "tsutaeru:atesaki-mg")
        await tell(page, "atesaki", "宛先に ちがう 会社の 人が いました。外しました。");
      else if (key === "nmchat:post:hani-mg")
        await post(page, "hani", {
          dare: "みなさん、",
          nani: "画面が 9枚に なりました。",
          onegai: "画面の 一覧を 見て ください。",
        });
      else if (key === "nmchat:post:atesaki-mg")
        await post(page, "atesaki", {
          nani: "宛先に 似た 名前の 会社が ありました。",
          onegai: "送る 前に、会社の 名前を 確かめて ください。",
        });
      else if (key === "mail:mg-shitsumon")
        await mail(
          page,
          "shitsumon",
          {
            subject: "システムの 質問",
            hokoku: "1. リーダーの 承認は、どこで しますか。",
            yotei: "2. スタッフは、自分の シフトを どこで 見ますか。",
          },
          "つなぎません",
        );
      else if (key === "mail:mg-mitsumori")
        await mail(
          page,
          "mitsumori",
          {
            subject: "システムの お見積もり",
            hokoku: "全部 作る 案Aは、予算を 超えます。",
            yotei: "どの 案が よいですか。",
          },
          "今年は案Cで始めます",
        );
      else if (key === "wrap-report:mitsumori-hani")
        await report(page, "hani", "お客さまに 質問して、画面が 9枚に なりました。");
      else if (key === "wrap-report:mitsumori-day")
        await report(page, "day", "お客さまは 案Cを 選びました。");
      else if (key === "listening-lines:mg-henji")
        await playLines(page, "mg-henji", {
          shots: S("henji").replace(".png", ""),
          wrongPicture: [3],
        });
      else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      out.tips.push(p.tip);
      await page.waitForTimeout(300);
      await page.screenshot({ path: S(`tip-${p.tip}`) });
      await page.getByTestId("tip-close").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.choice) {
      const wrong = !wrongChoice.has(p.choice.prompt);
      wrongChoice.add(p.choice.prompt);
      await page.getByTestId(`choice-${wrong ? 0 : p.choice.options.length - 1}`).click();
      await page.waitForTimeout(500);
      if (wrong) await expect(page.getByText("不正解").first()).toBeVisible();
      continue;
    }
    if (p.verdict || p.line) {
      if (!seen.has(p.sectionId)) {
        seen.add(p.sectionId);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: S(`stage-${p.sectionId}`) });
      }
      const text = p.line?.text ?? "";
      if (text.includes("試作の 画面です") || text.includes("次は、あなたも")) {
        await page.waitForTimeout(1500);
        await page.screenshot({ path: S(`line-${p.sectionId}`) });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      out.waits.push(w);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: S(`wait-${p.sectionId}-${out.waits.length}`) });
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("受託：見積もりを 最初から 最後まで 通す（キー なし・要件定義の 保存 なし）", async ({
  page,
}) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, "fast=1");
  const out = await run(page, async (key) => key === "certificate:");
  await expect(page.getByTestId("certificate")).toBeVisible();
  await page.screenshot({ path: S("zz-certificate") });
  // 台本の 画面と 押す 所を 全部 通った
  expect(out.panels).toEqual(
    beats.filter((b) => b.t === "panel").map((b) => `${b.id}:${b.mode ?? ""}`),
  );
  expect(out.waits).toEqual(beats.filter((b) => b.t === "wait").map((b) => b.event));
  expect(out.tips).toEqual(beats.filter((b) => b.t === "tip").map((b) => b.id));

  await page.waitForTimeout(11000);
  const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
    item_id: string;
    result: string;
  }[];
  const of = (id: string) => rows.filter((r) => r.item_id === id).map((r) => r.result);
  expect(of("marine:yominaosu:mokuteki")).toEqual(["ng", "ok"]);
  expect(of("marine:gamen:dasu:shift")).toEqual(["ng", "ok"]);
  expect(of("marine:tsunagu:jun")).toEqual(["ng", "ok"]);
  const has = (mode: string) => out.panels.includes(mode);
  if (has("mail:mg-shitsumon")) {
    expect(of("marine:shisaku:kizuki")).toEqual(["ng", "ok"]);
    expect(of("mail:mg-shitsumon:hokoku")).toEqual(["ok", "ok"]);
  }
  if (has("marine:poker")) {
    // カードの 数字は 判定しない（出した 記録だけ）。だまって 合わせるのは 不正解
    expect(of("marine:poker:poker:kyuyo")).toEqual(["ok"]);
    expect(of("marine:poker:poker:kyuyo:think")).toEqual(["ng", "ok"]);
    expect(of("marine:kingaku:goukei")).toEqual(["ng", "ok"]);
    expect(of("marine:kingaku:yen")).toEqual(["ng", "ok"]);
  }
  if (has("mail:mg-mitsumori")) expect(of("marine:atesaki:dare")).toEqual(["ng", "ok"]);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("nexmax-it-quest:marine") ?? "{}"),
  );
  const gives = (marine.works as { id: string; gives?: string[] }[])
    .filter((w) => has(`marine:${w.id}`))
    .flatMap((w) => w.gives ?? []);
  expect(saved.state.got).toEqual(gives);
  expect(errors).toEqual([]);
});

test("受託：見積もり。要件定義の 保存が ある 時は、自分で 書いた 目的が 出る。メニューから 資料を 開く", async ({
  page,
}) => {
  test.setTimeout(6 * 60 * 1000);
  const mokuteki = "月末の 手間を なくして、早く 給料を 計算する。";
  await open(page, "fast=1", {
    state: {
      texts: { "goui:mokuteki": mokuteki },
      sorts: {},
      cards: {},
      got: ["youkyu", "yoken", "agreed", "gamen", "tsunagari", "hani", "mitsumori", "anb", "an"],
    },
    version: 1,
  });
  await run(page, async (key) => {
    if (key !== "marine:yominaosu") return false;
    await expectText(page, "marine-mokuteki", mokuteki);
    await page.screenshot({ path: S("save-mokuteki") });
    return true;
  });
  await marinePanel(page, "yominaosu");
  // メニュー → 案件の 資料
  await expect.poll(async () => (await play(page)).panel).toBeNull();
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-marine").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: S("shelf-1") });
  for (const id of ["yoken", "gamen", "tsunagari", "mitsumori"]) {
    await page.getByTestId(`marine-shelf-${id}`).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: S(`shelf-${id}`) });
  }
});
