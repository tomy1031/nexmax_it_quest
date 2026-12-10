import type { Shot } from "@/three/layout";

/**
 * 日程の メール（ステージ id "mail"。docs/design/09_チケットと朝礼.md §13）の 物の 場所。
 * mail-parts.tsx と カメラで 同じ 値を 使う。かべの 大きい 画面は、ほかの ステージの CI の 画面（office-wall.tsx の CiBoard）と 同じ 所。
 */
export const CAL_SCREEN: [number, number, number] = [-0.3, 0, -4.82];
/** 画面の 板の 大きさ（office/wall-display の 画面に 合わせる）と、まん中の 高さ。 */
export const CAL_W = 1.6;
export const CAL_H = 1.05;
export const CAL_Y = 1.265;

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const MAIL_SHOTS: Record<string, Shot> = {
  // かべの 画面の 来週の 予定（2人の 予定・見つけた こま・決まった 打ち合わせ）
  "cal-screen": {
    // 下の セリフの 枠に 3行目が かくれないように、少し 下を 見て 画面を 上に 寄せる
    pos: [CAL_SCREEN[0], 1.1, -2.75],
    look: [CAL_SCREEN[0], 1.06, CAL_SCREEN[2]],
    fov: 44,
  },
};
