import { describe, expect, it } from "vitest";
import renrakuJson from "@content/renraku.json";
import { seikatsuFile, type SeikatsuStep, type ShitsumonField } from "@/content/schema";
import { judgeRenrakuRule, RENRAKU_ITEMS, RENRAKU_TELLS, tellItem } from "@/lib/renraku";
import {
  checkNumber,
  exactKey,
  judgeForm,
  judgeFormRule,
  SEIKATSU,
  seikatsuPanelOf,
  sheetTotal,
} from "@/lib/seikatsu";

/** 生活の ステージ2の 画面（docs/design/25_生活のステージ2.md）。 */
const stepOf = <K extends SeikatsuStep["kind"]>(mode: string, id: string, kind: K) => {
  const s = seikatsuPanelOf(mode)!.panel.steps.find((x) => x.id === id)!;
  expect(s.kind).toBe(kind);
  return s as Extract<SeikatsuStep, { kind: K }>;
};

describe("生活の ステージ2の 画面", () => {
  it("データは 形の 決まりを 守る。知らない mode は null", () => {
    for (const f of Object.values(SEIKATSU)) expect(seikatsuFile.safeParse(f).success).toBe(true);
    expect(seikatsuPanelOf("heya:nai")).toBeNull();
    expect(seikatsuPanelOf("")).toBeNull();
  });

  it("数の 判定: 全角・コンマ・単位つきも 正解。よく ある まちがいは その 説明", () => {
    const s = {
      ...stepOf("heya:okane-a", "kagetsu", "number"),
      answer: 250000,
      unit: "円",
      near: [{ value: 245000, fix: "管理費も 足しましょう。" }],
    };
    for (const x of ["250000", "250,000", "２５００００円", " 250000 円"])
      expect(checkNumber(s, x), x).toEqual({ ok: true });
    expect(checkNumber(s, "245000")).toEqual({ ok: false, fix: "管理費も 足しましょう。" });
    expect(checkNumber(s, "1")).toEqual({ ok: false, fix: null });
    expect(checkNumber(s, "たくさん")).toEqual({ ok: false, fix: "number" });
    expect(checkNumber(stepOf("heya:okane-a", "kagetsu", "number"), "5か月分")).toEqual({
      ok: true,
    });
  });

  it("伝えるだけの もの（tells）は、チャットの ある もの（items）と id が 重ならない", () => {
    expect(renrakuJson.tells.length).toBe(RENRAKU_TELLS.length);
    for (const x of RENRAKU_TELLS) {
      expect(RENRAKU_ITEMS.some((i) => i.id === x.id)).toBe(false);
      expect(tellItem(x.id).persona).toBeTruthy();
      // 見本は 決まりで 合格する
      const texts = Object.fromEntries(x.tell.fields.map((f, i) => [f.id, x.tell.model[i]!]));
      expect(judgeRenrakuRule(texts, x.tell.fields).passed, x.id).toBe(true);
    }
    expect(tellItem(RENRAKU_ITEMS[0]!.id).persona).toBeUndefined();
  });
});

describe("部屋を 借りる（heya）", () => {
  it("A・B・C どの 部屋を 選んでも、合計は 行の 金額の 和で、家賃の 5か月分", () => {
    const plans = seikatsuPanelOf("heya:madori")!.panel.view;
    if (plans.kind !== "madori") throw new Error("madori");
    for (const p of plans.plans) {
      const mode = `heya:okane-${p.id}`;
      const v = seikatsuPanelOf(mode)!.panel.view;
      if (v.kind !== "sheet") throw new Error("sheet");
      const yen = (id: string) => v.rows.find((r) => r.id === id)!.yen!;
      // 間取り図の 紙と 同じ 家賃・管理費・部屋の 名前
      expect([yen("yachin"), yen("kanrihi")], p.name).toEqual([p.rent, p.kanri]);
      expect(v.title).toBe(`${p.name}（${p.type}）`);
      expect(v.sub).toBe(`家賃 ${p.rent.toLocaleString("ja-JP")}円`);
      expect(sheetTotal(v) / p.rent).toBe(stepOf(mode, "kagetsu", "number").answer);
    }
  });

  it("間取り図: Bの 毎月の お金", () => {
    const v = seikatsuPanelOf("heya:madori")!.panel.view;
    if (v.kind !== "madori") throw new Error("madori");
    const b = v.plans.find((p) => p.id === "b")!;
    expect(b.rent + b.kanri).toBe(stepOf("heya:madori", "maitsuki", "number").answer);
  });

  it("条件: ほしい ことは 自分で 決めて よい。家賃の 金額が 無いと 通らない", () => {
    const fields = tellItem("heya-joken").tell.fields;
    const ok = (basho: string, yachin: string, hoshii: string) =>
      judgeRenrakuRule({ basho, yachin, hoshii }, fields).passed;
    expect(
      ok("会社に 近い 部屋が いいです。", "家賃は 5万円までです。", "広い 部屋が いいです。"),
    ).toBe(true);
    expect(
      ok(
        "天王寺駅の 近くが いいです。",
        "70000円まで お願いします。",
        "おふろと トイレが べつの 部屋が いいです。",
      ),
    ).toBe(true);
    expect(
      ok("駅に 近い 部屋が いいです。", "安い 部屋が いいです。", "明るい 部屋が いいです。"),
    ).toBe(false);
  });
});

describe("書く 欄（form）", () => {
  const base = { polite: false, frame: "", check: "" };
  const fields: (ShitsumonField & { exact?: string[] })[] = [
    {
      ...base,
      id: "hi",
      label: "日",
      need: [{ anyOf: ["日"], fix: "日付を 見ましょう。" }],
      exact: ["6月9日"],
    },
    {
      ...base,
      id: "nani",
      label: "何",
      need: [{ anyOf: ["会議"], fix: "何を したか 書きましょう。" }],
    },
  ];
  it("exact は その とおり（全角・空白は 同じと 見る）。文は 決まりで 見る", async () => {
    expect(exactKey("６月 ９日")).toBe(exactKey("6月9日"));
    expect(judgeFormRule(fields, { hi: "６月９日", nani: "会議の ためです" }).passed).toBe(true);
    const ng = judgeFormRule(fields, { hi: "6月8日", nani: "会議" });
    expect(ng.passed).toBe(false);
    expect(ng.items.hi!.fix).toBe("日付を 見ましょう。");
    expect((await judgeForm("", "", fields, { hi: "6月9日", nani: "あそび" })).passed).toBe(false);
  });
});
