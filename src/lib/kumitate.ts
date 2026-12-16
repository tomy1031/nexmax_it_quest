/**
 * 組み立ての 画面（台本の panel "kumitate"。docs/design/19_案件の構成.md §9-3）の 計算だけ（画面に よらない）。
 * ブロックを 上から 順に 当てて、テストの 表の 行ごとの ポイントを 本当に 計算する。
 * tests/kumitate.test.ts が、表の「正しい ポイント」が 決まりの とおりかを 全部の 行で 確かめる。
 */
import kumitateJson from "@content/kumitate.json";
import type { KumitateFile } from "@/content/schema";

export const KUMITATE = kumitateJson as KumitateFile;

/** ブロックの 種類（content/kumitate.json の op）。 */
export type BlockOp = "div200" | "floor" | "tue2" | "paid";
export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface TestRow {
  id: string;
  /** はらった 金額（円）。 */
  yen: number;
  /** もとの 値段（半額シールの 商品だけ。無ければ yen と 同じ）。 */
  price?: number;
  day: Day;
  /** 正しい ポイント。null = 仕様書に 書いて いない（決められない）。 */
  expected: number | null;
}

/** 1つの ブロックを 当てる。 */
export function applyBlock(op: BlockOp, value: number, row: TestRow): number {
  switch (op) {
    case "div200":
      return value / 200;
    case "floor":
      return Math.floor(value);
    case "tue2":
      return row.day === "tue" ? value * 2 : value;
    case "paid":
      return row.yen;
  }
}

/**
 * 並べた ブロックで 1行を 計算する。はじめの 値は もとの 値段（ふつうの 商品は はらった 金額と 同じ）。
 * start を 渡すと、その 金額から 始める（決められない 行で「400円なら・200円なら」を 見せる）。
 */
export function runBlocks(ops: readonly BlockOp[], row: TestRow, start?: number): number {
  let v = start ?? row.price ?? row.yen;
  for (const op of ops) v = applyBlock(op, v, row);
  // 小数の 計算の ずれ（0.1 + 0.2 など）を 丸めて 見せる
  return Math.round(v * 1000) / 1000;
}

/** 決まり（仕様書 3-2。1.4 では 割引の 時の 1行が 増える）から 出した 正しい ポイント。表の 数を 確かめる ために 使う。 */
export function pointsBySpec(row: TestRow, version: "1.3" | "1.4"): number | null {
  if (row.price !== undefined && row.price !== row.yen && version === "1.3") return null;
  const base = Math.floor(row.yen / 200);
  return row.day === "tue" ? base * 2 : base;
}

export type RowResult =
  | { id: string; kind: "ok" | "ng"; got: number }
  /** 正しい ポイントが 決められない 行（もとの 値段なら・はらった 金額なら の 2つを 見せる）。 */
  | { id: string; kind: "unknown"; byPrice: number; byPaid: number };

/** 表の 全部の 行を 流す。 */
export function runTable(ops: readonly BlockOp[], rows: readonly TestRow[]): RowResult[] {
  return rows.map((row): RowResult => {
    if (row.expected === null)
      return {
        id: row.id,
        kind: "unknown",
        byPrice: runBlocks(ops, row, row.price ?? row.yen),
        byPaid: runBlocks(ops, row, row.yen),
      };
    const got = runBlocks(ops, row);
    return { id: row.id, kind: got === row.expected ? "ok" : "ng", got };
  });
}

/** 赤い 行が 1つも 無い（決められない 行は 数えない）。 */
export function allGreen(results: readonly RowResult[]): boolean {
  return results.every((r) => r.kind !== "ng");
}

/** 台本の mode の 場面（build = 章1・kizuku = 新しい 行・fix = 1.4 で ブロックを 足す）。 */
export type KumitateMode = "build" | "kizuku" | "fix";
export function parseKumitateMode(mode: string): KumitateMode {
  return mode === "kizuku" || mode === "fix" ? mode : "build";
}

/** その 場面の テストの 表（章2は 新しい 行が 増える。fix では 正しい ポイントが 決まる）。 */
export function rowsFor(mode: KumitateMode): TestRow[] {
  const base = KUMITATE.rows as TestRow[];
  if (mode === "build") return base;
  const extra = KUMITATE.newRow;
  return [...base, { ...extra, expected: mode === "fix" ? extra.expected : null } as TestRow];
}

/**
 * その 場面で 使える ブロック（available。並べて いない 物が パレットに 出る）と、はじめに 並んで いる ブロック（placed）。
 * kizuku は 見るだけ（並べかえ ない）。
 */
export function blocksFor(mode: KumitateMode): { available: string[]; placed: string[] } {
  if (mode === "build") return { available: [...KUMITATE.paletteOrder], placed: [] };
  if (mode === "kizuku") return { available: [], placed: [...KUMITATE.answer] };
  const extra = KUMITATE.blocks.filter((b) => b.chapter2).map((b) => b.id);
  return { available: [...KUMITATE.paletteOrder, ...extra], placed: [...KUMITATE.answer] };
}

export const opOf = (id: string): BlockOp =>
  (KUMITATE.blocks.find((b) => b.id === id)?.op ?? "div200") as BlockOp;
