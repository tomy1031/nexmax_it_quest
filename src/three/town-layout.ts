import type { Season } from "@/lib/season";
import type { StageStars } from "@/lib/stage-stars";
import type { UiKey } from "@/lib/t";

/**
 * ステージ選択の 町（3D の 広場の うしろの 小さい 町と、HTML の 一覧）で 使う 形と、建物の 並べ方。
 * 画面に よらない 計算だけ（tests/town-layout.test.ts）。docs/design/00_全体設計.md §2.1。
 */

/** 建物の 形（3D）。shop = 三角の 屋根の 店・flat = 平らな 屋根（駅・コンビニ・スーパー）・tall = 会社の ビル。 */
export type BuildingKind = "shop" | "flat" | "tall";

export type TownSpot<Id extends string | number> = {
  id: Id;
  /** 順番の 番号（1〜）。 */
  order?: number;
  /** 建物の 名前（ふりがなは 表示の ときに 付く。HTML は RubyText、3D は text-canvas）。 */
  label: string;
  /** HTML の 一覧の 印（絵文字 1つ）。3D には 出さない（絵文字の 字体が 無い 端末が ある）。 */
  icon: string;
  /** 屋根と かべの 色。 */
  roof: string;
  wall: string;
  kind: BuildingKind;
  cleared: boolean;
  /** クリア時の 星評価（1〜5）。 */
  stars?: StageStars;
  locked: boolean;
  isNew: boolean;
  /** 上級の ある 店だけ。cleared = 上級を クリアした。 */
  adv?: { cleared: boolean };
  /** 店で 見つけた ことばの 数（07 の D5）。店で ない 建物は 無し。 */
  words?: { found: number; total: number };
  /** 提灯（居酒屋）。 */
  /** 夜の ごほうびに 数えない 所（パソコンの 準備。前から いる 学生の 夜の 町を、昼に もどさない）。 */
  free?: boolean;
  lanterns?: boolean;
};

export type TownRow<Id extends string | number> = {
  labelKey: UiKey;
  spots: readonly TownSpot<Id>[];
};

/**
 * エリアの id（案件ごと。並びと 名前は src/app/stage-order.ts の AREA_DEFS。docs/design/13_週ごとの並び.md §14）。
 * 仕事の 道: join = 入社の 日・tickets = はじめての チケット・protect = 会社の データを 守る・request = たのまれた 仕事・
 * ses = SES ネオンモール・aoba = 受託 Aoba・deliver = 作って とどける・ido = 自社開発 IDO・marine = 受託 %client%。町の 生活の 道: town1〜town4・
 * town5 = 季節の 行事（夏祭り・忘年会・初詣）。
 * エリアを 足す ときは ここと、id を キーに した 表（地球儀の 座標 planet-layout.ts・地面の 色 ground-texture.ts・
 * 背景の 絵 StageSelect.tsx の AREA_BG_IMG）に 1行ずつ 足す。
 */
export type AreaTheme =
  | "join"
  | "tickets"
  | "protect"
  | "request"
  | "ses"
  | "aoba"
  | "deliver"
  | "ido"
  | "marine"
  | "town1"
  | "town2"
  | "town3"
  | "town4"
  | "town5";

export type TownArea<Id extends string | number> = {
  id: AreaTheme;
  badgeKey: UiKey;
  subKey: UiKey;
  /** nanobanana で 作った エリアの 透明アイコン（public/ 以下）。 */
  iconImg: string;
  /** 選んで いない ときの パステル背景。 */
  tint: string;
  /** アクセントカラー。 */
  accent: string;
  spots: readonly TownSpot<Id>[];
};

