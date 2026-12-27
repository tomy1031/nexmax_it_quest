import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DENGON_CALLS, OUT_CALL } from "@/lib/denwa-call";
import { DENGON_MEMOS, useDengonMemo } from "@/lib/dengon";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import {
  DENWA_BOARD,
  DENWA_DOOR_A_X,
  DENWA_HENDY_DESK_X,
  DENWA_MEMO,
  DENWA_PHONE,
  TORITSUGI_CARD,
} from "@/stages/stage2/denwa-shots";
import { applyToritsugiFx, toritsugiAt, useToritsugiScene } from "@/stages/stage2/toritsugi-state";
import { onFx } from "@/stages/events";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 会社の 電話（ステージ id "denwa"。docs/design/09_チケットと朝礼.md §11）だけで オフィスに 足す 物。
 * 自分の 席の 電話（鳴って いる 間は 赤い 光が 点めつして、受話器が ふるえる。画面に かけて きた 番号）・
 * 会議室A の 戸の「会議中」の 札・ヘンディさんの 机（伝言メモを 置く 所）・「日本の なぜ？」2つ。
 * 進むのに 要る 字（会議中・11:00・番号）は 3D の 中にも 置く。クリックは どれも Interactable。
 */

const MEMO = DENGON_MEMOS[0]!;
/** 電話の 画面に 出る 番号（伝言メモの 正しい 番号と 同じ。数字だけ）。 */
const CALLER_NO = MEMO.call.join("").match(/\d{2,4}-\d{3,4}-\d{3,4}/)?.[0] ?? "";
/** 上級（denwa-adv）の 電話と 伝言メモ（docs/design/09_チケットと朝礼.md §11-7）。 */
const ADV_CALL = DENGON_CALLS[0];
const ADV_MEMO = DENGON_MEMOS.find((m) => m.noCrib) ?? MEMO;
/** 上級: ヘンディさんが もどる 時間（行き先 ボード。台本の「5時」と 同じ）。 */
const ADV_BACK = "17:00";
/** 会議が 終わる 時間（3D の 札。台本の「11時。会議が 終わりました。」と 同じ）。 */
const MEETING_END = "11:00";

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/**
 * adv: 上級（denwa-adv）。会議中の 札の 代わりに、ヘンディさんの 机に 行き先 ボード（外出・17:00 もどり）。
 * 電話の 画面には、店の 電話の 番号だけ（折り返しの 携帯の 番号は 電話で 聞く）。
 * toritsugi: 2日目の 朝の 電話の 取り次ぎ（docs/design/12_1日目の流れ.md §1-10-1）。会議中の 札の 代わりに、
 * 電話の 横の「電話の ことば」の 札と、保留（オレンジの 光・受話器を 置く・保留の 音楽・「保留中」の 札）。電話は 3回 押す（出る・保留・もどる）。
 */
