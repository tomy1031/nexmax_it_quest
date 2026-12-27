import { describe, expect, it } from "vitest";
import idoJson from "@content/ido.json";
import { idoFile, idoPlan, type IdoData } from "@/content/schema";
import { judgeIdoStory } from "@/lib/ai/decisions";
import {
  IDO_STORY_MAX,
  idoLineLength,
  idoSales,
  idoStoryParts,
  judgeIdoStoryRule,
} from "@/lib/ido";
import {
  emptyIdoPlan,
  IDO_SPOT_MAX,
  IDO_STORY_NEED,
  parsePlanMode,
  planFromFile,
  planToFile,
  splitTeamShop,
  storyOk,
  tabDone,
  tabOfMode,
  teamShopKey,
  toggleShop,
  withDefaultSpots,
  withFactStories,
  withoutSpot,
  withPicked,
  withStory,
  withTeamSpot,
} from "@/lib/ido-plan";

const IDO = idoFile.parse(idoJson) as IdoData;
const CASTLE = IDO.places.find((p) => p.id === "osaka-castle")!;

/**
 * 物語と 売り方（ido-kikaku。docs/design/19_案件の構成.md §25）の 画面に よらない 計算。
 * 物語の 判定は「足りない 物を 1つだけ」。直した 文は 作らない（11 §4-6）。
 */
describe("物語の 判定（決まり）", () => {
  it("ヘンディさんの 見本（天守閣）は 足りない 物が 無い", () => {
    const s = CASTLE.kikaku!.sample;
    expect(judgeIdoStoryRule([`${s.itsu} ${s.dare} ${s.nani}`]).miss).toBeNull();
    // ido-shiru の 無料の 物語（3文）も 通る
    const tenshu = CASTLE.stories.find((x) => x.id === "tenshu")!;
    expect(judgeIdoStoryRule(tenshu.frames.map((f) => f.text)).miss).toBeNull();
  });

  it("いつ → だれが → 何を の 順に、足りない 物を 1つだけ 返す", () => {
    expect(judgeIdoStoryRule(["豊臣秀吉が 城を 作りました。"]).miss).toBe("itsu");
    expect(judgeIdoStoryRule(["1583年に 城を 作りました。"]).miss).toBe("dare");
    expect(judgeIdoStoryRule(["1583年、豊臣秀吉が 城の 王でした。"]).miss).toBe("nani");
    // 3文の どこかに あれば よい
    expect(
      judgeIdoStoryRule([
        "昔、ここに 城が ありました。",
        "王さまが 住みました。",
        "今は 公園です。",
      ]).miss,
    ).toBeNull();
  });

  it("空・日本語で ない 文・30字を こえる 文は 形の まちがいとして 先に 返す（何文目かも）", () => {
    expect(judgeIdoStoryRule(["", "  ", ""]).miss).toBe("empty");
    expect(judgeIdoStoryRule(["1583年、秀吉が 城を 作りました。", "castle"])).toMatchObject({
      miss: "jp",
      line: 1,
    });
    const long = "あ".repeat(IDO_STORY_MAX + 1);
    expect(judgeIdoStoryRule(["1583年、秀吉が 城を 作りました。", "", long])).toMatchObject({
      miss: "long",
      line: 2,
    });
  });

  it("字の 数は 空白を 数えない", () => {
    expect(idoLineLength("1583年、 豊臣秀吉が  城を")).toBe(13);
  });

  it("いつ・だれが・何を の それぞれを 見る", () => {
    expect(idoStoryParts(["毎朝、たくさんの 人が 市場で 買い物を します。"])).toEqual({
      itsu: true,
      dare: true,
      nani: true,
    });
  });
});

