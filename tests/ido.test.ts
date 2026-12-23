import { describe, expect, it } from "vitest";
import idoJson from "@content/ido.json";
import { idoFile, idoPlan, type IdoData } from "@/content/schema";
import {
  IDO_TREE_RATE,
  idoBlocked,
  idoPassers,
  idoPlaceOfStory,
  idoSeeRate,
  idoTreeBetween,
  idoLacksReason,
  idoUnsure,
  idoWriteMiss,
  nearestOnRoad,
} from "@/lib/ido";
import { emptyIdoPlan, firstUnplaced, IDO_SPOT_MAX, withPicked, withQr } from "@/lib/ido-plan";
import { ROADS, SOLIDS, SPOTS, spotLayout, STAIRS, TREES, WATER } from "@/stages/ido/castle-layout";

const GROUND = { roads: ROADS, stairs: STAIRS, water: WATER, solids: SOLIDS, trees: TREES };

/** 道ごとの 足あとの 数（ChosaLayer.tsx の footMarks と 同じ 決まり: 間は 36 ÷ 通る 人）。 */
function footMarksCount(): Record<string, number> {
  return Object.fromEntries(
    ROADS.map((r) => [
      r.id,
      Math.floor(Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]) / (36 / r.flow)),
    ]),
  );
}

const IDO = idoJson as IdoData;

describe("IDO の スマホの 画面の データ", () => {
  it("形が 正しく、どの 場所にも 無料の 物語が ちょうど 1本 ある", () => {
    expect(idoFile.safeParse(idoJson).success).toBe(true);
    for (const p of IDO.places) expect(p.stories.filter((s) => s.free)).toHaveLength(1);
  });
  it("物語の 文は 30字まで", () => {
    for (const p of IDO.places)
      for (const s of p.stories)
        for (const f of s.frames) expect(f.text.length).toBeLessThanOrEqual(30);
  });
  it("物語の id から 場所が 分かる", () => {
    expect(idoPlaceOfStory(IDO, "takoishi").id).toBe("osaka-castle");
    expect(idoPlaceOfStory(IDO, "nai").id).toBe(IDO.places[0]!.id);
  });
});

describe("どこが 見たいかの 1文", () => {
  it("日本語が 4字より 少ないと 書き直す", () => {
    expect(idoWriteMiss("")).toBe(true);
    expect(idoWriteMiss("castle")).toBe(true);
    expect(idoWriteMiss("城")).toBe(true);
    expect(idoWriteMiss("大手門が 見たいです。")).toBe(false);
  });
});

describe("自分の ことばで 書く 所（点検 A154・A159）", () => {
  it("「分かりません」だけの ときに、場所の 名前を 出す", () => {
    for (const s of [
      "わかりません。",
      "分かりません",
      "まだ 分かりません。",
      "知りません。",
      "どこも ないです。",
    ])
      expect(idoUnsure(s), s).toBe(true);
    for (const s of [
      "天守閣が 見たいです。",
      "大手門が いいです。",
      "蛸石",
      "歴史は 分かりませんが、天守閣が 見たいです。",
      "全部 見たいです。",
      "桜が すきです。",
    ])
      expect(idoUnsure(s), s).toBe(false);
  });
  it("理由の 形が あるか", () => {
    for (const s of [
      "天守閣が 見たい 人が 多いからです。",
      "きれいだから。",
      "人が 多いので、選びました。",
      "写真を とりたいからです。",
      "観光の ためです。",
    ])
      expect(idoLacksReason(s), s).toBe(false);
    for (const s of ["天守閣です。", "わかりません。", "人が 多いです。"])
      expect(idoLacksReason(s), s).toBe(true);
  });
});

