import { describe, expect, it } from "vitest";
import ui from "@content/ui.json";
import {
  AREA_DEFS,
  AREA_MAX,
  AREA_OPEN_VALUE,
  AREAS,
  areaOpenKey,
  classOpenAreas,
  STAGE_ORDER,
  initialAreaOf,
  initialTabOf,
  LEGACY_LINE_1213,
  LEGACY_LINE_1213_UNTIL,
  LEGACY_ORDER,
  LEGACY_UNTIL,
  legacyOpenSaves,
  lockedTextOf,
  stageStates,
  type SavedStages,
  type StageTab,
} from "@/app/stage-order";
import type { AreaTheme } from "@/three/town-layout";

/** 新しい 並びに した あとの クリア（どの 前の 並びの 時よりも 後）。 */
const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };
/** 2026-12-11 の 並びの ころの クリア。 */
const oldDone = { cleared: true, clearedAt: "2026-12-10T09:00:00.000Z" };
/** 2026-12-13 の 1本道で、第1週・第2週の 授業に 遊んだ クリア（LEGACY_UNTIL より 後・LEGACY_LINE_1213_UNTIL より 前）。 */
const jan = { cleared: true, clearedAt: "2027-01-13T10:00:00.000Z" };
const openOf = (saved: SavedStages, unlockAll = false, classOpen?: ReadonlySet<AreaTheme>) =>
  new Map(stageStates(saved, unlockAll, classOpen).map((s) => [s.node.tab, s.open]));
const nextOf = (saved: SavedStages, classOpen?: ReadonlySet<AreaTheme>) =>
  stageStates(saved, false, classOpen)
    .filter((s) => s.next)
    .map((s) => s.node.tab);
const tabs = (area: AreaTheme) => STAGE_ORDER.filter((s) => s.area === area).map((s) => s.tab);
const work = STAGE_ORDER.filter((s) => s.road === "work");
const life = STAGE_ORDER.filter((s) => s.road === "life");
/** 仕事の 道を この ステージまで 全部 クリアした 保存。 */
const workUntil = (tab: StageTab): SavedStages => {
  const k = work.findIndex((s) => s.tab === tab);
  return Object.fromEntries(work.slice(0, k + 1).map((s) => [s.save, done]));
};

/**
 * コースから 外した ステージ（取り次ぎは 2026-12-24、ほかは 2026-12-27。台本は hokan/2026-12-27/。クリアの 記録と 修了証は 残る）。
 * LEGACY_LINE_1213 に 出て くる 順。
 */
const REMOVED = ["kintai", "toritsugi", "yakusho", "ginko"];

