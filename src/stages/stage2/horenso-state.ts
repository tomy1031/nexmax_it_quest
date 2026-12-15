import { useEffect, useState } from "react";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { ROWS, SEATS } from "@/stages/stage2/meeting-seats";
import type { V3 } from "@/three/layout";

/**
 * 会議室A の 3つの 伝え方（ステージ id "horenso"。docs/design/19_案件の構成.md §5）の ボードの 様子と カメラ。
 * 画面の 部品は horenso-parts.tsx。ここは 台本の fx を 受けて 変わる 値だけ。
 */

export const HORENSO_BOARD_POS: V3 = [-0.8, 1.6, -3.47];
export const HORENSO_BOARD_W = 3.2;
export const HORENSO_BOARD_H = 1.7;

/** このステージの 会議室の カメラ（MeetingRoomScene の shots に 足す）。 */
export const HORENSO_SHOTS = {
  "hendy-face": {
    pos: [0.15, 1.3, ROWS[1]! + 0.35] as V3,
    look: [SEATS.hendy!.pos[0], 0.95, SEATS.hendy!.pos[2]] as V3,
    fov: 48,
  },
};

export type HorensoBoardPhase = "pictures" | "boxes" | "names";

/** 場面の はじめの ボード（途中の 場面から 始めた ときも 合う ように）。 */
function initialPhase(sectionId: string | null): HorensoBoardPhase {
  if (sectionId === "s04-kotoba") return "names";
  if (sectionId === "s02-wakeru" || sectionId === "s03-namae") return "boxes";
  return "pictures";
}

export function useHorensoBoard(): HorensoBoardPhase {
  const [phase, setPhase] = useState<HorensoBoardPhase>(() =>
    initialPhase(usePlay.getState().sectionId),
  );
  useEffect(
    () =>
      onFx((id) => {
        if (id === "horenso-pictures") setPhase("pictures");
        if (id === "horenso-boxes" || id === "horenso-sorted") setPhase("boxes");
        if (id === "horenso-names") setPhase("names");
      }),
    [],
  );
  return phase;
}
