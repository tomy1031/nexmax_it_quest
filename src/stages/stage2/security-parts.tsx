import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { SECURITY, useSecurity, type AlertState } from "@/lib/security";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import {
  SEC_DRAWER,
  SEC_PAPER,
  SEC_PHONE,
  SEC_POSTER,
  SEC_POSTER_H,
  SEC_POSTER_W,
  SEC_SIGN,
  SEC_STICKY,
  SEC_USB,
  SEC_YAMADA_SCREEN_Y,
  SEC_YAMADA_SCREEN_Z,
  SEC_YAMADA_X,
  SEC2_LAPTOP_TILT,
  SEC2_LAPTOPS,
  SEC2_MONITORS,
  SEC2_NEXT_X,
} from "@/stages/stage2/security-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 情報セキュリティの 研修（ステージ id "security"。docs/design/09_チケットと朝礼.md §14）だけで オフィスに 足す 物。
 * 進むのに 要る 情報（ロックの キー・付せん・USB・コード・約束の ポスター）は HTML の 画面だけで なく 3D の 中にも 置く。
 * 机の 札（ロックの キーの 絵）・お客さまの 紙（引き出しに しまうと 消えて、かぎが 光る）・机の スマホ（確認コード）・
 * 山田さん（架空の 人）の 席: ロックして いない 画面・パスワードの 付せん・置いた ままの 紙・名前の 札・
 * 通路の USB メモリ・右の かべの 研修の ポスター（カフェと Wi-Fi の「なぜ？」）。
 * クリックは どれも Interactable。新しい 3D モデルは 足さず、箱と 字の 板で 作る。濃い 地の 字と ふりがなは 白。
 */

const NAVY = "#1d3557";
const WHITE = "#ffffff";
const LIST_ROWS: UiKey[] = ["sec.lock.row1", "sec.lock.row2", "sec.lock.row3"];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** キーボードの キーの 形（白い キーに 黒い 字）。おわりの x を 返す。 */
function drawKey(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, h: number) {
  ctx.font = `800 ${h * 0.5}px ${FONT_FAMILY}`;
  const w = Math.max(h, ctx.measureText(label).width + h * 0.5);
  ctx.fillStyle = "#8c959f";
  roundRect(ctx, x, y + h * 0.08, w, h, h * 0.18);
  ctx.fill();
  ctx.fillStyle = WHITE;
  roundRect(ctx, x, y, w, h * 0.92, h * 0.18);
  ctx.fill();
  ctx.fillStyle = "#1f2328";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h * 0.64);
  ctx.textAlign = "left";
  return x + w;
}

/** キーの 組み合わせ（キー ＋ キー）を 1行に 描く。 */
function drawCombo(ctx: CanvasRenderingContext2D, keys: string[], x: number, y: number, h: number) {
  let cx = x;
  keys.forEach((k, i) => {
    cx = drawKey(ctx, k, cx, y, h);
    if (i < keys.length - 1) {
      ctx.fillStyle = "#1f2328";
      ctx.font = `800 ${h * 0.6}px ${FONT_FAMILY}`;
      ctx.fillText("+", cx + h * 0.12, y + h * 0.66);
      cx += h * 0.55;
    }
  });
}

