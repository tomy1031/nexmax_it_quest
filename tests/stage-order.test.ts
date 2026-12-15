import { describe, expect, it } from "vitest";
import {
  AREAS,
  AREA_MAX,
  STAGE_ORDER,
  initialAreaOf,
  initialTabOf,
  LEGACY_ORDER,
  LEGACY_UNTIL,
  legacyOpenSaves,
  stageStates,
  type SavedStages,
  type StageTab,
} from "@/app/stage-order";

/** 新しい 並びに した あとの クリア（LEGACY_UNTIL より 後）。 */
const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };
/** 前の 並びの ころの クリア。 */
const oldDone = { cleared: true, clearedAt: "2026-12-10T09:00:00.000Z" };
const openOf = (saved: SavedStages, unlockAll = false) =>
  new Map(stageStates(saved, unlockAll).map((s) => [s.node.tab, s.open]));
const nextOf = (saved: SavedStages) => stageStates(saved, false).filter((s) => s.next);

describe("ステージの 並び（docs/design/13_週ごとの並び.md §3）", () => {
  it("1つの エリアは 6けんまで。エリアの 順に 並び、どの エリアにも 1けん 以上ある", () => {
    for (const a of AREAS) {
      const n = STAGE_ORDER.filter((s) => s.area === a.id).length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(AREA_MAX);
    }
    const areaIdx = STAGE_ORDER.map((s) => AREAS.findIndex((a) => a.id === s.area));
    expect(areaIdx).toEqual([...areaIdx].sort((a, b) => a - b));
  });

  it("1日目は ステージ1 → ランチ → セキュリティ → ステージ2（バグ探し）→ 依頼 → 勤怠 → コンビニ の 順（tomy さん 2026-12-12）", () => {
    expect(STAGE_ORDER.slice(0, 7).map((s) => s.tab)).toEqual([
      1,
      "life",
      "security",
      2,
      "irai",
      "kintai",
      "konbini",
    ]);
    expect(STAGE_ORDER.filter((s) => s.area === "day1pm").at(-1)?.tab).toBe("konbini");
  });

  it("週ごと: 歓迎会は 1週目の 金曜日の 夜（配属の あと）、日曜日の スーパーで 1週目が 終わる", () => {
    const tabs = (area: string) => STAGE_ORDER.filter((s) => s.area === area).map((s) => s.tab);
    expect(tabs("week1")).toEqual([
      "toritsugi",
      "life2",
      "nippo",
      "review",
      "skillsheet",
      "shitsumon",
    ]);
    expect(tabs("week1end")).toEqual(["hajimete", 3, "nomikai", "kaerimichi", "supermarket"]);
    expect(tabs("week2")).toEqual(["ame", "mail", "denwa", "yakusho", "ginko", "gomi"]);
    expect(tabs("weekend2")).toEqual(["kyoto"]);
    expect(tabs("week3")).toEqual(["kusuri", "byoin", "yubin"]);
    expect(tabs("later")).toEqual(["shogai", "kyuryo", "yukyu", "bosai"]);
  });

  it("1本道: 2つ目からは どれも「1つ 前」を クリアすると 開く", () => {
    STAGE_ORDER.forEach((s, i) => {
      if (i === 0) return;
      expect(s.after).toEqual([STAGE_ORDER[i - 1]!.tab]);
    });
  });

  it("有給休暇は エリア8（5月から 秋へ）の 給料明細の あと・地震の 前（docs/design/13_週ごとの並び.md §5）", () => {
    const later = STAGE_ORDER.filter((s) => s.area === "later").map((s) => s.tab);
    expect(later).toEqual(["shogai", "kyuryo", "yukyu", "bosai"]);
    expect(STAGE_ORDER.find((s) => s.tab === "yukyu")?.after).toEqual(["kyuryo"]);
    expect(STAGE_ORDER.find((s) => s.tab === "bosai")?.after).toEqual(["yukyu"]);
    expect(openOf({ shogai: done }).get("yukyu")).toBe(false);
    expect(openOf({ kyuryo: done }).get("yukyu")).toBe(true);
  });

  it("京都（週末の 観光）は 2週目の あとの エリア6。ごみの あとに 開き、薬局は 京都の あとに 開く（§8）", () => {
    expect(AREAS.map((a) => a.id)).toEqual([
      "day1",
      "day1pm",
      "week1",
      "week1end",
      "week2",
      "weekend2",
      "week3",
      "later",
    ]);
    expect(STAGE_ORDER.find((s) => s.tab === "kyoto")?.after).toEqual(["gomi"]);
    expect(STAGE_ORDER.find((s) => s.tab === "kusuri")?.after).toEqual(["kyoto"]);
    expect(openOf({ ginko: done }).get("kyoto")).toBe(false);
    expect(openOf({ gomi: done }).get("kyoto")).toBe(true);
    expect(openOf({ gomi: done }).get("kusuri")).toBe(false);
    expect(openOf({ kyoto: done }).get("kusuri")).toBe(true);
    // 京都は 前の 並びに 無い ので、LEGACY_ORDER に 入れない
    expect(LEGACY_ORDER.some(([save]) => save === "kyoto")).toBe(false);
  });

  it("SES（スキルシートと 面接）は 1週目の レビューの 次。バグを 直す ステージ（ステージ2・レビュー）の あと（tomy さん 2026-12-13。§13）", () => {
    const order = STAGE_ORDER.map((s) => s.tab);
    const at = order.indexOf("skillsheet");
    expect(STAGE_ORDER[at]?.area).toBe("week1");
    expect(at).toBeGreaterThan(order.indexOf(2));
    expect(at).toBe(order.indexOf("review") + 1);
    expect(STAGE_ORDER.find((s) => s.tab === "skillsheet")?.after).toEqual(["review"]);
    expect(STAGE_ORDER.find((s) => s.tab === "shitsumon")?.after).toEqual(["skillsheet"]);
    expect(openOf({ nippo: done }).get("skillsheet")).toBe(false);
    expect(openOf({ review: done }).get("skillsheet")).toBe(true);
    expect(openOf({ review: done }).get("shitsumon")).toBe(false);
    expect(openOf({ skillsheet: done }).get("shitsumon")).toBe(true);
    // 前の 並びに 無い ので、LEGACY_ORDER に 入れない
    expect(LEGACY_ORDER.some(([save]) => save === "skillsheet")).toBe(false);
  });

  it("SES：はじめての 日は 1週目の さいご（質問）の 次。1週目が いっぱいなので エリア4の 先頭（docs/design/13_はじめての日.md §5）", () => {
    const order = STAGE_ORDER.map((s) => s.tab);
    const at = order.indexOf("hajimete");
    expect(STAGE_ORDER[at]?.area).toBe("week1end");
    expect(at).toBe(order.indexOf("shitsumon") + 1);
    expect(STAGE_ORDER.find((s) => s.tab === "hajimete")?.after).toEqual(["shitsumon"]);
    expect(openOf({ skillsheet: done }).get("hajimete")).toBe(false);
    expect(openOf({ shitsumon: done }).get("hajimete")).toBe(true);
    // 配属（ステージ3）は はじめての 日の 次
    expect(STAGE_ORDER.find((s) => s.tab === 3)?.after).toEqual(["hajimete"]);
    expect(openOf({ shitsumon: done }).get(3)).toBe(false);
    expect(LEGACY_ORDER.some(([save]) => save === "hajimete")).toBe(false);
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

  it("1つ前を クリアすると 開く（ランチ → セキュリティ → ステージ2 → 依頼 → 勤怠 → コンビニ → 電話の 取り次ぎ → サンプルの 店）", () => {
    expect(openOf({ stage1: done }).get("life")).toBe(true);
    expect(openOf({ stage1: done }).get("security")).toBe(false);
    expect(openOf({ stage1: done, lunch: done }).get("security")).toBe(true);
    expect(openOf({ stage1: done, lunch: done }).get(2)).toBe(false);
    expect(openOf({ stage1: done, lunch: done, security: done }).get(2)).toBe(true);
    expect(openOf({ stage1: done, lunch: done, security: done }).get("irai")).toBe(false);
    expect(openOf({ stage1: done, lunch: done, security: done, stage2: done }).get("irai")).toBe(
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
    expect(openOf({ irai: done, kintai: done }).get("konbini")).toBe(true);
    const day1 = openOf({
      stage1: done,
      lunch: done,
      stage2: done,
      security: done,
      irai: done,
      kintai: done,
      konbini: done,
    });
    expect(day1.get("toritsugi")).toBe(true);
    expect(day1.get("life2")).toBe(false);
    expect(openOf({ konbini: done, toritsugi: done }).get("life2")).toBe(true);
    expect(day1.get("nippo")).toBe(false);
    // 生活の 店も 1本道の 中（スーパーは 1週目の 日曜日）
    expect(day1.get("supermarket")).toBe(false);
    expect(day1.get("yakusho")).toBe(false);
  });

  it("配属（ステージ3）は 質問 → SES の はじめての 日の あと → 歓迎会 → 帰りの 電車 → 日曜日の スーパー → 2週目の 雨の 朝", () => {
    expect(openOf({ hajimete: done }).get(3)).toBe(true);
    expect(openOf({ shitsumon: done }).get("nomikai")).toBe(false);
    expect(openOf({ stage3: done }).get("nomikai")).toBe(true);
    expect(openOf({ nomikai: done }).get("kaerimichi")).toBe(true);
    expect(openOf({ kaerimichi: done }).get("supermarket")).toBe(true);
    expect(openOf({ supermarket: done }).get("ame")).toBe(true);
    expect(openOf({ supermarket: done }).get("mail")).toBe(false);
  });

  it("始めた・クリアした ステージは 開いた まま（今までの 人が 困らない）", () => {
    expect(openOf({ stage1: done, kusuri: { section: "k02" } }).get("kusuri")).toBe(true);
    expect(openOf({ stage1: done, nomikai: done }).get("nomikai")).toBe(true);
  });

  it("順番が 後ろの ステージを 1つでも クリアして いれば、それより 前は 全部 開く", () => {
    const open = openOf({ stage1: done, yakusho: done });
    const k = STAGE_ORDER.findIndex((s) => s.tab === "yakusho");
    STAGE_ORDER.forEach((n, i) => {
      if (i < k) expect(open.get(n.tab)).toBe(true);
    });
    // 後ろの 物は 1つ 先（銀行）だけ 開く
    expect(open.get("ginko")).toBe(true);
    expect(open.get("gomi")).toBe(false);
  });

  it("同じ エリアでも、前の ステージを クリアしただけでは 後ろは 開かない", () => {
    expect(openOf({ stage1: done }).get("security")).toBe(false);
  });
});

describe("前の 並び（2026-12-11）で 進んで いた 人の 所は 閉じない", () => {
  /** 前の 並びの 開く 条件（after か、並びで 後ろの クリア）。1つの クリアだけで 考える。 */
  const oldOpens = (x: string, y: string) => {
    const i = LEGACY_ORDER.findIndex(([s]) => s === x);
    const j = LEGACY_ORDER.findIndex(([s]) => s === y);
    return Boolean(LEGACY_ORDER[i]![1]?.includes(y)) || j > i;
  };

  it("前の 並びで 開いて いた 所は、新しい 並びでも 全部 開いて いる（どの 1つの クリアでも）", () => {
    // 開く 条件は「どれか 1つの クリア」の 足し算なので、1つずつ 見れば 全部の 組み合わせを 見た ことに なる
    for (const [y] of LEGACY_ORDER) {
      const open = openOf({ [y]: oldDone });
      for (const [x] of LEGACY_ORDER) {
        if (x === y || !oldOpens(x, y)) continue;
        const tab = STAGE_ORDER.find((n) => n.save === x)!.tab;
        expect(open.get(tab), `${y} → ${x}`).toBe(true);
      }
    }
  });

  it("例: 前の 並びで ランチまで クリアした 人は、ステージ2も 開いた まま（次に 光るのは セキュリティ）", () => {
    const saved = { stage1: oldDone, lunch: oldDone };
    expect(openOf(saved).get(2)).toBe(true);
    expect(nextOf(saved).map((s) => s.node.tab)).toEqual(["security"]);
  });

  it("新しく 始めた 人（LEGACY_UNTIL より 後の クリア）には 前の 並びを 使わない", () => {
    expect(openOf({ stage1: done, lunch: done }).get(2)).toBe(false);
    expect(legacyOpenSaves({ konbini: done }).size).toBe(0);
    expect(legacyOpenSaves({ konbini: oldDone }).has("supermarket")).toBe(true);
    expect(done.clearedAt > LEGACY_UNTIL && oldDone.clearedAt < LEGACY_UNTIL).toBe(true);
  });

  it("前の 並びの id は 全部 今の 並びに ある", () => {
    const saves = new Set(STAGE_ORDER.map((n) => n.save));
    for (const [save, after] of LEGACY_ORDER) {
      expect(saves.has(save)).toBe(true);
      for (const a of after ?? []) expect(saves.has(a)).toBe(true);
    }
  });

  it("管理者は 全部 開く", () => {
    expect([...openOf({}, true).values()].every(Boolean)).toBe(true);
  });
});

describe("次に 遊ぶ ステージ（1つだけ 光る）", () => {
  it("開いて いて まだ クリアして いない、いちばん 前の ステージ", () => {
    expect(nextOf({}).map((s) => s.node.tab)).toEqual([1]);
    expect(nextOf({ stage1: done }).map((s) => s.node.tab)).toEqual(["life"]);
    expect(nextOf({ stage1: done, lunch: done }).map((s) => s.node.tab)).toEqual(["security"]);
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
    expect(first({ stage1: done, lunch: done })).toEqual(["day1", "security"]);
    expect(first({ stage1: done, lunch: done, security: { section: "x" } })).toEqual([
      "day1",
      "security",
    ]);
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
    expect(first({ stage1: done, gomi: { section: "g01" } })).toEqual(["week2", "gomi"]);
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
    ).toEqual(["week1", "toritsugi"]);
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
