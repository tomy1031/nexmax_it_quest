import { Suspense, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, measureRuby, roundRect } from "@/factory/text-canvas";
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
 * ホワイトボードの 4枚の カード（board-cards・board-card-1〜4。V6）・テーブルの ノートパソコン（target laptop）・
 * モニターの 時間の 図（time-monitor-1〜3。V13。遅刻を しない）。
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
      // key を 分けないと、歩いた ときの 向き（rotation）が 残って、すわった あと 横を 向く
      <group key="seated" position={seat.pos}>
        <group rotation={[0, seat.yaw, 0]}>{body(talking ? "talking" : "idle", true)}</group>
      </group>
    );
  return (
    <group key="walking" ref={ref} position={DOOR}>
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

/**
 * 役の 札（V5。りささんの 前の「お客さま」）。白い 字（濃い 色の 地）。気づきやすい ように 大きめ（前の 1.5倍）。
 * ミーティングと 社内コンペの 練習でも 使う（「森本さん」「沢田部長」「社長」。docs/design/24 §11）。
 */
export function RolePlate({ text = t("ses.rolePlate") }: { text?: string }) {
  return (
    <group position={PLATE_POS} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.105, 0]}>
        <boxGeometry args={[0.54, 0.21, 0.025]} />
        <meshStandardMaterial color="#3d5a8a" />
      </mesh>
      <CanvasPanel
        width={0.51}
        height={0.18}
        ppm={700}
        position={[0, 0.105, 0.014]}
        deps={[text]}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3d5a8a";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, text, w / 2, h * 0.82, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** かべの モニター（V1: SES の 図の 3コマ・V2: ネオンモール・V13: 時間の 図の 3枚）。0 = まだ 何も 出して いない（会社の 名前）。 */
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
          fontText={
            t("ses.monitorUs") +
            t("ses.monitorClient") +
            t("ses.neonSign") +
            t("ses.timeMeet") +
            t("ses.timeInterview") +
            t("ses.timeLate") +
            t("ses.timeCall") +
            "0123456789:"
          }
          draw={(ctx, w, h) =>
            frame >= 5
              ? drawTime(ctx, w, h, frame)
              : frame === 4
                ? drawNeon(ctx, w, h)
                : drawSes(ctx, w, h, frame)
          }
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

/** 時計（黒い 画面に 白い 数字）。下に 色の 札（白い 字）。 */
function clock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  time: string,
  label: string | null,
  tagColor: string,
) {
  const w = size * 3.2;
  const h = size * 1.25;
  ctx.fillStyle = "#d6dde6";
  roundRect(
    ctx,
    cx - w / 2 - size * 0.08,
    cy - h / 2 - size * 0.08,
    w + size * 0.16,
    h + size * 0.16,
    size * 0.22,
  );
  ctx.fill();
  ctx.fillStyle = "#1f2530";
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, size * 0.16);
  ctx.fill();
  drawRuby(ctx, time, cx, cy + size * 0.36, { size, color: "#ffffff", align: "center" });
  if (!label) return;
  const ls = size * 0.42;
  const tw = Math.max(w * 0.9, measureRuby(ctx, label, { size: ls, color: "#ffffff" }) + ls * 1.6);
  const ty = cy + h / 2 + size * 0.28;
  ctx.fillStyle = tagColor;
  roundRect(ctx, cx - tw / 2, ty, tw, ls * 2.1, ls * 0.4);
  ctx.fill();
  drawRuby(ctx, label, cx, ty + ls * 1.75, { size: ls, color: "#ffffff", align: "center" });
}

/** 電車の 絵（横から 見た 形）。 */
function train(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = "#2f7f86";
  roundRect(ctx, x, y, s * 2.4, s, s * 0.25);
  ctx.fill();
  ctx.fillStyle = "#e9f6ff";
  for (let i = 0; i < 4; i += 1) {
    roundRect(ctx, x + s * (0.2 + i * 0.52), y + s * 0.18, s * 0.38, s * 0.34, s * 0.06);
    ctx.fill();
  }
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(x, y + s * 0.62, s * 2.4, s * 0.1);
  ctx.fillStyle = "#3b4350";
  for (const k of [0.45, 1.95]) {
    ctx.beginPath();
    ctx.arc(x + s * k, y + s, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#8a96a6";
  ctx.fillRect(x - s * 0.3, y + s * 1.14, s * 3.0, s * 0.06);
}

/** 電話（スマホ）の 絵。 */
function phone(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.fillStyle = "#3b4350";
  roundRect(ctx, cx - s * 0.5, cy - s * 0.9, s, s * 1.8, s * 0.18);
  ctx.fill();
  ctx.fillStyle = "#bfe6f7";
  roundRect(ctx, cx - s * 0.4, cy - s * 0.72, s * 0.8, s * 1.36, s * 0.08);
  ctx.fill();
  // 受話器の しるし（緑の 丸に 白い 形）
  ctx.fillStyle = "#1f9b6c";
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.02, s * 0.15, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** 太い 矢印（左から 右へ）。 */
function arrow(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, s: number) {
  ctx.fillStyle = "#5b6b7d";
  ctx.fillRect(x1, y - s * 0.12, x2 - x1 - s * 0.4, s * 0.24);
  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - s * 0.5, y - s * 0.38);
  ctx.lineTo(x2 - s * 0.5, y + s * 0.38);
  ctx.closePath();
  ctx.fill();
}

/**
 * V13: 時間の 図（docs/design/12 §4・場面4-2）。
 * 5 = 時計 2つ「9:45 ビルの 前で 会う」「10:00 面接」・6 = 時計「10:01」と「遅刻」・7 = 電車と 電話「遅れる ときは、先に 電話」。
 */
function drawTime(ctx: CanvasRenderingContext2D, w: number, h: number, frame: number) {
  ctx.fillStyle = "#f4f8fc";
  ctx.fillRect(0, 0, w, h);
  const s = h * 0.2;
  if (frame === 5) {
    clock(ctx, w * 0.27, h * 0.36, s, "9:45", t("ses.timeMeet"), "#1f7a55");
    arrow(ctx, w * 0.46, w * 0.56, h * 0.36, s * 0.6);
    clock(ctx, w * 0.75, h * 0.36, s, "10:00", t("ses.timeInterview"), "#3d5a8a");
    return;
  }
  if (frame === 6) {
    clock(ctx, w * 0.33, h * 0.42, s * 1.15, "10:01", null, "");
    // 「遅刻」の 札（濃い 赤の 地に 白い 字）
    const tw = w * 0.26;
    const th = h * 0.36;
    ctx.fillStyle = "#c0392b";
    roundRect(ctx, w * 0.6, h * 0.42 - th / 2, tw, th, h * 0.05);
    ctx.fill();
    drawRuby(ctx, t("ses.timeLate"), w * 0.6 + tw / 2, h * 0.42 + th * 0.3, {
      size: h * 0.15,
      color: "#ffffff",
      align: "center",
    });
    return;
  }
  train(ctx, w * 0.1, h * 0.2, s * 1.3);
  arrow(ctx, w * 0.5, w * 0.64, h * 0.34, s * 0.7);
  phone(ctx, w * 0.78, h * 0.36, s * 1.05);
  const ty = h * 0.66;
  ctx.fillStyle = "#3d5a8a";
  roundRect(ctx, w * 0.1, ty, w * 0.8, h * 0.24, h * 0.04);
  ctx.fill();
  drawRuby(ctx, t("ses.timeCall"), w / 2, ty + h * 0.18, {
    size: h * 0.09,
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
