import { describe, expect, it } from "vitest";
import furikaeriJson from "../content/furikaeri.json";
import { furikaeriFile } from "@/content/schema";
import {
  allPlaced,
  cardsIn,
  furikaeriOf,
  judgeReason,
  place,
  placementText,
  unplace,
} from "@/lib/furikaeri";

/** 帰社日の ふりかえり（docs/design/19_案件の構成.md §14）。 */
const sort = furikaeriOf("ses")!;

describe("ふりかえりの データ", () => {
  it("形が 正しく、ses に 箱 2つと カード 7まいが ある", () => {
    expect(furikaeriFile.safeParse(furikaeriJson).success).toBe(true);
    expect(sort.boxes.map((b) => b.id)).toEqual(["good", "care"]);
    expect(sort.cards).toHaveLength(7);
  });
});

describe("カードを 箱に 入れる", () => {
  it("入れる・同じ 箱で 出す・別の 箱に 移す", () => {
    let now = place(sort, {}, "keshiki", "good");
    expect(now).toEqual({ keshiki: "good" });
    now = place(sort, now, "keshiki", "care");
    expect(now).toEqual({ keshiki: "care" });
    now = place(sort, now, "keshiki", "care");
    expect(now).toEqual({});
  });

  it("知らない カード・箱は 入らない", () => {
    expect(place(sort, {}, "nai", "good")).toEqual({});
    expect(place(sort, {}, "keshiki", "nai")).toEqual({});
  });

  it("全部 入れると allPlaced。どちらの 箱でも よい（答えは 決まって いない）", () => {
    let now: Record<string, string> = {};
    for (const c of sort.cards) now = place(sort, now, c.id, "care");
    expect(allPlaced(sort, now)).toBe(true);
    expect(cardsIn(sort, now, "good")).toHaveLength(0);
    now = unplace(now, "kiku");
    expect(allPlaced(sort, now)).toBe(false);
  });

  it("先生の 画面の 文は 箱ごとに 並ぶ", () => {
    const now = place(sort, {}, "shokudo", "good");
    const text = placementText(sort, now);
    expect(text).toContain(sort.boxes[0]!.label);
    expect(text).toContain(sort.cards.find((c) => c.id === "shokudo")!.text);
    expect(text).toContain("—");
  });
});

describe("理由の 1文", () => {
  it("から・ので が 入って 長ければ 合格", () => {
    expect(judgeReason("食堂が 安くて おいしかった から です。", sort.reason)).toBe(true);
    expect(judgeReason("資料が 多くて 大変だった ので。", sort.reason)).toBe(true);
  });

  it("型の ことばが ない・短すぎると 不合格", () => {
    expect(judgeReason("食堂が 安くて おいしかったです。", sort.reason)).toBe(false);
    expect(judgeReason("から", sort.reason)).toBe(false);
    expect(judgeReason("", sort.reason)).toBe(false);
  });
});