describe("現地調査: 立て札の 置ける 所と 通る 人の 数（docs/design/19_案件の構成.md §24-2）", () => {
  const zoneOf = (id: string) => spotLayout(id)!.zone;

  it("スポットの 候補は 8つで、どれにも 3D の 位置が あり、文は 30字まで", () => {
    const spots = IDO.places[0]!.spots ?? [];
    expect(spots.map((s) => s.id).sort()).toEqual(SPOTS.map((s) => s.id).sort());
    expect(spots).toHaveLength(8);
    for (const s of spots) {
      expect(s.text.length).toBeLessThanOrEqual(30);
      if (s.more) expect(s.more.length).toBeLessThanOrEqual(30);
    }
  });

  it("どの スポットの 丸の まん中も 歩ける 所に 近く、丸の 中に 置ける 所が ある", () => {
    for (const sp of SPOTS) {
      const { at, r } = sp.zone;
      let ok = 0;
      for (let i = 0; i < 200; i += 1) {
        const a = (i / 200) * Math.PI * 2 * 7;
        const d = (r * (i % 10)) / 10;
        if (!idoBlocked(GROUND, sp.zone, at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d)) ok += 1;
      }
      expect(ok, sp.id).toBeGreaterThan(40);
    }
  });

  it("階段の 途中・道の 真ん中・堀・物の 上・丸の 外には 置けない", () => {
    expect(idoBlocked(GROUND, zoneOf("tenshu"), 0.5, -18.5)).toBe("kaidan");
    expect(idoBlocked(GROUND, zoneOf("otemon"), 0, 0.5)).toBe("michi");
    expect(idoBlocked(GROUND, zoneOf("ishigaki"), -6, -1.8)).toBe("hori");
    expect(idoBlocked(GROUND, zoneOf("hokoku"), -6.4, -7.6)).toBe("mono");
    expect(idoBlocked(GROUND, zoneOf("otemon"), 6, 6)).toBe("far");
    // 道の 横（真ん中では ない）なら 置ける
    expect(idoBlocked(GROUND, zoneOf("otemon"), 1.5, 0.5)).toBeNull();
  });

  it("道の すぐ 横は 道の 人が 全員 見る。遠いほど 減る", () => {
    // 入口の 道（1時間に 120人）の 横 1m
    expect(idoPassers(GROUND, 1.0, 6)).toBe(120);
    expect(idoPassers(GROUND, 3.5, 6)).toBeLessThan(120);
    expect(idoPassers(GROUND, 3.5, 6)).toBeGreaterThan(idoPassers(GROUND, 5.5, 6.5));
    expect(idoSeeRate(1)).toBe(1);
    expect(idoSeeRate(6)).toBe(0);
    expect(idoSeeRate(3.6)).toBeCloseTo(0.5, 5);
  });

  it("木の うしろは 3割に なる", () => {
    const tree = { at: [6.2, -6.9] as const, r: 1.3, trunk: 0.35, kind: "cherry" as const };
    expect(idoTreeBetween([tree], [6.2, -5.6], [6.2, -9])).toBe(true);
    expect(idoTreeBetween([tree], [4.6, -7.6], [4.6, -9])).toBe(false);
    const g = { ...GROUND, trees: [tree] };
    const open = idoPassers({ ...GROUND, trees: [] }, 6.2, -5.7);
    expect(idoPassers(g, 6.2, -5.7)).toBe(Math.round((open * IDO_TREE_RATE) / 5) * 5);
  });

  it("同じ 場所なら いつも 同じ 数（AI に よらない）", () => {
    expect(idoPassers(GROUND, -4.2, -7.2)).toBe(idoPassers(GROUND, -4.2, -7.2));
    expect(nearestOnRoad({ from: [0, 0], to: [0, -10] }, 2, -5)).toEqual({ d: 2, at: [0, -5] });
  });
});

describe("企画シート（IdoPlan。docs/design/11_三つの働き方.md §4-4）", () => {
  it("選んだ 5つを 入れ、同じ スポットの 立て札は 残す", () => {
    let plan = emptyIdoPlan("osaka-castle");
    expect(idoPlan.safeParse(plan).success).toBe(true);
    plan = withPicked(plan, [
      { id: "tenshu", name: "天守閣" },
      { id: "otemon", name: "大手門" },
    ]);
    expect(firstUnplaced(plan)).toBe(0);
    plan = withQr(plan, "tenshu", { x: 1.5, z: -16 });
    expect(firstUnplaced(plan)).toBe(1);
    plan = withPicked(plan, [
      { id: "otemon", name: "大手門" },
      { id: "tenshu", name: "天守閣" },
      { id: "sakura", name: "公園の 桜" },
    ]);
    expect(plan.spots.map((s) => s.id)).toEqual(["otemon", "tenshu", "sakura"]);
    expect(plan.spots[1]!.qr).toEqual({ x: 1.5, z: -16 });
    expect(idoPlan.safeParse(plan).success).toBe(true);
  });

  it("6つ 以上は 入れない", () => {
    const six = SPOTS.slice(0, 6).map((s) => ({ id: s.id, name: s.id }));
    expect(withPicked(emptyIdoPlan("osaka-castle"), six).spots).toHaveLength(IDO_SPOT_MAX);
  });

  it("足あとは 人が 多い 道ほど 多い", () => {
    const marks = footMarksCount();
    expect(marks.a!).toBeGreaterThan(marks.f!);
  });
});
