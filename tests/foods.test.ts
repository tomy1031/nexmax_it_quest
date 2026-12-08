import { describe, expect, it } from "vitest";
import { foodsFile, stageFile, talksFile } from "@/content/schema";
import foodsJson from "@content/foods.json";
import lunchJson from "@content/stages/lunch.json";
import talksJson from "@content/talks.json";
import { FOODS, fillFoodCheck, foodBookCount, foodById, isHidden, menuFoods } from "@/lib/foods";
import { repeatOk } from "@/lib/voice-check";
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

describe("注文の 声の 判定（fillFoodCheck）", () => {
  it("%food% を、決めた 料理の 聞こえ方に 置きかえる", () => {
    const groups = fillFoodCheck([["%food%"], ["ください", "下さい"]], { foodid: "yakizakana" });
    expect(groups[0]).toEqual(["焼き魚", "やきざかな", "焼魚"]);
    expect(repeatOk("やきざかな定食をください", groups, 2)).toBe(true);
    expect(repeatOk("からあげをください", groups, 2)).toBe(false);
  });

  it("料理が 決まって いない ときは、その 組を 外す", () => {
    expect(fillFoodCheck([["%food%"], ["ください"]], {})).toEqual([["ください"]]);
  });
});

describe("ランチの 台本（content/stages/lunch.json）", () => {
  it("形が 合って いて、メニュー → 注文 → 料理が 来る の 順に なって いる", () => {
    const stage = stageFile.parse(lunchJson);
    const panels = stage.sections.flatMap((s) =>
      s.beats.flatMap((b) => (b.t === "panel" ? [`${b.id}:${b.mode ?? ""}`] : [])),
    );
    expect(panels).toEqual([
      "talk:lunch-enter",
      "food-menu:",
      "talk:lunch-call",
      "talk:lunch-order",
      "food-serve:",
      "talk:lunch-eat",
      "talk:lunch-thanks",
      "food-book:",
    ]);
  });

  it("台本が 使う 声の 会話が、全部 content/talks.json に ある", () => {
    const ids = new Set(talksFile.parse(talksJson).talks.map((x) => x.id));
    for (const id of ["lunch-enter", "lunch-call", "lunch-order", "lunch-eat", "lunch-thanks"])
      expect(ids.has(id)).toBe(true);
  });
});
