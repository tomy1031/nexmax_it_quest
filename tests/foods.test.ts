import { describe, expect, it } from "vitest";
import { foodsFile } from "@/content/schema";
import foodsJson from "@content/foods.json";
import { FOODS, foodBookCount, foodById, isHidden, menuFoods } from "@/lib/foods";
import { useGame } from "@/lib/store";

describe("料理の データ（content/foods.json）", () => {
  it("形が 合って いて、初級の メニューに「？」の 料理が 3つ ある", () => {
    expect(() => foodsFile.parse(foodsJson)).not.toThrow();
    const basic = menuFoods("basic");
    expect(basic.length).toBe(8);
    expect(basic.filter((f) => f.mystery).map((f) => f.id)).toEqual([
      "natto",
      "tamago-kake",
      "umeboshi",
    ]);
  });

  it("id で 料理を 引ける", () => {
    expect(foodById("karaage")?.price).toBe(850);
    expect(foodById("nai")).toBeUndefined();
  });
});

describe("「？」の 料理（isHidden）", () => {
  const natto = foodById("natto")!;
  const karaage = foodById("karaage")!;

  it("たのむまで かくし、たのんだ あとは かくさない", () => {
    expect(isHidden(natto, [])).toBe(true);
    expect(isHidden(natto, ["karaage"])).toBe(true);
    expect(isHidden(natto, ["natto"])).toBe(false);
  });

  it("ふつうの 料理は かくさない", () => {
    expect(isHidden(karaage, [])).toBe(false);
  });
});

describe("食べ物ずかん", () => {
  it("たのんだ 数と、のこりの「？」の 数を 数える", () => {
    expect(foodBookCount([])).toEqual({ got: 0, total: FOODS.length, mysteryLeft: 3 });
    expect(foodBookCount(["karaage", "natto", "nai"])).toEqual({
      got: 2,
      total: FOODS.length,
      mysteryLeft: 2,
    });
  });

  it("eatFood は 同じ 料理を 2回 入れない", () => {
    useGame.setState({ foods: [] });
    useGame.getState().eatFood("natto");
    useGame.getState().eatFood("natto");
    useGame.getState().eatFood("curry");
    expect(useGame.getState().foods).toEqual(["natto", "curry"]);
  });
});
