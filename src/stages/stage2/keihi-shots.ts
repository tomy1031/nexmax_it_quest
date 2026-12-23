import type { Shot, V3 } from "@/three/layout";

/** 経費の 精算（ステージ id "keihi"。docs/design/25_生活のステージ2.md）の りささんの 立つ 所と カメラ。 */
export const KEIHI_RISA: { pos: V3; yaw: number } = { pos: [-1.75, 0, 1.75], yaw: 0.35 };
/** 申請書を 戻しに 来た とき（自分の 机の 横の 通路）。 */
export const KEIHI_RISA_DESK: { pos: V3; yaw: number } = { pos: [2.95, 0, 1.75], yaw: -1.15 };

export const KEIHI_SHOTS: Record<string, Shot> = {
  // ヘンディさんの となりに 立つ りささん（出し方を 聞く）
  "keihi-kiku": { pos: [-0.7, 1.5, 4.1], look: [-1.75, 0.95, 1.75], fov: 46 },
  "keihi-risa": { pos: [0.75, 1.5, 3.5], look: [2.35, 0.95, 1.45], fov: 44 },
};