/** 3D の 曲がり道に 置いた 建物の 位置と 大きさ。 */
export type PathPlacement = {
  x: number;
  y: number;
  z: number;
  scale: number;
  signScale: number;
  rotY: number;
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

/**
 * エリアの 建物（1〜8けん）を、公園の やさしい 曲がり道に 並べる。
 * どの 数でも 1280×720 の 左〜まん中の 見やすい 場所に おさまり、右の 一覧・カードや 左下の 札と 重ならない。
 * 今後 1つの エリアに ステージが 増えても 重ならずに 広がる。
 */
export function layoutAreaPath(n: number): PathPlacement[] {
  if (n <= 0) return [];
  // 3〜6けんは 見た目の バランスが 最も よい 専用の 曲がり道 座標（手前左 → 中央 → 奥の 丘）
  const presets: Record<number, [number, number, number, number][]> = {
    1: [[-3.1, 0.12, -5.2, 0.18]],
    2: [
      [-4.6, 0.04, -4.4, 0.24],
      [-1.9, 0.36, -6.6, 0.08],
    ],
    3: [
      [-4.9, 0.02, -4.0, 0.26],
      [-2.1, 0.28, -5.8, 0.12],
      [-4.3, 0.62, -8.3, 0.16],
    ],
    4: [
      [-5.3, 0.02, -3.7, 0.28],
      [-2.3, 0.12, -4.9, 0.14],
      [-5.1, 0.34, -7.2, 0.2],
      [-1.7, 0.46, -8.8, 0.08],
    ],
    5: [
      [-5.5, 0.02, -3.5, 0.28],
      [-2.4, 0.1, -4.6, 0.14],
      [-6.0, 0.55, -7.0, 0.22],
      [-1.5, 0.8, -8.3, 0.1],
      [-4.0, 1.15, -10.6, 0.16],
    ],
    6: [
      [-5.7, 0.02, -3.5, 0.28],
      [-2.6, 0.08, -4.4, 0.14],
      [-6.0, 0.22, -6.3, 0.22],
      [-2.1, 0.3, -7.2, 0.1],
      [-5.5, 0.42, -9.3, 0.18],
      [-1.8, 0.48, -10.3, 0.06],
    ],
  };

  const pts = presets[n];
  if (pts) {
    const baseScale = n <= 4 ? 0.98 : n === 5 ? 0.92 : 0.85;
    return pts.map(([x, y, z, rotY], i) => {
      const depthFactor = i / Math.max(1, n - 1);
      return {
        x,
        y,
        z,
        scale: baseScale,
        signScale: 0.96 + depthFactor * 0.2,
        rotY,
      };
    });
  }

  // 7けん 以上（今後の 拡張用）: 左右 交互の 曲がり道に 十分な 間隔で 並べる
  const scale = Math.max(0.72, Math.min(0.86, 5.4 / n));
  return Array.from({ length: n }, (_, i) => {
    const u = i / Math.max(1, n - 1);
    const z = -3.3 - u * 8.6;
    const y = u * 1.25;
    const left = i % 2 === 0;
    const x = left ? -5.5 : -2.1;
    const rotY = left ? 0.24 : 0.1;
    return { x, y, z, scale, signScale: 1.0 + u * 0.26, rotY };
  });
}

/** 季節の 木の 色（src/lib/season.ts）: 春 桜・夏 緑・秋 イチョウ・冬 はだかの 木に 雪。 */
export const SEASON_TREE: Record<Season, { crown: string | null; snow?: boolean }> = {
  spring: { crown: "#ffc6df" },
  summer: { crown: "#5ec972" },
  autumn: { crown: "#f5bc38" },
  winter: { crown: null, snow: true },
};

/** 全部の 建物を クリアすると 夜（まだ 開いて いない 建物が あれば 昼の まま。上級は 入れない）。 */
export function isTownNight(rows: readonly TownRow<string | number>[]): boolean {
  const spots = rows.flatMap((r) => r.spots);
  return spots.length > 0 && spots.every((s) => s.cleared);
}

/** エリア 全体で 全部 クリアしたか（夜の ごほうび）。 */
export function isAreasNight(areas: readonly TownArea<string | number>[]): boolean {
  const spots = areas.flatMap((a) => a.spots).filter((s) => !s.free);
  return spots.length > 0 && spots.every((s) => s.cleared);
}

/** エリアの クリア数と 全部の 数。 */
export function areaProgress(area: TownArea<string | number>): { done: number; total: number } {
  const done = area.spots.filter((s) => s.cleared).length;
  return { done, total: area.spots.length };
}
