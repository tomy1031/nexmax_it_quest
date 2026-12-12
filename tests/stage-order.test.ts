import { describe, expect, it } from "vitest";
import {
  AREAS,
  AREA_MAX,
  STAGE_ORDER,
  initialAreaOf,
  initialTabOf,
  stageStates,
  type SavedStages,
  type StageTab,
} from "@/app/stage-order";

const done = { cleared: true };
const openOf = (saved: SavedStages, unlockAll = false) =>
  new Map(stageStates(saved, unlockAll).map((s) => [s.node.tab, s.open]));
const nextOf = (saved: SavedStages) => stageStates(saved, false).filter((s) => s.next);

describe("ステージの 並び（docs/design/12_1日目の流れ.md §2）", () => {
  it("1つの エリアは 6けんまで。エリアの 順に 並び、どの エリアにも 1けん 以上ある", () => {
    for (const a of AREAS) {
      const n = STAGE_ORDER.filter((s) => s.area === a.id).length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(AREA_MAX);
    }
    const areaIdx = STAGE_ORDER.map((s) => AREAS.findIndex((a) => a.id === s.area));
    expect(areaIdx).toEqual([...areaIdx].sort((a, b) => a - b));
  });

  it("1日目は ステージ1 → ランチ → ステージ2 → セキュリティ → 依頼 → 勤怠 → コンビニ の 順（最後は コンビニ。tomy さん 2026-12-11）", () => {
    expect(STAGE_ORDER.slice(0, 7).map((s) => s.tab)).toEqual([
      1,
      "life",
      2,
      "security",
      "irai",
      "kintai",
      "konbini",
    ]);
    expect(STAGE_ORDER.filter((s) => s.area === "day1pm").at(-1)?.tab).toBe("konbini");
    // 町の 生活の 先頭は スーパー
    expect(STAGE_ORDER.find((s) => s.area === "town")?.tab).toBe("supermarket");
  });

  it("有給休暇は 1週目（エリア3）の 終わり。帰りの 電車の あとに 開く", () => {
    const week1 = STAGE_ORDER.filter((s) => s.area === "week1").map((s) => s.tab);
    expect(week1.at(-1)).toBe("yukyu");
    expect(STAGE_ORDER.find((s) => s.tab === "yukyu")?.after).toEqual(["kaerimichi"]);
    expect(openOf({ nomikai: done }).get("yukyu")).toBe(false);
    expect(openOf({ nomikai: done, kaerimichi: done }).get("yukyu")).toBe(true);
    // 有給は 寄り道。Aoba の 仕事は 今までどおり 日報の あとに 開く
    expect(openOf({ nippo: done }).get("review")).toBe(true);
  });

  it("保存の id は 今までと 同じで、重ならない", () => {
    const saves = STAGE_ORDER.map((s) => s.save);
    expect(new Set(saves).size).toBe(saves.length);
    for (const id of ["stage1", "stage2", "stage3", "lunch", "lunch2", "supermarket", "nomikai"]) {
      expect(saves).toContain(id);
    }
  });

  it("after は 並びに ある ステージで、自分より 前", () => {
    STAGE_ORDER.forEach((s, i) => {
      for (const a of s.after ?? []) {
        const j = STAGE_ORDER.findIndex((x) => x.tab === a);
        expect(j).toBeGreaterThanOrEqual(0);
        expect(j).toBeLessThan(i);
      }
    });
    expect(STAGE_ORDER.filter((s) => s.after === null).map((s) => s.tab)).toEqual([1]);
  });

  it("番号は 並びの 順に 1から", () => {
    expect(stageStates({}, false).map((s) => s.order)).toEqual(STAGE_ORDER.map((_, i) => i + 1));
  });
});

