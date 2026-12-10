/**
 * ライブラリの 道（URL）。3D の 図書館から 開く 先を ここに まとめる（docs/design/11_ネクストメイクライブラリ.md §4・§9）。
 * まんが・読みもの・2D の たなの 画面は L1 の 画面（LibraryScreen・MangaReader・ArticleView）。
 */
export const LIBRARY_PATH = "/library";
/** 2D の たなの 一覧（「かるい」画面の 人・3D が 動かない 人・図書館の 中の 案内の 板から）。 */
export const LIBRARY_SHELVES_PATH = "/library/shelf";
export const mangaPath = (id: string) => `/library/manga/${id}`;
export const articlePath = (id: string) => `/library/article/${id}`;
export const gamePath = (id: string) => `/library/game/${id}`;
