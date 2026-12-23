import { describe, expect, it } from "vitest";
import nomikaiJson from "../content/stages/nomikai.json";
import talksJson from "../content/talks.json";
import tipsJson from "../content/tips.json";
import wordsJson from "../content/words.json";
import { stageFile, type Beat, type Talk } from "../src/content/schema";
import { repeatOk } from "../src/lib/voice-check";

const stage = stageFile.parse(nomikaiJson);
const beats = stage.sections.flatMap((s) => s.beats);
type Choice = Extract<Beat, { t: "choice" }>;
const choices = beats.filter((b): b is Choice => b.t === "choice");

describe("はじめての 飲み会（content/stages/nomikai.json）", () => {
  it("4つの 場面が あり、全部 居酒屋の 場面", () => {
    expect(stage.sections.map((s) => s.id)).toEqual([
      "s01-seat",
      "s02-kanpai",
      "s03-eat",
      "s04-leave",
    ]);
    expect(stage.sections.every((s) => s.scene === "izakaya")).toBe(true);
  });

  it("台本が 使う 声の 会話・豆知識・言葉が、全部 データに ある", () => {
    const talks = new Set(talksJson.talks.map((x) => x.id));
    const tips = new Set(tipsJson.tips.map((x) => x.id));
    const words = new Set(wordsJson.words.map((x) => x.id));
    for (const b of beats) {
      if (b.t === "panel" && b.id === "talk") expect(talks.has(b.mode ?? ""), b.mode).toBe(true);
      if (b.t === "tip") expect(tips.has(b.id), b.id).toBe(true);
    }
    for (const s of stage.sections)
      for (const w of s.words ?? []) expect(words.has(w), w).toBe(true);
  });

  it("空気を 読む 問題は 4つ。まちがいの 選択肢は、判定（不正解・おしい）と 次に する ことを 出す", () => {
    expect(choices).toHaveLength(4);
    for (const c of choices) {
      expect(c.options.some((o) => o.correct)).toBe(true);
      for (const o of c.options.filter((x) => !x.correct)) {
        const then = o.then ?? [];
        expect(then[0]).toMatchObject({ t: "verdict", ok: false });
        expect(then.length, o.text).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("二次会は、行くのも ていねいに 帰るのも 正解（行かない ことを まちがいに しない）", () => {
    const nijikai = choices.find((c) => c.prompt.includes("二次会"))!;
    const ok = nijikai.options.filter((o) => o.correct).map((o) => o.text);
    expect(ok).toHaveLength(2);
    expect(ok.some((x) => x.includes("失礼します"))).toBe(true);
  });

  it("席を 選ぶ 所は、おくの 席（上座）と まん中の 席を 押すと 不正解が 出て、また 選べる", () => {
    const wait = beats.find((b) => b.t === "wait" && b.event === "click:seat-door");
    const other = (wait as Extract<Beat, { t: "wait" }>).else!;
    expect(Object.keys(other).sort()).toEqual(["click:seat-back", "click:seat-mid"]);
    for (const list of Object.values(other))
      expect(list[0]).toMatchObject({ t: "verdict", ok: false });
  });

  it("飲み物の 注文は、お酒で なくても 合格する", () => {
    const step = (talksJson.talks as unknown as Talk[]).find((x) => x.id === "nomikai-drink")!
      .steps[0]!;
    const check = step.check ?? [];
    const need = step.need ?? 2;
    expect(repeatOk("ウーロン茶を お願いします。", check, need)).toBe(true);
    expect(repeatOk("オレンジジュースを ください。", check, need)).toBe(true);
    // 飲み物の 名前が 無い「お願いします」だけでは 注文に ならない
    expect(repeatOk("お願いします", check, need)).toBe(false);
  });
});
