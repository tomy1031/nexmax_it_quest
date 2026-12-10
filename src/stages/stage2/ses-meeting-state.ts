import { useEffect, useState } from "react";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { ROWS } from "@/stages/stage2/meeting-seats";
import type { V3 } from "@/three/layout";

/**
 * 会議室A の SES の ステージ（skillsheet）の 様子と カメラ（docs/design/12_スキルシートと面接.md §10）。
 * 画面の 部品は ses-meeting-parts.tsx。ここは 台本の fx を 受けて 変わる 値だけ。
 */

/** かべの モニター（MeetingRoomScene と 同じ 位置）。 */
export const SES_MONITOR_POS: V3 = [2.55, 1.65, -3.47];
/** ホワイトボード（MeetingRoomScene と 同じ 位置）。 */
export const SES_BOARD_POS: V3 = [-0.8, 1.6, -3.47];

/** SES の ステージの 会議室の カメラ（MeetingRoomScene の shots に 足す）。 */
export const SES_SHOTS = {
  risa: { pos: [0.5, 1.45, 3.15] as V3, look: [-1.9, 0.95, 2.2] as V3, fov: 50 },
  // りささんの 席と「お客さま」の 札（V5）
  plate: { pos: [0.9, 1.5, 0.5] as V3, look: [-0.7, 0.8, ROWS[0]!] as V3, fov: 48 },
  monitor: { pos: [1.6, 1.6, -0.9] as V3, look: [2.55, 1.6, -3.47] as V3, fov: 50 },
  sheet: { pos: [0.6, 1.55, ROWS[1]! + 0.9] as V3, look: [0, 0.74, ROWS[1]!] as V3, fov: 45 },
  whiteboard: { pos: [0.1, 1.5, 0.9] as V3, look: [-0.8, 1.4, -3.47] as V3, fov: 55 },
  laptop: { pos: [1.3, 1.45, ROWS[2]! + 0.6] as V3, look: [0.3, 0.85, ROWS[2]!] as V3, fov: 50 },
};

/** SES の 会議室の 様子（台本の fx で 変わる）。monitor: 0 = 何も 無し・1〜3 = SES の 図（V1）・4 = ネオンモール（V2）。 */
export interface SesState {
  risa: boolean;
  okuda: boolean;
  monitor: 0 | 1 | 2 | 3 | 4;
  paper: boolean;
  stamp: boolean;
  plate: boolean;
  cards: boolean;
  card: number;
}

/** 場面の はじめの 様子（s02 の あとの 場面から 始めた ときは、りささん・奥田さん・紙が もう ある）。 */
function initial(sectionId: string | null): SesState {
  const after = sectionId !== null && sectionId !== "s02-ses";
  return {
    risa: after,
    okuda: after,
    monitor: after ? 4 : 0,
    paper: after,
    stamp: sectionId === "s04-renshu",
    plate: false,
    cards: false,
    card: 0,
  };
}

export function useSesState(): SesState {
  const [s, set] = useState<SesState>(() => initial(usePlay.getState().sectionId));
  useEffect(
    () =>
      onFx((id) => {
        const card = /^board-card-(\d)$/.exec(id);
        if (card) return set((p) => ({ ...p, cards: true, card: Number(card[1]) }));
        const mon = /^ses-monitor-([123])$/.exec(id);
        if (mon) return set((p) => ({ ...p, monitor: Number(mon[1]) as 1 | 2 | 3 }));
        if (id === "risa-enter") set((p) => ({ ...p, risa: true }));
        if (id === "okuda-enter") set((p) => ({ ...p, okuda: true }));
        if (id === "neon-monitor") set((p) => ({ ...p, monitor: 4 }));
        if (id === "sheet-paper") set((p) => ({ ...p, paper: true }));
        if (id === "sheet-stamp") set((p) => ({ ...p, paper: true, stamp: true }));
        if (id === "role-plate-on") set((p) => ({ ...p, plate: true }));
        if (id === "role-plate-off") set((p) => ({ ...p, plate: false }));
        if (id === "board-cards") set((p) => ({ ...p, cards: true, card: 0 }));
      }),
    [],
  );
  return s;
}
