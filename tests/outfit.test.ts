import { describe, expect, it } from "vitest";
import stage1 from "../content/stages/stage1.json";
import { isFunnyOutfit, outfitBranch } from "../src/lib/outfit";
import type { Outfit } from "../src/lib/store";
import { COORDS, pickCoord } from "../src/three/avatar-presets";

/** 1日目の 服（docs/design/12_1日目の流れ.md §1-1-1）。 */
describe("服の 分けと 台本の 分かれ方", () => {
  const beat = {
    suit: ["suit"],
    other: ["other"],
    funny: ["funny"],
    aloha: ["aloha"],
  };
  it("スーツ → 服の 名前 → 変な服なら funny → other の 順に 選ぶ", () => {
    expect(outfitBranch(beat, "suit")).toEqual(["suit"]);
    expect(outfitBranch(beat, "aloha")).toEqual(["aloha"]);
    expect(outfitBranch(beat, "santa")).toEqual(["funny"]);
    expect(outfitBranch(beat, "casual")).toEqual(["other"]);
    expect(outfitBranch({ suit: ["s"], other: ["o"] }, "pajama")).toEqual(["o"]);
  });

  it("変な服は 寝巻き・着ぐるみ・アロハ・サンタ。スーツと ふだんの 服は ちがう", () => {
    expect((["pajama", "kigurumi", "aloha", "santa"] as Outfit[]).every(isFunnyOutfit)).toBe(true);
    expect(isFunnyOutfit("suit")).toBe(false);
    expect(isFunnyOutfit("casual")).toBe(false);
  });

  it("ステージ1の 服の 台本: どの 服でも 進める。朝は スーツが 正解、ほかは 不正解。変な服には それぞれ ツッコミ", () => {
    type B = { t: string; [k: string]: unknown };
    const all: B[] = [];
    for (const s of (stage1 as { sections: { beats: B[] }[] }).sections)
      for (const b of s.beats) if (b.t === "by-outfit") all.push(b);
    expect(all.length).toBeGreaterThanOrEqual(3);
    for (const b of all)
      for (const o of ["pajama", "kigurumi", "aloha", "santa"] as const)
        expect(Array.isArray(b[o]), `by-outfit に ${o} が ある`).toBe(true);
    // 朝の 着がえ（s03）: スーツは 正解、ほかの 服は 不正解の 判定が はっきり 出る
    const dress = (stage1 as { sections: { id: string; beats: B[] }[] }).sections
      .find((x) => x.id === "s03-dress")!
      .beats.find((b) => b.t === "by-outfit")!;
    const verdicts = (arr: unknown) => (arr as B[]).filter((b) => b.t === "verdict");
    expect(verdicts(dress.suit).map((v) => v.ok)).toEqual([true]);
    for (const o of ["other", "pajama", "kigurumi", "aloha", "santa"])
      expect(
        verdicts(dress[o]).map((v) => v.ok),
        o,
      ).toEqual([false]);
    // お知らせは「スーツで 来て ください」
    expect(JSON.stringify(stage1)).toContain("スーツで 来て ください");
  });
});

describe("おまかせの コーデ（男女で ちがう・変な服も 出る）", () => {
  it("男性には 男性の 表と 変な服、女性には 女性の 表と 変な服だけが 出る", () => {
    for (let i = 0; i < 200; i += 1) {
      const m = pickCoord("m", "model");
      expect(m.id.startsWith("f-")).toBe(false);
      expect(m.patch.bottom).toBe("pants");
      const f = pickCoord("f", "bob");
      expect(f.id.startsWith("m-")).toBe(false);
    }
  });

  it("同じ コーデが 2回 続かず、何回か 押すと 変な服も ふつうの 服も 出る", () => {
    const seen = new Set<string>();
    let prev = "";
    for (let i = 0; i < 300; i += 1) {
      const c = pickCoord(i % 2 ? "m" : "f", "model");
      expect(c.id).not.toBe(prev);
      prev = c.id;
      seen.add(c.id);
    }
    expect(seen.size).toBe(COORDS.length);
  });

  it("服だけを 返す（顔・髪・体の 形は 変えない）", () => {
    const { patch } = pickCoord("f", "long");
    for (const k of ["figure", "hairStyle", "skin", "eyes", "height", "hair"])
      expect(k in patch, k).toBe(false);
  });

  it("上に まとめた 髪には、つばの ある ぼうし・ニット帽を かぶせない", () => {
    for (let i = 0; i < 200; i += 1) {
      const { patch } = pickCoord("m", "topknot");
      expect(["none", "headphones", "flowerCrown"]).toContain(patch.hat);
    }
  });

  it("着ぐるみの 動物は 男女で 少し ちがう", () => {
    const kinds = { m: new Set<string>(), f: new Set<string>() };
    for (let i = 0; i < 400; i += 1)
      for (const fig of ["m", "f"] as const) {
        const { patch } = pickCoord(fig, "model");
        if (patch.outfit === "kigurumi") kinds[fig].add(patch.kigurumi!);
      }
    expect([...kinds.m].every((k) => ["bear", "shiba", "frog"].includes(k))).toBe(true);
    expect([...kinds.f].every((k) => ["cat", "rabbit", "panda"].includes(k))).toBe(true);
  });
});