/** 自分の パソコンの 画面（OfficeFloorScene の 自分の 席が 使う）。ロック中は 濃い 地に 白い 字。 */
export function drawSecurityLaptop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  locked: boolean,
  sectionId: string,
) {
  if (locked) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, NAVY);
    g.addColorStop(1, "#3a6ea5");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = WHITE;
    ctx.font = `800 ${h * 0.2}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText("13:00", w / 2, h * 0.3);
    ctx.textAlign = "left";
    // かぎの 形（輪と 箱）
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = h * 0.03;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.47, h * 0.07, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = WHITE;
    roundRect(ctx, w / 2 - h * 0.1, h * 0.47, h * 0.2, h * 0.15, h * 0.02);
    ctx.fill();
    drawRuby(ctx, t("sec.3d.locked"), w / 2, h * 0.86, {
      size: h * 0.12,
      color: WHITE,
      align: "center",
    });
    return;
  }
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  if (sectionId === "s01-seki") {
    // お客さまの リスト（表）が 開いた まま
    ctx.fillStyle = "#1f7a4d";
    ctx.fillRect(0, 0, w, h * 0.2);
    drawRuby(ctx, t("sec.lock.file"), w * 0.04, h * 0.16, { size: h * 0.09, color: WHITE });
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i % 2 ? "#f0f4f2" : WHITE;
      ctx.fillRect(0, h * (0.24 + i * 0.12), w, h * 0.12);
      ctx.fillStyle = "#8c959f";
      ctx.fillRect(w * 0.05, h * (0.29 + i * 0.12), w * (0.35 + ((i * 17) % 20) / 100), h * 0.025);
      ctx.fillRect(w * 0.62, h * (0.29 + i * 0.12), w * 0.28, h * 0.025);
    }
    return;
  }
  // メール（左に 受信トレイ・右に 本文）
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.16);
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText("Mail", w * 0.04, h * 0.12);
  ctx.fillStyle = "#f6f8fa";
  ctx.fillRect(0, h * 0.16, w * 0.36, h * 0.84);
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i === 0 || i === 2 ? "#d1242f" : "#8c959f";
    ctx.fillRect(w * 0.03, h * (0.22 + i * 0.15), w * 0.04, h * 0.06);
    ctx.fillStyle = "#8c959f";
    ctx.fillRect(w * 0.09, h * (0.235 + i * 0.15), w * 0.22, h * 0.03);
  }
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = "#d0d7de";
    ctx.fillRect(w * 0.42, h * (0.26 + i * 0.12), w * (0.5 - (i % 2) * 0.12), h * 0.03);
  }
}

/** 机の 札（席を 立つ ときは ロック。Windows と Mac の キー）。 */
function drawSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fffdf3";
  roundRect(ctx, 0, 0, w, h, h * 0.06);
  ctx.fill();
  ctx.fillStyle = "#d1242f";
  ctx.fillRect(0, 0, w, h * 0.3);
  drawRuby(ctx, t("sec.3d.sign"), w / 2, h * 0.25, {
    size: h * 0.13,
    color: WHITE,
    align: "center",
  });
  const kh = h * 0.2;
  ctx.fillStyle = "#1f2328";
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText("Windows", w * 0.04, h * 0.52);
  drawCombo(ctx, ["⊞", "L"], w * 0.42, h * 0.38, kh);
  ctx.fillStyle = "#1f2328";
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText("Mac", w * 0.04, h * 0.84);
  drawCombo(ctx, ["control", "⌘", "Q"], w * 0.2, h * 0.7, kh * 0.95);
}

/** お客さまの 名前の 紙（A4。上に 題、名前と 電話番号の 行）。 */
function drawPaper(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("sec.lock.file"), w * 0.08, h * 0.12, { size: h * 0.055, color: "#1f2328" });
  ctx.fillStyle = "#d1242f";
  ctx.font = `800 ${h * 0.035}px ${FONT_FAMILY}`;
  ctx.fillText("CONFIDENTIAL", w * 0.08, h * 0.18);
  LIST_ROWS.forEach((k, i) => {
    const y = h * (0.3 + i * 0.12);
    drawRuby(ctx, t(k), w * 0.08, y, { size: h * 0.036, color: "#1f2328" });
    ctx.fillStyle = "#57606a";
    ctx.font = `700 ${h * 0.032}px ${FONT_FAMILY}`;
    ctx.fillText(`06-0000-00${i}${i + 3}`, w * 0.08, y + h * 0.045);
  });
  ctx.fillStyle = "#d0d7de";
  for (let i = 0; i < 5; i += 1) ctx.fillRect(w * 0.08, h * (0.68 + i * 0.05), w * 0.8, h * 0.008);
}

/** 研修の ポスター（題と 6つの 約束。左下が カフェ、右下が Wi-Fi）。 */
function drawPoster(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f4f8fc";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.17);
  drawRuby(ctx, t("sec.3d.posterTitle"), w / 2, h * 0.135, {
    size: h * 0.075,
    color: WHITE,
    align: "center",
  });
  const items: { key: UiKey; color: string; mark: string }[] = [
    { key: "sec.3d.p1", color: "#2b6cb0", mark: "1" },
    { key: "sec.3d.p2", color: "#2b6cb0", mark: "2" },
    { key: "sec.3d.p3", color: "#d1242f", mark: "3" },
    { key: "sec.3d.p4", color: "#1f7a4d", mark: "4" },
    { key: "sec.3d.p5", color: "#8250df", mark: "5" },
    { key: "sec.3d.p6", color: "#8250df", mark: "6" },
  ];
  const cw = w * 0.47;
  const ch = h * 0.24;
  items.forEach((it, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = w * 0.02 + col * (cw + w * 0.02);
    const y = h * 0.2 + row * (ch + h * 0.025);
    ctx.fillStyle = WHITE;
    roundRect(ctx, x, y, cw, ch, h * 0.02);
    ctx.fill();
    ctx.strokeStyle = it.color;
    ctx.lineWidth = h * 0.008;
    ctx.stroke();
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.arc(x + ch * 0.32, y + ch / 2, ch * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.font = `800 ${ch * 0.3}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText(it.mark, x + ch * 0.32, y + ch * 0.61);
    ctx.textAlign = "left";
    // 長い 約束は、札の 中に 入る 大きさに する
    ctx.font = `800 ${ch * 0.2}px ${FONT_FAMILY}`;
    const fit = Math.min(1, (cw - ch * 0.74) / ctx.measureText(t(it.key)).width);
    drawRuby(ctx, t(it.key), x + ch * 0.66, y + ch * 0.68, {
      size: ch * 0.2 * fit,
      color: "#1f2328",
    });
  });
}

