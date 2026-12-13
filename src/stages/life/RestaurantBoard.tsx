import { useTexture } from "@react-three/drei";
import { Suspense } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { foodById } from "@/lib/foods";
import { t } from "@/lib/t";
import { WordSpot } from "@/three/WordSpot";
import type { V3 } from "@/three/layout";

/**
 * さくら食堂の 入口の 近くの 黒板（docs/design/12_1日目の流れ.md §1-4）。
 * 「本日の おすすめ」（からあげ定食の 絵と ねだん）と「春だけ」（桜もちの チョークの 絵）。
 * 字は 少なく、絵が 主。字を 押すと ことばの カード（WordSpot。進むのには 要らない 物）。
 * 黒板の 板は polyfork の cafe/menu-board（かべかけ。前は 白い 四角だけ だった）の 面に、字と 絵の 板を 重ねる。
 * 色の こい 板の 上の 字と ふりがなは 白（tomy さん 2026-11-22）。チョークの 色は 線と 絵だけに 使う。
 */

/** 黒板の 場所（右の かべ。入口から 入ると 右に 見える）。向きは -x（店の 中）。 */
const AT: V3 = [3.95, 0, 1.0];
/** 目の 高さに 近づける ため、かべかけの 高さを 少し 下げる（大きさは 変えない）。 */
const DROP = 0.5;
/** 黒板の 面（モデルの 中の 座標。面は 奥行き 0.032〜0.041、わくは 0.075 まで）。 */
const FACE = { w: 0.9, h: 0.92, cy: 1.97 - DROP, z: 0.045 };
/** 字の 高さ（板の 上から の 割合）。 */
const ROW = { today: 0.16, dish: 0.36, price: 0.47, spring: 0.66, sakura: 0.83 };

const CHALK = "#ffffff";
const BOARD = "#34463f";
const YELLOW = "#ffe08a";
const PINK = "#ffb7d0";
const LEAF = "#9ccf7a";

/** 板の 中の 点（左右 lx・上から の 割合 fy）を、世界の 座標に する（板は -x を 向く）。 */
function world(lx: number, fy: number, lz = FACE.z): V3 {
  return [AT[0] - lz, FACE.cy + FACE.h / 2 - fy * FACE.h, AT[2] + lx];
}

export function RestaurantBoard() {
  const dish = foodById("karaage");
  const price = dish ? `${dish.price}${t("tm.yen")}` : "";
  const texts = [t("food.boardToday"), t("food.boardSpring"), t("food.boardSakura"), dish?.name];
  return (
    <>
      <Prop url="cafe/menu-board" position={[AT[0], -DROP, AT[2]]} rotationY={-Math.PI / 2} />
      <CanvasPanel
        width={FACE.w}
        height={FACE.h}
        ppm={420}
        position={world(0, 0.5)}
        rotation={[0, -Math.PI / 2, 0]}
        fontText={texts.join("") + price}
        draw={(ctx, w, h) => drawBoard(ctx, w, h, dish?.name ?? "", price)}
      />
      {dish?.img && (
        <Suspense fallback={null}>
          <BoardPhoto img={dish.img} />
        </Suspense>
      )}
      {/* 字を 押すと ことばの カード（おすすめ・定食・桜もち） */}
      <WordSpot
        word="osusume"
        position={world(0, ROW.today - 0.04, 0.07)}
        size={[0.7, 0.14]}
        rotationY={-Math.PI / 2}
        marker={world(0.53, ROW.today - 0.04, 0.1)}
      />
      <WordSpot
        word="teishoku"
        position={world(0.16, ROW.dish + 0.04, 0.07)}
        size={[0.5, 0.24]}
        rotationY={-Math.PI / 2}
        marker={world(0.53, ROW.dish + 0.02, 0.1)}
      />
      <WordSpot
        word="sakuramochi"
        position={world(0, ROW.sakura - 0.05, 0.07)}
        size={[0.8, 0.22]}
        rotationY={-Math.PI / 2}
        marker={world(0.53, ROW.sakura - 0.06, 0.1)}
      />
    </>
  );
}

