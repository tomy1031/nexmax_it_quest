import { describe, expect, it } from "vitest";
import foodsJson from "../content/foods.json";
import konbiniJson from "../content/stages/konbini.json";
import talksJson from "../content/talks.json";
import tipsJson from "../content/tips.json";
import uiJson from "../content/ui.json";
import wordsJson from "../content/words.json";
import { stageFile, type Beat } from "../src/content/schema";

const stage = stageFile.parse(konbiniJson);
const beats = stage.sections.flatMap((s) => s.beats);
type Choice = Extract<Beat, { t: "choice" }>;
const choices = beats.filter((b): b is Choice => b.t === "choice");

describe("1日目の 帰りの コンビニ（content/stages/konbini.json）", () => {
  it("3つの 場面が あり、全部 コンビニの 場面", () => {
    expect(stage.sections.map((s) => s.id)).toEqual(["s01-choose", "s02-register", "s03-eat"]);
    expect(stage.sections.every((s) => s.scene === "konbini")).toBe(true);
  });

  it("台本が 使う 声の 会話・豆知識・言葉が、全部 データに ある", () => {
    const talks = new Set(talksJson.talks.map((x) => x.id));
    const tips = new Set(tipsJson.tips.map((x) => x.id));
    const words = new Set(wordsJson.words.map((x) => x.id));
    for (const b of beats) {
      if (b.t === "panel" && b.id === "talk") expect(talks.has(b.mode ?? ""), b.mode).toBe(true);
      if (b.t === "tip") expect(tips.has(b.id), b.id).toBe(true);
    }
    for (const s of stage.sections) {
      expect((s.words ?? []).length).toBeLessThanOrEqual(5);
      for (const w of s.words ?? []) expect(words.has(w), w).toBe(true);
    }
  });

  it("選ぶ 問題の まちがいは、判定（不正解）と 次に する ことを 出す", () => {
    expect(choices).toHaveLength(2);
    for (const c of choices) {
      // 1つ目の 選択肢は まちがい、最後の 選択肢は 正解（ブラウザの テストが これを 使う）
      expect(c.options[0]!.correct).toBeFalsy();
      expect(c.options.at(-1)!.correct).toBe(true);
      for (const o of c.options.filter((x) => !x.correct)) {
        const then = o.then ?? [];
        expect(then[0]).toMatchObject({ t: "verdict", ok: false });
        expect(then.length, o.text).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("食べる 場所は、イートインも 家も 正解", () => {
    const where = choices.find((c) => c.prompt.includes("どこで"))!;
    expect(where.options.filter((o) => o.correct)).toHaveLength(2);
  });

  it("たなの 6つの 物に、名前の 言葉が ある", () => {
    const text = uiJson.text as Record<string, string>;
    for (const id of [
      "onigiri-tunamayo",
      "onigiri-sake",
      "bento",
      "tamago-sando",
      "tea",
      "pudding",
    ])
      expect(text[`konbini.item.${id}`], id).toBeTruthy();
  });

  it("レジの 会話は、フライドチキンを 声で たのんでから、袋と はらい方の 2つを 聞く", () => {
    const talk = talksJson.talks.find((x) => x.id === "konbini-register")!;
    expect(talk.steps[0]).toMatchObject({ kind: "repeat", say: "フライドチキンも 1つ ください。" });
    expect(talk.steps.map((s) => ("ask" in s ? s.ask : undefined))).toEqual([
      undefined,
      "袋は いりますか。",
      "お支払いは どう しますか。",
    ]);
  });

  it("1日目の 帰り（4月1日）。晩ご飯を 買い、食べ物ずかんに フライドチキンが 入る", () => {
    expect(stage.day).toBe("04-01");
    expect(beats.some((b) => b.t === "eat" && b.foods.includes("konbini-chicken"))).toBe(true);
    const foods = new Set(foodsJson.foods.map((f) => f.id));
    for (const id of ["konbini-chicken", "tamago-sando", "purin", "onigiri"])
      expect(foods.has(id), id).toBe(true);
  });

  it("作り物の 店の 札（画面の 言葉）には、本物の 商品の 名前を 書かない。豆知識でだけ 紹介する", () => {
    const text = uiJson.text as Record<string, string>;
    const shop = Object.entries(text).filter(([k]) => k.startsWith("konbini."));
    for (const [k, v] of shop)
      expect(v, k).not.toMatch(/ファミチキ|からあげクン|ファミリーマート|ローソン/);
    const tip = tipsJson.tips.find((x) => x.id === "konbini-ninki")!;
    expect(tip.text).toContain("ファミチキ");
    expect(tip.text).toContain("からあげクン");
  });
});