/** 山田さんの モニター（ロックして いない。お客さまの リストが 見える）。 */
function drawYamadaScreen(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1f7a4d";
  ctx.fillRect(0, 0, w, h * 0.22);
  drawRuby(ctx, t("sec.lock.file"), w * 0.03, h * 0.18, { size: h * 0.11, color: WHITE });
  LIST_ROWS.forEach((k, i) => {
    const y = h * (0.42 + i * 0.2);
    ctx.fillStyle = i % 2 ? "#f0f4f2" : WHITE;
    ctx.fillRect(0, y - h * 0.15, w, h * 0.2);
    drawRuby(ctx, t(k), w * 0.03, y, { size: h * 0.085, color: "#1f2328" });
    ctx.fillStyle = "#57606a";
    ctx.font = `700 ${h * 0.08}px ${FONT_FAMILY}`;
    ctx.fillText(`06-0000-00${i}${i + 3}`, w * 0.62, y);
  });
}

/** 付せん（山田さんの パスワード。名前＋誕生日・使い回し）。 */
function drawSticky(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffe066";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f2c94c";
  ctx.fillRect(0, 0, w, h * 0.1);
  ctx.fillStyle = "#1f2328";
  ctx.font = `800 ${h * 0.15}px ${FONT_FAMILY}`;
  ctx.fillText("PW:", w * 0.08, h * 0.32);
  ctx.font = `800 ${h * 0.14}px ui-monospace, monospace`;
  ctx.fillText("yamada0415", w * 0.08, h * 0.52);
  drawRuby(ctx, t("sec.3d.sticky"), w * 0.06, h * 0.86, { size: h * 0.085, color: "#1f2328" });
}