export function DenwaParts({
  adv = false,
  toritsugi = false,
}: {
  adv?: boolean;
  toritsugi?: boolean;
}) {
  const sectionId = usePlay((s) => s.sectionId);
  const phoneOn = useWaiting("phone");
  const showDesk = useWaiting("hendy-desk");
  const showBoard = useWaiting("ikisaki");
  const back = sectionId === "s03-modoru";
  // 上級の 次の 日: 自分から かける（電話は 鳴らない。きのうの 行き先 ボードと 伝言メモは もう 無い）
  const callOut = adv && sectionId === "s04-orikaeshi";
  const showPrep = useWaiting("orikaeshi-memo");
  const hold = useToritsugiScene((s) => s.hold) && toritsugi;

  // 取り次ぎ: 場面の はじめの 様子（とちゅうから 始めた ときは もう 終わった fx を 当てる）
  useEffect(() => {
    if (!toritsugi) return;
    useToritsugiScene.setState(toritsugiAt(usePlay.getState().sectionId));
    const off = onFx((id) => useToritsugiScene.setState((st) => applyToritsugiFx(st, id)));
    return () => {
      off();
      useToritsugiScene.setState(toritsugiAt(""));
    };
  }, [toritsugi]);
  const memo = adv ? ADV_MEMO : MEMO;
  const callerNo = adv ? (ADV_CALL?.callerNo ?? "") : CALLER_NO;

  // 電話を 取った あとは、受話器を 耳に 当てた ことに して 台から 外す。番号は 画面に 残す
  const [answeredIn, setAnsweredIn] = useState("");
  const answered = callOut ? answeredIn === sectionId : answeredIn !== "";
  const [placed, setPlaced] = useState(false);
  // 鳴るのは 出る 前だけ（取り次ぎでは 保留の あとにも 電話を 押す）
  const ringing = phoneOn && !answered && !callOut;
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === "click:phone") setAnsweredIn(usePlay.getState().sectionId);
        // 取り次ぎでは 席を 見る だけ（メモは 置かない）
        if (name === "click:hendy-desk" && !toritsugi) setPlaced(true);
      }),
    [toritsugi],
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
        box(0.24, 0.035, 0.21, "#3a3f47", { pos: [0, 0.0175, 0] }),
        box(0.22, 0.03, 0.16, "#30343b", { pos: [0, 0.045, -0.015] }),
      ]),
    [],
  );
  const deckGeo = useMemo(
    () =>
      merge([
        box(0.24, 0.02, 0.2, "#454b55", { pos: [0, 0, 0] }),
        // 受話器を 置く くぼみ（左）
        box(0.075, 0.012, 0.2, "#2a2e35", { pos: [-0.08, 0.012, 0] }),
        // 画面の ふち
        box(0.13, 0.006, 0.062, "#23272d", { pos: [0.035, 0.011, -0.06] }),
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
        box(0.055, 0.03, 0.2, "#50565f", { pos: [0, 0, 0] }),
        box(0.065, 0.04, 0.055, "#50565f", { pos: [0, 0.004, -0.075] }),
        box(0.065, 0.04, 0.055, "#50565f", { pos: [0, 0.004, 0.075] }),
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

  // 保留の 間は、保留の 音楽を くり返す（場面を 出ると 止まる）
  useEffect(() => {
    if (!hold) return;
    playSfx("hold");
    const id = window.setInterval(() => playSfx("hold"), 4200);
    return () => window.clearInterval(id);
  }, [hold]);

  // 赤い 光の 点めつ（鳴って いる）・オレンジの ゆっくりした 点めつ（保留中）と、受話器の ふるえ
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  const handset = useRef<THREE.Group>(null);
  useFrame((s) => {
    const on = ringing && Math.floor(s.clock.elapsedTime * 4) % 2 === 0;
    const holdOn = hold && Math.floor(s.clock.elapsedTime * 1.5) % 2 === 0;
    if (lamp.current) lamp.current.color.set(on ? "#ff3b3b" : holdOn ? "#ffa31a" : "#5a2222");
    if (handset.current)
      handset.current.rotation.z = ringing ? Math.sin(s.clock.elapsedTime * 60) * 0.05 : 0;
  });

  const plate = t("denwa.meetingPlate");
  const memoTexts = useDengonMemo((s) => s.texts);
  const memoTitle = memo.title;
  const memoTo = t("denwa.memoTo", { who: memo.to });
  const board = [
    t("denwaAdv.board"),
    t("denwaAdv.boardOut"),
    t("denwaAdv.boardBack"),
    t("denwaAdv.boardName"),
  ];
  const memoFields = memoTexts
    ? [memoTexts.dare, memoTexts.ken, memoTexts.bango, memoTexts.jikan]
    : [];
  // 「何が どう 変わるか」が ある メモは、書いて いない 欄を つめる
  const memoLines = memoTexts?.kawari
    ? [...memoFields, memoTexts.kawari].filter(Boolean)
    : memoFields;
  // 罫線は 4本（5つ 全部 書いた ときだけ 5本）
  const memoRows = Math.max(4, memoLines.length);
  const memoFont = [memoTitle, memoTo, ...memoLines].join("");

  return (
    <>
      {/* 自分の 席の 電話 */}
      <Interactable
        id="phone"
        approach={[DENWA_PHONE[0] - 0.1, 1.65]}
        marker={[DENWA_PHONE[0], 1.2, DENWA_PHONE[2]]}
        disabled={!phoneOn}
      >
        <group position={DENWA_PHONE} rotation={[0, -0.25, 0]}>
          <mesh geometry={baseGeo} material={FLAT} />
          {/* 手前に かたむいた 上の 板（奥が 高い） */}
          <group position={[0, 0.07, 0]} rotation={[0.2, 0, 0]}>
            <mesh geometry={deckGeo} material={FLAT} />
            {(!answered || hold) && (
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
              deps={[callOut]}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#14324a";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#ffffff";
                ctx.textAlign = "center";
                ctx.font = `800 ${h * 0.3}px ${FONT_FAMILY}`;
                // 上級は 登録の ない 番号（だれからかは 電話で 聞く）
                ctx.fillText(adv ? "TEL" : "Aoba", w / 2, h * 0.38);
                ctx.font = `800 ${h * 0.3}px ${FONT_FAMILY}`;
                ctx.fillText(callOut ? "14:00" : callerNo, w / 2, h * 0.8);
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

      {/* 取り次ぎ: 電話の 横の「電話の ことば」の 札・保留中の 札 */}
      {toritsugi && <ToritsugiCard />}
      {hold && (
        <CanvasPanel
          width={0.26}
          height={0.09}
          ppm={1200}
          position={[DENWA_PHONE[0], 0.98, DENWA_PHONE[2] - 0.05]}
          fontText={t("toritsugi.hold")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#b86a00";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(3, h * 0.05);
            ctx.strokeRect(4, 4, w - 8, h - 8);
            drawRuby(ctx, `⏸ ${t("toritsugi.hold")}`, w / 2, h * 0.8, {
              size: h * 0.42,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      )}

      {/* 会議室A の 戸の「会議中」の 札（ヘンディさんが もどると はずす） */}
      {!back && !adv && !toritsugi && (
        <CanvasPanel
          width={0.7}
          height={0.34}
          ppm={500}
          position={[DENWA_DOOR_A_X, 1.62, -4.89]}
          fontText={plate}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#8f2d2d";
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

      {/* 上級: ヘンディさんの 机の 行き先 ボード（外出・17:00 もどり。濃い 字は 白い 地に 黒。もどると しまう） */}
      {adv && !back && !callOut && (
        <Interactable
          id="ikisaki"
          approach={[DENWA_HENDY_DESK_X + 0.15, 1.75]}
          marker={[DENWA_BOARD[0], 1.25, DENWA_BOARD[2]]}
          disabled={!showBoard}
        >
          <group position={DENWA_BOARD} rotation={[-0.12, 0.18, 0]}>
            {/* 台と 足（書類の 山に かくれない ように、少し 高く する） */}
            <mesh position={[0, -0.075, -0.03]}>
              <boxGeometry args={[0.2, 0.012, 0.09]} />
              <meshStandardMaterial color="#8a8f98" />
            </mesh>
            <mesh position={[0, -0.035, -0.02]}>
              <boxGeometry args={[0.03, 0.08, 0.02]} />
              <meshStandardMaterial color="#8a8f98" />
            </mesh>
            <mesh position={[0, 0.125, -0.012]}>
              <boxGeometry args={[0.38, 0.25, 0.014]} />
              <meshStandardMaterial color="#c4c9d0" />
            </mesh>
            <CanvasPanel
              width={0.36}
              height={0.23}
              ppm={1500}
              position={[0, 0.125, -0.004]}
              fontText={board.join("")}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                // 見出しの 帯（濃い 地に 白い 字）
                ctx.fillStyle = "#1d3557";
                ctx.fillRect(0, 0, w, h * 0.3);
                drawRuby(ctx, board[0]!, w / 2, h * 0.24, {
                  size: h * 0.14,
                  color: "#ffffff",
                  align: "center",
                });
                // ヘンディ ｜ 外出（赤い 磁石）｜ 17:00 もどり
                drawRuby(ctx, board[3]!, w * 0.05, h * 0.64, { size: h * 0.14, color: "#1f2328" });
                ctx.fillStyle = "#c0392b";
                ctx.beginPath();
                ctx.arc(w * 0.44, h * 0.55, h * 0.07, 0, Math.PI * 2);
                ctx.fill();
                drawRuby(ctx, board[1]!, w * 0.53, h * 0.64, { size: h * 0.15, color: "#b03a2e" });
                ctx.strokeStyle = "#d0d7de";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(w * 0.04, h * 0.72);
                ctx.lineTo(w * 0.96, h * 0.72);
                ctx.stroke();
                ctx.fillStyle = "#1f2328";
                ctx.font = `800 ${h * 0.13}px ${FONT_FAMILY}`;
                ctx.fillText(ADV_BACK, w * 0.18, h * 0.93);
                drawRuby(ctx, board[2]!, w * 0.55, h * 0.93, { size: h * 0.12, color: "#1f2328" });
              }}
            />
          </group>
        </Interactable>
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
      {(placed || back) && !callOut && (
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
            for (let i = 0; i < memoRows; i += 1) {
              const y = h * (0.47 + i * (0.45 / (memoRows - 1)));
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

      {/* 上級の 次の 日: 電話の 左の「折り返しの メモ」（番号・用件・答え） */}
      {callOut && OUT_CALL?.prep && (
        <Interactable
          id="orikaeshi-memo"
          approach={[TORITSUGI_CARD[0], 1.65]}
          marker={[TORITSUGI_CARD[0], 1.25, TORITSUGI_CARD[2]]}
          disabled={!showPrep}
        >
          <PrepCard title={OUT_CALL.prep.title} lines={OUT_CALL.prep.lines} />
        </Interactable>
      )}

      {/* 日本の なぜ？（上級は 電話の 横に「復唱」だけ。初級で 見た 説明は 出さない） */}
      {adv && (
        <WhySpot
          why="denwa-fukusho"
          position={[DENWA_PHONE[0] + 0.35, 0.85, DENWA_PHONE[2]]}
          size={[0.25, 0.25, 0.25]}
        />
      )}
      {/* 日本の なぜ？（取り次ぎ: 電話の 横に「保留」） */}
      {toritsugi && (
        <WhySpot
          why="toritsugi-horyu"
          position={[DENWA_PHONE[0] + 0.35, 0.85, DENWA_PHONE[2]]}
          size={[0.25, 0.25, 0.25]}
        />
      )}
      {/* 日本の なぜ？（電話の 横: 出る 前は「3コール」、保留を 押した あとの 場面は「保留」。会議中の 札の 横） */}
      {!adv && !toritsugi && (
        <>
          <WhySpot
            key={sectionId === "s02-denwa" ? "denwa-3call" : "toritsugi-horyu"}
            why={sectionId === "s02-denwa" ? "denwa-3call" : "toritsugi-horyu"}
            position={[DENWA_PHONE[0] + 0.35, 0.85, DENWA_PHONE[2]]}
            size={[0.25, 0.25, 0.25]}
          />
          <WhySpot
            why="denwa-uchi-san"
            position={[DENWA_DOOR_A_X - 0.85, 1.6, -4.8]}
            size={[0.3, 0.3, 0.2]}
          />
        </>
      )}
    </>
  );
}

/** 上級: 電話の 左に 立てた「折り返しの メモ」（ヘンディさんが 書いた。薄い 黄色の 紙に 濃い 字）。 */
function PrepCard({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <group position={TORITSUGI_CARD} rotation={[-0.25, 0.35, 0]}>
      <mesh position={[0, 0, -0.006]}>
        <boxGeometry args={[0.36, 0.25, 0.008]} />
        <meshStandardMaterial color="#8a6a2f" />
      </mesh>
      <CanvasPanel
        width={0.34}
        height={0.23}
        ppm={2000}
        position={[0, 0, 0]}
        fontText={[title, ...lines].join("")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffbe8";
          ctx.fillRect(0, 0, w, h);
          // 見出しの 帯（濃い 地に 白い 字）
          ctx.fillStyle = "#5b4a8b";
          ctx.fillRect(0, 0, w, h * 0.22);
          drawRuby(ctx, title, w / 2, h * 0.185, {
            size: h * 0.095,
            color: "#ffffff",
            align: "center",
          });
          lines.forEach((text, i) =>
            drawRuby(ctx, text, w * 0.05, h * (0.4 + i * 0.185), {
              size: h * 0.085,
              color: "#1f2328",
            }),
          );
        }}
      />
    </group>
  );
}

/** 取り次ぎ: 電話の 左に 立てた「電話の ことば」の 札（白い 地に 濃い 字。4つの 決まった 言い方と 絵）。 */
function ToritsugiCard() {
  const title = t("toritsugi.card");
  const lines = [
    ["📞", t("toritsugi.card1")],
    ["⏸", t("toritsugi.card2")],
    ["🚶", t("toritsugi.card3")],
    ["🔁", t("toritsugi.card4")],
  ] as const;
  return (
    <group position={TORITSUGI_CARD} rotation={[-0.25, 0.35, 0]}>
      <mesh position={[0, 0, -0.006]}>
        <boxGeometry args={[0.36, 0.25, 0.008]} />
        <meshStandardMaterial color="#2a9d8f" />
      </mesh>
      <CanvasPanel
        width={0.34}
        height={0.23}
        ppm={2000}
        position={[0, 0, 0]}
        fontText={[title, ...lines.map((l) => l[1])].join("")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          // 見出しの 帯（濃い 地に 白い 字）
          ctx.fillStyle = "#1f6f66";
          ctx.fillRect(0, 0, w, h * 0.22);
          drawRuby(ctx, title, w / 2, h * 0.185, {
            size: h * 0.095,
            color: "#ffffff",
            align: "center",
          });
          lines.forEach(([icon, text], i) => {
            const y = h * (0.395 + i * 0.185);
            ctx.font = `${h * 0.08}px ${FONT_FAMILY}`;
            ctx.textAlign = "left";
            ctx.fillText(icon, w * 0.03, y);
            drawRuby(ctx, text, w * 0.13, y, { size: h * 0.068, color: "#1f2328" });
          });
          ctx.textAlign = "left";
        }}
      />
    </group>
  );
}