describe("ステージの 並び（案件ごと。docs/design/13_週ごとの並び.md §14）", () => {
  it("1つの エリアは 6けんまで。エリアの 順に 並び、画面に 出す エリアには 1けん 以上 ある", () => {
    for (const a of AREAS) {
      const n = STAGE_ORDER.filter((s) => s.area === a.id).length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(AREA_MAX);
    }
    for (const a of AREA_DEFS) {
      expect(STAGE_ORDER.filter((s) => s.area === a.id).length).toBeLessThanOrEqual(AREA_MAX);
    }
    const areaIdx = STAGE_ORDER.map((s) => AREAS.findIndex((a) => a.id === s.area));
    expect(areaIdx.every((i) => i >= 0)).toBe(true);
    expect(areaIdx).toEqual([...areaIdx].sort((a, b) => a - b));
  });

  it("エリアは 案件の 順（会社の 中 → SES → 受託）の 仕事の あとに、町の 生活。ステージの 無い エリアは 出さない（はじめての チケットは、チケットの ステージが 入って 出る）", () => {
    expect(AREA_DEFS.map((a) => a.id)).toEqual([
      "join",
      "tickets",
      "protect",
      "request",
      "ses",
      "aoba",
      "deliver",
      "marine",
      "ido",
      "town1",
      "town2",
      "town3",
      "town4",
      "town5",
    ]);
    const roads = AREA_DEFS.map((a) => a.road);
    expect(roads).toEqual([...roads].sort((a, b) => (a === b ? 0 : a === "work" ? -1 : 1)));
    expect(AREAS.map((a) => a.id)).toEqual([
      "join",
      "tickets",
      "protect",
      "request",
      "ses",
      "aoba",
      "deliver",
      "marine",
      "ido",
      "town1",
      "town2",
      "town3",
      "town4",
      "town5",
    ]);
  });

  it("札の「エリアN」は 見える エリアの 順に 1から。名前の 文は content/ui.json に ある", () => {
    const keys = new Set(Object.keys(ui.text));
    AREAS.forEach((a, i) => {
      expect(a.badgeKey).toBe(`select.area${i + 1}`);
      expect(keys.has(a.badgeKey)).toBe(true);
    });
    for (const a of AREA_DEFS) expect(keys.has(a.subKey), a.subKey).toBe(true);
  });

  it("エリアごとの 並び（入社の 日は 第1週の 授業の 資料の 順。動かさない）", () => {
    expect(tabs("join")).toEqual(["junbi", 1, "life", 2, "konbini"]);
    expect(tabs("tickets")).toEqual(["ticket", "ticket2"]);
    expect(tabs("protect")).toEqual(["security", "security2"]);
    expect(tabs("request")).toEqual(["irai", "ame", "shitsumon", "nippo", "horenso"]);
    expect(tabs("ses")).toEqual(["skillsheet", "hajimete", "shiyosho", "shokudo", "card", "kisha"]);
    expect(tabs("aoba")).toEqual([3, "seiri", "miseru", "mail", "uchiawase", "denwa"]);
    expect(tabs("deliver")).toEqual(["sekkei", "review", "test", "kokai", "shogai", "mittsu"]);
    expect(tabs("ido")).toEqual([
      "ido-shiru",
      "ido-chosa",
      "ido-kikaku",
      "ido-compe",
      "ido-release",
    ]);
    expect(tabs("marine")).toEqual(["yukyu", "youken", "shucho", "mitsumori"]);
    expect(tabs("town1")).toEqual(["hanami", "life2", "nomikai", "kaerimichi", "heya"]);
    expect(tabs("town2")).toEqual(["supermarket", "hyakkin", "hanko", "gomi", "kyoto"]);
    expect(tabs("town3")).toEqual(["kusuri", "keihi", "byoin", "yubin", "nara", "kenshin"]);
    expect(tabs("town4")).toEqual(["ems", "kobe", "kyuryo", "bosai", "taifu"]);
    expect(tabs("town5")).toEqual(["matsuri", "bonenkai", "hatsumode"]);
  });

  it("仕事の 道は 1本道: 体験を 除いた 1つ 前の 仕事で 開く", () => {
    let previous: StageTab | null = null;
    // 前の 日の 準備（warmup）は いつでも 遊べて、次の 仕事を 止めない
    expect(work.filter((s) => s.warmup).map((s) => [s.tab, s.after])).toEqual([["junbi", null]]);
    work.forEach((s) => {
      if (s.warmup) return;
      expect(s.after).toEqual(previous === null ? null : [previous]);
      if (!s.optionalExperience) previous = s.tab;
    });
    expect(STAGE_ORDER.filter((s) => s.after === null).map((s) => s.tab)).toEqual(["junbi", 1]);
  });

  it("町の 生活は gate（仕事の ステージ）で 開く。gate は 仕事の 道に あり、生活の 並びの 順に 後ろへ 進む", () => {
    let prev = -1;
    for (const s of life) {
      expect(s.gate, String(s.tab)).toBeDefined();
      expect(s.after).toEqual([s.gate]);
      const g = work.findIndex((w) => w.tab === s.gate);
      expect(g, String(s.tab)).toBeGreaterThanOrEqual(0);
      expect(g, String(s.tab)).toBeGreaterThanOrEqual(prev);
      prev = g;
    }
    // 仕事の ステージには gate を 書かない
    expect(work.every((s) => s.gate === undefined)).toBe(true);
    // 生活の ステージの 数（花見・ランチ2・飲み会・終電・部屋・スーパー・100円ショップ・印鑑・ごみ・京都・薬局・経費・病院・不在票・奈良・健康診断・国際郵便・神戸・給料・地震・台風・夏祭り・忘年会・初詣）
    expect(life).toHaveLength(24);
  });

  it("第4週の 質問（shitsumon）は SES の 面接（skillsheet）より 前。案件の 順は 会社の 中 → SES → 受託 → 作って とどける", () => {
    const order = STAGE_ORDER.map((s) => s.tab);
    expect(order.indexOf("shitsumon")).toBeLessThan(order.indexOf("skillsheet"));
    expect(order.indexOf("skillsheet")).toBeLessThan(order.indexOf(3));
    expect(order.indexOf("denwa")).toBeLessThan(order.indexOf("review"));
  });

  it("保存の id は 今までと 同じで、重ならない。前の 並び（2026-12-13）の ステージは 1つも 消えて いない", () => {
    const saves = STAGE_ORDER.map((s) => s.save);
    expect(new Set(saves).size).toBe(saves.length);
    // 2026-12-13 の 並びに、あとから 足した ステージ（aoba-seiri・aoba-miseru・はじめての チケット・はじめての 日・自社開発 IDO を 知る・現地調査・設計書を 読む・伝えて 知らせる・週末の 奈良と 神戸・花見・夏祭り・忘年会・初詣・打ち合わせ・公開）を 足し、コースから 外した ステージ（REMOVED）を 除いた 物
    expect([...saves].sort()).toEqual(
      [
        ...LEGACY_LINE_1213.filter((s) => !REMOVED.includes(s)),
        "junbi",
        "aoba-uchiawase",
        "aoba-kokai",
        "aoba-seiri",
        "aoba-miseru",
        "ticket",
        "ticket2",
        "mittsu",
        "hajimete",
        "ido-shiru",
        "security2",
        "ido-chosa",
        "sekkei",
        "horenso",
        "shiyosho",
        "shokudo",
        "card",
        "kisha",
        "test",
        "ido-kikaku",
        "ido-compe",
        "ido-release",
        "youken",
        "mitsumori",
        "nara",
        "kobe",
        "ems",
        "taifu",
        "shucho",
        "kenshin",
        "keihi",
        "heya",
        "hanami",
        "hyakkin",
        "hanko",
        "matsuri",
        "bonenkai",
        "hatsumode",
      ].sort(),
    );
    expect(saves).toHaveLength(65);
  });

  it("after は 並びに ある ステージで、自分より 前", () => {
    STAGE_ORDER.forEach((s, i) => {
      for (const a of s.after ?? []) {
        const j = STAGE_ORDER.findIndex((x) => x.tab === a);
        expect(j).toBeGreaterThanOrEqual(0);
        expect(j).toBeLessThan(i);
      }
    });
  });

  it("番号は 並びの 順に 1から", () => {
    expect(stageStates({}, false).map((s) => s.order)).toEqual(STAGE_ORDER.map((_, i) => i + 1));
  });

  it("ロックの 札の 文は、開く 合図の ステージの 名前", () => {
    expect(lockedTextOf("ticket")).toContain("ステージ2");
    expect(lockedTextOf("security")).toContain("チケット");
    expect(lockedTextOf("life2")).toContain("セキュリティ");
    expect(lockedTextOf(2)).toContain("ステージ1");
    expect(lockedTextOf("kusuri")).toContain("ステージ3");
    expect(lockedTextOf(1)).toBeNull();
  });
});

