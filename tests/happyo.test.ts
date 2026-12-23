import { describe, expect, it } from "vitest";
import { cleanPlan, happyoParts, myCard, type HappyoPlan } from "@/lib/happyo";

/** チームの 発表の カード（docs/design/04_ことばと読む補助.md §15）。 */

const plan: HappyoPlan = {
  placeId: "phnom-penh",
  teamName: "チームA",
  spots: [
    { id: "a", name: "王宮", story: ["文1", "文2", "文3"] },
    { id: "b", name: "市場", story: ["文4"] },
  ],
  freeSpotId: "b",
  price: 500,
  shops: ["カフェ", "ホテル"],
  reward: "絵はがきを あげます。",
};

describe("発表の カード", () => {
  it("発表の 順: はじめ → スポット → 無料 → 値段 → 店 → ごほうび → おわり。学生の 文は そのまま", () => {
    const parts = happyoParts(plan);
    expect(parts.map((p) => p.id)).toEqual([
      "open",
      "spot:a",
      "spot:b",
      "free",
      "price",
      "shop",
      "reward",
      "close",
    ]);
    expect(parts[0]!.lines).toEqual(["私たちは チームAです。", "プノンペンの IDOを 発表します。"]);
    expect(parts[1]!.lines).toEqual(["1つ目は 王宮です。", "文1", "文2", "文3"]);
    expect(parts[3]!.lines).toEqual(["無料で 見られるのは 市場です。"]);
    expect(parts[4]!.lines).toEqual(["値段は 500円です。"]);
    expect(parts[6]!.lines[1]).toBe("絵はがきを あげます。");
  });

  it("書いて いない 所は 出さない", () => {
    const parts = happyoParts({ ...plan, shops: [], reward: "", price: 0, freeSpotId: "" });
    expect(parts.map((p) => p.id)).toEqual(["open", "spot:a", "spot:b", "close"]);
  });

  it("自分の 担当だけ。前の 人の 最後の 文が 合図（続けて 言う ときは 合図なし）", () => {
    const parts = happyoParts(plan);
    const card = myCard(parts, new Set(["spot:b", "free", "close"]));
    expect(card.map((c) => [c.order, c.part.id, c.cue])).toEqual([
      [3, "spot:b", "文3"],
      [4, "free", null],
      [8, "close", "絵はがきを あげます。"],
    ]);
    expect(myCard(parts, new Set(["open"]))[0]!.cue).toBeNull();
  });

  it("ファイルの 形が くずれて いても 読める 所だけ 読む・スポットが 無ければ null", () => {
    expect(cleanPlan(null)).toBeNull();
    expect(cleanPlan({ spots: [] })).toBeNull();
    const got = cleanPlan({
      spots: [{ name: " 王宮 ", story: ["a", 1, "b", "c", "d"] }],
      price: "x",
    })!;
    expect(got.spots).toEqual([{ id: "spot-1", name: "王宮", story: ["a", "b", "c"] }]);
    expect(got.price).toBe(0);
    expect(got.teamName).toBe("");
  });

  it("企画シートの ファイル（{ plan }）と 端末の 保存（{ state: { plan } }）も 読める", () => {
    const inner = {
      placeId: "phnom-penh",
      teamName: "チームA",
      spots: [{ id: "a", name: "王宮", story: ["文1"], qr: null }],
      reason: "",
      freeSpotId: "a",
      price: 300,
      shops: [],
      reward: "",
    };
    const file = { kind: "ido-plan", version: 1, savedAt: "2026-12-22", plan: inner };
    expect(cleanPlan(file)?.spots[0]?.name).toBe("王宮");
    expect(cleanPlan({ state: { plan: inner }, version: 1 })?.price).toBe(300);
    expect(cleanPlan(inner)?.teamName).toBe("チームA");
    expect(cleanPlan({ kind: "other", plan: { nothing: true } })).toBeNull();
  });
});
