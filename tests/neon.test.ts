import { describe, expect, it } from "vitest";
import {
  actTokei,
  clockJa,
  floorAt,
  ichipunKey,
  kaimonoFor,
  miseVars,
  NEON,
  pickMise,
  pointOf,
  rejiVars,
  sentenceCount,
  startTokei,
  tokeiVars,
  typedSeconds,
} from "@/lib/neon";
import { shokudoMenu } from "@/lib/foods";

describe("ポイント（仕様書 1.4 の 決まり）", () => {
  it("火曜日に 見せる 6つの 買い物", () => {
    const got = Object.fromEntries(NEON.miseru.kinds.map((k) => [k.id, pointOf(k.yen, "tue")]));
    expect(got).toEqual({ a: 6, b: 4, c: 2, d: 0, e: 10, han: 2 });
  });
  it("昼ごはん（木曜日）は、どの 料理でも 2ポイント（レジの 人の セリフと 同じ）", () => {
    for (const m of shokudoMenu()) expect(pointOf(m.price, "thu")).toBe(2);
    // 前に ならぶ 森さんの 600円
    expect(pointOf(600, "thu")).toBe(3);
  });
});

describe("見せる 買い物を 選ぶ", () => {
  it("押した 順番・もう 一度 押すと やめる・3つまで", () => {
    let p: string[] = [];
    for (const id of ["b", "han", "a"]) p = pickMise(p, id);
    expect(p).toEqual(["b", "han", "a"]);
    expect(pickMise(p, "d")).toEqual(p);
    expect(pickMise(p, "han")).toEqual(["b", "a"]);
    expect(miseVars(p)).toEqual({ misea: "b", miseb: "han", misec: "a", misehan: "1" });
    expect(miseVars(["a", "b", "c"]).misehan).toBe("");
  });
  it("レジに 通す 物（途中から 始めた ときは、はじめの 3つ）", () => {
    expect(kaimonoFor("b", { miseb: "han" }).id).toBe("han");
    expect(["a", "b", "c", "han"].map((x) => kaimonoFor(x, {}).id)).toEqual(["a", "b", "c", "han"]);
    expect(rejiVars(kaimonoFor("han", {}))).toEqual({
      rejien: "200",
      rejiyen: "200",
      rejipt: "2",
      rejiid: "han",
    });
  });
});

describe("カードが 無い 時の 時計", () => {
  const run = (...acts: ("iu" | "uketsuke" | "sagasu")[]) => acts.reduce(actTokei, startTokei());
  it("設計の とおりの 時間", () => {
    expect(tokeiVars(run("iu"))).toMatchObject({ michi: "iu", nagasa: "1" });
    expect(clockJa(run("iu").tomaru!)).toBe("12時56分");
    expect(clockJa(run("uketsuke").tomaru!)).toBe("12時58分");
    const osoi = run("sagasu", "sagasu");
    expect([clockJa(osoi.now), clockJa(osoi.tomaru!), osoi.michi]).toEqual([
      "1時5分",
      "1時6分",
      "osoi",
    ]);
    expect(tokeiVars(osoi).nagasa).toBe("11");
  });
  it("1か所だけ さがして から 言っても よい", () => {
    expect(run("sagasu").michi).toBeNull();
    expect(tokeiVars(run("sagasu", "iu"))).toMatchObject({ michi: "iu", nagasa: "6" });
    expect(tokeiVars(run("sagasu", "uketsuke")).nagasa).toBe("8");
  });
  it("決まった あとは 動かない・途中から 始めた ときは 1分", () => {
    const s = run("iu");
    expect(actTokei(s, "sagasu")).toBe(s);
    expect(tokeiVars(startTokei())).toMatchObject({ michi: "iu", nagasa: "1" });
  });
});

describe("エレベーターの 1分", () => {
  it("聞いた ことに 合う 返事（同じ 返事は 1回だけ）", () => {
    const cases: [string, string][] = [
      ["1か月で、12,000回 使われました。", "kazu"],
      ["計算の まちがいは、0です。", "zero"],
      ["まちがいは ありませんでした。", "zero"],
      ["入館証を なくしました。", "card"],
      ["割引の 時が 分からなくて、木村さんに 聞きました。", "komatta"],
      ["お店で 使って います。", "tsukau"],
      ["ポイントの 計算が できました。", "dekita"],
      ["毎日 楽しいです。", "hai"],
      ["。", "wakaranai"],
    ];
    for (const [text, want] of cases) expect([text, ichipunKey(text, [])]).toEqual([text, want]);
    expect(ichipunKey("ポイントの 計算が できました。", ["dekita"])).toBe("hai");
  });
  it("書いた 文も、声で 話す 人と 同じ くらいの 時間に 数える", () => {
    expect(typedSeconds("ポイントの計算ができました。")).toBeCloseTo(14 * 0.35);
    expect(typedSeconds("はい")).toBe(2);
  });
  it("階: はじめは 7階、時間が なくなると 1階", () => {
    expect([floorAt(60), floorAt(30), floorAt(0.5), floorAt(0)]).toEqual([7, 4, 2, 1]);
  });
  it("2つの 文で おわれる", () => {
    expect(sentenceCount(["ポイントの 計算が できました。お店で 使って います。"])).toBe(2);
    expect(sentenceCount(["ポイントの 計算が できました"])).toBe(1);
    expect(sentenceCount(["できました", "使って います"])).toBe(2);
  });
});

it("まちがいが あった・できなかった 話に「いいですね」と 言わない", () => {
  expect(ichipunKey("計算の まちがいが ありました。", [])).toBe("hai");
  expect(ichipunKey("うまく できませんでした。", [])).toBe("hai");
  expect(ichipunKey("計算の まちがいは ありません。", [])).toBe("zero");
});
