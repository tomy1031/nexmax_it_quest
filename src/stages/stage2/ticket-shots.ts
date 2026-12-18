import type { Shot } from "@/three/layout";

/**
 * はじめての チケット（ステージ id "ticket"。docs/design/20_はじめてのチケット.md）の 物の 場所。
 * ticket-parts.tsx と カメラで 同じ 値を 使う。自分の 席は OfficeFloorScene の MY_DESK（x 1.8・z 0.4）。
 * ヘンディさんと 話す カメラは、先輩の 依頼と 同じ「irai-hendy」を 使う（irai-shots.ts）。
 */
/** 自分の 席の ノートパソコンの 右に 立てた モニター（チケット #31 と、書いた メモの 進み具合）の 画面の まん中。 */
export const TICKET_MONITOR: [number, number, number] = [2.33, 1.0, 0.14];

/** 台本の focus（アップ）で 使う カメラ。OfficeFloorScene の shots に 足す。 */
export const TICKET_SHOTS: Record<string, Shot> = {
  "ticket-screen": {
    pos: [TICKET_MONITOR[0] - 0.12, 1.28, 1.3],
    look: [TICKET_MONITOR[0] - 0.08, 0.95, TICKET_MONITOR[2]],
    fov: 44,
  },
};
