import { describe, expect, it } from "vitest";
import stage1 from "../content/stages/stage1.json";
import { isFunnyOutfit, outfitBranch, outfitEvent } from "../src/lib/outfit";
import type { Outfit } from "../src/lib/store";
import { idsOf } from "../src/three/avatar/catalog";
import { COORDS, KIG_FOR, pickCoord } from "../src/three/avatar-presets";

/** 1日目の 服（docs/design/12_1日目の流れ.md §1-1-1・§1-1-2）。 */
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

  it("ステージ1の 服の 台本: 朝は 判定しない。会場で ヘンディさんが ツッコミ、スーツに 着がえる まで 進まない", () => {
    type B = { t: string; [k: string]: unknown };
    const sections = (stage1 as { sections: { id: string; beats: B[] }[] }).sections;
    const beatsOf = (id: string) => sections.find((x) => x.id === id)!.beats;
    // 朝の 着がえ（s03）: 判定・服で 変わる 一言を 出さない（tomy さん 2026-12-15）
    const dress = beatsOf("s03-dress");
    expect(dress.some((b) => b.t === "by-outfit" || b.t === "verdict")).toBe(false);
    // 会場（s15）: ヘンディさんへの あいさつの すぐ あとに、服ごとの ツッコミ
    const hall = beatsOf("s15-hall");
    const talk = hall.findIndex((b) => b.t === "panel" && b.id === "talk" && b.mode === "hendy");
    const tsukkomi = hall[talk + 1]!;
    expect(tsukkomi.t).toBe("by-outfit");
    for (const o of ["suit", "other", "pajama", "kigurumi", "aloha", "santa"] as const) {
      const lines = tsukkomi[o] as B[];
      expect(lines[0]?.who, o).toBe("hendy");
    }
    // スーツで ない 人は「スーツに 着がえて」→ 服が スーツに なるまで 待つ。スーツの 人は 何も しない
    const change = hall[talk + 2]!;
    expect(change.t).toBe("by-outfit");
    expect(change.suit).toEqual([]);
    const steps = change.other as B[];
    expect(JSON.stringify(steps)).toContain("スーツに 着がえて ください");
    const wait = steps.find((b) => b.t === "wait")!;
    expect(wait.event).toBe("outfit:suit");
    expect(Object.keys(wait.else as object)).toContain("click:kigae");
    // 叱る 判定の 札は 出さない（ヘンディさんの 言葉で 伝える）
    expect(JSON.stringify(steps)).not.toContain('"verdict"');
    // 前の 日の 夜の お知らせは「スーツを 着て 来て ください」
    expect(JSON.stringify(stage1)).toContain("スーツを 着て 来て ください");
  });

  it("着がえの 合図: スーツは outfit:suit、ほかの 服は outfit:other", () => {
    expect(outfitEvent("suit")).toBe("outfit:suit");
    for (const o of ["casual", "pajama", "kigurumi", "aloha", "santa"] as Outfit[])
      expect(outfitEvent(o)).toBe("outfit:other");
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
    for (const k of ["bear", "shiba", "frog"]) expect(KIG_FOR.m).toContain(k);
    for (const k of ["cat", "rabbit", "panda"]) expect(KIG_FOR.f).toContain(k);
    expect([...kinds.m].every((k) => (KIG_FOR.m as readonly string[]).includes(k))).toBe(true);
    expect([...kinds.f].every((k) => (KIG_FOR.f as readonly string[]).includes(k))).toBe(true);
    // どの 動物も、男女 どちらか 1つにだけ 出る
    expect([...KIG_FOR.m, ...KIG_FOR.f].sort()).toEqual([...idsOf("kigurumi")].sort());
  });
});