describe("開く 条件", () => {
  it("何も して いない 人は、前の 日の 準備と ステージ1 だけ 開いて いる", () => {
    const open = openOf({});
    expect([...open].filter(([, o]) => o).map(([t]) => t)).toEqual(["junbi", 1]);
  });

  it("ランチ・コンビニは道に残るが、次のITの仕事を止めない（ステージ1 → ステージ2 → チケット → 2つ目の チケット → セキュリティ → 伝えて 知らせる → 依頼）", () => {
    expect(openOf({ stage1: done }).get("life")).toBe(true);
    expect(openOf({ stage1: done }).get(2)).toBe(true);
    expect(openOf({ stage1: done, lunch: done }).get(2)).toBe(true);
    expect(openOf({ stage1: done, lunch: done }).get("konbini")).toBe(false);
    expect(openOf(workUntil(2)).get("konbini")).toBe(true);
    expect(openOf({ stage1: done, stage2: done }).get("ticket")).toBe(true);
    expect(openOf({ stage1: done, stage2: done }).get("security")).toBe(false);
    expect(openOf(workUntil("konbini")).get("ticket")).toBe(true);
    expect(openOf(workUntil("konbini")).get("security")).toBe(false);
    expect(openOf(workUntil("ticket")).get("ticket2")).toBe(true);
    expect(openOf(workUntil("ticket")).get("security")).toBe(false);
    expect(openOf(workUntil("ticket2")).get("security")).toBe(true);
    expect(openOf(workUntil("ticket2")).get("irai")).toBe(false);
    expect(openOf(workUntil("security")).get("security2")).toBe(true);
    expect(openOf(workUntil("security")).get("irai")).toBe(false);
    expect(openOf(workUntil("security2")).get("irai")).toBe(true);
    expect(openOf(workUntil("irai")).get("ame")).toBe(true);
    expect(openOf(workUntil("irai")).get("shitsumon")).toBe(false);
    // 第4週の 質問は、SES の 面接を しなくても 開く
    const wk4 = openOf(workUntil("ame"));
    expect(wk4.get("shitsumon")).toBe(true);
    expect(wk4.get("skillsheet")).toBe(false);
    // 第4週の 金曜の レクチャー（3つの 伝え方）を 終えると、SES の 面接が 開く
    expect(openOf(workUntil("nippo")).get("horenso")).toBe(true);
    expect(openOf(workUntil("nippo")).get("skillsheet")).toBe(false);
    expect(openOf(workUntil("horenso")).get("skillsheet")).toBe(true);
    expect(openOf(workUntil("skillsheet")).get("hajimete")).toBe(true);
    expect(openOf(workUntil("skillsheet")).get(3)).toBe(false);
    expect(openOf(workUntil("hajimete")).get("shiyosho")).toBe(true);
    expect(openOf(workUntil("hajimete")).get(3)).toBe(false);
    expect(openOf(workUntil("shiyosho")).get("shokudo")).toBe(true);
    expect(openOf(workUntil("shiyosho")).get(3)).toBe(false);
    expect(openOf(workUntil("shokudo")).get("card")).toBe(true);
    expect(openOf(workUntil("shokudo")).get(3)).toBe(false);
    expect(openOf(workUntil("card")).get("kisha")).toBe(true);
    expect(openOf(workUntil("card")).get(3)).toBe(false);
    expect(openOf(workUntil("kisha")).get(3)).toBe(true);
    expect(openOf(workUntil("denwa")).get("sekkei")).toBe(true);
    expect(openOf(workUntil("sekkei")).get("review")).toBe(true);
  });

  it("今回の任意体験の終了だけで新たな必修や旧ルートは開かない", () => {
    const optionalDone = {
      cleared: true,
      clearedAt: "2026-12-16T09:20:00.000Z",
      nonGatingExperience: true,
    } as const;
    const saved = { lunch: optionalDone, konbini: optionalDone };
    const open = openOf(saved);
    expect(open.get(2)).toBe(false);
    expect(open.get("security")).toBe(false);
    expect(legacyOpenSaves(saved).has("security")).toBe(false);
    expect(legacyOpenSaves({ lunch: jan }).has("security")).toBe(true);
  });

  it("町の 生活は、gate の 仕事を 終えると 開く（セキュリティ → ランチ2、3つの 伝え方 → 飲み会・終電、面接 → スーパー〜京都）", () => {
    expect(openOf(workUntil("konbini")).get("life2")).toBe(false);
    const sec = openOf(workUntil("security"));
    expect(sec.get("life2")).toBe(true);
    expect(sec.get("nomikai")).toBe(false);
    // 飲み会・終電は 第4週の 週末（金曜の レクチャーの あと）
    expect(openOf(workUntil("nippo")).get("nomikai")).toBe(false);
    const wk4 = openOf(workUntil("horenso"));
    expect(wk4.get("nomikai")).toBe(true);
    expect(wk4.get("kaerimichi")).toBe(true);
    expect(wk4.get("heya")).toBe(true);
    expect(wk4.get("supermarket")).toBe(false);
    const ses = openOf(workUntil("skillsheet"));
    for (const tab of ["supermarket", "hyakkin", "hanko", "gomi", "kyoto"] as const) {
      expect(ses.get(tab), tab).toBe(true);
    }
    expect(ses.get("kusuri")).toBe(false);
    expect(openOf(workUntil(3)).get("kusuri")).toBe(true);
    expect(openOf(workUntil(3)).get("byoin")).toBe(false);
    expect(openOf(workUntil("mail")).get("byoin")).toBe(true);
    expect(openOf(workUntil("denwa")).get("yubin")).toBe(true);
    expect(openOf(workUntil("mail")).get("nara")).toBe(false);
    expect(openOf(workUntil("denwa")).get("nara")).toBe(true);
    expect(openOf(workUntil("denwa")).get("kobe")).toBe(false);
    expect(openOf(workUntil("denwa")).get("kyuryo")).toBe(false);
    // 出張は マリンガードの 案件の 途中（要件定義の あと）
    expect(openOf(workUntil("shogai")).get("shucho")).toBe(false);
    expect(openOf(workUntil("youken")).get("shucho")).toBe(true);
    // 季節の 行事は 見積もりの あと
    expect(openOf(workUntil("youken")).get("matsuri")).toBe(false);
    const all = openOf(workUntil("mitsumori"));
    for (const s of life) expect(all.get(s.tab), String(s.tab)).toBe(true);
  });

  it("後ろの 仕事を 1つでも クリアして いれば、それより 前の gate の 町の 生活も 開く", () => {
    const open = openOf({ stage1: done, mail: done });
    expect(open.get("life2")).toBe(true);
    expect(open.get("byoin")).toBe(true);
    expect(open.get("yubin")).toBe(false);
  });

  it("町の 生活を クリアしても、仕事の 道は 開かない（2つの 道は 別）", () => {
    const open = openOf({ stage1: done, kyoto: done });
    expect(open.get("security")).toBe(false);
    expect(open.get("skillsheet")).toBe(false);
    // 町の 生活の 中では、後ろを クリアすれば 前も 開く
    expect(open.get("life2")).toBe(true);
    expect(open.get("kusuri")).toBe(false);
  });

  it("始めた・クリアした ステージは 開いた まま（今までの 人が 困らない）", () => {
    expect(openOf({ stage1: done, kusuri: { section: "k02" } }).get("kusuri")).toBe(true);
    expect(openOf({ stage1: done, nomikai: done }).get("nomikai")).toBe(true);
  });

  it("仕事で 順番が 後ろの ステージを 1つでも クリアして いれば、それより 前の 仕事は 全部 開く", () => {
    const open = openOf({ stage1: done, mail: done });
    const k = work.findIndex((s) => s.tab === "mail");
    work.forEach((n, i) => {
      if (i < k) expect(open.get(n.tab), String(n.tab)).toBe(true);
    });
    // 後ろの 物は 1つ 先（打ち合わせ）だけ 開く
    expect(open.get("uchiawase")).toBe(true);
    expect(open.get("denwa")).toBe(false);
  });

  it("同じ エリアでも、前の ステージを クリアしただけでは 後ろは 開かない", () => {
    expect(openOf({ stage1: done }).get(2)).toBe(true);
  });
});

