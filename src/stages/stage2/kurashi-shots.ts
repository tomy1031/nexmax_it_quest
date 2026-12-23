import type { Shot, V3 } from "@/three/layout";

/** 自分の 机に 立てる 資料の 場所（kurashi-office.tsx。docs/design/25_生活のステージ2.md §4）。 */
export const KURASHI_KAMI: V3 = [1.28, 0.72, 0.5];
export const KURASHI_SHOTS: Record<string, Shot> = {
  "kurashi-kami": {
    pos: [KURASHI_KAMI[0], 1.12, KURASHI_KAMI[2] + 0.62],
    look: [KURASHI_KAMI[0], 0.88, KURASHI_KAMI[2]],
    fov: 40,
  },
};
