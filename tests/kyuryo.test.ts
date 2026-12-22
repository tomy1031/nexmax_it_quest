import { describe, expect, it } from "vitest";
import kyuryoStage from "@content/stages/kyuryo.json";
import type { StageFile } from "@/content/schema";
import {
  budgetLeft,
  checkKeisan,
  KYURYO,
  parseYen,
  rowOf,
  slipOf,
  totals,
  yosanMiss,
} from "@/lib/kyuryo";
import { applyKyuryoFx, initialKyuryo, KYURYO_DONE_AT } from "@/stages/life/kyuryo-state";

const stage = kyuryoStage as unknown as StageFile;

describe("はじめての 給料明細（docs/design/08_ランチと飲み会.md §5-8）", () => {
  const me = slipOf("me");
  const tt = totals(me);

  it("合計は データから 計算する（総支給額 − 控除合計 ＝ 手取り）", () => {
    expect(tt.shikyu).toBe(243230);
    expect(tt.kojo).toBe(37336);
    expect(tt.tedori).toBe(205894);
  });

  it("台本の 銀行の 知らせの 金額と、明細の 手取りが 同じ", () => {
    const says = stage.sections.flatMap((s) => s.beats).filter((b) => b.t === "say");
    const shown = `${tt.tedori.toLocaleString("ja-JP")}`;
    expect(says.some((b) => b.t === "say" && b.text.includes(shown))).toBe(true);
  });

  it("読む 問いの 正解は 明細と 合う", () => {
    const ans = (id: string) =>
      KYURYO.quiz.find((q) => q.id === id)!.options.find((o) => o.correct)!.row;
    // 手取りは 前の 場面で 見せて いる ので、読む 問いは 総支給額を 聞く（手取りは 次の 場面で 自分で 計算する）
    expect(ans("soshikyu")).toBe("total-shikyu");
    // いちばん 大きい 控除
    const big = [...me.kojo].sort((a, b) => b.yen - a.yen)[0]!.id;
    expect(ans("ookii")).toBe(big);
    expect(rowOf(me, ans("tsukin"))?.label).toBe("通勤手当");
    expect(rowOf(me, ans("jumin"))?.yen).toBe(0);
  });

  it("手取りの 計算: 全角・コンマ・円も よい。総支給額や 足した 数は ちがう", () => {
    expect(parseYen("２０５，８９４円")).toBe(205894);
    expect(parseYen("205,894")).toBe(205894);
    expect(parseYen("abc")).toBeNull();
    expect(checkKeisan(me, "205894").ok).toBe(true);
    expect(checkKeisan(me, "243,230")).toEqual({ ok: false, fix: "kyuryo.keisan.isShikyu" });
    expect(checkKeisan(me, String(tt.shikyu + tt.kojo))).toEqual({
      ok: false,
      fix: "kyuryo.keisan.plus",
    });
    expect(checkKeisan(me, "200000")).toEqual({ ok: false, fix: null });
    expect(checkKeisan(me, "にじゅうまん")).toEqual({ ok: false, fix: "kyuryo.keisan.number" });
  });

  it("山田さんの 明細の まちがいは 残業（メモの 10時間と ちがう）", () => {
    const y = slipOf(KYURYO.machigai.slip);
    expect(y.kintai.find((r) => r.id === "zangyo-h")?.value).toBe(2);
    expect(KYURYO.machigai.rows).toContain("zangyo-h");
  });

  it("予算: 手取りを こえたら 残りが マイナス（足りない）", () => {
    expect(budgetLeft(1000, { a: 400, b: 500 })).toBe(100);
    expect(budgetLeft(1000, { a: 700, b: 500 })).toBe(-200);
    const start = Object.fromEntries(KYURYO.budget.items.map((x) => [x.id, x.yen]));
    expect(budgetLeft(tt.tedori, start)).toBeGreaterThan(0);
  });

  it("予算の 1文: 何に・金額・ます の 3つ", () => {
    expect(yosanMiss("今月は 国の 家族に 3万円 送ります。")).toBeNull();
    expect(yosanMiss("家賃に ４５０００円 使います")).toBeNull();
    expect(yosanMiss("貯金を 2万円 したいです。")).toBeNull();
    expect(yosanMiss("3万円 使います。")).toBe("what");
    expect(yosanMiss("家族に たくさん 送ります。")).toBe("money");
    expect(yosanMiss("家族に 3万円")).toBe("end");
  });

  it("3D の 様子: fx を 当てると 変わる。とちゅうから 始めた ときは 明細が もう ある", () => {
    let s = initialKyuryo();
    expect(s).toEqual({ phone: "off", slip: false });
    s = applyKyuryoFx(s, "bank");
    s = applyKyuryoFx(s, "slip");
    s = applyKyuryoFx(s, "nanika");
    expect(s).toEqual({ phone: "bank", slip: true });
    for (const sec of stage.sections) expect(KYURYO_DONE_AT[sec.id]).toBeDefined();
    const at = (id: string) => KYURYO_DONE_AT[id]!.reduce(applyKyuryoFx, initialKyuryo());
    expect(at("s03-keisan").slip).toBe(true);
    expect(at("s02-meisai").slip).toBe(false);
  });

  it("台本の fx は 3D が 知って いる ものだけ", () => {
    const known = new Set(["bank", "slip", "kakei", "kakei-done"]);
    for (const b of stage.sections.flatMap((s) => s.beats))
      if (b.t === "fx") expect(known.has(b.id)).toBe(true);
  });
});
