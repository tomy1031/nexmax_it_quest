import * as THREE from "three";
import type { AvatarConfig, Figure } from "@/lib/store";
import {
  castBrow,
  castEye,
  castMouth,
  castNose,
  castOf,
  castShut,
  type CastFace,
} from "@/three/avatar/cast";
import { known } from "@/three/avatar/catalog";
import { CHEEKS } from "@/three/avatar/face/cheeks";
import { EYES, FUWA_EYE, FUWA_EYES, MOTIF_EYES, drawEye } from "@/three/avatar/face/eyes";
import { BEARDS, FACE_MARKS } from "@/three/avatar/face/marks";
import { bySkin, flushOf, haze, mix, rgbOf } from "@/three/avatar/face/ink";
import { drawMouth } from "@/three/avatar/face/mouths";
import { NOSES } from "@/three/avatar/face/noses";
import { JOINT } from "@/three/avatar/form";
import { FUWA } from "@/three/avatar/fuwa";
import { FACE, FACE_SPAN, FLUSH } from "@/three/avatar/head";
import { cheekOf } from "@/three/avatar/wear";
import { BROW_MOVES, BROW_SHAPES, BROW_TUCK, browColor, drawBrowPair } from "@/three/brows";
import { drawElegantEye } from "@/three/elegant-eye";
import type { AvatarLook } from "@/three/face-parts";

/**
 * ちびキャラの 顔。目・まゆ・鼻・口・ほっぺを Canvas に描いて、頭に貼る（まばたきで、目を閉じた絵と入れかえる）。
 * 体・髪・服の 形は avatar/（README.md）。目・口・鼻・ほっぺ・しるしの 1つずつは avatar/face/（特定のゲームのキャラはまねない）。
 */

export type EyeStyle = AvatarConfig["eyes"];

/** 頭の 大きさと まん中の 高さ（体の 座標。足の 下が y=0。身長 168cm の とき）。顔を 写す カメラは みんな これを 使う（高さの 数字は avatar/form.ts の JOINT.head だけ）。 */
export const HEAD = { r: 0.253, y: JOINT.head[1] };

// ── 顔（Canvas に描いて頭に貼る） ──

const faceCache = new Map<string, THREE.CanvasTexture>();

/** 目の 大きさ（表の mm に 対して）。 */
const EYE_SIZE = 1.06 * Number(new URLSearchParams(location.search).get("eye") ?? 1);

/** 着替えのボタンと3Dの顔で、同じ向き・色・表情を描く。Hは顔全体の絵の高さ。 */
export function drawEyePair(
  ctx: CanvasRenderingContext2D,
  cfg: Pick<AvatarLook, "eyes" | "eyeColor" | "eyeMotif"> & { figure?: Figure },
  cx: number,
  ey: number,
  gap: number,
  H: number,
  open = true,
  expr: Expression = "normal",
) {
  if (cfg.eyeMotif === "elegant") {
    // 動画の 主人公の 目に ない 表情は、近い 目に する
    const near = {
      normal: "open",
      tasty: "happy",
      tired: "thinking",
      troubled: "thinking",
    } as const;
    const look = !open
      ? "closed"
      : expr in near
        ? near[expr as keyof typeof near]
        : (expr as Exclude<Expression, keyof typeof near>);
    for (const sx of [-1, 1])
      drawElegantEye(
        ctx,
        cx + sx * gap,
        ey,
        H * 0.088,
        sx,
        cfg.figure ?? "f",
        cfg.eyeColor ?? "#6b3d28",
        look,
      );
    return;
  }
  const eyes: EyeStyle = cfg.eyes in EYES ? cfg.eyes : "round";
  const spec =
    (FUWA && !cfg.eyeMotif && (eyes === "round" ? FUWA_EYE[cfg.figure ?? "f"] : FUWA_EYES[eyes])) ||
    (cfg.eyeMotif && cfg.eyeMotif !== "classic" && MOTIF_EYES[cfg.eyeMotif]) ||
    EYES[eyes];
  const k = (H / HH) * EYE_SIZE;
  ctx.save();
  ctx.translate(cx, ey);
  ctx.scale(k, k);
  for (const side of [-1, 1])
    drawEye(ctx, spec, (side * gap) / k, 0, side, {
      iris: cfg.eyeColor,
      mood: expr,
      open,
      wink: eyes === "wink" && !cfg.eyeMotif,
    });
  ctx.restore();
}

