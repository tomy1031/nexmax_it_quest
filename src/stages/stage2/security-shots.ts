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