describe("先生が 授業で エリアを 開く（docs/design/05_先生の画面.md §13）", () => {
  it("「今日は ここまで」の 設定の「area-エリアの id」=「open」だけを 読む", () => {
    expect([...classOpenAreas(null)]).toEqual([]);
    expect(areaOpenKey("request")).toBe("area-request");
    const got = classOpenAreas({
      "area-request": AREA_OPEN_VALUE,
      "area-ses": "no",
      "area-nowhere": AREA_OPEN_VALUE,
      stage1: "s08-platform",
    });
    expect([...got]).toEqual(["request"]);
  });

  it("前の 週が 終わって いない 学生も、開いた エリアの ステージに 入れる。光る 所は その エリアの 先頭", () => {
    const behind = { stage1: done };
    const cls = new Set<AreaTheme>(["request"]);
    const open = openOf(behind, false, cls);
    for (const tab of tabs("request")) expect(open.get(tab), String(tab)).toBe(true);
    expect(open.get("security")).toBe(false);
    expect(open.get("skillsheet")).toBe(false);
    expect(nextOf(behind, cls)).toEqual(["irai"]);
    // 開いた エリアを 全部 終えたら、まだの いちばん 前の 仕事が 光る
    const finished = {
      stage1: done,
      irai: done,
      ame: done,
      shitsumon: done,
      nippo: done,
      horenso: done,
    };
    expect(nextOf(finished, cls)).toEqual([2]);
  });

  it("いくつか 開いて いる ときは、いちばん 後ろの 仕事の エリアが 光る。町の 生活の エリアを 開いても 光る 所は 仕事の まま", () => {
    const cls = new Set<AreaTheme>(["protect", "request", "town1"]);
    expect(nextOf({ stage1: done }, cls)).toEqual(["irai"]);
    expect(openOf({ stage1: done }, false, cls).get("life2")).toBe(true);
    expect(nextOf({ stage1: done }, new Set<AreaTheme>(["town1"]))).toEqual([2]);
  });

  it("はじめに 開く エリアは、先生が 開いた エリア（光る 所の エリア）", () => {
    const st = stageStates({ stage1: done }, false, new Set<AreaTheme>(["request"]));
    expect(initialAreaOf(st)).toBe("request");
    expect(initialTabOf(st, "request")).toBe("irai");
  });
});

