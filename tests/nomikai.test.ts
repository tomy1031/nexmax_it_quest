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

  it("自分なら どう するかを 選ぶ 所は 4つ。どれを 選んでも 進み、まわりの 人の 反応が ある（○✕は 出さない）", () => {
    expect(choices).toHaveLength(4);
    for (const c of choices)
      for (const o of c.options) {
        expect(o.correct, o.text).toBe(true);
        expect((o.then ?? []).length, o.text).toBeGreaterThan(0);
      }
    expect(JSON.stringify(stage)).not.toContain('"verdict"');
  });

  it("二次会は、行くのも 帰るのも 選べる（行かない ことを まちがいに しない）", () => {
    const nijikai = choices.find((c) => c.prompt.includes("二次会"))!;
    expect(nijikai.options.map((o) => o.text)).toEqual([
      "「行きません。」",
      "「はい、行きたいです。」",
      "「明日 早いので、今日は 失礼します。」",
    ]);
  });

  it("席を 選ぶ 所は、おくの 席（上座）と まん中の 席を 押すと、だれの 席かを 聞いて、また 選べる", () => {
    const wait = beats.find((b) => b.t === "wait" && b.event === "click:seat-door");
    const other = (wait as Extract<Beat, { t: "wait" }>).else!;
    expect(Object.keys(other).sort()).toEqual(["click:seat-back", "click:seat-mid"]);
    for (const list of Object.values(other))
      expect(list.some((b) => b.t === "say" && b.text.includes("席"))).toBe(true);
    // 気に しない 会社も 多い ことを 言う（決まりの ように 教えない）
    expect(JSON.stringify(stage)).toContain("席を 気に しない 会社も 多いですよ。");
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
