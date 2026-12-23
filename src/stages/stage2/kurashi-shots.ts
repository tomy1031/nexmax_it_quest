import type { Shot, V3 } from "@/three/layout";

/** 自分の 机に 立てる 資料の 場所（kurashi-office.tsx。docs/design/25_生活のステージ2.md §4）。 */
export const KURASHI_KAMI: V3 = [1.28, 0.72, 0.5];
/** りささんが 立つ 所（自分の 席の 左 うしろ）。 */
export const KURASHI_RISA: V3 = [0.55, 0, 1.75];
export const KURASHI_SHOTS: Record<string, Shot> = {
  "kurashi-kami": {
    pos: [KURASHI_KAMI[0], 1.12, KURASHI_KAMI[2] + 0.62],
    look: [KURASHI_KAMI[0], 0.835, KURASHI_KAMI[2]],
    fov: 40,
  },
  /** かべの カレンダー（年末調整。12月に 進んだ ことが 分かる）。 */
  "kurashi-calendar": { pos: [2.72, 1.6, -3.95], look: [2.72, 1.56, -4.88], fov: 44 },
  "kurashi-risa": {
    pos: [KURASHI_RISA[0] + 0.5, 1.4, KURASHI_RISA[2] + 1.75],
    look: [KURASHI_RISA[0] + 0.05, 0.95, KURASHI_RISA[2]],
    fov: 44,
  },
};