describe("前の 並びで 進んで いた 人の 所は 閉じない", () => {
  it("取り次ぎ・テストまで 終えた 人の 次の ステージは、間に 足した・入れかえた あとも 開いた まま", () => {
    expect(openOf({ toritsugi: oldDone }).get("denwa")).toBe(true);
    expect(openOf({ kintai: jan }).get("horenso")).toBe(true);
    expect(openOf({ test: jan }).get("shogai")).toBe(true);
    // 2つ目の チケットを 足す 前に「はじめての チケット」、3つの 仕事の 日を 足す 前に「本番で エラー」を 終えた 人
    expect(openOf({ ticket: jan }).get("security")).toBe(true);
    expect(openOf({ shogai: jan }).get("youken")).toBe(true);
    // 新しい 並びに した あとの クリアは、1本道の とおり
    expect(openOf({ test: done }).get("kokai")).toBe(true);
    expect(openOf({ test: done }).get("shogai")).toBe(false);
  });

  /** 前の 並びの 開く 条件（after か、並びで 後ろの クリア）。1つの クリアだけで 考える。 */
  const oldOpens = (x: string, y: string) => {
    const i = LEGACY_ORDER.findIndex(([s]) => s === x);
    const j = LEGACY_ORDER.findIndex(([s]) => s === y);
    return Boolean(LEGACY_ORDER[i]![1]?.includes(y)) || j > i;
  };

  it("2026-12-11 の 並びで 開いて いた 所は、今の 並びでも 全部 開いて いる（どの 1つの クリアでも）", () => {
    // 開く 条件は「どれか 1つの クリア」の 足し算なので、1つずつ 見れば 全部の 組み合わせを 見た ことに なる
    for (const [y] of LEGACY_ORDER) {
      const open = openOf({ [y]: oldDone });
      for (const [x] of LEGACY_ORDER) {
        if (x === y || REMOVED.includes(x) || !oldOpens(x, y)) continue;
        const tab = STAGE_ORDER.find((n) => n.save === x)!.tab;
        expect(open.get(tab), `${y} → ${x}`).toBe(true);
      }
    }
  });

  it("2026-12-13 の 1本道で 開いて いた 所は、今の 並びでも 全部 開いて いる（どの 1つの クリアでも。第1週・第2週の 授業の クリア）", () => {
    LEGACY_LINE_1213.forEach((y, j) => {
      const open = openOf({ [y]: jan });
      LEGACY_LINE_1213.forEach((x, i) => {
        // 1本道: 1つ 後ろ（i = j + 1）と、それより 前（i < j）が 開いて いた
        // コースから 外した ステージは 町に 無い
        if (x === y || REMOVED.includes(x) || !(i === j + 1 || i < j)) return;
        const tab = STAGE_ORDER.find((n) => n.save === x)!.tab;
        expect(open.get(tab), `${y} → ${x}`).toBe(true);
      });
    });
  });

  it("例: 1月の 授業で 前の 並びの ランチまで クリアした 人は、セキュリティも 開いた まま（光るのは バグ探し）", () => {
    const saved = { stage1: jan, lunch: jan };
    expect(openOf(saved).get("security")).toBe(true);
    expect(nextOf(saved)).toEqual([2]);
  });

  it("例: 前の 並びで 面接（1週目）まで 進んだ 人は、今の 並びの 面接より 前が 全部 開いて いる", () => {
    const saved = Object.fromEntries(
      LEGACY_LINE_1213.slice(0, LEGACY_LINE_1213.indexOf("skillsheet") + 1).map((s) => [s, jan]),
    );
    const open = openOf(saved);
    const k = work.findIndex((s) => s.tab === "skillsheet");
    work.slice(0, k + 1).forEach((n) => expect(open.get(n.tab), String(n.tab)).toBe(true));
    // 前の 並びで 次だった 質問も 開いて いる
    expect(open.get("shitsumon")).toBe(true);
  });

  it("新しく 始めた 人（前の 並びの 時より 後の クリア）には 前の 並びを 使わない", () => {
    expect(openOf({ stage1: done, lunch: done }).get("security")).toBe(false);
    expect(legacyOpenSaves({ konbini: done }).size).toBe(0);
    expect(legacyOpenSaves({ konbini: oldDone }).has("supermarket")).toBe(true);
    expect(legacyOpenSaves({ konbini: jan }).has("toritsugi")).toBe(true);
    expect(done.clearedAt > LEGACY_LINE_1213_UNTIL && jan.clearedAt < LEGACY_LINE_1213_UNTIL).toBe(
      true,
    );
    expect(jan.clearedAt > LEGACY_UNTIL && oldDone.clearedAt < LEGACY_UNTIL).toBe(true);
  });

  it("前の 並びの id は、外した ステージの ほかは 全部 今の 並びに ある", () => {
    const saves = new Set(STAGE_ORDER.map((n) => n.save));
    for (const [save, after] of LEGACY_ORDER) {
      for (const id of [save, ...(after ?? [])])
        expect(saves.has(id) || REMOVED.includes(id), id).toBe(true);
    }
    expect(LEGACY_LINE_1213.filter((s) => !saves.has(s))).toEqual(REMOVED);
  });

  it("管理者は 全部 開く", () => {
    expect([...openOf({}, true).values()].every(Boolean)).toBe(true);
  });
});

