import type { Season } from "@/lib/season";
import type { UiKey } from "@/lib/t";

/**
 * ステージ選択の 町（3D の 広場の うしろの 小さい 町と、HTML の 一覧）で 使う 形と、建物の 並べ方。
 * 画面に よらない 計算だけ（tests/town-layout.test.ts）。docs/design/00_全体設計.md §2.1。
 */

/** 建物の 形（3D）。shop = 三角の 屋根の 店・flat = 平らな 屋根（駅・コンビニ・スーパー）・tall = 会社の ビル。 */
export type BuildingKind = "shop" | "flat" | "tall";

export type TownSpot<Id extends string | number> = {
  id: Id;
  /** 建物の 名前（ふりがなは 表示の ときに 付く。HTML は RubyText、3D は text-canvas）。 */
  label: string;
  /** HTML の 一覧の 印（絵文字 1つ）。3D には 出さない（絵文字の 字体が 無い 端末が ある）。 */
  icon: string;
  /** 屋根と かべの 色。 */
  roof: string;
  wall: string;
  kind: BuildingKind;
  cleared: boolean;
  locked: boolean;
  isNew: boolean;
  /** 上級の ある 店だけ。cleared = 上級を クリアした。 */
  adv?: { cleared: boolean };
  /** 店で 見つけた ことばの 数（07 の D5）。店で ない 建物は 無し。 */
  words?: { found: number; total: number };
  /** 提灯（居酒屋）。 */
  lanterns?: boolean;
};

export type TownRow<Id extends string | number> = {
  labelKey: UiKey;
  spots: readonly TownSpot<Id>[];
};

/** 通り（3D）。z = 建物の 中心・y = 地面の 高さ（うしろの 通りは 段の 上）・x0〜x1 = 建物を 並べる はば。 */
export interface Street {
  z: number;
  y: number;
  x0: number;
  x1: number;
}

/**
 * 3D の 町の 通り: 手前 = 仕事・段の 上 = 生活。x1 は 1280×720 で 右の カードに かからない はし。
 * layoutStreet で 数が ふえても 入る。
 */
export const TOWN_STREETS: Street[] = [
  { z: -6.8, y: 0, x0: -8.3, x1: 0.2 },
  { z: -11.3, y: 1.55, x0: -10.5, x1: 0.1 },
];

/** 1けんの 建物が ふつうの 大きさで 使う はば（m。かべ 1.5m ＋ すきま）。 */
export const SLOT = 2.05;

/**
 * 通りに n けんを 並べる。はばに 入らない ときは、すきまを つめてから、建物を 小さくする
 * （あとで 店が 足されても 重ならない。生活の 建物が 6つ 以上でも 入る）。
 */
export function layoutStreet(n: number, s: Street): { x: number; scale: number }[] {
  if (n <= 0) return [];
  const width = s.x1 - s.x0;
  const step = Math.min(SLOT, width / n);
  const scale = Math.min(1, step / SLOT);
  // 少ない ときは まん中に よせる
  const start = s.x0 + (width - step * n) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: start + step * (i + 0.5), scale }));
}

/** 季節の 木の 色（src/lib/season.ts）: 春 桜・夏 緑・秋 イチョウ・冬 はだかの 木に 雪。 */
export const SEASON_TREE: Record<Season, { crown: string | null; snow?: boolean }> = {
  spring: { crown: "#f6b8cc" },
  summer: { crown: "#5fbf6e" },
  autumn: { crown: "#f2b630" },
  winter: { crown: null, snow: true },
};

/** 全部の 建物を クリアすると 夜（まだ 開いて いない 建物が あれば 昼の まま。上級は 入れない）。 */
export function isTownNight(rows: readonly TownRow<string | number>[]): boolean {
  const spots = rows.flatMap((r) => r.spots);
  return spots.length > 0 && spots.every((s) => s.cleared);
}
