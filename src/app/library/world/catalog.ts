import type { UiKey } from "@/lib/t";

/**
 * 3D の 図書館の たなに 置く 本（docs/design/11_ネクストメイクライブラリ.md §9）。
 * id は academy の 教材の id（L1 が content/library/ に 写す もの）。表紙の 字は 短い 名前（ui.json）。
 * 全部の 本は 案内の 板から 開く 2D の たなの 一覧に ある。ここは 目立つ 所に 置く 4さつずつ。
 */
export interface ShelfBook {
  id: string;
  label: UiKey;
  /** 表紙の 地の 色（こい 色。字は 白）。 */
  color: string;
  /** 表紙の 絵（public/img/nexmax/ の ネクマックス。academy と 同じ 絵）。 */
  art: string;
}

export const MANGA_BOOKS: readonly ShelfBook[] = [
  { id: "hajimari_manga", label: "library.world.book.hajimari", color: "#e2697f", art: "hello" },
  { id: "renraku_manga", label: "library.world.book.renraku", color: "#2f8fbf", art: "listen" },
  { id: "soudan_manga", label: "library.world.book.soudan", color: "#3c9a66", art: "build" },
  { id: "kuuki_manga", label: "library.world.book.kuuki", color: "#8a62c9", art: "guide" },
];

export const READING_BOOKS: readonly ShelfBook[] = [
  { id: "houkoku_lecture", label: "library.world.article.houkoku", color: "#c8742c", art: "book" },
  {
    id: "renraku_lecture",
    label: "library.world.article.renraku",
    color: "#3a7cc7",
    art: "reference",
  },
  { id: "soudan_lecture", label: "library.world.article.soudan", color: "#2f9a8a", art: "cheer" },
  {
    id: "kaihatsu_lecture",
    label: "library.world.article.kaihatsu",
    color: "#6b5bb5",
    art: "build",
  },
];
