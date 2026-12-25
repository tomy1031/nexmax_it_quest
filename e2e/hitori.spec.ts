import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import type { CodeTask, JibunWrite, JunbanTask } from "../src/content/schema";
import { passAiTell, passWordPreview } from "./helpers";

/**
 * 1人で 進める 仕事（docs/design/32_1人で進める仕事.md）: 2つ目の チケット（ticket2）と、仕事が 3つ 来る 日（mittsu）を 通す。
 * コードは 本当に 動かす。まちがいの コード・足りない テスト・ちがう 順番・短すぎる 文が 通らない ことも 見る。キーは 無い。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });
const read = <T>(name: string) =>
  JSON.parse(readFileSync(`content/${name}.json`, "utf8")) as { tasks: T[] };
const CODES = read<CodeTask>("code-shigoto").tasks;
const JUNBAN = read<JunbanTask>("junban").tasks;

type Play = {
  panel: { id: string; mode?: string } | null;
  line: unknown;
  verdict: unknown;
  choice: unknown;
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

async function open(page: Page, url: string) {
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
  await page.goto(url);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 自分の 言葉で 書く: 1回目は 大事な ことが 無い 文 → 通らない → 見本の 文で 通る。 */
async function write(page: Page, w: JibunWrite) {
  for (const f of w.fields)
    await page.getByTestId(`tsutaeru-input-${f.id}`).fill("よろしく お願いします。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  for (const [i, f] of w.fields.entries())
    await page.getByTestId(`tsutaeru-input-${f.id}`).fill(w.model[i]!);
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("jibun-reply")).toBeVisible();
  await page.getByTestId("jibun-next").click();
}

async function tsukuru(page: Page, task: CodeTask) {
  const T = task.tsukuru!;
  const note = page.getByTestId("code-note");
  const input = page.getByTestId("code-input");
  const send = page.getByTestId("code-send");
  const fillRow = async (i: number) => {
    const c = T.modelCases[i]!;
    for (const [k, a] of c.args.entries()) {
      const box = page.getByTestId(`code-arg-${i}-${k}`);
      await (T.params[k]!.options ? box.selectOption(String(a)) : box.fill(String(a)));
    }
    const want = page.getByTestId(`code-want-${i}`);
    await (T.outOptions ? want.selectOption(String(c.want)) : want.fill(String(c.want)));
  };
  // つづきの 仕事は、前に 自分が 書いた コードから 始まる
  if (T.carry) {
    const before = CODES.find((x) => x.id === T.carry)!.tsukuru!;
    await expect(input).toHaveValue(before.model.join("\n"));
    await page.getByTestId("code-run").click();
    await expect(note).toHaveAttribute("data-ok", "1");
  }
  while (await page.getByTestId("code-del-0").count()) await page.getByTestId("code-del-0").click();
  await fillRow(0);
  // 動かない コード → 英語の エラー。終わらない コードは 止まる
  await input.fill(`function ${T.fn}( {`);
  await send.click();
  await expect(note).toHaveAttribute("data-ok", "0");
  await expect(note).toContainText("SyntaxError");
  if (task.id === "soryo") {
    await input.fill(`function ${T.fn}() { while (true) {} }`);
    await page.getByTestId("code-run").click();
    await expect(note).toContainText("timeout");
  }
  // 自分の テストが 不合格
  await input.fill(`function ${T.fn}() { return "x"; }`);
  await page.getByTestId("code-run").click();
  await expect(page.getByTestId("code-row-0")).toHaveAttribute("data-ok", "0");
  // 正しい コードでも、テストが 足りないと 出せない
  await input.fill(T.model.join("\n"));
  await page.getByTestId("code-run").click();
  await expect(note).toHaveAttribute("data-ok", "1");
  await send.click();
  await expect(note).toHaveAttribute("data-ok", "0");
  for (let i = 1; i < T.modelCases.length; i += 1) {
    await page.getByTestId("code-add").click();
    await fillRow(i);
  }
  await send.click();
  await expect(note).toHaveAttribute("data-ok", "1");
  await page.screenshot({ path: `${SHOTS}/hitori-${task.id}.png` });
  await page.getByTestId("code-next").click();
}

async function junban(page: Page, task: JunbanTask) {
  const press = async (ids: readonly string[]) => {
    for (const id of ids) await page.getByTestId(`junban-${id}`).click();
    await page.getByTestId("junban-set").click();
  };
  await press([...task.order].reverse());
  await expect(page.getByTestId("junban-note")).toHaveAttribute("data-ok", "0");
  await press(task.order);
  await expect(page.getByTestId("junban-note")).toHaveAttribute("data-ok", "1");
  await write(page, task.why);
}

async function run(page: Page, stage: string, expected: readonly string[]) {
  test.setTimeout(12 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, `/stage/${stage}?fast=1`);
  const panels: string[] = [];
  const deadline = Date.now() + 11 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
    } else if (p.wordCheck) {
      await quest(page, "closeWords");
    } else if (p.panel) {
      const { id, mode = "" } = p.panel;
      panels.push(`${id}:${mode}`);
      if (id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        expect(panels).toEqual([...expected, "certificate:"]);
        expect(errors).toEqual([]);
        return;
      }
      await expect(page.getByTestId(id)).toBeVisible();
      if (id === "code") {
        const [taskId, step] = mode.split(":");
        const task = CODES.find((x) => x.id === taskId)!;
        if (step === "tsukuru") await tsukuru(page, task);
        else await write(page, task[step as "kiku" | "dasu"]!);
      } else if (id === "junban") {
        await junban(
          page,
          JUNBAN.find((x) => x.id === mode)!,
        );
      } else if (id === "tsutaeru") {
        await passAiTell(page, mode, `${SHOTS}/hitori`);
      } else throw new Error(`知らない 画面: ${id}:${mode}`);
      await expect
        .poll(async () => {
          const now = (await play(page)).panel;
          return now ? `${now.id}:${now.mode ?? ""}` : "";
        })
        .not.toBe(`${id}:${mode}`);
    } else if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
    } else if (p.line || p.verdict) {
      await quest(page, "advance");
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`終わらない: ${panels.join(" → ")}`);
}

test("2つ目の チケット: 見本なしで 聞いて、作って、急に 変わった 決まりに 直す", async ({
  page,
}) => {
  await run(page, "ticket2", [
    "code:soryo:kiku",
    "code:soryo:tsukuru",
    "code:soryo:dasu",
    "code:soryo-henko:kiku",
    "code:soryo-henko:tsukuru",
    "code:soryo-henko:dasu",
  ]);
});

test("仕事が 3つ 来る 日: 順番を 決めて、途中で 知らせて、代わりの 案を 言う", async ({ page }) => {
  await run(page, "mittsu", [
    "junban:mittsu",
    "code:yasumi:tsukuru",
    "code:yasumi:dasu",
    "code:ninzu-review:kiku",
    "tsutaeru:mittsu-tochu",
    "tsutaeru:mittsu-kawari",
    "tsutaeru:mittsu-owari",
  ]);
});