describe("開く 条件", () => {
  it("何も して いない 人は ステージ1 だけ 開いて いる", () => {
    const open = openOf({});
    expect([...open].filter(([, o]) => o).map(([t]) => t)).toEqual([1]);
  });

  it("1つ前を クリアすると 開く（ランチ → ステージ2 → セキュリティ → 依頼 → 勤怠 → コンビニ → サンプルの 店・スーパー）", () => {
    expect(openOf({ stage1: done }).get("life")).toBe(true);
    expect(openOf({ stage1: done }).get(2)).toBe(false);
    expect(openOf({ stage1: done, lunch: done }).get(2)).toBe(true);
    expect(openOf({ stage1: done, lunch: done, stage2: done }).get("security")).toBe(true);
    expect(openOf({ stage1: done, lunch: done, stage2: done }).get("irai")).toBe(false);
    expect(openOf({ stage1: done, lunch: done, stage2: done, security: done }).get("irai")).toBe(
      true,
    );
    expect(openOf({ stage1: done, lunch: done, stage2: done }).get("konbini")).toBe(false);
    const afterIrai = openOf({
      stage1: done,
      lunch: done,
      stage2: done,
      security: done,
      irai: done,
    });
    expect(afterIrai.get("kintai")).toBe(true);
    expect(afterIrai.get("konbini")).toBe(false);
    expect(openOf({ stage2: done, irai: done, kintai: done }).get("konbini")).toBe(true);
    const day1 = openOf({
      stage1: done,
      lunch: done,
      stage2: done,
      security: done,
      irai: done,
      kintai: done,
      konbini: done,
    });
    expect(day1.get("life2")).toBe(true);
    expect(day1.get("supermarket")).toBe(true);
    expect(day1.get("ame")).toBe(true);
    expect(day1.get("yakusho")).toBe(true);
    expect(day1.get("nippo")).toBe(false);
    expect(day1.get("kusuri")).toBe(false);
    expect(openOf({ supermarket: done }).get("kusuri")).toBe(true);
  });

  it("Aoba の 仕事は 日報の あと。ステージ3は 質問の あと", () => {
    expect(openOf({ nippo: done }).get("review")).toBe(true);
    expect(openOf({ nippo: done }).get("shitsumon")).toBe(true);
    expect(openOf({ nippo: done }).get(3)).toBe(false);
    expect(openOf({ nippo: done, shitsumon: done }).get(3)).toBe(true);
  });

  it("始めた・クリアした ステージは 開いた まま（今までの 人が 困らない）", () => {
    expect(openOf({ stage1: done, kusuri: { section: "k02" } }).get("kusuri")).toBe(true);
    expect(openOf({ stage1: done, nomikai: done }).get("nomikai")).toBe(true);
  });

  it("順番が 後ろの ステージを 1つでも クリアして いれば、それより 前は 全部 開く", () => {
    // 前の 並びで ステージ2の あと すぐ 区役所を クリアした 人（ランチは まだ）
    const open = openOf({ stage1: done, stage2: done, yakusho: done });
    for (const n of STAGE_ORDER) {
      const i = STAGE_ORDER.indexOf(n);
      const k = STAGE_ORDER.findIndex((s) => s.tab === "yakusho");
      if (i < k) expect(open.get(n.tab)).toBe(true);
    }
    expect(open.get("life")).toBe(true);
    // 後ろの 物は 開かない（銀行は 区役所の あとなので 開く。ごみ出しは まだ）
    expect(open.get("ginko")).toBe(true);
    expect(open.get("gomi")).toBe(false);
  });

  it("同じ エリアでも、前の ステージを クリアしただけでは 後ろは 開かない", () => {
    expect(openOf({ stage1: done }).get(2)).toBe(false);
  });

  it("管理者は 全部 開く", () => {
    expect([...openOf({}, true).values()].every(Boolean)).toBe(true);
  });
});

describe("次に 遊ぶ ステージ（1つだけ 光る）", () => {
  it("開いて いて まだ クリアして いない、いちばん 前の ステージ", () => {
    expect(nextOf({}).map((s) => s.node.tab)).toEqual([1]);
    expect(nextOf({ stage1: done }).map((s) => s.node.tab)).toEqual(["life"]);
    expect(nextOf({ stage1: done, lunch: done }).map((s) => s.node.tab)).toEqual([2]);
  });

  it("全部 クリアすると 無い", () => {
    const all = Object.fromEntries(STAGE_ORDER.map((s) => [s.save, done]));
    expect(nextOf(all)).toEqual([]);
  });
});

describe("はじめに 開く エリアと ステージ", () => {
  const first = (saved: SavedStages): [string, StageTab] => {
    const st = stageStates(saved, false);
    const area = initialAreaOf(st);
    return [area, initialTabOf(st, area)];
  };
  it("何も して いなければ エリア1 の ステージ1", () => {
    expect(first({})).toEqual(["day1", 1]);
  });
  it("始めて いる いちばん 後ろの エリア", () => {
    expect(first({ stage1: done, lunch: done })).toEqual(["day1", 2]);
    expect(first({ stage1: done, lunch: done, stage2: { section: "x" } })).toEqual(["day1", 2]);
    expect(
      first({
        stage1: done,
        lunch: done,
        stage2: done,
        security: done,
        irai: done,
        kintai: done,
        konbini: { section: "x" },
      }),
    ).toEqual(["day1pm", "konbini"]);
    expect(first({ stage1: done, gomi: { section: "g01" } })).toEqual(["kurashi", "gomi"]);
  });
  it("その エリアを 全部 クリアして いれば、次に 遊ぶ ステージの エリア", () => {
    expect(
      first({
        stage1: done,
        lunch: done,
        stage2: done,
        security: done,
        irai: done,
        kintai: done,
        konbini: done,
      }),
    ).toEqual(["week1", "life2"]);
  });
});

describe("先生の 画面の 一覧", () => {
  it("ステージ選択と 同じ 順で、上級は その ステージの すぐ あと", async () => {
    const { ADMIN_STAGES } = await import("@/app/admin/stages");
    const ids = ADMIN_STAGES.map((s) => s.id);
    expect(ids.filter((id) => !id.endsWith("-adv"))).toEqual(STAGE_ORDER.map((s) => s.save));
    expect(ids.indexOf("lunch-adv")).toBe(ids.indexOf("lunch") + 1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ADMIN_STAGES.map((s) => s.no)).toEqual(ids.map((_, i) => i + 1));
  });
});
