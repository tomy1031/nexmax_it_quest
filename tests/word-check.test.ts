import { describe, expect, it } from "vitest";
import type { StageFile, WordEntry } from "@/content/schema";
import { buildOptions, buildWordCheck, canPair, pickCheckWords } from "@/lib/word-check";
import { WORDS, wordById } from "@/lib/words";

// runner は ブラウザの window.setTimeout を使う（テストは node で動くので、同じものを置く）
(globalThis as unknown as { window: typeof globalThis }).window ??= globalThis;

/** 決まった 順の 乱数（テストで 同じ 結果に する）。 */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NEAR: [string, string][] = [
  ["kaigi", "meeting"],
  ["meeting", "kaigi"],
  ["kaigi", "kaigishitsu"],
  ["kaigishitsu", "kaigi"],
  ["homen", "hoko"],
  ["kawaru", "kaeru"],
  ["shingo", "aoshingo"],
  ["aoshingo", "akashingo"],
  ["hokoku", "hokokusho"],
  ["nyusha", "nyushashiki"],
  ["seikai", "fuseikai"],
  ["kaishibi", "shuryobi"],
];

describe("ことば チェックの 問題", () => {
  it("場面の ことば（多くて 4つ）を 聞き、選ぶ ものは 3つで 答えが 入る", () => {
    const qs = buildWordCheck({
      sectionWords: ["gamen", "sosa", "hyoji", "kakunin", "bug"],
      earlierWords: [],
      notes: {},
      all: WORDS,
      rng: seeded(1),
    });
    expect(qs.map((q) => q.id)).toEqual(["gamen", "sosa", "hyoji", "kakunin"]);
    for (const q of qs) {
      expect(q.options).toHaveLength(3);
      expect(q.options).toContain(q.id);
      expect(new Set(q.options).size).toBe(3);
      const words = q.options.map((id) => wordById(id)!.word);
      expect(new Set(words).size).toBe(3);
    }
  });

  it("前の 場面の ★が ない ことばを 1つだけ 足す（見て いない ものは 足さない）", () => {
    const base = { sectionWords: ["seki", "aisatsu"], all: WORDS };
    // 見て いない → 足さない
    expect(pickCheckWords({ ...base, earlierWords: ["shingo", "rosenzu"], notes: {} })).toEqual([
      "seki",
      "aisatsu",
    ]);
    // ★が ある ものは 飛ばし、まだの ものを 1つ
    expect(
      pickCheckWords({
        ...base,
        earlierWords: ["shingo", "rosenzu", "kenbaiki"],
        notes: { shingo: { ok: true }, rosenzu: {}, kenbaiki: {} },
      }),
    ).toEqual(["seki", "aisatsu", "rosenzu"]);
    // ぜんぶ ★なら 足さない
    expect(
      pickCheckWords({
        ...base,
        earlierWords: ["shingo"],
        notes: { shingo: { ok: true } },
      }),
    ).toEqual(["seki", "aisatsu"]);
  });

  it("意味が 近い ことば・字が 重なる ことばを ならべない", () => {
    for (const [a, b] of NEAR) {
      expect(canPair(wordById(a)!, wordById(b)!)).toBe(false);
    }
    const rng = seeded(7);
    for (const [a, b] of NEAR) {
      for (let i = 0; i < 40; i++) expect(buildOptions(a, WORDS, rng)).not.toContain(b);
    }
  });

  it("どの ことばでも 3つ 作れて、同じ 乱数なら 同じ 結果", () => {
    for (const w of WORDS) {
      const opts = buildOptions(w.id, WORDS, seeded(3));
      expect(opts).toHaveLength(3);
      expect(opts).toContain(w.id);
      expect(new Set(opts).size).toBe(3);
      expect(buildOptions(w.id, WORDS, seeded(3))).toEqual(opts);
    }
  });

  it("同じ 分け方（kind）の ことばを 先に 使う", () => {
    const all: WordEntry[] = [
      { id: "a", word: "あ", icon: "1", easy: "x", en: "a", kind: "it" },
      { id: "b", word: "い", icon: "1", easy: "x", en: "b", kind: "it" },
      { id: "c", word: "う", icon: "1", easy: "x", en: "c", kind: "it" },
      { id: "d", word: "え", icon: "1", easy: "x", en: "d", kind: "life" },
    ];
    for (let s = 0; s < 20; s++) expect(buildOptions("a", all, seeded(s))).not.toContain("d");
  });
});

