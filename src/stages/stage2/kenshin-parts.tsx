import { useEffect, useState } from "react";
import type { SeikatsuSheet } from "@/content/schema";
import { seikatsuPanelOf } from "@/lib/seikatsu";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { DeskSheet } from "@/stages/stage2/desk-sheet";
import { DeskRisa } from "@/stages/stage2/keihi-parts";
import { KEIHI_RISA_DESK } from "@/stages/stage2/keihi-shots";
import { KYURYO_SLIP } from "@/stages/stage2/kyuryo-shots";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";

/**
 * 健康診断（ステージ id "kenshin"。docs/design/25_生活のステージ2.md）の オフィスの 場面だけで 足す 物。
 * 自分の 机の 横の りささん・机の 上の お知らせ（場面1）と、架空の 田中さんの 結果の 紙（場面4）。
 */
const OSHIRASE = seikatsuPanelOf("kenshin:oshirase")!.panel.view as SeikatsuSheet;
const KEKKA = seikatsuPanelOf("kenshin:kekka")!.panel.view as SeikatsuSheet;

export function KenshinOfficeParts() {
  const waiting = usePlay((s) => s.waitingFor);
  const [paper, setPaper] = useState<"oshirase" | "kekka" | null>(null);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "oshirase" || id === "kekka") setPaper(id);
      }),
    [],
  );
  const [sx, sy, sz] = KYURYO_SLIP;
  return (
    <>
      <DeskRisa at={KEIHI_RISA_DESK} />
      {paper && (
        <Interactable
          id={paper}
          marker={[sx, sy + 0.32, sz]}
          disabled={waiting !== `click:${paper}`}
        >
          <DeskSheet
            title={t(paper === "oshirase" ? "kenshin.paper" : "kenshin.kekka")}
            sheet={paper === "oshirase" ? OSHIRASE : KEKKA}
            band="#1f7a72"
          />
        </Interactable>
      )}
      {paper === "oshirase" && (
        <WordSpot
          word="kenkoushindan"
          position={[sx, sy + 0.04, sz - 0.09]}
          size={[0.2, 0.05]}
          markerUp={0.04}
        />
      )}
      {paper === "kekka" && (
        <WordSpot
          word="ketsuatsu"
          position={[sx - 0.1, sy + 0.04, sz]}
          size={[0.08, 0.05]}
          markerUp={0.04}
        />
      )}
    </>
  );
}
