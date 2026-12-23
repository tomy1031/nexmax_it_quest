import type { Shot, V3 } from "@/three/layout";

/** 先輩が 貸して くれる まんが（docs/design/24_レクチャーの時間.md §10）の 場所。自分の 席は OfficeFloorScene の MY_DESK（x 1.8・z 0.4）。 */
export const MANGA_BOOK: V3 = [2.22, 0.722, 0.62];
/** りささんが 立つ 所（自分の 席の 右の 通路）。 */
export const MANGA_RISA: { pos: V3; yaw: number } = { pos: [3.15, 0, 1.05], yaw: -1.2 };

// 本と りささんを 同じ 向きに ならべる（たて長の スマホでも 両方 入る。主人公の 頭も かからない）
export const MANGA_SHOTS: Record<string, Shot> = {
  "manga-kashi": { pos: [0.3, 1.7, 1.4], look: [2.6, 0.8, 0.8], fov: 40 },
};