describe("物語の 判定（Decision API）", () => {
  const answers = (itsu: number, dare: number, nani: number) =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        answers: {
          itsu: { type: "noul", noul: itsu, confidence: 0.9 },
          dare: { type: "noul", noul: dare, confidence: 0.9 },
          nani: { type: "noul", noul: nani, confidence: 0.9 },
        },
      }),
    }) as unknown as Response;

  it("キーが 無い ときは 決まりだけ（API を 呼ばない）", async () => {
    let called = 0;
    const r = await judgeIdoStory(
      "",
      { spot: "天守閣", lines: ["城を 作りました。"] },
      (async () => {
        called += 1;
        return answers(1, 1, 1);
      }) as typeof fetch,
    );
    expect(called).toBe(0);
    expect(r).toMatchObject({ miss: "itsu", source: "rule" });
  });

  it("決まりで 足りない 項目を、AI が「ある」と 見れば 通す", async () => {
    const r = await judgeIdoStory(
      "key",
      { spot: "桜", lines: ["ある 日、たくさんの 人が 桜を 見に 来た。"] },
      (async () => answers(0.9, 0.9, 0.9)) as typeof fetch,
    );
    expect(r).toMatchObject({ miss: null, source: "ai" });
  });

  it("AI も「無い」と 見れば、足りない 物を 1つ 返す。長すぎる 文は AI に 聞かない", async () => {
    const r = await judgeIdoStory("key", { spot: "桜", lines: ["桜が きれいです。"] }, (async () =>
      answers(0.1, 0.9, 0.2)) as typeof fetch);
    expect(r).toMatchObject({ miss: "itsu", source: "ai" });
    let called = 0;
    const long = await judgeIdoStory("key", { spot: "桜", lines: ["あ".repeat(31)] }, (async () => {
      called += 1;
      return answers(1, 1, 1);
    }) as typeof fetch);
    expect(called).toBe(0);
    expect(long.miss).toBe("long");
  });

  it("つながらない ときは 決まりに もどる", async () => {
    const r = await judgeIdoStory(
      "key",
      { spot: "桜", lines: ["桜が きれいです。"] },
      (async () => {
        throw new Error("offline");
      }) as typeof fetch,
    );
    expect(r).toMatchObject({ miss: "itsu", source: "rule" });
  });
});

describe("値段と 買う 人の 見こみ（作り物）", () => {
  it("値段は 3つ。安いほど 買う 人は 多いが、お金の 合計は いちばん 安い 値段が 多いとは かぎらない", () => {
    const rows = CASTLE.kikaku!.prices;
    expect(rows).toHaveLength(3);
    const buyers = rows.map((r) => idoSales(r).buyers);
    expect([...buyers].sort((a, b) => b - a)).toEqual(buyers);
    const yen = rows.map((r) => idoSales(r).yen);
    expect(Math.max(...yen)).toBeGreaterThan(yen[0]!);
  });
});

