import type { Shot, V3 } from "@/three/layout";

/**
 * 勤怠と 退勤（ステージ id "kintai"。docs/design/12_1日目の流れ.md §5-4）の オフィスの 物の 場所。
 * kintai-parts.tsx と カメラで 同じ 値を 使う。自分の 机は OfficeFloorScene の MY_DESK（x 1.8・z 0.4）。
 */
export const KINTAI_MY_DESK: [number, number] = [1.8, 0.4];
/** 机の 上の 書類（ノートパソコンの 左）。 */
export const KINTAI_PAPERS: V3 = [1.3, 0.72, 0.55];
/** 退勤の 機械（手前の かべ・エレベーターの 左。コーヒーの カウンターと エレベーターの 間。画面は -z を 向く）。 */
export const KINTAI_RECORDER: V3 = [2.12, 1.3, 4.88];

/** 台本の 地点（spawn・pose の anchor）。OfficeFloorScene の anchors に 足す。 */
export const KINTAI_ANCHORS = {
  "kintai-chair": { pos: [KINTAI_MY_DESK[0], 0, 1.25] as V3, yaw: Math.PI },
  "kintai-stand": { pos: [KINTAI_MY_DESK[0], 0, 1.95] as V3, yaw: Math.PI },
};

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const KINTAI_SHOTS: Record<string, Shot> = {
  // 退勤の 機械（社員証を かざす）
  "kintai-recorder": {
    pos: [KINTAI_RECORDER[0] - 0.12, 1.48, KINTAI_RECORDER[2] - 1.25],
    look: [KINTAI_RECORDER[0], KINTAI_RECORDER[1] - 0.02, KINTAI_RECORDER[2]],
    fov: 42,
  },
  // 机の 上（書類と パソコン）
  "kintai-desk": {
    pos: [KINTAI_MY_DESK[0] + 0.6, 1.7, 0.95],
    look: [KINTAI_MY_DESK[0] - 0.2, 0.78, 0.4],
    fov: 46,
  },
};
