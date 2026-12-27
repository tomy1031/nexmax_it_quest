import { useEffect, useMemo, useState } from "react";
import nippoStage from "@content/stages/nippo.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { TaikinRecorder } from "@/stages/stage2/kintai-parts";
import { NIPPO_CLOCK, NIPPO_KANBAN_X } from "@/stages/stage2/nippo-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 夕方の 日報（ステージ id "nippo"。docs/design/09_チケットと朝礼.md §9）だけで オフィスに 足す 物。
 * 定時の 時計（17:30）・カンバン（押せる 白い ボード）・自分の かばん・エレベーターの 戸・「日本の なぜ？」3つ。
 * 夕方の 日報では、退勤の 機械（社員証を かざす。kintai-parts.tsx と 同じ 物）も 置く。
 * 進むのに 要る 字（17:30・定時）は 3D の 中に 置く（VR で 困らない ように。HTML だけに 置かない）。
 * クリックは どれも Interactable（あとで VR の 光線に 置きかえる）。
 */

const CLOCK = NIPPO_CLOCK;
const KANBAN_X = NIPPO_KANBAN_X;
const DOOR: [number, number, number] = [3.2, 1.1, 4.86];

/** まるい 時計の 顔（5時30分）。字は 数字だけ（ふりがなの 要らない 字）。 */
function drawFace(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = Math.min(w, h) / 2;
  const cx = w / 2;
  const cy = h / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#c9b79c";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a4038";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${r * 0.2}px ${FONT_FAMILY}`;
  for (let n = 1; n <= 12; n += 1) {
    const a = (n / 12) * Math.PI * 2;
    ctx.fillText(String(n), cx + Math.sin(a) * r * 0.68, cy - Math.cos(a) * r * 0.68);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const hand = (turn: number, len: number, width: number, color: string) => {
    const a = turn * Math.PI * 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(a) * r * len, cy - Math.cos(a) * r * len);
    ctx.stroke();
  };
  hand(5.5 / 12, 0.42, r * 0.09, "#3a332c");
  hand(30 / 60, 0.62, r * 0.06, "#3a332c");
  ctx.fillStyle = "#e25868";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function NippoEvening({ myDesk }: { myDesk: [number, number] }) {
  const showClock = useWaiting("clock");
  const showKanban = useWaiting("kanban");
  const showBag = useWaiting("my-bag");
  const showExit = useWaiting("exit");
  const bagPos: [number, number, number] = [myDesk[0] + 0.58, 0, myDesk[1] + 0.78];

  // かばんを 持ったら、いすの 横から 消す
  const [taken, setTaken] = useState(false);
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === "click:my-bag") setTaken(true);
      }),
    [],
  );

  // 夕方の 日報の 退勤の 機械（勤怠の ステージでは kintai-parts.tsx が 出す）
  const recorder = usePlay((s) => s.stageId === "nippo");
  const [out, setOut] = useState(false);
  useEffect(() => onFx((id) => id === "kintai-out" && setOut(true)), []);

  const bagGeo = useMemo(
    () =>
      merge([
        // 紺の ビジネスバッグ（床に 立てて 置く）
        box(0.42, 0.3, 0.12, "#2f3e63", { pos: [0, 0.15, 0] }),
        box(0.44, 0.04, 0.13, "#26324f", { pos: [0, 0.3, 0] }),
        box(0.3, 0.1, 0.02, "#3a4c78", { pos: [0, 0.16, 0.065] }),
        // 持つ 所
        box(0.03, 0.08, 0.03, "#1f2840", { pos: [-0.08, 0.36, 0] }),
        box(0.03, 0.08, 0.03, "#1f2840", { pos: [0.08, 0.36, 0] }),
        box(0.19, 0.03, 0.03, "#1f2840", { pos: [0, 0.4, 0] }),
        // 金具
        box(0.05, 0.04, 0.02, "#e0c27a", { pos: [0, 0.24, 0.07] }),
      ]),
    [],
  );
  useEffect(() => () => bagGeo.dispose(), [bagGeo]);

  const clockLabel = t("nippo.clockLabel");

  return (
    <>
      {/* 定時の 時計（17:30）。濃い 地に 白い 字 */}
      <Interactable
        id="clock"
        approach={[CLOCK[0], -3.7]}
        marker={[CLOCK[0], 3.12, CLOCK[2] + 0.1]}
        disabled={!showClock}
      >
        <CanvasPanel
          width={0.9}
          height={0.34}
          ppm={500}
          position={CLOCK}
          emissive
          fontText={clockLabel}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#1f2a44";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(3, h * 0.04);
            ctx.strokeRect(4, 4, w - 8, h - 8);
            drawRuby(ctx, clockLabel, w * 0.17, h * 0.78, {
              size: h * 0.28,
              color: "#ffffff",
              align: "center",
            });
            // 17:30 は 右の 6わりに おさまる 大きさに する
            ctx.fillStyle = "#ffffff";
            let size = h * 0.6;
            ctx.font = `900 ${size}px ${FONT_FAMILY}`;
            const max = w * 0.6;
            const mw = ctx.measureText("17:30").width;
            if (mw > max) size *= max / mw;
            ctx.font = `900 ${size}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.fillText("17:30", w * 0.65, h * 0.5 + size * 0.36);
            ctx.textAlign = "left";
          }}
        />
        {/* その 下の まるい 時計（5時30分。長い 針が 6、短い 針が 5と 6の 間） */}
        <CanvasPanel
          width={0.42}
          height={0.42}
          ppm={500}
          position={[CLOCK[0], 2.3, CLOCK[2]]}
          transparent
          draw={(ctx, w, h) => drawFace(ctx, w, h)}
        />
        <mesh position={[CLOCK[0], 2.45, CLOCK[2] + 0.06]}>
          <boxGeometry args={[0.85, 0.95, 0.12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* カンバン（おくの かべの 白い ボード）を 押せる ように する */}
      <Interactable
        id="kanban"
        approach={[KANBAN_X, -3.7]}
        marker={[KANBAN_X, 2.3, -4.6]}
        disabled={!showKanban}
      >
        <mesh position={[KANBAN_X, 1.5, -4.74]}>
          <boxGeometry args={[1.6, 1.25, 0.12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 自分の かばん（いすの 横の 床） */}
      {!taken && (
        <Interactable
          id="my-bag"
          approach={[bagPos[0] + 0.1, bagPos[2] + 0.65]}
          marker={[bagPos[0], 0.75, bagPos[2]]}
          disabled={!showBag}
        >
          <mesh geometry={bagGeo} material={FLAT} position={bagPos} rotation={[0, -0.35, 0]} />
          <mesh position={[bagPos[0], 0.25, bagPos[2]]}>
            <boxGeometry args={[0.6, 0.5, 0.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}

      {/* エレベーターの 戸（帰る 所） */}
      <Interactable
        id="exit"
        approach={[DOOR[0], 3.9]}
        marker={[DOOR[0], 2.5, DOOR[2] - 0.2]}
        disabled={!showExit}
      >
        <mesh position={DOOR}>
          <boxGeometry args={[1.35, 2.3, 0.14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {recorder && <TaikinRecorder out={out} day={nippoStage.day} />}

      {/* 日本の なぜ？（時計の 横・ヘンディさんの 机の 書類・コートかけ） */}
      <WhySpot why="teiji-kaeru" position={[2.2, 2.82, -4.8]} size={[0.3, 0.3, 0.2]} />
      <WhySpot why="nippo-mainichi" position={[-3.1, 0.8, 0.5]} size={[0.35, 0.15, 0.3]} />
      <WhySpot why="osakini-aisatsu" position={[4.6, 1.0, 4.55]} size={[0.5, 1.6, 0.5]} />
    </>
  );
}