/** 予告と チェックを、台本の 進め方（runner）で 出す。 */
describe("場面の 予告と ことば チェック（runner）", () => {
  async function setup(sections: unknown[]) {
    const { questEvents } = await import("@/stages/events");
    const { usePlay, playActions, waits } = await import("@/stages/play-store");
    const { StageRunner } = await import("@/stages/runner");
    const stage = {
      id: "t",
      title: "t",
      subtitle: "t",
      chapters: [{ no: 1, title: "t" }],
      words: [],
      sections,
    } as unknown as StageFile;
    const runner = new StageRunner({ stage, fast: true });
    const seen = { preview: 0, check: [] as string[][] };
    const off = usePlay.subscribe((s, prev) => {
      if (s.sceneKey !== prev.sceneKey) queueMicrotask(() => questEvents.emit("scene:ready"));
      if (s.wordPreview && !prev.wordPreview) seen.preview += 1;
      if (s.wordCheck && !prev.wordCheck) seen.check.push(s.wordCheck);
    });
    const done = runner.run();
    const tick = () => new Promise((r) => setTimeout(r, 120));
    return { runner, done, seen, off, usePlay, playActions, waits, tick };
  }

  it("場面の 始めに 予告、終わりに チェック。同じ 場面への jump では 予告を くり返さない", async () => {
    const ctx = await setup([
      {
        id: "s1",
        chapter: 1,
        title: "t",
        scene: "home",
        spawn: "bed",
        words: ["seki", "aisatsu"],
        beats: [
          {
            t: "choice",
            prompt: "t",
            options: [
              { text: "a", then: [{ t: "jump", to: "s1" }] },
              { text: "b", correct: true },
            ],
          },
        ],
      },
      { id: "s2", chapter: 1, title: "t", scene: "home", spawn: "bed", beats: [{ t: "end" }] },
    ]);
    await ctx.tick();
    expect(ctx.usePlay.getState().wordPreview).toEqual(["seki", "aisatsu"]);
    ctx.playActions.closeWords();
    await ctx.tick();
    const beforeKey = ctx.usePlay.getState().sceneKey;
    ctx.playActions.choose(0); // まちがえて 場面ごと やり直し
    await ctx.tick();
    // 同じ 場面への jump でも sceneKey が 増えて 3D を 作り直す
    expect(ctx.usePlay.getState().sceneKey).toBeGreaterThan(beforeKey);
    expect(ctx.usePlay.getState().wordPreview).toBeNull();
    expect(ctx.usePlay.getState().choice).not.toBeNull();
    ctx.playActions.choose(1);
    await ctx.tick();
    expect(ctx.usePlay.getState().wordCheck).toEqual(["seki", "aisatsu"]);
    ctx.playActions.closeWords();
    await ctx.done;
    expect(ctx.seen.preview).toBe(1);
    expect(ctx.seen.check).toHaveLength(1);
    expect(ctx.usePlay.getState().ended).toBe(true);
    ctx.off();
    ctx.runner.stop();
  });

  it("台本の word-check で 出したら、場面の 終わりには もう 出さない", async () => {
    const ctx = await setup([
      {
        id: "s1",
        chapter: 1,
        title: "t",
        scene: "home",
        spawn: "bed",
        words: ["yosan"],
        beats: [{ t: "word-check" }, { t: "end" }],
      },
    ]);
    await ctx.tick();
    ctx.playActions.closeWords(); // 予告
    await ctx.tick();
    expect(ctx.usePlay.getState().wordCheck).toEqual(["yosan"]);
    expect(ctx.usePlay.getState().ended).toBe(false);
    ctx.playActions.closeWords();
    await ctx.done;
    expect(ctx.seen.check).toHaveLength(1);
    expect(ctx.usePlay.getState().ended).toBe(true);
    ctx.off();
    ctx.runner.stop();
  });

  it("チェックの とちゅうで やめても、止まった ままに ならない", async () => {
    const ctx = await setup([
      { id: "s1", chapter: 1, title: "t", scene: "home", spawn: "bed", words: ["noki"], beats: [] },
    ]);
    await ctx.tick();
    expect(ctx.usePlay.getState().wordPreview).not.toBeNull();
    ctx.runner.stop();
    expect(ctx.waits.words).toBeNull();
    ctx.playActions.closeWords(); // 何も 起きない
    ctx.off();
  });
});
