import { describe, expect, it } from "vitest";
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

describe("コンビニで 昼ご飯（content/stages/konbini.json）", () => {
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

  it("食べる 場所は、会社の 席も イートインも 正解", () => {
    const where = choices.find((c) => c.prompt.includes("どこで"))!;
    expect(where.options.filter((o) => o.correct)).toHaveLength(2);
  });

  it("たなの 6つの 物に、名前の 言葉が ある", () => {
    const text = uiJson.text as Record<string, string>;
    for (const id of ["onigiri-sake", "onigiri-ume", "bento", "sandwich", "tea", "pudding"])
      expect(text[`konbini.item.${id}`], id).toBeTruthy();
  });

  it("レジの 会話は、袋と はらい方の 2つを 聞く", () => {
    const talk = talksJson.talks.find((x) => x.id === "konbini-register")!;
    expect(talk.steps.map((s) => ("ask" in s ? s.ask : undefined))).toEqual([
      "袋は いりますか。",
      "お支払いは どう しますか。",
    ]);
  });
});
