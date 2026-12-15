import type { Shot, V3 } from "@/three/layout";

/**
 * 情報セキュリティの 研修（ステージ id "security"。docs/design/09_チケットと朝礼.md §14）の オフィスの 物の 場所。
 * security-parts.tsx と カメラで 同じ 値を 使う。机の 場所は OfficeFloorScene の MY_DESK と 同じ（右の 島の 手前の 列）。
 * 山田さんの 席は、自分の 席の 向かい（おくの 列。モニターは -z を 向く）。
 */
export const SEC_MY_DESK: [number, number] = [1.8, 0.4];
/** 机の 上の 札（ロックの キー。立てて ある。字は +z）。 */
export const SEC_SIGN: V3 = [2.28, 0.72, 0.28];
/** お客さまの 名前の 紙（机の 上に 置いた まま）。 */
export const SEC_PAPER: V3 = [1.32, 0.722, 0.52];
/** 机の 上の スマホ（2段階認証の コード。立てて ある）。 */
export const SEC_PHONE: V3 = [2.32, 0.72, 0.6];
/** 島の 右の はしの 引き出し（かぎが かかる）。 */
export const SEC_DRAWER: V3 = [2.9, 0, 0.45];
/** 山田さんの 席（おくの 列）。モニターの 画面は z = -0.38 で -z を 向く。 */
export const SEC_YAMADA_X = 1.8;
export const SEC_YAMADA_SCREEN_Z = -0.38;
export const SEC_YAMADA_SCREEN_Y = 1.0525;
/** モニターの ふちの 付せん（見る 人から 見て 右）。 */
export const SEC_STICKY: V3 = [SEC_YAMADA_X - 0.37, 1.12, -0.386];
/** 通路に 落ちて いる USB メモリ（2つの 島の 間）。 */
export const SEC_USB: V3 = [-1.2, 0, 0.65];
/** 右の かべの 研修の ポスター（-x を 向く）。 */
export const SEC_POSTER: V3 = [6.875, 1.72, -0.35];
export const SEC_POSTER_W = 1.3;
export const SEC_POSTER_H = 0.98;

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const SECURITY_SHOTS: Record<string, Shot> = {
  // 自分の パソコンと 机の 札（ロックの キー）
  "sec-pc": { pos: [2.05, 1.2, 1.3], look: [2.0, 0.82, 0.3], fov: 40 },
  // 机の 上の お客さまの 紙
  "sec-paper": { pos: [1.5, 1.22, 1.15], look: [1.4, 0.74, 0.45], fov: 40 },
  // 引き出しと かぎ
  "sec-drawer": { pos: [3.95, 1.05, 1.5], look: [2.95, 0.45, 0.45], fov: 44 },
  // 山田さんの 席（ロックして いない 画面と 付せん・置いた ままの 紙）
  "yamada-desk": { pos: [2.45, 1.5, -2.0], look: [1.75, 0.95, -0.35], fov: 46 },
  // 山田さんの モニターの 付せん
  "sec-sticky": { pos: [1.5, 1.22, -1.2], look: [1.48, 1.1, -0.38], fov: 34 },
  // 机の 上の スマホ（確認コード）
  "sec-phone": { pos: [2.36, 1.02, 1.08], look: [2.32, 0.8, 0.58], fov: 36 },
  // 通路の USB メモリ
  "sec-usb": { pos: [-0.55, 1.0, 1.75], look: [-1.2, 0.05, 0.65], fov: 40 },
  // 右の かべの ポスター
  "sec-poster": {
    pos: [4.35, 1.6, SEC_POSTER[2]],
    look: [SEC_POSTER[0], 1.66, SEC_POSTER[2]],
    fov: 42,
  },
};

// ── 3週目の ステージ security2「見つけたら、伝えて、知らせる」（docs/design/19_案件の構成.md §4） ──

/** 机の 島の 机の x（OfficeFloorScene の BENCH_X と 同じ）。 */
const SEC2_BENCH_X = [-4.2, -2.6, 0.2, 1.8];
/** となりの 席（自分の 席の 左。手前の 列の ノートパソコン）。前の 話では 田中さん（架空）の 席。 */
export const SEC2_NEXT_X = 0.2;
/** 手前の 列の ノートパソコンの 画面（自分の 席の ほか。+z を 向いて 少し うしろに たおれて いる）。 */
export const SEC2_LAPTOPS: V3[] = SEC2_BENCH_X.filter((x) => x !== SEC_MY_DESK[0]).map((x) => [
  x,
  0.8457,
  0.2242,
]);
export const SEC2_LAPTOP_TILT = -0.297;
/** おくの 列の モニターの 画面（-z を 向く）。 */
export const SEC2_MONITORS: V3[] = SEC2_BENCH_X.map((x) => [x, 1.0525, -0.378]);

/** 台本の focus で 使う カメラ。 */
export const SECURITY2_SHOTS: Record<string, Shot> = {
  // となりの 席の パソコン（同じ メール）
  "sec2-next": { pos: [0.55, 1.25, 1.35], look: [0.2, 0.86, 0.25], fov: 40 },
  // オフィスの 全部の 席（画面の 上の「！」）
  "sec2-room": { pos: [4.2, 2.7, 4.2], look: [-1.4, 0.9, -0.2], fov: 55 },
  // 前の 話（田中さんの 席。赤い 画面と 名前の 札）
  "sec2-tanaka": { pos: [0.85, 1.35, 1.55], look: [0.0, 0.92, 0.3], fov: 44 },
};
