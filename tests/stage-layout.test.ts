import { describe, expect, it } from "vitest";
import {
  AREA_DEFS,
  areaOrderKey,
  areasOf,
  DEFAULT_HIDDEN,
  HIDDEN_STAGES_KEY,
  isStageHidden,
  lockedTextOf,
  STAGE_ORDER,
  stageLayoutEntries,
  stageLayoutOf,
  stageListOf,
  stageOrderFor,
  stageStates,
} from "@/app/stage-order";
import { nextRequiredStage } from "@/app/stage-next";
import { cleanOpenUntil } from "@/lib/progress-rules";

/** 先生の 画面 → DB → 学生の 画面 の 形に 通す。 */
const roundTrip = (draft: { hidden: Iterable<string>; areas: Record<string, string[]> }) => {
  const e = stageLayoutEntries(draft);
  return cleanOpenUntil(Object.fromEntries(Object.entries(e).filter(([, v]) => v !== null)));
};
const draftOf = (openUntil: Record<string, string> | null) => {
  const layout = stageLayoutOf(openUntil);
  return { hidden: new Set(layout.hidden), areas: stageListOf(layout) };
};
const saves = (openUntil: Record<string, string> | null) =>
  stageOrderFor(openUntil).map((n) => n.save);
const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };

describe("ステージの 並びと 表示（docs/design/05_先生の画面.md §16）", () => {
  it("何も 決めて いない ときは、元の 並びから はじめから 隠す 物（給料明細）だけを 抜く", () => {
    expect(DEFAULT_HIDDEN).toEqual(["kyuryo"]);
    const want = STAGE_ORDER.map((n) => n.save).filter((id) => id !== "kyuryo");
    expect(saves(null)).toEqual(want);
    expect(saves({})).toEqual(want);
    expect(isStageHidden(null, "kyuryo")).toBe(true);
    expect(isStageHidden(null, "stage1")).toBe(false);
    // 一覧（先生の 画面）には 隠した 物も 出る
    expect(Object.values(draftOf(null).areas).flat()).toHaveLength(STAGE_ORDER.length);
  });

  it("「表示」に もどすと、元の 場所に 出る。1つも 隠さない ことも 保存できる", () => {
    const d = draftOf(null);
    d.hidden.clear();
    const saved = roundTrip(d);
    expect(saved).toEqual({ [HIDDEN_STAGES_KEY]: "none" });
    expect(saves(saved)).toEqual(STAGE_ORDER.map((n) => n.save));
  });

  it("エリアの 中の 順番を 変えると、仕事の 道の つながりも その 順に なる", () => {
    const d = draftOf(null);
    const [a, b, ...rest] = d.areas.request;
    d.areas.request = [b!, a!, ...rest];
    const order = stageOrderFor(roundTrip(d));
    const inArea = order.filter((n) => n.area === "request").map((n) => n.save);
    expect(inArea.slice(0, 2)).toEqual([b, a]);
    let prev: unknown = null;
    // 前の 日の 準備（warmup）は、道の つながりに 入らない
    for (const n of order.filter((x) => x.road === "work" && !x.warmup)) {
      expect(n.after).toEqual(prev === null ? null : [prev]);
      if (!n.optionalExperience) prev = n.tab;
    }
  });

  it("ほかの エリアへ 動かせる（同じ 道の 中だけ。仕事と 生活は またがない）", () => {
    const d = draftOf(null);
    const id = d.areas.town4[0]!;
    d.areas.town4 = d.areas.town4.slice(1);
    d.areas.town1 = [...d.areas.town1.slice(0, 4), id];
    // 変えた エリアから 外れた 物も なくならない（元の エリアに もどる）
    const saved = roundTrip(d);
    const order = stageOrderFor(saved);
    expect(order.find((n) => n.save === id)!.area).toBe("town1");
    expect(order).toHaveLength(STAGE_ORDER.length - 1);
    expect(new Set(order.map((n) => n.save)).size).toBe(order.length);
    const bad = stageOrderFor({ [areaOrderKey("join")]: "gomi.stage1.stage1.nanika" });
    expect(bad.find((n) => n.save === "gomi")!.area).toBe("town2");
    expect(bad.map((n) => n.save).sort()).toEqual([...saves(null)].sort());
  });

  it("仕事を 隠すと、次の 仕事と、それで 開く 生活は、1つ 前の 仕事に つながる（行き止まりに ならない）", () => {
    for (const hide of STAGE_ORDER.filter((n) => n.road === "work" && !n.optionalExperience)) {
      const order = stageOrderFor({ [HIDDEN_STAGES_KEY]: hide.save });
      expect(order.some((n) => n.save === hide.save)).toBe(false);
      const tabs = new Set(order.map((n) => n.tab));
      for (const n of order) for (const a of n.after ?? []) expect(tabs.has(a)).toBe(true);
      // 前から 順に クリアして いくと、全部 開く
      const saved = Object.fromEntries(
        order.filter((n) => n.road === "work").map((n) => [n.save, done]),
      );
      expect(stageStates(saved, false, new Set(), order).every((s) => s.open)).toBe(true);
      const first = stageStates({}, false, new Set(), order).filter((s) => s.next);
      expect(first).toHaveLength(1);
      expect(first[0]!.open).toBe(true);
    }
  });

  it("修了証の「次の 仕事」と ロックの 文も、隠した ステージを とばす", () => {
    const openUntil = { [HIDDEN_STAGES_KEY]: "stage2" };
    const saved = { stage1: done };
    expect(nextRequiredStage(saved, openUntil, { afterStageId: "stage1" })?.stageId).toBe("ticket");
    expect(lockedTextOf("ticket", stageOrderFor(openUntil))).toContain("ステージ1");
  });

  it("中の ステージが 全部 隠れた エリアは 出さず、エリアの 番号を つめる", () => {
    const d = draftOf(null);
    for (const id of d.areas.protect) d.hidden.add(id);
    const areas = areasOf(stageOrderFor(roundTrip(d)));
    expect(areas.map((a) => a.id)).toEqual(
      AREA_DEFS.map((a) => a.id).filter((id) => id !== "protect"),
    );
    expect(areas.map((a) => a.badgeKey)).toEqual(areas.map((_, i) => `select.area${i + 1}`));
  });

  it("上級は きほんと いっしょに 隠れる", () => {
    expect(isStageHidden({ [HIDDEN_STAGES_KEY]: "lunch" }, "lunch-adv")).toBe(true);
  });

  it("全部 変えても、DB の 欄の 大きさ（2000 バイト）に 入る", () => {
    const d = draftOf(null);
    for (const k of Object.keys(d.areas) as (keyof typeof d.areas)[]) d.areas[k].reverse();
    for (const n of STAGE_ORDER.slice(1)) d.hidden.add(n.save);
    expect(JSON.stringify(roundTrip(d)).length).toBeLessThan(1700);
  });

  it("「今日は ここまで」の 場面と「授業で 開く エリア」の 設定は そのまま", () => {
    const v = { stage1: "s08-platform", "area-protect": "open", "order-join": "stage1.lunch" };
    expect(cleanOpenUntil(v)).toEqual(v);
    expect(cleanOpenUntil({ stage1: "a.b" })).toEqual({});
  });
});
