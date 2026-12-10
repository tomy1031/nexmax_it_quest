import { Suspense, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { ROWS, SEATS } from "@/stages/stage2/meeting-seats";
import { SES_BOARD_POS, SES_MONITOR_POS, type SesState } from "@/stages/stage2/ses-meeting-state";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";

/**
 * 会議室A に、SES の ステージ（skillsheet）の ときだけ 足す 物（docs/design/12_スキルシートと面接.md §4・§10）。
 * りささん・奥田さんが 戸から 入る（risa-enter・okuda-enter）・かべの モニターの SES の 図（V1・V2）・
 * テーブルの スキルシートの 紙と はんこ（sheet-paper・sheet-stamp。V4）・「お客さま」の 札（role-plate-on/off。V5）・
 * ホワイトボードの 4枚の カード（board-cards・board-card-1〜4。V6）・テーブルの ノートパソコン（target laptop）。
 * ほかの ステージの 会議室（Aoba の ステージ3 など）の 見た目は 変えない（MeetingRoomScene が stageId で 分ける）。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
function lookOf(id: string): AvatarConfig {
  const look = LOOKS.find((c) => c.id === id)?.look;
  return { ...DEFAULT_AVATAR, ...look, bag: false, bagStyle: "none" } as AvatarConfig;
}
const RISA = lookOf("risa");
const OKUDA = lookOf("okuda");

const DOOR: V3 = [-3.0, 0, 3.3];
/** りささん: 戸から 入って ここで おじぎ → 山本社長の 席（ヘンディさんの 向かい）に すわる。 */
const RISA_STAND: V3 = [-1.9, 0, 2.4];
const RISA_SEAT = SEATS.yamamoto!;
/** 奥田さん: 戸から 入って 手を ふる → 自分の 向かいの 席に すわる。 */
const OKUDA_STAND: V3 = [-1.7, 0, 1.6];
const OKUDA_SEAT = SEATS.team1!;

/** テーブルの 紙（りささんが 置く。自分の 席と りささんの 間）。 */
const SHEET_POS: V3 = [0, 0.738, ROWS[1]!];
/** 自分の 前の ノートパソコン（画面は 自分の 方＝+x を 向く）。 */
const LAPTOP_POS: V3 = [0.34, 0.736, ROWS[2]!];
/** りささんの 前の 札。 */
const PLATE_POS: V3 = [-0.32, 0.74, ROWS[0]!];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 会議室の SES の 物（人・紙・札・ノートパソコン）。 */
export function SesMeetingParts({ state }: { state: SesState }) {
  const sectionId = usePlay((s) => s.sectionId);
  const line = usePlay((s) => s.line);
  const showLaptop = useWaiting("laptop");
  // s02 の はじめは 戸から 入って くる。あとの 場面では はじめから すわって いる
  const walkIn = sectionId === "s02-ses";
  return (
    <>
      {state.risa && (
        <Visitor
          look={RISA}
          stand={RISA_STAND}
          seat={RISA_SEAT}
          greet="bow"
          walkIn={walkIn}
          talking={line?.who === "risa"}
        />
      )}
      {state.okuda && (
        <Visitor
          look={OKUDA}
          stand={OKUDA_STAND}
          seat={OKUDA_SEAT}
          greet="wave"
          walkIn={walkIn}
          talking={line?.who === "okuda"}
        />
      )}

      {state.paper && <SheetPaper stamp={state.stamp} />}
      {state.plate && <RolePlate />}

      {/* 自分の 前の ノートパソコン（スキルシートを 書く） */}
      <Interactable
        id="laptop"
        marker={[LAPTOP_POS[0], 1.15, LAPTOP_POS[2]]}
        disabled={!showLaptop}
      >
        <group position={LAPTOP_POS} rotation={[0, Math.PI / 2, 0]}>
          <Prop url="home/laptop" position={[0, 0, 0]} />
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[0.4, 0.26, 0.32]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
    </>
  );
}

/** 戸から 入って、あいさつ（おじぎ・手を ふる）を してから 席に すわる 人。 */
function Visitor({
  look,
  stand,
  seat,
  greet,
  walkIn,
  talking,
}: {
  look: AvatarConfig;
  stand: V3;
  seat: { pos: V3; yaw: number };
  greet: ChibiMotion;
  walkIn: boolean;
  talking: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const [phase, setPhase] = useState<"walk" | "greet" | "seated">(walkIn ? "walk" : "seated");
  const dir = Math.atan2(stand[0] - DOOR[0], stand[2] - DOOR[2]);
  useFrame((s) => {
    const g = ref.current;
    if (!g || phase === "seated") return;
    t0.current ??= s.clock.elapsedTime;
    const el = s.clock.elapsedTime - t0.current;
    const k = Math.min(1, el / 1.8);
    g.position.set(DOOR[0] + (stand[0] - DOOR[0]) * k, 0, DOOR[2] + (stand[2] - DOOR[2]) * k);
    // 着いたら 右（自分が いる 方）を 向く
    g.rotation.y = k < 1 ? dir : Math.PI / 2;
    if (k >= 1 && phase === "walk") setPhase("greet");
    if (el > 3.6 && phase === "greet") setPhase("seated");
  });
  const body = (motion: ChibiMotion, seated: boolean) => (
    <Suspense fallback={null}>
      <Chibi config={look} motion={motion} seated={seated} expression="happy" />
    </Suspense>
  );
  if (phase === "seated")
    return (
      <group position={seat.pos}>
        <group rotation={[0, seat.yaw, 0]}>{body(talking ? "talking" : "idle", true)}</group>
      </group>
    );
  return (
    <group ref={ref} position={DOOR}>
      {body(phase === "walk" ? "walk" : talking ? "talking" : greet, false)}
    </group>
  );
}

/** テーブルの スキルシートの 紙（V4。はんこは「OK」）。 */
function SheetPaper({ stamp }: { stamp: boolean }) {
  return (
    <CanvasPanel
      width={0.3}
      height={0.42}
      ppm={900}
      position={SHEET_POS}
      rotation={[-Math.PI / 2, 0, Math.PI / 2]}
      fontText={t("sheet.title")}
      deps={[stamp]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffefa";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#d9cbb3";
        ctx.lineWidth = w * 0.015;
        ctx.strokeRect(0, 0, w, h);
        drawRuby(ctx, t("sheet.title"), w / 2, h * 0.12, {
          size: h * 0.07,
          color: "#3b2c23",
          align: "center",
        });
        // 顔の 四角と 4つの 欄（線だけ）
        ctx.fillStyle = "#e6f4fb";
        ctx.fillRect(w * 0.08, h * 0.17, w * 0.26, w * 0.26);
        const heads = ["#2f5d50", "#c47a14", "#3d5a8a", "#8a4f7d"];
        heads.forEach((c, i) => {
          const y = h * (0.42 + i * 0.14);
          ctx.fillStyle = c;
          ctx.fillRect(w * 0.08, y, w * 0.22, h * 0.03);
          ctx.fillStyle = "#e3ddd2";
          ctx.fillRect(w * 0.08, y + h * 0.05, w * 0.84, h * 0.012);
          ctx.fillRect(w * 0.08, y + h * 0.08, w * 0.6, h * 0.012);
        });
        if (stamp) {
          ctx.save();
          ctx.translate(w * 0.75, h * 0.24);
          ctx.rotate(-0.2);
          ctx.strokeStyle = "#d23b3b";
          ctx.lineWidth = w * 0.025;
          ctx.beginPath();
          ctx.arc(0, 0, w * 0.15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#d23b3b";
          ctx.font = `900 ${w * 0.13}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("OK", 0, 0);
          ctx.restore();
        }
      }}
    />
  );
}

/** りささんの 前の「お客さま」の 札（V5）。白い 字（濃い 色の 地）。 */
function RolePlate() {
  return (
    <group position={PLATE_POS} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.07, 0]}>
        <boxGeometry args={[0.36, 0.14, 0.02]} />
        <meshStandardMaterial color="#3d5a8a" />
      </mesh>
      <CanvasPanel
        width={0.34}
        height={0.12}
        ppm={900}
        position={[0, 0.07, 0.012]}
        fontText={t("ses.rolePlate")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3d5a8a";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("ses.rolePlate"), w / 2, h * 0.82, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** かべの モニター（V1: SES の 図の 3コマ・V2: ネオンモール）。0 = まだ 何も 出して いない（会社の 名前）。 */
export function SesMonitor({ frame }: { frame: SesState["monitor"] }) {
  const showMonitor = useWaiting("monitor");
  return (
    <Interactable
      id="monitor"
      marker={[SES_MONITOR_POS[0], SES_MONITOR_POS[1] + 0.65, SES_MONITOR_POS[2] + 0.1]}
      disabled={!showMonitor}
    >
      <group position={SES_MONITOR_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[1.62, 0.96, 0.05]} />
          <meshStandardMaterial color="#2a2f38" />
        </mesh>
        <CanvasPanel
          width={1.5}
          height={0.85}
          emissive
          deps={[frame]}
          fontText={t("ses.monitorUs") + t("ses.monitorClient") + t("ses.neonSign")}
          draw={(ctx, w, h) => (frame === 4 ? drawNeon(ctx, w, h) : drawSes(ctx, w, h, frame))}
        />
      </group>
    </Interactable>
  );
}

/** 人の 形（頭と 体）。 */
function person(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y - s * 1.6, s * 0.45, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, x - s * 0.5, y - s * 1.05, s, s * 1.05, s * 0.3);
  ctx.fill();
}

/** V1: 左に 低い ビル「ネクストメイク」、右に 高い ビル「お客さまの 会社」。人が 左から 右へ。3コマ目は 2人。 */
function drawSes(ctx: CanvasRenderingContext2D, w: number, h: number, frame: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#cfe9fb");
  g.addColorStop(1, "#eef8ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const ground = h * 0.78;
  ctx.fillStyle = "#b9dcb0";
  ctx.fillRect(0, ground, w, h - ground);
  // 左の 低い ビル
  ctx.fillStyle = "#f2a65a";
  ctx.fillRect(w * 0.08, ground - h * 0.3, w * 0.24, h * 0.3);
  // 右の 高い ビル
  ctx.fillStyle = "#3d5a8a";
  ctx.fillRect(w * 0.66, ground - h * 0.62, w * 0.24, h * 0.62);
  ctx.fillStyle = "#ffffff";
  for (let r = 0; r < 5; r += 1)
    for (let c = 0; c < 3; c += 1)
      ctx.fillRect(w * (0.69 + c * 0.07), ground - h * (0.56 - r * 0.1), w * 0.04, h * 0.05);
  for (let c = 0; c < 3; c += 1)
    ctx.fillRect(w * (0.11 + c * 0.07), ground - h * 0.24, w * 0.04, h * 0.06);
  // 名前（濃い 色の 札に 白い 字）
  const tag = (text: string, x: number, color: string) => {
    ctx.fillStyle = color;
    roundRect(ctx, x - w * 0.15, h * 0.04, w * 0.3, h * 0.17, h * 0.03);
    ctx.fill();
    drawRuby(ctx, text, x, h * 0.17, { size: h * 0.07, color: "#ffffff", align: "center" });
  };
  tag(t("ses.monitorUs"), w * 0.2, "#c46a1c");
  tag(t("ses.monitorClient"), w * 0.78, "#2c4570");
  if (frame === 0) return;
  // 人（1コマ目: 左の ビルの 前・2コマ目: 右の ビルの 前・3コマ目: 2人）
  const s = h * 0.06;
  const at = frame === 1 ? w * 0.2 : w * 0.56;
  if (frame >= 2) {
    // 歩いた 道（点線の 矢印）
    ctx.strokeStyle = "#5b6b7d";
    ctx.lineWidth = h * 0.012;
    ctx.setLineDash([h * 0.03, h * 0.025]);
    ctx.beginPath();
    ctx.moveTo(w * 0.34, ground - s * 0.6);
    ctx.lineTo(w * 0.5, ground - s * 0.6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, ground - s * 0.6);
    ctx.lineTo(w * 0.48, ground - s * 0.9);
    ctx.moveTo(w * 0.5, ground - s * 0.6);
    ctx.lineTo(w * 0.48, ground - s * 0.3);
    ctx.stroke();
  }
  person(ctx, at, ground, s, "#1f9b6c");
  if (frame >= 3) person(ctx, at - s * 1.5, ground, s * 1.05, "#2E4034");
}

/** V2: ネオンモール（大きな 店と 高い ビル・看板）。本物の 会社の ロゴ・色は まねない。 */
function drawNeon(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#ffe7f0");
  g.addColorStop(1, "#e8f7f2");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const ground = h * 0.84;
  ctx.fillStyle = "#cfe8c6";
  ctx.fillRect(0, ground, w, h - ground);
  // 高い ビル
  ctx.fillStyle = "#7fb8d8";
  ctx.fillRect(w * 0.7, ground - h * 0.66, w * 0.18, h * 0.66);
  ctx.fillStyle = "#e9f6ff";
  for (let r = 0; r < 6; r += 1)
    for (let c = 0; c < 2; c += 1)
      ctx.fillRect(w * (0.73 + c * 0.07), ground - h * (0.6 - r * 0.09), w * 0.04, h * 0.05);
  // 大きな 店（横に 長い 建物と 入口）
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(w * 0.06, ground - h * 0.34, w * 0.6, h * 0.34);
  ctx.fillStyle = "#7cd3b8";
  ctx.fillRect(w * 0.06, ground - h * 0.4, w * 0.6, h * 0.07);
  ctx.fillStyle = "#bfe6f7";
  ctx.fillRect(w * 0.3, ground - h * 0.18, w * 0.12, h * 0.18);
  // 看板（濃い 色の 地に 白い 字）
  ctx.fillStyle = "#e0567f";
  roundRect(ctx, w * 0.14, h * 0.08, w * 0.44, h * 0.2, h * 0.04);
  ctx.fill();
  drawRuby(ctx, t("ses.neonSign"), w * 0.36, h * 0.23, {
    size: h * 0.1,
    color: "#ffffff",
    align: "center",
  });
}

const BOARD_CARDS = [
  { icon: "🙋", key: "ses.card1" },
  { icon: "💼", key: "ses.card2" },
  { icon: "❓", key: "ses.card3" },
  { icon: "💬", key: "ses.card4" },
] as const;

/** V6: ホワイトボードの 4枚の カード（上から 順に）。説明して いる カードが 光る。 */
export function SesBoard({ cards, card }: { cards: boolean; card: number }) {
  const showBoard = useWaiting("whiteboard");
  return (
    <Interactable
      id="whiteboard"
      marker={[SES_BOARD_POS[0], SES_BOARD_POS[1] + 0.85, SES_BOARD_POS[2] + 0.1]}
      disabled={!showBoard}
    >
      <group position={SES_BOARD_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[2.5, 1.3, 0.05]} />
          <meshStandardMaterial color="#b8bec7" />
        </mesh>
        <CanvasPanel
          width={2.4}
          height={1.2}
          ppm={360}
          deps={[cards, card]}
          fontText={BOARD_CARDS.map((c) => t(c.key)).join("")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fbfcfd";
            ctx.fillRect(0, 0, w, h);
            if (!cards) return;
            BOARD_CARDS.forEach((c, i) => {
              const on = card === i + 1;
              const y = h * (0.05 + i * 0.235);
              const x = w * 0.22;
              const cw = w * 0.56;
              const ch = h * 0.2;
              if (on) {
                ctx.fillStyle = "#ffd166";
                roundRect(
                  ctx,
                  x - w * 0.012,
                  y - h * 0.02,
                  cw + w * 0.024,
                  ch + h * 0.04,
                  h * 0.05,
                );
                ctx.fill();
              }
              ctx.fillStyle = on ? "#c46a1c" : "#2f5d50";
              roundRect(ctx, x, y, cw, ch, h * 0.04);
              ctx.fill();
              ctx.font = `${h * 0.12}px sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(c.icon, x + cw * 0.12, y + ch * 0.55);
              ctx.textBaseline = "alphabetic";
              drawRuby(ctx, t(c.key), x + cw * 0.58, y + ch * 0.82, {
                size: h * 0.085,
                color: "#ffffff",
                align: "center",
              });
            });
          }}
        />
      </group>
    </Interactable>
  );
}
