import { useEffect, useState } from "react";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { ROWS } from "@/stages/stage2/meeting-seats";
import type { V3 } from "@/three/layout";

/**
 * 会議室A の SES の ステージ（skillsheet・帰社日 kisha）の 様子と カメラ（docs/design/12_スキルシートと面接.md §10）。
 * 画面の 部品は ses-meeting-parts.tsx。ここは 台本の fx を 受けて 変わる 値だけ。
 */

/** かべの モニター（MeetingRoomScene と 同じ 位置）。 */
export const SES_MONITOR_POS: V3 = [2.55, 1.65, -3.47];
/** ホワイトボード（MeetingRoomScene と 同じ 位置）。 */
export const SES_BOARD_POS: V3 = [-0.8, 1.6, -3.47];

/** SES の ステージの 会議室の カメラ（MeetingRoomScene の shots に 足す）。 */
export const SES_SHOTS = {
  risa: { pos: [0.5, 1.45, 3.15] as V3, look: [-1.9, 0.95, 2.2] as V3, fov: 50 },
  // りささんの 前の「お客さま」の 札（V5）。札が 画面の まん中に 大きく 入る 近さ
  plate: { pos: [0.75, 1.2, -0.65] as V3, look: [-0.32, 0.86, ROWS[0]!] as V3, fov: 40 },
  // 練習で 役を する 人の 顔と 札（docs/design/24 §11）。上から 見て、札が 顔を かくさない ように する
  yaku: { pos: [0.5, 1.72, -1.05] as V3, look: [-0.7, 0.58, ROWS[0]!] as V3, fov: 50 },
  monitor: { pos: [1.6, 1.6, -0.9] as V3, look: [2.55, 1.6, -3.47] as V3, fov: 50 },
  sheet: { pos: [0.6, 1.55, ROWS[1]! + 0.9] as V3, look: [0, 0.74, ROWS[1]!] as V3, fov: 45 },
  whiteboard: { pos: [0.1, 1.5, 0.9] as V3, look: [-0.8, 1.4, -3.47] as V3, fov: 55 },
  laptop: { pos: [1.3, 1.45, ROWS[2]! + 0.6] as V3, look: [0.3, 0.85, ROWS[2]!] as V3, fov: 50 },
  // 帰社日の ふりかえり: 下に カードの 画面が 出るので、ホワイトボードが 画面の 上の 方に 入る 向き
  "kisha-board": { pos: [0.1, 1.5, 1.6] as V3, look: [-0.8, 0.85, -3.47] as V3, fov: 58 },
};

/**
 * SES の 会議室の 様子（台本の fx で 変わる）。
 * monitor: 0 = 何も 無し・1〜3 = SES の 図（V1）・4 = ネオンモール（V2）・5〜7 = 時間の 図（V13。遅刻を しない）。
 */
export type SesMonitorFrame = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface SesState {
  risa: boolean;
  okuda: boolean;
  monitor: SesMonitorFrame;
  paper: boolean;
  stamp: boolean;
  plate: boolean;
  cards: boolean;
  card: number;
}

/** 場面の はじめの 様子（s02 の あとの 場面から 始めた ときは、りささん・奥田さん・紙が もう ある）。 */
function initial(sectionId: string | null, stageId: string | null): SesState {
  // 帰社日（kisha）: りささんは はじめから 席。奥田さんは ネオンモールの 現場に いる（docs/design/19_案件の構成.md §14）
  if (stageId === "kisha")
    return {
      risa: true,
      okuda: false,
      monitor: 4,
      paper: false,
      stamp: false,
      plate: false,
      cards: false,
      card: 0,
    };
  const after = sectionId !== null && sectionId !== "s02-ses";
  return {
    risa: after,
    okuda: after,
    monitor: after ? 4 : 0,
    paper: after,
    stamp: sectionId === "s04-renshu" || sectionId === "s04-jikan",
    plate: false,
    cards: false,
    card: 0,
  };
}

export function useSesState(): SesState {
  const [s, set] = useState<SesState>(() =>
    initial(usePlay.getState().sectionId, usePlay.getState().stageId),
  );
  useEffect(
    () =>
      onFx((id) => {
        const card = /^board-card-(\d)$/.exec(id);
        if (card) return set((p) => ({ ...p, cards: true, card: Number(card[1]) }));
        const mon = /^ses-monitor-([123])$/.exec(id);
        if (mon) return set((p) => ({ ...p, monitor: Number(mon[1]) as 1 | 2 | 3 }));
        // V13: 時間の 図（1枚目 = 時計 2つ・2枚目 = 遅刻・3枚目 = 電車と 電話）
        const time = /^time-monitor-([123])$/.exec(id);
        if (time) return set((p) => ({ ...p, monitor: (4 + Number(time[1])) as 5 | 6 | 7 }));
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

/** 練習で 先輩が する 役（台本の fx yaku-morimoto・yaku-sawada・yaku-shacho・yaku-off。札を 出す）。 */
export type Yaku = "morimoto" | "sawada" | "shacho";

export function useYaku(): Yaku | null {
  const [yaku, setYaku] = useState<Yaku | null>(null);
  useEffect(
    () =>
      onFx((id) => {
        const who = /^yaku-(morimoto|sawada|shacho|off)$/.exec(id)?.[1];
        if (who) setYaku(who === "off" ? null : (who as Yaku));
      }),
    [],
  );
  return yaku;
}
