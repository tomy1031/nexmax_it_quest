import { useEffect } from "react";
import { create } from "zustand";
import type { HappyoStep } from "@/lib/ido-happyo";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import type { V3 } from "@/three/layout";

/**
 * 会議室A の 社内コンペ（ステージ id "ido-compe"。docs/design/19_案件の構成.md §26）の スクリーンの 様子と カメラ。
 * 画面の 部品は compe-parts.tsx。ここは 台本の fx と 発表の 進み方で 変わる 値だけ。
 */

/** 下ろした スクリーン（ホワイトボードの 前）。 */
export const COMPE_BOARD_POS: V3 = [-0.8, 1.72, -3.4];
export const COMPE_BOARD_W = 3.0;
export const COMPE_BOARD_H = 1.68;
/** 発表の とき 自分が 立つ 所（スクリーンの 右）。 */
export const HAPPYO_STAND: V3 = [1.3, 0, -2.75];

/** スクリーンに 出す 物: はじめの 題・発表の スライド・質問の 時間・採用の ポスター・半年の おわり（ido-release）。 */
export type CompeSlide = "title" | HappyoStep | "shitsumon" | "saiyo" | "owari";

interface CompeState {
  slide: CompeSlide;
  /** みんなが 拍手して いる。 */
  clap: boolean;
}

export const useCompe = create<CompeState>(() => ({ slide: "title", clap: false }));

/** 会議室の カメラ（MeetingRoomScene の shots に 足す）。下に 話す 画面が 出るので、スクリーンは 上に 入る 向き。 */
export const COMPE_SHOTS = {
  "compe-screen": {
    pos: [-0.15, 1.7, 1.0] as V3,
    look: [-0.35, 0.62, -3.4] as V3,
    fov: 56,
  },
  // 社長の 話を 聞く 間（下の 半分に 聞く 画面が 出る。§26-8）: 上に スクリーンと 社長の 顔
  "compe-shacho": {
    pos: [0.3, 1.75, 1.35] as V3,
    look: [-0.75, 0.62, -2.6] as V3,
    fov: 60,
  },
  "compe-audience": {
    pos: [0.1, 2.05, -3.25] as V3,
    look: [0, 0.35, 0.3] as V3,
    fov: 62,
  },
};

/** 場面の はじめの スクリーンと、台本の fx（compe-title・compe-shitsumon・compe-saiyo・compe-owari・compe-clap）。 */
export function useCompeStage(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    const sec = usePlay.getState().sectionId;
    useCompe.setState({ slide: sec === "s04-shitsumon" ? "shitsumon" : "title", clap: false });
    let timer: number | undefined;
    const off = onFx((id) => {
      if (id === "compe-title") useCompe.setState({ slide: "title" });
      if (id === "compe-shitsumon") useCompe.setState({ slide: "shitsumon" });
      if (id === "compe-saiyo") useCompe.setState({ slide: "saiyo" });
      if (id === "compe-owari") useCompe.setState({ slide: "owari" });
      if (id === "compe-clap") {
        useCompe.setState({ clap: true });
        window.clearTimeout(timer);
        timer = window.setTimeout(() => useCompe.setState({ clap: false }), 5000);
      }
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [on]);
}
