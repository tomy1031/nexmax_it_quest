import type { Shot } from "@/three/layout";

/**
 * 会社の 電話（ステージ id "denwa"。docs/design/09_チケットと朝礼.md §11）の 物の 場所。
 * denwa-parts.tsx と カメラで 同じ 値を 使う。机の 場所は OfficeFloorScene の MY_DESK・HENDY_DESK と 同じ。
 */
export const DENWA_PHONE: [number, number, number] = [2.32, 0.72, 0.46];
export const DENWA_MEMO: [number, number, number] = [-2.52, 0.726, 0.62];
export const DENWA_HENDY_DESK_X = -2.6;
export const DENWA_DOOR_A_X = 4.6;
/** 上級: ヘンディさんの 机の 上の 行き先 ボード（外出・もどる 時間）。 */
export const DENWA_BOARD: [number, number, number] = [-2.95, 0.8, 0.5];
/** 取り次ぎ: 電話の 左に 立てた「電話の ことば」の 札（docs/design/12_1日目の流れ.md §1-10-1）。 */
export const TORITSUGI_CARD: [number, number, number] = [2.0, 0.86, 0.55];

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const DENWA_SHOTS: Record<string, Shot> = {
  // 会議室A の 戸の「会議中」の 札
  meeting: { pos: [3.55, 1.75, -2.3], look: [DENWA_DOOR_A_X, 1.65, -4.9], fov: 46 },
  // 自分の 席の 電話（画面に かけて きた 番号）
  phone: { pos: [2.5, 1.12, 1.1], look: [DENWA_PHONE[0], 0.77, DENWA_PHONE[2]], fov: 44 },
  // ヘンディさんの 机の 上の 伝言メモ
  "hendy-desk": { pos: [DENWA_HENDY_DESK_X + 0.1, 1.5, 1.55], look: [-2.52, 0.72, 0.55], fov: 40 },
  // 取り次ぎ: 電話と、左の「電話の ことば」の 札（どちらも 入る）
  "toritsugi-phone": { pos: [2.5, 1.32, 1.5], look: [2.2, 0.8, 0.5], fov: 48 },
  // 上級の 次の 日: 電話の 左の「折り返しの メモ」（取り次ぎの 札と 同じ 所）
  "orikaeshi-memo": { pos: [2.12, 1.12, 1.15], look: [2.02, 0.86, 0.55], fov: 38 },
  // 上級: 行き先 ボード
  ikisaki: { pos: [-2.8, 1.18, 1.25], look: [DENWA_BOARD[0], 0.93, DENWA_BOARD[2]], fov: 40 },
};
