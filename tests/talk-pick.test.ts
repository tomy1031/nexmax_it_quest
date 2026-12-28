import { describe, expect, it } from "vitest";
import foodsJson from "../content/foods.json";
import researchJson from "../content/research.json";
import talksJson from "../content/talks.json";
import { foodsFile, researchFile, talksFile } from "../src/content/schema";
import { researchKey } from "../src/lib/foods";
import { repeatOk } from "../src/lib/voice-check";
import { pickTalk, talkQuestionPicker } from "../src/lib/talk-pick";

const talks = talksFile.parse(talksJson).talks;
const byId = (id: string) => talks.find((x) => x.id === id)!;

describe("先輩の 質問が 毎回 変わる（pickTalk）", () => {
  it("ランチは 4つ・飲み会は 3つから 選ぶ 質問が ある", () => {
    // ランチは「カンボジアにも ありますか」を 足して 4つ（docs/design/12_1日目の流れ.md §1-4）
    for (const [id, n] of [
      ["lunch-eat", 3],
      ["nomikai-chat", 2],
    ] as const) {
      const alts = byId(id).steps.flatMap((s) => (s.kind === "answer" && s.alts ? [s] : []));
      expect(alts, id).toHaveLength(1);
      expect(alts[0]!.kind === "answer" && alts[0]!.alts!.length, id).toBe(n);
    }
  });

  it("ランチの 4つめは「カンボジアにも ありますか」。ある・ないの どちらでも 答えに なる", () => {
    const step = pickTalk(byId("lunch-eat"), talkQuestionPicker("?q=3")).steps[2]!;
    if (step.kind !== "answer") throw new Error("answer");
    expect(step.ask).toBe("カンボジアにも %food%は ありますか。");
    expect(repeatOk("はい、あります", step.check!, 1)).toBe(true);
    expect(repeatOk("いいえ、ありません", step.check!, 1)).toBe(true);
    expect(repeatOk("京都に 行きたいです", step.check!, 1)).toBe(false);
  });

  it("番号で 選ぶと、その 質問と その 判定に なる（元の 質問の 判定を 引きつがない）", () => {
    const talk = byId("nomikai-chat");
    const asks = [0, 1, 2].map((q) => {
      const step = pickTalk(talk, talkQuestionPicker(`?q=${q}`)).steps[0]!;
      expect(step.kind).toBe("answer");
      if (step.kind !== "answer") throw new Error("answer");
      expect(step.alts).toBeUndefined();
      return step;
    });
    expect(new Set(asks.map((s) => s.ask)).size).toBe(3);
    expect(asks[0]!.ask).toBe("日本の 料理は、何が 好きですか。");
    expect(asks[1]!.ask).toBe("休みは 何を しますか。");
    expect(repeatOk("サッカーを します", asks[1]!.check!, 1)).toBe(true);
    // 好きな 料理・休み・行きたい 所は、どれも 短い 答え（〜です・〜ます）を 通す（判定は src/lib/town-replies.ts の openAnswer）
    expect(repeatOk("からあげです", asks[0]!.check!, 1)).toBe(true);
    expect(repeatOk("ありがとう", asks[0]!.check!, 1)).toBe(false);
    expect(asks[2]!.ask).toBe("日本で どこに 行きたいですか。");
    expect(repeatOk("京都に 行きたいです", asks[2]!.check!, 1)).toBe(true);
  });

  it("番号が 無い ときは でたらめ。ほかの 会話は そのまま", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const step = pickTalk(byId("lunch-eat"), talkQuestionPicker("")).steps[2]!;
      if (step.kind === "answer") seen.add(step.ask);
    }
    expect(seen.size).toBe(4);
    const plain = byId("nomikai-leave");
    expect(pickTalk(plain, () => 1)).toBe(plain);
  });
});

describe("食べ物ずかんの「調べる」（居酒屋・コンビニの 料理）", () => {
  const foods = foodsFile.parse(foodsJson).foods;
  const sites = new Set(researchFile.parse(researchJson).sites.map((s) => s.id));

  it("えだまめ・からあげ・やきとり・おにぎりに 調べる サイトが あり、食べる とき・たのむ ときに 使う 質問が ある", () => {
    for (const id of ["edamame", "izakaya-karaage", "karaage", "yakitori", "onigiri"]) {
      const food = foods.find((f) => f.id === id)!;
      expect(sites.has(`food-${researchKey(food)}`), id).toBe(true);
    }
    for (const id of ["food-edamame", "food-karaage", "food-yakitori", "food-onigiri"]) {
      const site = researchFile.parse(researchJson).sites.find((s) => s.id === id)!;
      expect(site.questions.length, id).toBeGreaterThanOrEqual(1);
      const blocks = new Set(site.pages.flatMap((p) => p.blocks.map((b) => b.id)));
      for (const q of site.questions) expect(blocks.has(q.answer ?? ""), q.id).toBe(true);
    }
  });

  it("居酒屋の からあげは、からあげ定食と 同じ サイトを 使う", () => {
    const a = foods.find((f) => f.id === "izakaya-karaage")!;
    const b = foods.find((f) => f.id === "karaage")!;
    expect(researchKey(a)).toBe(researchKey(b));
  });
});
