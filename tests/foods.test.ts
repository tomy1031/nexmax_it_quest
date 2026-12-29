import { describe, expect, it } from "vitest";
import { foodsFile, stageFile, talksFile, type Talk } from "@/content/schema";
import foodsJson from "@content/foods.json";
import lunchJson from "@content/stages/lunch.json";
import lunch2Json from "@content/stages/lunch2.json";
import lunchAdvJson from "@content/stages/lunch-adv.json";
import { SAMPLE_IDS, sampleGeometry } from "@/factory/food-samples";
import talksJson from "@content/talks.json";
import {
  FOODS,
  fillFoodCheck,
  foodBookCount,
  foodById,
  isHidden,
  menuFoods,
  researchKey,
  shokudoMenu,
  soldOutNow,
} from "@/lib/foods";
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

describe("社員食堂の メニュー（foods.json の shokudo）", () => {
  it("日替わり定食・カレー・天ぷらうどんが、会社の 食堂の ねだんで 出る", () => {
    const menu = shokudoMenu();
    expect(menu.map((m) => m.food.id)).toEqual(["higawari", "curry", "tempura-udon"]);
    expect(menu.map((m) => m.price)).toEqual([500, 400, 400]);
    // さくら食堂より 安い（今ある 料理は 元の ねだんの まま 変えない）
    for (const m of menu) expect(m.price).toBeLessThanOrEqual(m.food.price);
    expect(foodById("curry")?.price).toBe(750);
    // 日替わり定食は さくら食堂の メニューに 出ない
    expect(menuFoods("basic").some((f) => f.id === "higawari")).toBe(false);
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
    const mysteries = FOODS.filter((f) => f.mystery).length;
    expect(foodBookCount([])).toEqual({ got: 0, total: FOODS.length, mysteryLeft: mysteries });
    expect(foodBookCount(["karaage", "natto", "nai"])).toEqual({
      got: 2,
      total: FOODS.length,
      mysteryLeft: mysteries - 1,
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

describe("食品サンプルの 店（lunch2）", () => {
  it("台本の 形が 合って いる", () => {
    expect(() => stageFile.parse(lunch2Json)).not.toThrow();
  });

  it("サンプルの 料理（level: sample）は 6つで、全部に 3D の 形が ある", () => {
    const ids = menuFoods("sample").map((f) => f.id);
    expect(ids.length).toBe(6);
    expect([...ids].sort()).toEqual([...SAMPLE_IDS].sort());
    for (const id of ids) {
      const geo = sampleGeometry(id)!;
      expect(geo.getAttribute("position").count).toBeGreaterThan(100);
      // 下の 面が 台の 上（y=0）に のる
      expect(Math.abs(geo.boundingBox!.min.y)).toBeLessThan(0.001);
    }
    expect(sampleGeometry("natto")).toBeUndefined();
  });

  it("めんの サンプルは、画面の きれいさが かるい とき 三角形が 少ない（形は 1つの まま）", () => {
    for (const id of ["ramen", "zarusoba", "napolitan"]) {
      const normal = sampleGeometry(id, "normal")!;
      const low = sampleGeometry(id, "low")!;
      // めんの 絵を はる ための uv と、なめらかな 向き（normal）が ある
      expect(normal.getAttribute("uv")).toBeDefined();
      expect(normal.getAttribute("normal")).toBeDefined();
      expect(low.getAttribute("position").count).toBeLessThan(
        normal.getAttribute("position").count / 2,
      );
      expect(Math.abs(low.boundingBox!.min.y)).toBeLessThan(0.001);
    }
  });

  it("さくら食堂の メニューには サンプルの 料理が まざらない", () => {
    expect(menuFoods("basic").some((f) => f.level === "sample")).toBe(false);
  });

  it("「これを ください。」は、料理の 名前を 言わなくても 通る", () => {
    const talk = (talksJson.talks as unknown as Talk[]).find((x) => x.id === "lunch2-order")!;
    const step = talk.steps[0]!;
    const groups = fillFoodCheck(step.check ?? [], { foodid: "ramen" });
    expect(repeatOk("これをください", groups, step.need ?? 2)).toBe(true);
    expect(repeatOk("ラーメン", groups, step.need ?? 2)).toBe(false);
  });
});

describe("ランチの 上級（lunch-adv）", () => {
  it("台本の 形が 合って いて、上級の 料理が 9つ ある（うち 4つが 思って いなかった 料理）", () => {
    expect(() => stageFile.parse(lunchAdvJson)).not.toThrow();
    expect(menuFoods("advanced").length).toBe(9);
    expect(
      menuFoods("advanced")
        .filter((f) => f.surprise)
        .map((f) => f.id),
    ).toEqual(["nishin-soba", "unaju", "tako-su", "uni-don"]);
  });

  it("思って いなかった 料理は、ふたの 下に かくれて いて、おどろき度と「カンボジアでは？」が ある", () => {
    for (const food of FOODS.filter((f) => f.surprise)) {
      expect(food.level, food.id).toBe("advanced");
      expect(food.mystery, food.id).toBe(true);
      expect(food.odoroki, food.id).toBeGreaterThanOrEqual(1);
      expect(food.cambodia, food.id).toMatch(/？$/);
    }
    // 「カンボジアでは？」は 決めつけず、問いかけに する
    for (const food of FOODS.filter((f) => f.cambodia)) expect(food.cambodia).toMatch(/か？$/);
  });

  it("料理が 来たら「食べて みる」か「ほかの 料理を たのむ」を 待つ（たのみ直すと、メニュー → 声 → 料理が 来る）", () => {
    const stage = stageFile.parse(lunchAdvJson);
    const beats = stage.sections.find((s) => s.id === "s03-eat")!.beats;
    const i = beats.findIndex((b) => b.t === "panel" && b.id === "food-serve");
    const wait = beats[i + 1]!;
    expect(wait.t === "wait" && wait.event).toBe("food:eat");
    const change = wait.t === "wait" ? (wait.else?.["food:change"] ?? []) : [];
    expect(change.flatMap((b) => (b.t === "panel" ? [`${b.id}:${b.mode ?? ""}`] : []))).toEqual([
      "food-menu:advanced-again",
      "talk:lunch-adv-change",
      "food-serve:",
    ]);
  });

  it("たのみ直す ときは、新しい 料理の 名前が 要る", () => {
    const step = (talksJson.talks as unknown as Talk[]).find((x) => x.id === "lunch-adv-change")!
      .steps[0]!;
    const groups = fillFoodCheck(step.check ?? [], { foodid: "oyakodon" });
    expect(repeatOk("では、親子丼にします", groups, step.need ?? 2)).toBe(true);
    expect(repeatOk("では、月見うどんにします", groups, step.need ?? 2)).toBe(false);
  });
});

describe("料理を 調べる（食べ物ずかんの「もっと 調べる」）", () => {
  it("「？」の 料理 3つと たこ・うにに、調べる ページが ある。質問の 答えは 全部 ページの 中に ある", async () => {
    const { researchFile } = await import("@/content/schema");
    const research = researchFile.parse((await import("@content/research.json")).default);
    const targets = [
      ...FOODS.filter((f) => f.mystery && f.level === "basic"),
      foodById("tako-su")!,
      foodById("uni-don")!,
    ];
    for (const food of targets) {
      const site = research.sites.find((s) => s.id === `food-${researchKey(food)}`);
      expect(site, food.id).toBeDefined();
      const blocks = new Set(site!.pages.flatMap((p) => p.blocks.map((b) => b.id)));
      // 食べる とき・たのむ ときに 使う ことだけを 聞く（2026-12-28）。数は そろえない
      expect(site!.questions.length).toBeGreaterThanOrEqual(1);
      for (const q of site!.questions) expect(blocks.has(q.answer ?? ""), q.id).toBe(true);
      // 質問が 2つ 以上なら、答えは 1つの ページに かたまらない（ページを かえて さがす）
      const pagesOf = site!.questions.map(
        (q) => site!.pages.find((p) => p.blocks.some((b) => b.id === q.answer))!.id,
      );
      if (pagesOf.length > 1) expect(new Set(pagesOf).size, site!.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("上級の ランチ: 売り切れと、店員さんに 聞く", () => {
  it("はじめては いつも 売り切れ。2回目からは 売り切れない ことも ある", () => {
    for (const roll of [0, 0.3, 0.5, 0.99]) expect(soldOutNow(false, roll)).toBe(true);
    expect(soldOutNow(true, 0.2)).toBe(true);
    expect(soldOutNow(true, 0.5)).toBe(false);
    expect(soldOutNow(true, 0.99)).toBe(false);
  });

  it("売り切れの 場面は、売り切れの ときだけ 出る（選び直し・言い直しまで まとめて 飛ばす）", () => {
    const beats = stageFile.parse(lunchAdvJson).sections.find((s) => s.id === "s02-order")!.beats;
    const by = beats.find((b) => b.t === "by-var")!;
    if (by.t !== "by-var") throw new Error("by-var では ない");
    expect(by.var).toBe("soldout");
    expect(by.unset).toEqual([]);
    const text = JSON.stringify(by.set);
    for (const w of ["売り切れです", "advanced-again", "lunch-adv-change"])
      expect(text).toContain(w);
    expect(JSON.stringify(beats.filter((b) => b !== by))).not.toContain("売り切れ");
  });

  it("上級の メニューの どの 料理にも、店員さんの 説明の 文が ある", () => {
    const talk = talksFile.parse(talksJson).talks.find((x) => x.id === "lunch-adv-nani")!;
    expect(talk.partner).toBe("waiter");
    expect(talk.closing).toBe("%askeasy%");
    for (const f of menuFoods("advanced")) expect(f.easy.length, f.name).toBeGreaterThan(5);
  });
});
