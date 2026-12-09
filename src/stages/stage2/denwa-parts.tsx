import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DENGON_MEMOS, useDengonMemo } from "@/lib/dengon";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import {
  DENWA_DOOR_A_X,
  DENWA_HENDY_DESK_X,
  DENWA_MEMO,
  DENWA_PHONE,
} from "@/stages/stage2/denwa-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 会社の 電話（ステージ id "denwa"。docs/design/09_チケットと朝礼.md §11）だけで オフィスに 足す 物。
 * 自分の 席の 電話（鳴って いる 間は 赤い 光が 点めつして、受話器が ふるえる。画面に かけて きた 番号）・
 * 会議室A の 戸の「会議中」の 札・ヘンディさんの 机（伝言メモを 置く 所）・「日本の なぜ？」2つ。
 * 進むのに 要る 字（会議中・14:30・番号）は 3D の 中にも 置く。クリックは どれも Interactable。
 */

const MEMO = DENGON_MEMOS[0]!;
/** 電話の 画面に 出る 番号（伝言メモの 正しい 番号と 同じ。数字だけ）。 */
const CALLER_NO = MEMO.call.join("").match(/\d{2,4}-\d{3,4}-\d{3,4}/)?.[0] ?? "";
/** 会議が 終わる 時間（3D の 札。台本の「2時30分まで」と 同じ）。 */
const MEETING_END = "14:30";

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function DenwaParts() {
  const sectionId = usePlay((s) => s.sectionId);
  const ringing = useWaiting("phone");
  const showDesk = useWaiting("hendy-desk");
  const back = sectionId === "s03-modoru";

  // 電話を 取った あとは、受話器を 耳に 当てた ことに して 台から 外す。番号は 画面に 残す
  const [answered, setAnswered] = useState(false);
  const [placed, setPlaced] = useState(false);
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === "click:phone") setAnswered(true);
        if (name === "click:hendy-desk") setPlaced(true);
      }),
    [],
  );

  // 鳴って いる 間だけ「プルル」と 鳴らす（2回 ずつ）。場面を 出ると 止まる
  useEffect(() => {
    if (!ringing) return;
    const timers: number[] = [];
    const ring = () => {
      playSfx("pi");
      timers.push(window.setTimeout(() => playSfx("pi"), 170));
    };
    ring();
    const id = window.setInterval(ring, 1800);
    return () => {
      window.clearInterval(id);
      timers.forEach((x) => window.clearTimeout(x));
    };
  }, [ringing]);

  // 電話の 台（下の 板）と、手前に かたむいた 上の 板（ボタン・受話器の 台）
  const baseGeo = useMemo(
    () =>
      merge([
        box(0.24, 0.035, 0.21, "#6f5a4c", { pos: [0, 0.0175, 0] }),
        box(0.22, 0.03, 0.16, "#5f4c40", { pos: [0, 0.045, -0.015] }),
      ]),
    [],
  );
  const deckGeo = useMemo(
    () =>
      merge([
        box(0.24, 0.02, 0.2, "#7a6455", { pos: [0, 0, 0] }),
        // 受話器を 置く くぼみ（左）
        box(0.075, 0.012, 0.2, "#574539", { pos: [-0.08, 0.012, 0] }),
        // 画面の ふち
        box(0.13, 0.006, 0.062, "#4e3e33", { pos: [0.035, 0.011, -0.06] }),
        // ボタン（3×4）
        ...Array.from({ length: 12 }, (_, i) =>
          box(0.026, 0.008, 0.017, "#e8ebef", {
            pos: [0.0 + (i % 3) * 0.035, 0.012, -0.012 + Math.floor(i / 3) * 0.024],
          }),
        ),
        // 右の 機能の ボタン（保留・転送）
        box(0.018, 0.008, 0.017, "#f2b84b", { pos: [0.103, 0.012, 0.012] }),
        box(0.018, 0.008, 0.017, "#7fc4e8", { pos: [0.103, 0.012, 0.036] }),
      ]),
    [],
  );
  const handsetGeo = useMemo(
    () =>
      merge([
        box(0.055, 0.03, 0.2, "#836c5c", { pos: [0, 0, 0] }),
        box(0.065, 0.04, 0.055, "#836c5c", { pos: [0, 0.004, -0.075] }),
        box(0.065, 0.04, 0.055, "#836c5c", { pos: [0, 0.004, 0.075] }),
      ]),
    [],
  );
  useEffect(
    () => () => {
      baseGeo.dispose();
      deckGeo.dispose();
      handsetGeo.dispose();
    },
    [baseGeo, deckGeo, handsetGeo],
  );

  // 赤い 光の 点めつと、受話器の ふるえ
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  const handset = useRef<THREE.Group>(null);
  useFrame((s) => {
    const on = ringing && Math.floor(s.clock.elapsedTime * 4) % 2 === 0;
    if (lamp.current) lamp.current.color.set(on ? "#ff3b3b" : "#5a2222");
    if (handset.current)
      handset.current.rotation.z = ringing ? Math.sin(s.clock.elapsedTime * 60) * 0.05 : 0;
  });

  const plate = t("denwa.meetingPlate");
  const memoTexts = useDengonMemo((s) => s.texts);
  const memoTitle = MEMO.title;
  const memoTo = t("denwa.memoTo", { who: MEMO.to });
  const memoLines = memoTexts
    ? [memoTexts.dare, memoTexts.ken, memoTexts.bango, memoTexts.jikan]
    : [];
  const memoFont = [memoTitle, memoTo, ...memoLines].join("");

  return (
    <>
      {/* 自分の 席の 電話 */}
      <Interactable
        id="phone"
        approach={[DENWA_PHONE[0] - 0.1, 1.65]}
        marker={[DENWA_PHONE[0], 1.2, DENWA_PHONE[2]]}
        disabled={!ringing}
      >
        <group position={DENWA_PHONE} rotation={[0, -0.25, 0]}>
          <mesh geometry={baseGeo} material={FLAT} />
          {/* 手前に かたむいた 上の 板（奥が 高い） */}
          <group position={[0, 0.07, 0]} rotation={[0.2, 0, 0]}>
            <mesh geometry={deckGeo} material={FLAT} />
            {!answered && (
              <group ref={handset} position={[-0.08, 0.034, 0]}>
                <mesh geometry={handsetGeo} material={FLAT} />
              </group>
            )}
            {/* 鳴って いる ときの 赤い 光 */}
            <mesh position={[0.106, 0.016, -0.072]}>
              <sphereGeometry args={[0.011, 12, 8]} />
              <meshBasicMaterial ref={lamp} color="#5a2222" />
            </mesh>
            {/* 画面: かけて きた 人の 番号（濃い 地に 白い 字） */}
            <CanvasPanel
              width={0.122}
              height={0.054}
              ppm={3000}
              position={[0.035, 0.0145, -0.06]}
              rotation={[-Math.PI / 2, 0, 0]}
              emissive
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#0e5e5a";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#ffffff";
                ctx.textAlign = "center";
                ctx.font = `800 ${h * 0.3}px ${FONT_FAMILY}`;
                ctx.fillText("Aoba", w / 2, h * 0.38);
                ctx.font = `800 ${h * 0.3}px ${FONT_FAMILY}`;
                ctx.fillText(CALLER_NO, w / 2, h * 0.8);
                ctx.textAlign = "left";
              }}
            />
          </group>
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[0.45, 0.3, 0.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* 会議室A の 戸の「会議中」の 札（ヘンディさんが もどると はずす） */}
      {!back && (
        <CanvasPanel
          width={0.7}
          height={0.34}
          ppm={500}
          position={[DENWA_DOOR_A_X, 1.62, -4.89]}
          fontText={plate}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#a83f45";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(3, h * 0.04);
            ctx.strokeRect(5, 5, w - 10, h - 10);
            drawRuby(ctx, plate, w / 2, h * 0.56, {
              size: h * 0.3,
              color: "#ffffff",
              align: "center",
            });
            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.font = `800 ${h * 0.2}px ${FONT_FAMILY}`;
            ctx.fillText(`〜 ${MEETING_END}`, w / 2, h * 0.85);
            ctx.textAlign = "left";
          }}
        />
      )}

      {/* ヘンディさんの 机（伝言メモを 置く 所） */}
      <Interactable
        id="hendy-desk"
        approach={[DENWA_HENDY_DESK_X + 0.15, 1.75]}
        marker={[DENWA_HENDY_DESK_X, 1.2, 0.55]}
        disabled={!showDesk}
      >
        <mesh position={[DENWA_HENDY_DESK_X, 0.9, 0.45]}>
          <boxGeometry args={[1.2, 0.45, 0.75]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 置いた 伝言メモ（ピンクの 紙。学生が 書いた 字が そのまま 出る） */}
      {(placed || back) && (
        <CanvasPanel
          width={0.36}
          height={0.26}
          ppm={1300}
          position={DENWA_MEMO}
          rotation={[-Math.PI / 2, 0, 0.1]}
          fontText={memoFont}
          deps={[memoFont]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fff3f5";
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#e8889a";
            ctx.fillRect(0, 0, w, h * 0.09);
            drawRuby(ctx, memoTitle, w * 0.06, h * 0.27, { size: h * 0.1, color: "#a33a52" });
            drawRuby(ctx, memoTo, w * 0.94, h * 0.27, {
              size: h * 0.08,
              color: "#1f2328",
              align: "right",
            });
            ctx.strokeStyle = "#e8a7b3";
            ctx.lineWidth = 2;
            for (let i = 0; i < 4; i += 1) {
              const y = h * (0.47 + i * 0.15);
              ctx.beginPath();
              ctx.moveTo(w * 0.05, y);
              ctx.lineTo(w * 0.95, y);
              ctx.stroke();
              const line = memoLines[i];
              if (line)
                drawRuby(ctx, line, w * 0.07, y - h * 0.025, { size: h * 0.075, color: "#1f2328" });
            }
            // 「済」の 代わりの 小さい 印（クリップ）
            ctx.fillStyle = "#9aa3ad";
            roundRect(ctx, w * 0.82, -h * 0.02, w * 0.06, h * 0.16, w * 0.02);
            ctx.fill();
          }}
        />
      )}

      {/* 日本の なぜ？（電話の 横・会議中の 札の 横） */}
      <WhySpot
        why="denwa-3call"
        position={[DENWA_PHONE[0] + 0.35, 0.85, DENWA_PHONE[2]]}
        size={[0.25, 0.25, 0.25]}
      />
      <WhySpot
        why="denwa-uchi-san"
        position={[DENWA_DOOR_A_X - 0.85, 1.6, -4.8]}
        size={[0.3, 0.3, 0.2]}
      />
    </>
  );
}