/** まゆ・目を 描く 式が 使う 顔の 高さ（この 高さの とき、式の 1 が 1mm）。 */
const HH = 640;
const MM = 1000;
/** 顔を 描く（単位 mm。原点は 頭の まん中、y は 下）。置き場所は avatar/head.ts の FACE。talk = 話して いる 間の 口。 */
function paintFaceParts(
  ctx: CanvasRenderingContext2D,
  cfg: AvatarLook,
  open: boolean,
  expr: Expression,
  talk = false,
) {
  const cast = castOf(cfg.faceShape);
  if (cast) return paintCast(ctx, cfg, cast, open, expr, talk);
  const gap = FACE.eyeX * MM;
  const at = (x: number, y: number, draw: () => void, side = 1) => {
    ctx.save();
    ctx.translate(x * MM, -y * MM);
    ctx.scale(side, 1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    draw();
    ctx.restore();
  };

  const cheek = CHEEKS[cheekOf(cfg)];
  if (FUWA && cheekOf(cfg) !== "none")
    for (const side of [-1, 1])
      at(
        side * FACE.cheekX,
        FACE.cheekY,
        () =>
          haze(
            ctx,
            2,
            0,
            44,
            30,
            bySkin(cfg.skin, "#ff8a62", "#d8603c", "#a5443a"),
            expr === "tasty" ? 0.7 : 0.34,
          ),
        side,
      );
  else if (cheek)
    for (const side of [-1, 1])
      at(
        side * FACE.cheekX,
        FACE.cheekY,
        () => cheek(ctx, expr === "tasty" ? 1.5 : 1, cfg.skin),
        side,
      );
  // 鼻は ほっぺの 上・しるしの 下
  const nose = known("nose", cfg.nose) ?? "dot";
  if (FUWA && nose === "dot") at(0, FACE.noseY, () => maruNose(ctx, cfg.skin));
  else at(0, FACE.noseY, () => NOSES[nose](ctx, cfg.skin));
  const beard = known("beard", cfg.beard);
  if (beard) at(0, 0, () => BEARDS[beard]?.(ctx, cfg.hair, cfg.skin));

  if (cfg.wrinkle) for (const side of [-1, 1]) at(0, 0, () => laughLines(ctx, cfg.skin), side);
  drawEyePair(ctx, cfg, 0, -FACE.eyeY * MM, gap, HH, open, expr);
  // まゆ（髪の色。表情では 選んだ 形の まま、高さと かたむきが 動く。src/three/brows.ts）
  // 前髪が 長い 髪では 下げる（高い 所に 置く まゆは、その 分も 下げて 前髪に 切られない ように）
  const brow = cfg.eyebrow ?? "soft";
  const tuck = BROW_TUCK[cfg.hairStyle];
  const [down, inward] = tuck ? [tuck[0] + (BROW_SHAPES[brow]?.lift ?? 0) * HH, tuck[1]] : [0, 0];
  drawBrowPair(
    ctx,
    brow,
    browColor(cfg.hair, cfg.skin),
    0,
    down - FACE.browY * MM,
    gap - inward,
    HH,
    expr,
  );
  drawMouth(ctx, known("mouth", cfg.mouth) ?? "smile", 0, -FACE.mouthY * MM, expr, cfg.skin, talk);

  at(0, 0, () => FACE_MARKS[known("faceMark", cfg.faceMark) ?? "none"]?.(ctx));
  if (expr === "troubled") at(0, 0, () => sweat(ctx));
}

/** 見本の 鼻: 角の 丸い、小さい 三角。 */
function maruNose(ctx: CanvasRenderingContext2D, skin: string) {
  ctx.fillStyle = ctx.strokeStyle = mix(skin, bySkin(skin, "#e2683f", "#b4532f", "#5f2a1c"), 0.46);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6.5, 4.5);
  ctx.quadraticCurveTo(0, 8, -6.5, 4.5);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
}
/** 登場人物の 顔（avatar/cast.ts の 表と 筆）。困った・つかれた などの 口は、ふつうの 顔と 同じ 絵。 */
function paintCast(
  ctx: CanvasRenderingContext2D,
  cfg: AvatarLook,
  c: CastFace,
  open: boolean,
  expr: Expression,
  talk: boolean,
) {
  const { place } = c;
  const at = (x: number, y: number, draw: () => void) => {
    ctx.save();
    ctx.translate(x * MM, -y * MM);
    draw();
    ctx.restore();
  };
  const joy = expr === "happy" || expr === "tasty";
  const blush = bySkin(cfg.skin, "#ff8f78", "#d8603c", "#a5443a");
  const move = BROW_MOVES[expr];
  [-1, 1].forEach((side, i) => {
    if (c.blush || joy)
      at(side * place.cheekX, place.cheekY, () =>
        haze(ctx, 0, 0, 42, 25, blush, Math.max(c.blush, joy ? 0.3 : 0)),
      );
    at(side * place.eyeX, place.eyeY, () =>
      open && !joy ? castEye(ctx, c.eye, side, expr) : castShut(ctx, c.eye, side, joy && open),
    );
    at(side * place.eyeX, place.browY + (move?.lift[i as 0 | 1] ?? 0) * 0.64, () => {
      ctx.rotate(side * (move?.innerUp[i as 0 | 1] ?? 0));
      castBrow(ctx, c.brow, side, browColor(cfg.hair, cfg.skin));
    });
  });
  at(0, place.noseY, () => castNose(ctx, c.nose, cfg.skin));
  const own = expr === "normal" || expr === "happy";
  if (own)
    at(0, place.mouthY, () =>
      castMouth(ctx, c.mouth, cfg.skin, talk ? "talk" : joy ? "joy" : "rest"),
    );
  else
    drawMouth(
      ctx,
      known("mouth", cfg.mouth) ?? "smile",
      0,
      -place.mouthY * MM,
      expr,
      cfg.skin,
      talk,
    );
  if (expr === "troubled") at(-0.008, c.glasses ? -0.07 : 0, () => sweat(ctx));
}
/** 笑いじわ: 目じりに 2本・口の 横に 1本。 */
function laughLines(ctx: CanvasRenderingContext2D, skin: string) {
  ctx.strokeStyle = mix(skin, bySkin(skin, "#a04a2c", "#7a3018", "#2c120c"), 0.46);
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(133, 38);
  ctx.quadraticCurveTo(143, 34, 151, 27);
  ctx.moveTo(134, 48);
  ctx.quadraticCurveTo(144, 48, 154, 45);
  ctx.moveTo(43, 94);
  ctx.quadraticCurveTo(60, 104, 60, 124);
  ctx.stroke();
}
/** 困った 顔の あせ。 */
function sweat(ctx: CanvasRenderingContext2D) {
  ctx.translate(163, -8);
  ctx.beginPath();
  ctx.moveTo(1, -21);
  ctx.bezierCurveTo(14, -2, 14, 15, 0, 15);
  ctx.bezierCurveTo(-14, 15, -13, -2, 1, -21);
  ctx.fillStyle = "#a9dcf7";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#6fb6dc";
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-4, 5, 2.8, 5, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/** 選ぶ ボタンの 絵。3D の 顔と 同じ 絵を 描いて、見せたい 所だけ 切りぬく（ボタンと 本物が ずれない）。 */
const FACE_CROPS = {
  brow: { y: -FACE.browY * MM + 20, w: 290 },
  nose: { y: -FACE.noseY * MM, w: 230 },
  mouth: { y: -FACE.mouthY * MM, w: 190 },
  cheek: { y: -FACE.cheekY * MM - 20, w: 390 },
} as const;
export type FaceCrop = keyof typeof FACE_CROPS;
export function paintFaceCrop(canvas: HTMLCanvasElement, cfg: AvatarLook, crop: FaceCrop) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { y, w } = FACE_CROPS[crop];
  const k = canvas.width / w;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = cfg.skin;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2 - y * k);
  paintFaceParts(ctx, cfg, true, "normal");
}

