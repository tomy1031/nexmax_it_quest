import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Beat, StageFile } from "../src/content/schema";
import { playStage } from "./helpers/play-stage";

/**
 * 生活の ステージの「自分なら どう する？」「どうしてだと 思う？」。
 * どの 答えを 選んでも、○✕が 出ないで、その 場面の 終わりまで 進む ことを、本物の runner で 確かめる。
 */
const STAGES = [
  "hanami",
  "nomikai-adv",
  "kaerimichi",
  "heya",
  "nara",
  "kobe",
  "kyoto",
  "gomi",
  "supermarket",
  "konbini",
  "nomikai",
  "lunch2",
];
/** 台本の 前に 要る 変数（3D の 場面が 入れる 物）。 */
const VARS: Record<string, Record<string, string>> = {
  konbini: { itemid: "bento", item: "お弁当", price: "550", total: "790" },
  lunch2: { food: "ラーメン", foodid: "ramen", price: "900", senpai: "わたしは カレーです。" },
};
const read = (id: string) =>
  JSON.parse(readFileSync(`content/stages/${id}.json`, "utf8")) as StageFile;

type Choice = Extract<Beat, { t: "choice" }>;
/** 選んだ あとの 台本も ふくめた 全部。 */
const deep = (beats: Beat[]): Beat[] =>
  beats.flatMap((b) => [
    b,
    ...(b.t === "choice" ? b.options.flatMap((o) => deep(o.then ?? [])) : []),
    ...(b.t === "by-var" ? [...deep(b.set), ...deep(b.unset)] : []),
    ...(b.t === "hanasu" ? Object.values(b.replies).flatMap((r) => deep(r.then)) : []),
    ...(b.t === "wait" ? Object.values(b.else ?? {}).flatMap(deep) : []),
  ]);
const free = (beats: Beat[]) =>
  deep(beats).filter(
    (b): b is Choice =>
      b.t === "choice" && b.options.every((o) => o.correct) && b.options.length > 1,
  );

describe.each(STAGES)("%s の 自分で 選ぶ 所", (id) => {
  const stage = read(id);
  it("選んだ あとの 台本に ○✕を 置かない", () => {
    const all = stage.sections.flatMap((s) => free(s.beats));
    expect(all.length).toBeGreaterThan(0);
    for (const c of all)
      for (const o of c.options) {
        expect(deep(o.then ?? []).filter((b) => b.t === "verdict")).toEqual([]);
        // 何を 選んでも、相手か 自分の 反応が ある
        expect((o.then ?? []).length, `${c.prompt} → ${o.text}`).toBeGreaterThan(0);
      }
  });
  for (const s of stage.sections)
    for (const c of free(s.beats))
      it.each(c.options.map((o, i) => [o.text, i] as const))(`${c.prompt} → %s`, async (_, i) => {
        const out = await playStage(stage, {
          section: s.id,
          vars: VARS[id],
          pick: { [c.prompt]: i },
        });
        expect(out.length).toBeGreaterThan(0);
        expect(out.filter((x) => /%[a-z]+%/u.test(x))).toEqual([]);
      });
});
