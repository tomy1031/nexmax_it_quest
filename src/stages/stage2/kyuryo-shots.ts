import type { Shot, V3 } from "@/three/layout";

/**
 * はじめての 給料明細（ステージ id "kyuryo"。docs/design/08_ランチと飲み会.md §5-8）の オフィスの 物の 場所。
 * kyuryo-parts.tsx と カメラで 同じ 値を 使う。自分の 机は OfficeFloorScene の MY_DESK と 同じ。
 */
export const KYURYO_MY_DESK: [number, number] = [1.8, 0.4];
/** 机の 上に 立てた スマホ（画面は +z。地震の そなえと 同じ 場所）。 */
export const KYURYO_PHONE: V3 = [2.28, 0.72, 0.55];
/** 机の 上の 給与明細の 紙（横長。上の はしは -z）。 */
export const KYURYO_SLIP: V3 = [1.3, 0.724, 0.62];
export const KYURYO_SLIP_SIZE: [number, number] = [0.3, 0.2];
/** 机の 上の 小さい カレンダー（5月25日に まる）。 */
export const KYURYO_CAL: V3 = [1.1, 0.72, 0.24];

/** 台本の 地点（spawn・pose の anchor）。OfficeFloorScene の anchors に 足す。 */
export const KYURYO_ANCHORS = {
  "kyuryo-chair": { pos: [KYURYO_MY_DESK[0], 0, 1.25] as V3, yaw: Math.PI },
  "kyuryo-stand": { pos: [KYURYO_MY_DESK[0], 0, 1.95] as V3, yaw: Math.PI },
};

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const KYURYO_SHOTS: Record<string, Shot> = {
  // 机の 上の スマホ（銀行の 振込の 知らせ）
  "kyuryo-phone": {
    pos: [KYURYO_PHONE[0] + 0.05, 1.02, KYURYO_PHONE[2] + 0.62],
    look: [KYURYO_PHONE[0], 0.82, KYURYO_PHONE[2]],
    fov: 42,
  },
  // 机の 上の 給与明細（上から 見る）
  "kyuryo-slip": {
    pos: [KYURYO_SLIP[0], KYURYO_SLIP[1] + 0.36, KYURYO_SLIP[2] + 0.17],
    look: [KYURYO_SLIP[0], KYURYO_SLIP[1], KYURYO_SLIP[2] - 0.005],
    fov: 40,
  },
};