describe("企画シートの タブと 書きかえ", () => {
  const spots = CASTLE.spots!;

  it("mode の 読み方（知らない mode は 物語）", () => {
    expect(parsePlanMode("story1")).toBe("story1");
    expect(tabOfMode(parsePlanMode("story1"))).toBe("story");
    expect(parsePlanMode("price")).toBe("price");
    expect(parsePlanMode("nanika")).toBe("story");
    expect(parsePlanMode(undefined)).toBe("story");
  });

  it("スポットが 無い ときだけ、候補の はじめの 5つを 入れる（現地調査の 5つは そのまま）", () => {
    const filled = withDefaultSpots(emptyIdoPlan("osaka-castle"), "osaka-castle", spots);
    expect(filled.spots.map((s) => s.id)).toEqual(spots.slice(0, 5).map((s) => s.id));
    const picked = withPicked(emptyIdoPlan("osaka-castle"), [spots[7]!, spots[6]!]);
    expect(withDefaultSpots(picked, "osaka-castle", spots).spots.map((s) => s.id)).toEqual([
      spots[7]!.id,
      spots[6]!.id,
    ]);
    // ほかの 場所の シートは 入れかえる
    const other = withPicked(emptyIdoPlan("phnom-penh"), [{ id: "x", name: "x" }]);
    expect(withDefaultSpots(other, "osaka-castle", spots).placeId).toBe("osaka-castle");
  });

  it("物語を 書く・タブの 終わり", () => {
    let p = withDefaultSpots(emptyIdoPlan("osaka-castle"), "osaka-castle", spots);
    const ok = new Set<string>();
    expect(tabDone(p, "story", ok)).toBe(false);
    p = withStory(p, "tenshu", ["1583年、豊臣秀吉が 城を 作り始めました。", "a", "b", "c"]);
    expect(p.spots[0]!.story).toHaveLength(3);
    expect(storyOk(p.spots[0]!.story)).toBe(false);
    // ステージでは 2つ 書けば よい。チームの モードは 全部
    ok.add("tenshu");
    expect(tabDone(p, "story", ok, IDO_STORY_NEED)).toBe(false);
    ok.add("otemon");
    expect(tabDone(p, "story", ok, IDO_STORY_NEED)).toBe(true);
    expect(tabDone(p, "story", ok)).toBe(false);
    for (const s of p.spots) ok.add(s.id);
    expect(tabDone(p, "story", ok)).toBe(true);
    expect(tabDone(p, "free", ok)).toBe(false);
    p = { ...p, freeSpotId: "tenshu", price: 1000 };
    expect(tabDone(p, "free", ok)).toBe(true);
    expect(tabDone(p, "price", ok)).toBe(true);
    p = toggleShop(p, "takoyaki");
    expect(tabDone(p, "shop", ok)).toBe(true);
    expect(toggleShop(p, "takoyaki").shops).toEqual([]);
    expect(tabDone(p, "reward", ok)).toBe(false);
    expect(tabDone({ ...p, reward: "写真の カードを あげます。" }, "reward", ok)).toBe(true);
  });

  it("書いて いない スポットには、事実の カードの 文が 入る（学生の 文は 変えない）", () => {
    let p = withDefaultSpots(emptyIdoPlan("osaka-castle"), "osaka-castle", spots);
    const mine = ["1583年、豊臣秀吉が 城を 作り始めました。"];
    p = withFactStories(withStory(p, "tenshu", mine), spots);
    expect(p.spots.find((s) => s.id === "tenshu")!.story).toEqual(mine);
    for (const s of p.spots) expect(s.story.length).toBeGreaterThan(0);
    const facts = new Set(spots.flatMap((s) => [s.text, s.more]));
    for (const s of p.spots.slice(1)) for (const l of s.story) expect(facts.has(l)).toBe(true);
  });

  it("チームの モード: スポットを 足す（5つまで・同じ 名前は 足さない）・消すと 無料の 1本も はずれる", () => {
    let p = emptyIdoPlan("phnom-penh");
    p = withTeamSpot(p, " 中央市場 ");
    p = withTeamSpot(p, "中央市場");
    expect(p.spots.map((s) => s.name)).toEqual(["中央市場"]);
    for (const n of ["a", "b", "c", "d", "e"]) p = withTeamSpot(p, n);
    expect(p.spots).toHaveLength(IDO_SPOT_MAX);
    expect(new Set(p.spots.map((s) => s.id)).size).toBe(IDO_SPOT_MAX);
    p = { ...p, freeSpotId: p.spots[0]!.id };
    p = withoutSpot(p, p.spots[0]!.id);
    expect(p.freeSpotId).toBe("");
    // 消した あとに 足しても id が 重ならない
    p = withTeamSpot(p, "f");
    expect(new Set(p.spots.map((s) => s.id)).size).toBe(p.spots.length);
  });

  it("チームの 店は「種類:名前」", () => {
    const key = teamShopKey("eat", " 屋台 ");
    expect(key).toBe("eat:屋台");
    expect(splitTeamShop(key)).toEqual({ kind: "eat", name: "屋台" });
  });
});

describe("ファイルに 書き出す・読みこむ", () => {
  it("書き出した ファイルを 読みこむと 同じ シートに なる", () => {
    let p = withTeamSpot(emptyIdoPlan("phnom-penh"), "中央市場");
    p = withStory(p, p.spots[0]!.id, ["毎朝、たくさんの 人が 市場で 買い物を します。"]);
    p = { ...p, teamName: "チームA", price: 500, reward: "写真の カード" };
    const text = planToFile(p, "2027-06-01T00:00:00.000Z");
    expect(idoPlan.parse(JSON.parse(text).plan)).toEqual(p);
    expect(planFromFile(text)).toEqual(p);
    // シートだけの JSON も 読める
    expect(planFromFile(JSON.stringify(p))).toEqual(p);
  });

  it("形の 合わない ファイルは 読まない", () => {
    expect(planFromFile("not json")).toBeNull();
    expect(planFromFile(JSON.stringify({ plan: { placeId: 1 } }))).toBeNull();
    const tooMany = withPicked(
      emptyIdoPlan("phnom-penh"),
      Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, name: `s${i}` })),
    );
    const broken = { ...tooMany, spots: [...tooMany.spots, tooMany.spots[0]!] };
    expect(planFromFile(JSON.stringify(broken))).toBeNull();
  });
});
