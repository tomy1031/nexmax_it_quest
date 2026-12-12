import type { Shot } from "@/three/layout";

/**
 * 先輩の 依頼（ステージ id "irai"。docs/design/12_1日目の流れ.md §5-3）の 物の 場所。
 * irai-parts.tsx と カメラで 同じ 値を 使う。自分の 席は OfficeFloorScene の MY_DESK（x 1.8・z 0.4）。
 */
/** 自分の 席の ノートパソコンの 右に 立てた モニター（画面の 見本と 依頼メモ）の 画面の まん中。 */
export const IRAI_MONITOR: [number, number, number] = [2.33, 1.0, 0.14];

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const IRAI_SHOTS: Record<string, Shot> = {
  // ヘンディさんと 話す（ななめ 左から。席の 横に 立つ 自分が ヘンディさんに 重ならない）。
  // ヘンディさんは OfficeFloorScene の HENDY_DESK の 横（x -2.6・z 1.6）
  "irai-hendy": { pos: [-4.3, 1.55, 3.5], look: [-2.5, 0.95, 1.8], fov: 50 },
  "irai-screen": {
    pos: [IRAI_MONITOR[0] - 0.12, 1.28, 1.3],
    look: [IRAI_MONITOR[0] - 0.08, 0.95, IRAI_MONITOR[2]],
    fov: 44,
  },
};