/** スマホの 画面（確認コード）。 */
function drawPhone(ctx: CanvasRenderingContext2D, w: number, h: number, code: string) {
  ctx.fillStyle = "#eef4fa";
  ctx.fillRect(0, 0, w, h);
  if (!code) {
    ctx.fillStyle = NAVY;
    ctx.font = `800 ${h * 0.12}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText("13:00", w / 2, h * 0.4);
    ctx.textAlign = "left";
    return;
  }
  ctx.fillStyle = WHITE;
  roundRect(ctx, w * 0.06, h * 0.12, w * 0.88, h * 0.34, w * 0.06);
  ctx.fill();
  drawRuby(ctx, t("sec.code.sms", { service: SECURITY.password.service }), w / 2, h * 0.36, {
    size: w * 0.075,
    color: "#1f2328",
    align: "center",
  });
  ctx.fillStyle = NAVY;
  ctx.font = `800 ${w * 0.2}px ui-monospace, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(code, w / 2, h * 0.68);
  ctx.textAlign = "left";
}

export function SecurityParts() {
  const paper = useSecurity((s) => s.paper);
  const usb = useSecurity((s) => s.usb);
  const code = useSecurity((s) => s.code);
  const paperOn = useWaiting("sec-paper");
  const drawerOn = useWaiting("sec-drawer");
  const stickyOn = useWaiting("sec-sticky");
  const usbOn = useWaiting("sec-usb");

  const fontText = useMemo(
    () =>
      [
        "sec.3d.sign",
        "sec.3d.posterTitle",
        "sec.3d.p1",
        "sec.3d.p2",
        "sec.3d.p3",
        "sec.3d.p4",
        "sec.3d.p5",
        "sec.3d.p6",
        "sec.3d.sticky",
        "sec.3d.yamada",
        "sec.lock.file",
        ...LIST_ROWS,
      ]
        .map((k) => t(k as UiKey))
        .join(""),
    [],
  );

  // 机の 上の 小物（スマホの 台・札の 足・USB メモリ・引き出しの かぎ・山田さんの 名前の 札の 台）
  const geo = useMemo(
    () =>
      merge([
        // スマホ（立てて ある。うしろに 台）
        box(0.082, 0.16, 0.012, "#1f2328", {
          pos: [SEC_PHONE[0], SEC_PHONE[1] + 0.085, SEC_PHONE[2]],
          rot: [-0.25, 0, 0],
        }),
        box(0.07, 0.02, 0.06, "#c9d1d6", {
          pos: [SEC_PHONE[0], SEC_PHONE[1] + 0.01, SEC_PHONE[2] - 0.02],
        }),
        // 札の 台（アクリルの 足）
        box(0.28, 0.012, 0.06, "#c9d6e3", {
          pos: [SEC_SIGN[0], SEC_SIGN[1] + 0.006, SEC_SIGN[2] - 0.01],
        }),
        // 山田さんの 名前の 札の 台と、置いた ままの 紙
        box(0.16, 0.012, 0.05, "#c9d6e3", { pos: [SEC_YAMADA_X + 0.45, 0.726, -0.6] }),
        box(0.21, 0.004, 0.297, "#ffffff", {
          pos: [SEC_YAMADA_X + 0.5, 0.724, -0.35],
          rot: [0, 0.3, 0],
        }),
        box(0.21, 0.004, 0.297, "#f6f8fa", {
          pos: [SEC_YAMADA_X + 0.47, 0.728, -0.33],
          rot: [0, -0.15, 0],
        }),
      ]),
    [],
  );
  const usbGeo = useMemo(
    () =>
      merge([
        box(0.075, 0.014, 0.024, "#2d6cdf", {
          pos: [SEC_USB[0], 0.009, SEC_USB[2]],
          rot: [0, 0.5, 0],
        }),
        box(0.02, 0.01, 0.018, "#c9d1d6", {
          pos: [SEC_USB[0] + Math.cos(0.5) * 0.047, 0.008, SEC_USB[2] - Math.sin(0.5) * 0.047],
          rot: [0, 0.5, 0],
        }),
      ]),
    [],
  );
  const keyGeo = useMemo(
    () =>
      merge([
        box(0.012, 0.06, 0.06, "#e0c27a", { pos: [SEC_DRAWER[0] + 0.27, 0.62, SEC_DRAWER[2]] }),
        box(0.03, 0.012, 0.012, "#e0c27a", { pos: [SEC_DRAWER[0] + 0.29, 0.62, SEC_DRAWER[2]] }),
      ]),
    [],
  );

  return (
    <>
      <mesh geometry={geo} material={FLAT} />

      {/* 机の 札（ロックの キー） */}
      <CanvasPanel
        width={0.28}
        height={0.18}
        ppm={1400}
        position={[SEC_SIGN[0], SEC_SIGN[1] + 0.1, SEC_SIGN[2]]}
        rotation={[-0.15, 0, 0]}
        fontText={fontText}
        draw={drawSign}
      />

      {/* スマホの 画面（確認コード） */}
      <CanvasPanel
        width={0.072}
        height={0.145}
        ppm={2400}
        position={[SEC_PHONE[0], SEC_PHONE[1] + 0.085, SEC_PHONE[2] + 0.0075]}
        rotation={[-0.25, 0, 0]}
        emissive
        fontText={t("sec.code.sms", { service: SECURITY.password.service })}
        deps={[code]}
        draw={(ctx, w, h) => drawPhone(ctx, w, h, code)}
      />

      {/* お客さまの 名前の 紙（しまうと 消える） */}
      {paper === "desk" && (
        <Interactable
          id="sec-paper"
          approach={[SEC_PAPER[0], 1.7]}
          marker={[SEC_PAPER[0], 0.98, SEC_PAPER[2]]}
          disabled={!paperOn}
        >
          <CanvasPanel
            width={0.21}
            height={0.297}
            ppm={1200}
            position={SEC_PAPER}
            rotation={[-Math.PI / 2, 0, 0.12]}
            fontText={fontText}
            draw={drawPaper}
          />
          <mesh position={[SEC_PAPER[0], SEC_PAPER[1] + 0.05, SEC_PAPER[2]]}>
            <boxGeometry args={[0.3, 0.12, 0.36]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}

      {/* 引き出し（かぎを かけると、金の かぎが 出る） */}
      <Interactable
        id="sec-drawer"
        approach={[3.55, 0.45]}
        marker={[SEC_DRAWER[0], 0.95, SEC_DRAWER[2]]}
        disabled={!drawerOn}
      >
        <mesh position={[SEC_DRAWER[0], 0.32, SEC_DRAWER[2]]}>
          <boxGeometry args={[0.55, 0.66, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {paper === "drawer" && <mesh geometry={keyGeo} material={FLAT} />}

      {/* 山田さんの 席: ロックして いない 画面・パスワードの 付せん・名前の 札 */}
      <CanvasPanel
        width={0.6}
        height={0.24}
        ppm={900}
        position={[SEC_YAMADA_X, SEC_YAMADA_SCREEN_Y, SEC_YAMADA_SCREEN_Z]}
        rotation={[0, Math.PI, 0]}
        emissive
        fontText={fontText}
        draw={drawYamadaScreen}
      />
      <Interactable
        id="sec-sticky"
        approach={[SEC_STICKY[0], -1.75]}
        marker={[SEC_STICKY[0], SEC_STICKY[1] + 0.16, SEC_STICKY[2] - 0.02]}
        disabled={!stickyOn}
      >
        <CanvasPanel
          width={0.13}
          height={0.13}
          ppm={2200}
          position={SEC_STICKY}
          rotation={[0, Math.PI, 0.06]}
          fontText={fontText}
          draw={drawSticky}
        />
        <mesh position={[SEC_STICKY[0], SEC_STICKY[1], SEC_STICKY[2] - 0.03]}>
          <boxGeometry args={[0.22, 0.22, 0.06]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.15}
        height={0.05}
        ppm={1600}
        position={[SEC_YAMADA_X + 0.45, 0.757, -0.615]}
        rotation={[0, Math.PI, 0]}
        fontText={t("sec.3d.yamada")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#6e7781";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("sec.3d.yamada"), w / 2, h * 0.86, {
            size: h * 0.48,
            color: WHITE,
            align: "center",
          });
        }}
      />

      {/* 通路に 落ちて いる USB メモリ */}
      {usb === "floor" && (
        <Interactable
          id="sec-usb"
          approach={[SEC_USB[0], 1.35]}
          marker={[SEC_USB[0], 0.35, SEC_USB[2]]}
          disabled={!usbOn}
        >
          <mesh geometry={usbGeo} material={FLAT} />
          <mesh position={[SEC_USB[0], 0.08, SEC_USB[2]]}>
            <boxGeometry args={[0.35, 0.16, 0.35]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}

      {/* 右の かべの 研修の ポスター（字は 白い 地に 黒。題は 濃い 地に 白） */}
      <CanvasPanel
        width={SEC_POSTER_W}
        height={SEC_POSTER_H}
        ppm={700}
        position={SEC_POSTER}
        rotation={[0, -Math.PI / 2, 0]}
        fontText={fontText}
        draw={drawPoster}
      />
      <WhySpot
        why="sec-cafe"
        position={[
          SEC_POSTER[0] - 0.05,
          SEC_POSTER[1] - SEC_POSTER_H * 0.3,
          SEC_POSTER[2] - SEC_POSTER_W / 4,
        ]}
        size={[0.1, 0.22, 0.55]}
        markerUp={0.02}
      />
      <WhySpot
        why="sec-wifi"
        position={[
          SEC_POSTER[0] - 0.05,
          SEC_POSTER[1] - SEC_POSTER_H * 0.3,
          SEC_POSTER[2] + SEC_POSTER_W / 4,
        ]}
        size={[0.1, 0.22, 0.55]}
        markerUp={0.02}
      />
    </>
  );
}

// ── 3週目の ステージ security2「見つけたら、伝えて、知らせる」（docs/design/19_案件の構成.md §4） ──

const RED = "#c62828";
const GREEN = "#1f7a4d";

/** ほかの 席の 画面の 怪しい メール（赤い 帯に 白い 字の 件名・本文の 行・青い リンク）。 */
function drawAlertMail(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h * 0.34);
  // 件名が はばに おさまる 大きさ（ノートパソコンは 横が せまい）
  drawRuby(ctx, t("sec2.3d.subject"), w * 0.04, h * 0.28, {
    size: Math.min(h * 0.13, w * 0.052),
    color: WHITE,
  });
  ctx.fillStyle = "#8c959f";
  for (let i = 0; i < 3; i += 1)
    ctx.fillRect(w * 0.05, h * (0.46 + i * 0.12), w * (0.7 - i * 0.12), h * 0.035);
  ctx.fillStyle = "#0969da";
  ctx.fillRect(w * 0.05, h * 0.84, w * 0.5, h * 0.04);
}

/** 前の 話: 田中さんが リンクを 押した あとの 画面（赤い 地に 白い 字）。 */
function drawVirus(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${h * 0.42}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.fillText("⚠", w / 2, h * 0.52);
  ctx.textAlign = "left";
  drawRuby(ctx, t("sec2.3d.virus"), w / 2, h * 0.88, {
    size: h * 0.17,
    color: WHITE,
    align: "center",
  });
}

/** 丸い 印（赤い「！」か 緑の「✓」。濃い 地に 白い 字）。 */
function drawMark(ctx: CanvasRenderingContext2D, w: number, h: number, ok: boolean) {
  ctx.fillStyle = ok ? GREEN : RED;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = w * 0.06;
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.font = `900 ${h * 0.62}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.fillText(ok ? "✓" : "!", w / 2, h * 0.72);
  ctx.textAlign = "left";
}

/**
 * 画面の 上の 印。all = 赤い「！」が ゆれる。safe に なると「！」が しぼんで、緑の「✓」が 出て 上へ 消える。
 * 印は どの 向きから 見ても 見える（Billboard）。
 */
function AlertMark({
  at,
  alert,
  phase,
}: {
  at: [number, number, number];
  alert: AlertState;
  phase: number;
}) {
  const red = useRef<THREE.Group>(null);
  const green = useRef<THREE.Group>(null);
  const since = useRef<number | null>(null);
  useFrame((st) => {
    const now = st.clock.elapsedTime;
    const r = red.current;
    const g = green.current;
    if (!r || !g) return;
    if (alert === "all") {
      since.current = null;
      r.scale.setScalar(1);
      r.position.y = Math.sin(now * 3 + phase) * 0.04;
      g.scale.setScalar(0.0001);
      return;
    }
    if (alert === "safe") {
      if (since.current === null) since.current = now;
      const k = now - since.current;
      r.scale.setScalar(Math.max(0.0001, 1 - k / 0.4));
      const gs = k < 0.35 ? k / 0.35 : k < 1.6 ? 1 : Math.max(0.0001, 1 - (k - 1.6) / 0.4);
      g.scale.setScalar(Math.max(0.0001, gs));
      g.position.y = Math.min(k, 2) * 0.12;
      return;
    }
    r.scale.setScalar(0.0001);
    g.scale.setScalar(0.0001);
  });
  return (
    <Billboard position={at}>
      <group ref={red}>
        <CanvasPanel
          width={0.22}
          height={0.22}
          ppm={600}
          transparent
          emissive
          draw={(ctx, w, h) => drawMark(ctx, w, h, false)}
        />
      </group>
      <group ref={green} scale={0.0001}>
        <CanvasPanel
          width={0.22}
          height={0.22}
          ppm={600}
          transparent
          emissive
          draw={(ctx, w, h) => drawMark(ctx, w, h, true)}
        />
      </group>
    </Billboard>
  );
}

/**
 * security2 で オフィスに 足す 物（新しい 3D モデルは 足さず、字の 板と 印で 作る）。
 * ・ほかの 席の 画面（手前の ノートパソコン 3つ・おくの モニター 4つ）に、同じ 怪しい メール（fx mail-all）
 * ・画面の 上の 赤い「！」。NMチャットで 知らせると（fx safe）しぼんで、緑の「✓」が 出て 消える
 * ・となりの 席の パソコン（クリックして 見る。sec2-next）
 * ・前の 話（fx kako）: となりの 席が 田中さん（架空）の 席に なり、画面が 赤く なる。「前の 話」の 札と 名前の 札
 */
export function Security2Parts() {
  const alert = useSecurity((s) => s.alert);
  const kako = useSecurity((s) => s.kako);
  const nextOn = useWaiting("sec2-next");
  const showMail = alert === "all";
  const fontText = useMemo(
    () =>
      ["sec2.3d.subject", "sec2.3d.virus", "sec2.3d.kako", "sec2.3d.tanaka"]
        .map((k) => t(k as UiKey))
        .join(""),
    [],
  );
  const plateGeo = useMemo(
    () => merge([box(0.16, 0.012, 0.05, "#c9d6e3", { pos: [SEC2_NEXT_X - 0.45, 0.726, 0.6] })]),
    [],
  );

  return (
    <>
      {/* 手前の 列の ノートパソコン（となりの 席は 前の 話で 赤い 画面） */}
      {SEC2_LAPTOPS.map((p) => {
        const next = p[0] === SEC2_NEXT_X;
        const virus = next && kako;
        if (!showMail && !virus) return null;
        return (
          <CanvasPanel
            key={`l${p[0]}-${virus ? "v" : "m"}`}
            width={0.26}
            height={0.16}
            ppm={1800}
            position={p}
            rotation={[SEC2_LAPTOP_TILT, 0, 0]}
            emissive
            fontText={fontText}
            draw={virus ? drawVirus : drawAlertMail}
          />
        );
      })}
      {/* おくの 列の モニター */}
      {showMail &&
        SEC2_MONITORS.map((p) => (
          <CanvasPanel
            key={`m${p[0]}`}
            width={0.6}
            height={0.24}
            ppm={900}
            position={p}
            rotation={[0, Math.PI, 0]}
            emissive
            fontText={fontText}
            draw={drawAlertMail}
          />
        ))}
      {/* 画面の 上の 印 */}
      {SEC2_LAPTOPS.map((p, i) => (
        <AlertMark
          key={`ml${p[0]}`}
          at={[p[0], 1.22, p[2]]}
          alert={p[0] === SEC2_NEXT_X && kako ? "all" : alert}
          phase={i * 1.3}
        />
      ))}
      {SEC2_MONITORS.map((p, i) => (
        <AlertMark key={`mm${p[0]}`} at={[p[0], 1.45, p[2]]} alert={alert} phase={i * 0.9 + 0.5} />
      ))}

      {/* となりの 席の パソコン（押して 見る） */}
      <Interactable
        id="sec2-next"
        approach={[SEC2_NEXT_X, 1.7]}
        marker={[SEC2_NEXT_X, 1.5, 0.4]}
        disabled={!nextOn}
      >
        <mesh position={[SEC2_NEXT_X, 0.95, 0.35]}>
          <boxGeometry args={[0.7, 0.5, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 前の 話: 名前の 札と「前の 話」の 札（濃い 地に 白い 字） */}
      {kako && (
        <>
          <mesh geometry={plateGeo} material={FLAT} />
          <CanvasPanel
            width={0.15}
            height={0.05}
            ppm={1600}
            position={[SEC2_NEXT_X - 0.45, 0.757, 0.615]}
            fontText={fontText}
            draw={(ctx, w, h) => {
              ctx.fillStyle = "#6e7781";
              ctx.fillRect(0, 0, w, h);
              drawRuby(ctx, t("sec2.3d.tanaka"), w / 2, h * 0.86, {
                size: h * 0.48,
                color: WHITE,
                align: "center",
              });
            }}
          />
          <Billboard position={[SEC2_NEXT_X - 0.5, 1.3, 0.35]}>
            <CanvasPanel
              width={0.7}
              height={0.22}
              ppm={700}
              fontText={fontText}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#6b4f2a";
                roundRect(ctx, 0, 0, w, h, h * 0.2);
                ctx.fill();
                drawRuby(ctx, t("sec2.3d.kako"), w / 2, h * 0.78, {
                  size: h * 0.42,
                  color: WHITE,
                  align: "center",
                });
              }}
            />
          </Billboard>
        </>
      )}
    </>
  );
}