/** おすすめの 料理の 絵（public/img/foods/）。黒板に はった 写真のように、白い わくの 中に 置く。 */
function BoardPhoto({ img }: { img: string }) {
  const tex = useTexture(`${import.meta.env.BASE_URL}img/foods/${img}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (
    <mesh position={world(-0.24, 0.39, FACE.z + 0.004)} rotation={[0, -Math.PI / 2, 0]}>
      <planeGeometry args={[0.27, 0.27]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function drawBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dish: string,
  price: string,
) {
  ctx.fillStyle = BOARD;
  ctx.fillRect(0, 0, w, h);
  // チョークの こな（うすい 白の むら）
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 40; i += 1) {
    const x = ((i * 97) % 100) / 100;
    const y = ((i * 61) % 100) / 100;
    ctx.beginPath();
    ctx.ellipse(x * w, y * h, w * 0.08, h * 0.025, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const s = h;
  // 本日の おすすめ（黄色の 線と 星）
  drawRuby(ctx, t("food.boardToday"), w / 2, ROW.today * s, {
    size: s * 0.075,
    color: CHALK,
    align: "center",
  });
  chalkLine(ctx, w * 0.17, w * 0.83, ROW.today * s + s * 0.03, YELLOW);
  star(ctx, w * 0.1, ROW.today * s - s * 0.03, s * 0.028, YELLOW);
  star(ctx, w * 0.9, ROW.today * s - s * 0.03, s * 0.028, YELLOW);
  // 写真の わく（白い チョーク）
  const px = w * 0.5 - 0.24 * (w / FACE.w);
  const py = 0.39 * s;
  const half = (0.155 * w) / FACE.w;
  ctx.strokeStyle = CHALK;
  ctx.lineWidth = s * 0.008;
  ctx.strokeRect(px - half, py - half, half * 2, half * 2);
  // からあげ定食・ねだん
  drawRuby(ctx, dish, w * 0.75, ROW.dish * s, { size: s * 0.062, color: CHALK, align: "center" });
  drawRuby(ctx, price, w * 0.75, ROW.price * s, { size: s * 0.062, color: CHALK, align: "center" });
  chalkLine(ctx, w * 0.62, w * 0.88, ROW.price * s + s * 0.02, YELLOW);
  // 仕切りの 点線
  ctx.setLineDash([s * 0.02, s * 0.018]);
  chalkLine(ctx, w * 0.08, w * 0.92, 0.55 * s, "rgba(255,255,255,0.55)");
  ctx.setLineDash([]);
  // 春だけ（桜の 花と ピンクの 線）
  drawRuby(ctx, t("food.boardSpring"), w / 2, ROW.spring * s, {
    size: s * 0.07,
    color: CHALK,
    align: "center",
  });
  chalkLine(ctx, w * 0.32, w * 0.68, ROW.spring * s + s * 0.025, PINK);
  flower(ctx, w * 0.2, ROW.spring * s - s * 0.025, s * 0.035);
  flower(ctx, w * 0.8, ROW.spring * s - s * 0.025, s * 0.035);
  // 桜もち（チョークの 絵）と 名前
  sakuramochi(ctx, w * 0.27, 0.82 * s, s * 0.075);
  drawRuby(ctx, t("food.boardSakura"), w * 0.68, ROW.sakura * s + s * 0.01, {
    size: s * 0.07,
    color: CHALK,
    align: "center",
  });
}

function chalkLine(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, c: string) {
  ctx.strokeStyle = c;
  ctx.lineWidth = Math.max(2, (x1 - x0) * 0.012);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.quadraticCurveTo((x0 + x1) / 2, y + ctx.lineWidth, x1, y);
  ctx.stroke();
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** 桜の 花（5まいの 花びら）。 */
function flower(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = PINK;
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(a) * r * 0.55,
      cy + Math.sin(a) * r * 0.55,
      r * 0.42,
      r * 0.3,
      a,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

/** 桜もち: ピンクの おもちを、みどりの 葉っぱが 下から つつむ。 */
function sakuramochi(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = PINK;
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.15, r * 1.25, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.45, cy - r * 0.5, r * 0.28, r * 0.14, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LEAF;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.55, cy - r * 0.05);
  ctx.quadraticCurveTo(cx, cy + r * 1.35, cx + r * 1.6, cy - r * 0.2);
  ctx.quadraticCurveTo(cx + r * 0.2, cy + r * 0.45, cx - r * 1.55, cy - r * 0.05);
  ctx.fill();
  ctx.strokeStyle = "#6f9f52";
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.3, cy + r * 0.05);
  ctx.quadraticCurveTo(cx, cy + r * 0.62, cx + r * 1.35, cy - r * 0.12);
  ctx.stroke();
}
