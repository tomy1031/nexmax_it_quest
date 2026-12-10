import type { Shot, V3 } from "@/three/layout";

/**
 * 地震の そなえ（ステージ id "bosai"。docs/design/08_ランチと飲み会.md §5-6）の オフィスの 物の 場所。
 * bosai-parts.tsx と カメラで 同じ 値を 使う。机の 場所は OfficeFloorScene の MY_DESK・HENDY_DESK と 同じ。
 */
export const BOSAI_MY_DESK: [number, number] = [1.8, 0.4];
export const BOSAI_HENDY_DESK: [number, number] = [-2.6, 0.4];
/** 机の 上の スマホ（立てて ある。画面は +z）。 */
export const BOSAI_PHONE: V3 = [2.28, 0.72, 0.55];
/** 机の 下（自分が 低く なる 所。顔は +z）。 */
export const BOSAI_UNDER: V3 = [BOSAI_MY_DESK[0], 0, 0.42];
export const BOSAI_HENDY_UNDER: V3 = [BOSAI_HENDY_DESK[0], 0, 0.42];
/** ストーブ（ソファの 横）。 */
export const BOSAI_STOVE: V3 = [-1.45, 0, 3.85];
/** 非常口の ドア（手前の かべ・右の すみ）。 */
export const BOSAI_EXIT_X = 5.75;
/** エレベーターの 戸（OfficeFloorScene と 同じ）。 */
export const BOSAI_ELEVATOR_X = 3.2;
/** 避難訓練の はり紙（右の かべ・プリンターの 上）。 */
export const BOSAI_POSTER: V3 = [6.87, 1.78, 1.2];

/** 台本の 地点（spawn・pose の anchor）。OfficeFloorScene の anchors に 足す。 */
export const BOSAI_ANCHORS = {
  "bosai-chair": { pos: [BOSAI_MY_DESK[0], 0, 1.25] as V3, yaw: Math.PI },
  "bosai-stand": { pos: [BOSAI_MY_DESK[0], 0, 1.95] as V3, yaw: Math.PI },
};

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const BOSAI_SHOTS: Record<string, Shot> = {
  // 机の 上の スマホ（緊急地震速報の 画面）
  phone: {
    pos: [BOSAI_PHONE[0] + 0.05, 1.02, BOSAI_PHONE[2] + 0.62],
    look: [BOSAI_PHONE[0], 0.82, BOSAI_PHONE[2]],
    fov: 42,
  },
  // 机の 下（横から 低く 見る。机の 天板の 下に 自分）
  "under-desk": {
    pos: [BOSAI_MY_DESK[0] + 1.25, 0.62, 1.75],
    look: [BOSAI_MY_DESK[0], 0.42, 0.45],
    fov: 50,
  },
  // ゆれの あとの 部屋（落ちた 書類）
  room: { pos: [0.2, 2.35, 3.9], look: [-0.6, 0.3, 0.2], fov: 56 },
};