function paintFace(
  canvas: HTMLCanvasElement,
  cfg: AvatarLook,
  open: boolean,
  expr: Expression,
  talk: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = cfg.skin;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // 耳の 中の 赤み（頭の 形が この 帯の 色を 使う。avatar/head.ts の FLUSH）
  const [x0, x1, y0] = [FLUSH.from, FLUSH.to, 1 - FLUSH.v].map((v) => v * canvas.width);
  const flush = ctx.createLinearGradient(x0!, 0, x1!, 0);
  const red = rgbOf(flushOf(cfg.skin));
  flush.addColorStop(0, `rgba(${red},0)`);
  flush.addColorStop(1, `rgba(${red},.42)`);
  ctx.fillStyle = flush;
  ctx.fillRect(x0!, y0! - 8, x1! - x0! + 10, 16);
  const k = canvas.width / (FACE_SPAN * MM);
  ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
  if (FUWA) {
    // 登場人物は、元の 絵の ように かげを うすく
    if (castOf(cfg.faceShape)) ctx.globalAlpha = 0.42;
    // 前髪の 下と ほおの はしの、あたたかい かげ
    const warm = rgbOf(bySkin(cfg.skin, "#ff9a6a", "#d8713f", "#8a4326"));
    const g = ctx.createLinearGradient(0, -130, 0, -30);
    g.addColorStop(0, `rgba(${warm},.24)`);
    g.addColorStop(1, `rgba(${warm},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-250, -250, 500, 230);
    const c = ctx.createLinearGradient(0, 215, 0, 140);
    c.addColorStop(0, `rgba(${warm},.3)`);
    c.addColorStop(1, `rgba(${warm},0)`);
    ctx.fillStyle = c;
    ctx.fillRect(-250, 130, 500, 120);
    for (const sx of [-1, 1]) {
      const e = ctx.createLinearGradient(sx * 212, 0, sx * 160, 0);
      e.addColorStop(0, `rgba(${warm},.16)`);
      e.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = e;
      ctx.fillRect(sx > 0 ? 140 : -250, -250, 110, 500);
    }
  }
  ctx.globalAlpha = 1;
  paintFaceParts(ctx, cfg, open, expr, talk);
}

/** 表情（目・まゆ・口が いっしょに 変わる）。 */
export type Expression =
  | "normal"
  | "happy"
  | "surprised"
  | "thinking"
  /** おいしい（目を 細めて、ほっぺを 赤く） */
  | "tasty"
  /** つかれた（目が 半分 とじる） */
  | "tired"
  /** 困った（まゆの 内がわが 上がり、あせが 1つ） */
  | "troubled";

/** 顔の 絵（正面から まっすぐ 投影する）。open=false は まばたき、talk = 話して いる 間の 口。 */
export function faceTexture(
  cfg: AvatarLook,
  open: boolean,
  expr: Expression = "normal",
  talk = false,
): THREE.CanvasTexture {
  const eyes = (cfg.eyes ?? "round") as EyeStyle;
  const key = [
    cfg.skin,
    cfg.hair,
    eyes,
    cfg.eyeColor ?? "",
    cfg.eyeMotif ?? "",
    cfg.eyebrow ?? "soft",
    BROW_TUCK[cfg.hairStyle] ?? "",
    cfg.nose ?? "dot",
    cfg.mouth ?? "smile",
    cheekOf(cfg),
    cfg.faceMark ?? "none",
    cfg.beard ?? "none",
    cfg.wrinkle ?? false,
    cfg.figure,
    castOf(cfg.faceShape) ? cfg.faceShape : "",
    open,
    expr,
    talk,
  ].join("|");
  const hit = faceCache.get(key);
  if (hit) {
    faceCache.delete(key);
    faceCache.set(key, hit);
    return hit;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 640;
  paintFace(canvas, cfg, open, expr, talk);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // 色を連続して変えても古い顔を際限なく持たない。使用中なら次の描画で再転送できる。
  if (faceCache.size >= 40) {
    const oldest = faceCache.keys().next().value;
    if (oldest !== undefined) {
      faceCache.get(oldest)?.dispose();
      faceCache.delete(oldest);
    }
  }
  faceCache.set(key, tex);
  return tex;
}
