import { describe, expect, it } from "vitest";
import {
  allGreen,
  blocksFor,
  KUMITATE,
  opOf,
  pointsBySpec,
  rowsFor,
  runBlocks,
  runTable,
  type BlockOp,
  type TestRow,
} from "@/lib/kumitate";

/** 並べ方を 全部（順列）。 */
function perms<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
const ops = (ids: readonly string[]): BlockOp[] => ids.map(opOf);

describe("組み立ての 画面の データ（docs/design/19_案件の構成.md §9-3）", () => {
  it("表の 正しい ポイントは、仕様書 3-2 の 決まりの とおり（全部の 行を 計算する）", () => {
    for (const row of KUMITATE.rows as TestRow[])
      expect(row.expected, row.id).toBe(pointsBySpec(row, "1.3"));
    // 半額シールの 行は、1.3 では 決められない・1.4 では はらった 金額で 数える
    const extra = KUMITATE.newRow as TestRow;
    expect(pointsBySpec(extra, "1.3")).toBeNull();
    expect(extra.expected).toBe(pointsBySpec(extra, "1.4"));
  });

  it("教材の 例の 数（brief の 3枚の レシートと 表）", () => {
    const row = (yen: number, day: TestRow["day"]): TestRow => ({ id: "x", yen, day, expected: 0 });
    expect(pointsBySpec(row(450, "mon"), "1.3")).toBe(2);
    expect(pointsBySpec(row(450, "tue"), "1.3")).toBe(4);
    expect(pointsBySpec(row(180, "wed"), "1.3")).toBe(0);
    expect(pointsBySpec(row(300, "tue"), "1.3")).toBe(2);
    expect(pointsBySpec(row(1000, "sun"), "1.3")).toBe(5);
  });

  it("ブロックの id は 重ならず、答えと パレットの ブロックは 全部 ある", () => {
    const ids = KUMITATE.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [...KUMITATE.answer, ...KUMITATE.paletteOrder]) expect(ids).toContain(id);
    // パレットは 答えの 順に しない（自分で 考える）
    expect(KUMITATE.paletteOrder).not.toEqual(KUMITATE.answer);
  });
});

describe("ブロックの 判定（表の 全部の 行を 本当に 計算する）", () => {
  it("章1: 全部 緑に なるのは「わる → すてる → かける」の 1つだけ", () => {
    const rows = rowsFor("build");
    const green = perms(KUMITATE.answer).filter((p) => allGreen(runTable(ops(p), rows)));
    expect(green).toEqual([KUMITATE.answer]);
  });

  it("「すてる」と「かける」の 順が ちがうと、300円の 火曜日だけ 赤い（3に なる）", () => {
    const rows = rowsFor("build");
    const res = runTable(ops(["waru", "kakeru", "suteru"]), rows);
    expect(res.filter((r) => r.kind === "ng").map((r) => r.id)).toEqual(["tue300"]);
    expect(res.find((r) => r.id === "tue300")).toMatchObject({ kind: "ng", got: 3 });
  });

  it("すてる ブロックが 無いと、小数が 残って 赤い", () => {
    const row = (KUMITATE.rows as TestRow[])[0]!;
    expect(runBlocks(ops(["waru", "kakeru"]), row)).toBe(2.25);
  });

  it("ブロックが 足りない・空の ときは 緑に ならない", () => {
    expect(allGreen(runTable([], rowsFor("build")))).toBe(false);
    expect(allGreen(runTable(ops(["waru", "suteru"]), rowsFor("build")))).toBe(false);
  });

  it("章2 kizuku: 新しい 行は 決められない（400円なら 4・200円なら 2）。ほかは 緑", () => {
    const res = runTable(ops(KUMITATE.answer), rowsFor("kizuku"));
    expect(res.at(-1)).toEqual({ id: "hangaku", kind: "unknown", byPrice: 4, byPaid: 2 });
    expect(allGreen(res)).toBe(true);
  });

  it("章2 fix: 1.4 では、はらった 金額に する ブロックを いちばん 上に 足すと 全部 緑", () => {
    const rows = rowsFor("fix");
    expect(rows.at(-1)?.expected).toBe(2);
    // 足さないと、新しい 行が 赤い（400円で 数えて 4）
    expect(runTable(ops(KUMITATE.answer), rows).at(-1)).toMatchObject({ kind: "ng", got: 4 });
    const { available } = blocksFor("fix");
    const green = perms(available).filter((p) => allGreen(runTable(ops(p), rows)));
    expect(green).toEqual([["harau", ...KUMITATE.answer]]);
  });

  it("はじめの 並び: 章1は 空・kizuku と fix は 章1の 答え", () => {
    expect(blocksFor("build").placed).toEqual([]);
    expect(blocksFor("kizuku").placed).toEqual(KUMITATE.answer);
    expect(blocksFor("fix").placed).toEqual(KUMITATE.answer);
    expect(blocksFor("fix").available).toContain("harau");
    expect(blocksFor("build").available).not.toContain("harau");
  });
});
