import { Suspense, useEffect, useMemo, useState } from "react";
import type { SeikatsuSheet } from "@/content/schema";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { seikatsuPanelOf } from "@/lib/seikatsu";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { risaLook } from "@/stages/ses/ses-people";
import { DeskSheet } from "@/stages/stage2/desk-sheet";
import { KEIHI_RISA, KEIHI_RISA_DESK } from "@/stages/stage2/keihi-shots";
import { KYURYO_CAL, KYURYO_SLIP } from "@/stages/stage2/kyuryo-shots";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import type { V3 } from "@/three/layout";

/**
 * 経費の 精算（ステージ id "keihi"。docs/design/25_生活のステージ2.md）だけで オフィスに 足す 物。
 * りささん（ヘンディさんの となり → 自分の 机の 横）・机の 上の カードの 履歴・もどって きた 申請書・手帳。
 * 紙の 中身は 画面と 同じ データ（content/seikatsu/keihi.json）から 書く（必ず守るルール10）。
 */
const sheetOf = (mode: string) => seikatsuPanelOf(mode)!.panel.view as SeikatsuSheet;

export function KeihiParts() {
  const waiting = usePlay((s) => s.waitingFor);
  const [paper, setPaper] = useState<"rireki" | "modori" | null>(null);
  const [atDesk, setAtDesk] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "rireki" || id === "modori") setPaper(id);
        if (id === "risa-tsukue") setAtDesk(true);
      }),
    [],
  );
  const [sx, sy, sz] = KYURYO_SLIP;
  return (
    <>
      <DeskRisa at={atDesk ? KEIHI_RISA_DESK : KEIHI_RISA} />

      {paper === "rireki" && (
        <>
          <Interactable
            id="rireki"
            marker={[sx, sy + 0.32, sz]}
            disabled={waiting !== "click:rireki"}
          >
            <DeskSheet title={t("keihi.paper")} sheet={sheetOf("keihi:rireki")} band="#8a4b2f" />
          </Interactable>
          <WordSpot
            word="rireki"
            position={[sx - 0.06, sy + 0.04, sz - 0.08]}
            size={[0.14, 0.06]}
            markerUp={0.04}
          />
          <WhySpot
            why="ryoshusho-densha"
            position={[sx + 0.2, sy + 0.03, sz + 0.02]}
            size={[0.08, 0.06, 0.16]}
            markerUp={0.06}
          />
        </>
      )}
      {paper === "modori" && (
        <>
          <Interactable
            id="modori"
            marker={[sx, sy + 0.32, sz]}
            disabled={waiting !== "click:modori"}
          >
            <DeskSheet
              title={t("keihi.modori")}
              sheet={sheetOf("keihi:modori")}
              band="#b0452e"
              red={t("keihi.naosu")}
            />
          </Interactable>
          <WhySpot
            why="ryoshusho-7nen"
            position={[sx + 0.2, sy + 0.03, sz + 0.02]}
            size={[0.08, 0.06, 0.16]}
            markerUp={0.06}
          />
        </>
      )}

      {/* 手帳（仕事で 行った 日の メモ） */}
      <CanvasPanel
        width={0.17}
        height={0.12}
        ppm={1700}
        position={[KYURYO_CAL[0] - 0.02, KYURYO_CAL[1] + 0.006, KYURYO_CAL[2] + 0.12]}
        rotation={[-Math.PI / 2, 0, 0.12]}
        fontText={t("keihi.memo") + t("keihi.techo")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf4";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#2f6e8f";
          ctx.fillRect(0, 0, w, h * 0.34);
          drawRuby(ctx, t("keihi.techo"), w / 2, h * 0.29, {
            size: h * 0.15,
            color: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, t("keihi.memo"), w / 2, h * 0.75, {
            size: h * 0.15,
            color: "#24343a",
            align: "center",
          });
        }}
      />
    </>
  );
}

/** 立って 話す りささん（健康診断の ステージの オフィスでも 使う）。台本が click:risa を 待つ 間だけ 押せる。 */
export function DeskRisa({ at }: { at: { pos: V3; yaw: number } }) {
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const risa = useMemo(() => ({ ...risaLook(), bag: false }), []);
  return (
    <Interactable
      id="risa"
      approach={[at.pos[0] + 0.5, at.pos[2] + 1.0]}
      marker={[at.pos[0], 1.95, at.pos[2]]}
      disabled={waiting !== "click:risa"}
    >
      <group position={at.pos} rotation={[0, at.yaw, 0]}>
        <Suspense fallback={null}>
          <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
          <Chibi
            config={risa}
            motion={line?.who === "risa" ? "talking" : "idle"}
            expression="happy"
          />
        </Suspense>
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[0.8, 1.6, 0.8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </Interactable>
  );
}
