import { describe, expect, it } from "vitest";
import { wordById } from "@/lib/words";
import { shopWordCount, shopWordIds } from "@/lib/word-places";
import {
  areaProgress,
  isAreasNight,
  isTownNight,
  layoutAreaPath,
  layoutStreet,
  SLOT,
  TOWN_STREETS,
  type TownArea,
  type TownRow,
} from "@/three/town-layout";

const known = (id: string) => Boolean(wordById(id));

describe("3D の 町の 建物の 並べ方（07 の E2・10 複数エリア）", () => {
  it("どの 数でも 通りの はばに 入り、となりの 建物と 重ならない（薬局などが 足されても）", () => {
    for (const st of TOWN_STREETS)
      for (let n = 1; n <= 9; n += 1) {
        const lay = layoutStreet(n, st);
        expect(lay).toHaveLength(n);
        // 建物（はば SLOT × scale）が 通りの 中
        expect(lay[0]!.x - (SLOT * lay[0]!.scale) / 2).toBeGreaterThanOrEqual(st.x0 - 1e-9);
        expect(lay[n - 1]!.x + (SLOT * lay[n - 1]!.scale) / 2).toBeLessThanOrEqual(st.x1 + 1e-9);
        for (let i = 1; i < n; i += 1)
          expect(lay[i]!.x - lay[i - 1]!.x).toBeGreaterThanOrEqual(SLOT * lay[i]!.scale - 1e-9);
      }
  });
  it("少ない ときは ふつうの 大きさ・多い ときだけ 小さく なる", () => {
    const back = TOWN_STREETS[1]!;
    expect(layoutStreet(5, back)[0]!.scale).toBe(1);
    expect(layoutStreet(6, back)[0]!.scale).toBeLessThan(1);
    expect(layoutStreet(6, back)[0]!.scale).toBeGreaterThan(0.8);
  });
  it("複数エリアの 曲がり道（layoutAreaPath）は 1〜8 けんの どれでも 離れて 並ぶ", () => {
    expect(layoutAreaPath(0)).toEqual([]);
    for (let n = 1; n <= 8; n += 1) {
      const pts = layoutAreaPath(n);
      expect(pts).toHaveLength(n);
      for (let i = 0; i < n; i += 1) {
        expect(pts[i]!.scale).toBeGreaterThan(0.7);
        expect(pts[i]!.x).toBeLessThan(0);
        for (let j = i + 1; j < n; j += 1) {
          const dx = pts[i]!.x - pts[j]!.x;
          const dz = pts[i]!.z - pts[j]!.z;
          // どの 2けんも 3D 空間で 重ならない
          expect(Math.hypot(dx, dz)).toBeGreaterThan(1.4);
        }
      }
    }
  });
  it("全部の 建物を クリアすると 夜（TownRow・TownArea 両方）", () => {
    const spot = (cleared: boolean) => ({
      id: "a",
      label: "a",
      icon: "",
      roof: "",
      wall: "",
      kind: "shop" as const,
      cleared,
      locked: false,
      isNew: false,
    });
    const rows = (a: boolean, b: boolean): TownRow<string>[] => [
      { labelKey: "select.rowWork", spots: [spot(a)] },
      { labelKey: "select.rowLife", spots: [spot(b)] },
    ];
    expect(isTownNight(rows(true, false))).toBe(false);
    expect(isTownNight(rows(true, true))).toBe(true);
    expect(isTownNight([])).toBe(false);

    const areas = (a: boolean, b: boolean): TownArea<string>[] => [
      {
        id: "join",
        badgeKey: "select.area1",
        subKey: "select.areaJoinSub",
        iconImg: "img/ui/area-onboarding.webp",
        tint: "",
        accent: "",
        spots: [spot(a), spot(b)],
      },
    ];
    expect(isAreasNight(areas(true, false))).toBe(false);
    expect(isAreasNight(areas(true, true))).toBe(true);
    // 数えない 所（パソコンの 準備）が まだでも、夜に なる。数えない 所だけでは ならない
    const extra = { ...spot(false), free: true };
    const [join] = areas(true, true);
    expect(isAreasNight([{ ...join!, spots: [extra, ...join!.spots] }])).toBe(true);
    expect(isAreasNight([{ ...join!, spots: [extra] }])).toBe(false);
    expect(areaProgress(areas(true, false)[0]!)).toEqual({ done: 1, total: 2 });
  });
});

describe("店で 見つけた ことばの 数（07 の D5）", () => {
  it("店の ことばは 台本の 予告（上級も）と 店の 中の 字。ことばの 助けに ある ものだけ", () => {
    const lunch = shopWordIds("lunch", known);
    expect(lunch).toContain("teishoku");
    expect(lunch).toContain("reji");
    expect(lunch.every(known)).toBe(true);
    expect(new Set(lunch).size).toBe(lunch.length);
    // 上級の 予告も 入る
    expect(shopWordIds("nomikai", known).length).toBeGreaterThan(
      shopWordIds("nomikai", known).filter((id) => id === "izakaya").length,
    );
    // 店で ない ステージは 数えない
    expect(shopWordIds("stage1", known)).toEqual([]);
  });
  it("ことばノートに ある 数を 数える", () => {
    const c = shopWordCount("lunch", { teishoku: {}, reji: {}, densha: {} }, known);
    expect(c.found).toBe(2);
    expect(c.total).toBe(shopWordIds("lunch", known).length);
  });
});
