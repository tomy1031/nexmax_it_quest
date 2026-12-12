import type { Shot, V3 } from "@/three/layout";

/**
 * 有給休暇（ステージ id "yukyu"。docs/design/12_1日目の流れ.md §6 の 11）の 物の 場所。
 * かべの 大きい 画面は、ほかの ステージの CI の 画面（office-wall.tsx の CiBoard）・日程の メールの 画面と 同じ 所。
 * 自分の 机・いすの 地点と 机の 上の カメラは 勤怠と 退勤（kintai-shots.ts）の 物を 使う。
 */
export const YUKYU_SCREEN: V3 = [-0.3, 0, -4.82];
/** 画面の 板の 大きさ（office/wall-display の 画面に 合わせる）と、まん中の 高さ。 */
export const YUKYU_SCREEN_W = 1.6;
export const YUKYU_SCREEN_H = 1.05;
export const YUKYU_SCREEN_Y = 1.265;

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const YUKYU_SHOTS: Record<string, Shot> = {
  // かべの 画面の 11月の 予定
  "yukyu-cal": {
    pos: [YUKYU_SCREEN[0], 1.1, -2.75],
    look: [YUKYU_SCREEN[0], 1.06, YUKYU_SCREEN[2]],
    fov: 44,
  },
};