describe("次に 遊ぶ ステージ（1つだけ 光る）", () => {
  it("開いて いて まだ クリアして いない、いちばん 前の 仕事", () => {
    expect(nextOf({})).toEqual(["junbi"]);
    expect(nextOf({ junbi: { section: "j02-kana" } })).toEqual(["junbi"]);
    expect(nextOf({ junbi: done })).toEqual([1]);
    // 終えた 場面だけが 残って いる 人も、もう 始めた 人（「パソコンの 準備」を 先に 出さない）
    expect(nextOf({ stage1: { done: ["s00-yoru"] } })).toEqual([1]);
    expect(nextOf({ stage1: done })).toEqual([2]);
    expect(nextOf({ stage1: done, lunch: done })).toEqual([2]);
  });

  it("町の 生活が 開いて いても、仕事が 残って いる 間は 仕事が 光る", () => {
    expect(nextOf(workUntil("security2"))).toEqual(["irai"]);
  });

  it("仕事を 全部 クリアすると、町の 生活の まだの いちばん 前が 光る。全部 クリアすると 無い", () => {
    expect(nextOf(workUntil("ido-release"))).toEqual(["hanami"]);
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
  it("何も して いなければ エリア1 の 前の 日の 準備", () => {
    expect(first({})).toEqual(["join", "junbi"]);
  });
  it("もう 始めて いる 人の 次の 所は、前の 日の 準備が ふえても 変わらない", () => {
    expect(first({ stage1: { section: "s08-platform" } })).toEqual(["join", 1]);
    expect(nextOf({ stage1: { section: "s08-platform" } })).toEqual([1]);
    expect(nextOf({ stage1: done })).toEqual([2]);
    expect(first(workUntil("konbini"))).toEqual(["tickets", "ticket"]);
    // 終わった エリアを 開いても、急に 準備が 選ばれない
    const st = stageStates(workUntil("konbini"), false);
    expect(initialTabOf(st, "join")).not.toBe("junbi");
  });
  it("始めて いる いちばん 後ろの 仕事の エリア", () => {
    expect(first({ stage1: done, lunch: done })).toEqual(["join", 2]);
    expect(first({ ...workUntil(2), konbini: { section: "x" } })).toEqual(["tickets", "ticket"]);
    expect(first({ stage1: done, mail: { section: "m01" } })).toEqual(["aoba", "mail"]);
    // 町の 生活を 始めて いても、仕事の エリアを 開く
    expect(first({ ...workUntil("security2"), lunch2: { section: "x" } })).toEqual([
      "request",
      "irai",
    ]);
  });
  it("その エリアを 全部 クリアして いれば、次に 遊ぶ ステージの エリア", () => {
    expect(first(workUntil("konbini"))).toEqual(["tickets", "ticket"]);
    expect(first(workUntil("ticket"))).toEqual(["tickets", "ticket2"]);
    expect(first(workUntil("ticket2"))).toEqual(["protect", "security"]);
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
