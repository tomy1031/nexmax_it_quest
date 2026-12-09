import type { Shot } from "@/three/layout";

/** 夕方の 日報の 物の 場所（nippo-parts.tsx と カメラで 同じ 値を 使う）。 */
export const NIPPO_CLOCK: [number, number, number] = [1.55, 2.82, -4.885];
export const NIPPO_KANBAN_X = -2.3;

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const NIPPO_SHOTS: Record<string, Shot> = {
  clock: { pos: [1.1, 1.75, -2.1], look: [1.55, 2.45, -4.88], fov: 46 },
  kanban: { pos: [NIPPO_KANBAN_X, 1.65, -2.55], look: [NIPPO_KANBAN_X, 1.45, -4.84], fov: 46 },
  // エレベーターの 前から、まだ 働いて いる みんなの 方を 見る
  goodbye: { pos: [1.6, 2.2, 4.6], look: [-2.2, 0.85, 0.2], fov: 52 },
};
