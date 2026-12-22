import type { AvatarConfig, CheekStyle, EyebrowStyle, MouthStyle, NoseStyle } from "@/lib/store";
import atlasJson from "@/three/face-atlas.json";

/**
 * 顔のパーツの絵（Codex で作った表を scripts/cut_face_parts.py で切り出したもの。public/img/face/）。
 * 表は 6列x4行。face_eyes … 行が目の形（まる・キラキラ・おだやか・小さい）、列が
 *   ひらく・とじる・にこにこ・びっくり・考える・ねむい。
 * face_mouth … 1行目 まゆ（灰色で描いてあるので髪の色にぬる）・2行目 鼻・3〜4行目 口。
 * face_cheeks … 1行目 ほっぺ・2行目 しるし（あせ・なみだ など）。
 * 絵は「キャラの右の目・まゆ」（見る人の左）。反対がわは左右に反転して使う。
 */

export type FaceBox = [x: number, y: number, w: number, h: number];

/**
 * 目の形 → 表と行。face_eyes（はじめの表）と、tomy さんが足した表（2026-11-23。cute1・cute2・unique1）。
 * にこにこ（smile）は まるい目の表を使い、ひらいた顔でも「にこにこ」の列を出す。
 */
export const EYE_SLOTS: Record<AvatarConfig["eyes"], [sheet: string, row: number]> = {
  round: ["face_eyes", 0],
  smile: ["face_eyes", 0],
  sparkle: ["face_eyes", 1],
  calm: ["face_eyes", 2],
  small: ["face_eyes", 3],
  gloss: ["face_eyes_cute1", 0],
  flick: ["face_eyes_cute1", 1],
  twinkle: ["face_eyes_cute1", 2],
  heart: ["face_eyes_charm1", 1],
  egg: ["face_eyes_cute2", 0],
  lashes: ["face_eyes_cute2", 1],
  roly: ["face_eyes_cute2", 2],
  dot: ["face_eyes_cute2", 3],
  sharp: ["face_eyes_unique1", 0],
  bright: ["face_eyes_unique1", 1],
  star: ["face_eyes_unique1", 2],
  sleepy: ["face_eyes_unique1", 3],
  jewel: ["face_eyes_jewel1", 0],
  cat: ["face_eyes_jewel1", 1],
  cool: ["face_eyes_jewel1", 2],
  wing: ["face_eyes_jewel1", 3],
  teary: ["face_eyes_express1", 0],
  jito: ["face_eyes_express1", 1],
  starry: ["face_eyes_express1", 2],
  wide: ["face_eyes_express1", 3],
  droopy: ["face_eyes_charm1", 0],
  wink: ["face_eyes_charm1", 2],
  laugh: ["face_eyes_charm1", 3],
  peace: ["face_eyes", 0],
  softRound: ["face_eyes_soft1", 0],
  softSparkle: ["face_eyes_soft1", 1],
  softDroopy: ["face_eyes_soft1", 2],
  softAlmond: ["face_eyes_soft1", 3],
  softCat: ["face_eyes_soft2", 0],
  softCool: ["face_eyes_soft2", 1],
  softSmall: ["face_eyes_soft2", 2],
  softShine: ["face_eyes_soft2", 3],
};

/** まゆの形 → face_mouth 1行目の列。 */
export const EYEBROW_COLS: Record<EyebrowStyle, number> = {
  soft: 0,
  thick: 1,
  straight: 2,
  gentle: 3,
  arch: 4,
  sharp: 5,
};

/** 鼻の形 → face_mouth 2行目の列。 */
export const NOSE_COLS: Record<NoseStyle, number> = {
  dot: 0,
  curve: 1,
  triangle: 2,
  button: 3,
  dots: 4,
  side: 5,
};

/** 口の形 → face_mouth 3〜4行目の [col, row]。 */
export const MOUTH_SLOTS: Record<MouthStyle, [col: number, row: number]> = {
  smile: [0, 2],
  open: [1, 2],
  happy: [2, 2],
  cat: [0, 3],
  flat: [1, 3],
  pout: [2, 3],
  grin: [3, 3],
  soft: [4, 3],
};

/** ほっぺの形 → face_cheeks 1行目の列（none は描かない）。 */
export const CHEEK_COLS: Record<Exclude<CheekStyle, "none">, number> = {
  round: 0,
  oval: 1,
  lines: 2,
  freckles: 3,
  gloss: 4,
  heart: 5,
};

interface Sheet {
  kind: "eyes" | "mouth" | "cheeks";
  url: string;
  w: number;
  h: number;
  cells: (FaceBox | null)[][];
}

// 追加の目は開いた形だけ。まばたき・笑顔は対応する既存の表から読む。
export const MOTIFS = [
  "blossom",
  "crescent",
  "bolt",
  "fox",
  "honey",
  "pixel",
  "moon",
  "spiral",
] as const;
export type EyeMotif = (typeof MOTIFS)[number];
export type AvatarLook = AvatarConfig & { eyeMotif?: EyeMotif | "classic" };

export const FACE_ATLAS: Record<string, Sheet> = {
  ...(atlasJson as unknown as Record<string, Sheet>),
  motifs: {
    kind: "eyes",
    url: "img/face/eye-motifs.webp",
    w: 896,
    h: 448,
    cells: [
      [
        [27, 49, 174, 133],
        [241, 87, 189, 78],
        [465, 44, 175, 139],
        [689, 64, 186, 107],
      ],
      [
        [27, 263, 174, 133],
        [253, 280, 168, 114],
        [463, 292, 182, 95],
        [686, 264, 173, 137],
      ],
    ],
  },
};
const BASE = import.meta.env.BASE_URL;

const images = new Map<string, HTMLImageElement>();
let ready = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function faceAtlasReady(): boolean {
  return ready;
}

/** 絵が そろったら呼ぶ（顔をかき直すため）。 */
export function onFaceAtlas(fn: () => void): void {
  listeners.add(fn);
}

export function faceSheetUrl(name: string): string {
  return `${BASE}${FACE_ATLAS[name]?.url ?? ""}`;
}

/** 表の絵を読みこむ（1回だけ）。 */
export function loadFaceAtlas(): Promise<void> {
  if (loading) return loading;
  if (typeof Image === "undefined") return Promise.resolve();
  loading = Promise.all(
    Object.keys(FACE_ATLAS).map(
      (name) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            images.set(name, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = faceSheetUrl(name);
        }),
    ),
  ).then(() => {
    ready = images.size > 0;
    if (ready) listeners.forEach((fn) => fn());
  });
  return loading;
}

export function faceCell(sheet: string, col: number, row: number): FaceBox | null {
  return FACE_ATLAS[sheet]?.cells[row]?.[col] ?? null;
}

const tintCache = new Map<string, HTMLCanvasElement>();

function tinted(sheet: string, box: FaceBox, color: string): CanvasImageSource | null {
  const img = images.get(sheet);
  if (!img) return null;
  const key = `tint|${sheet}|${box.join(",")}|${color}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = box[2];
  c.height = box[3];
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, box[0], box[1], box[2], box[3], 0, 0, box[2], box[3]);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, box[2], box[3]);
  if (tintCache.size >= 128) tintCache.clear();
  tintCache.set(key, c);
  return c;
}

function parseHex(hex: string): [number, number, number] {
  const s = hex.replace("#", "");
  const n = parseInt(
    s.length === 3
      ? s
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : s,
    16,
  );
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 目の 茶色い ひとみ部分だけを 選んだ 色に変える（白い 光・白目・こげ茶の ふちは 残す）。 */
function recolorIris(sheet: string, box: FaceBox, color: string): CanvasImageSource | null {
  const img = images.get(sheet);
  if (!img) return null;
  const key = `iris|${sheet}|${box.join(",")}|${color}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = box[2];
  c.height = box[3];
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, box[0], box[1], box[2], box[3], 0, 0, box[2], box[3]);
  try {
    const data = g.getImageData(0, 0, box[2], box[3]);
    const px = data.data;
    const [tr, tg, tb] = parseHex(color);
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3]! < 20) continue;
      const r = px[i]!;
      const gr = px[i + 1]!;
      const b = px[i + 2]!;
      const mx = Math.max(r, gr, b);
      const mn = Math.min(r, gr, b);
      // 白い ハイライト・白目は そのまま
      if (mn > 185) continue;
      // こげ茶の ふち・くろめは そのまま
      if (mx < 56) continue;
      // 茶色い ひとみ（r が b より大きい 暖色）を なめらかに ぬりかえる
      const warmth = Math.max(0, Math.min(1, (r - b - 6) / 30));
      const mid =
        Math.max(0, Math.min(1, (mx - 54) / 34)) * Math.max(0, Math.min(1, (190 - mn) / 45));
      const blend = warmth * mid;
      if (blend <= 0.01) continue;
      const luma = (0.299 * r + 0.587 * gr + 0.114 * b) / 110;
      const k = 0.62 + 0.45 * Math.min(1.25, luma);
      px[i] = Math.min(255, Math.round(r * (1 - blend) + Math.min(255, tr * k) * blend));
      px[i + 1] = Math.min(255, Math.round(gr * (1 - blend) + Math.min(255, tg * k) * blend));
      px[i + 2] = Math.min(255, Math.round(b * (1 - blend) + Math.min(255, tb * k) * blend));
    }
    g.putImageData(data, 0, 0);
  } catch {
    // テスト環境などで getImageData が使えないときは そのまま
  }
  if (tintCache.size >= 128) tintCache.clear();
  tintCache.set(key, c);
  return c;
}

export interface PartOptions {
  /** 左右に反転する（反対がわの目・まゆ・ほっぺ）。 */
  mirror?: boolean;
  /** この マスの絵の中心を基準にする（目の とじる・にこにこ を、ひらいた目と同じ所に置く）。 */
  anchor?: [col: number, row: number];
  /** 色をぬりかえる（まゆを髪の色に、など）。 */
  tint?: string;
  /** 目の ひとみの色を変える（白い光と ふちは残す）。 */
  irisColor?: string;
  alpha?: number;
  /** 横の ちぢめ（球に貼ると横に のびるので、少し ちぢめて描く）。 */
  squash?: number;
}

/** パーツを1つ描く。(x, y) が基準の中心、s は 表の 1px → 顔の絵の px。 */
export function drawFacePart(
  ctx: CanvasRenderingContext2D,
  sheet: string,
  col: number,
  row: number,
  x: number,
  y: number,
  s: number,
  o: PartOptions = {},
): void {
  const box = faceCell(sheet, col, row);
  const img = images.get(sheet);
  if (!box || !img) return;
  // 基準のマスの絵の中心と、この絵の中心の ずれ（どちらも、それぞれのマスの中での位置で くらべる）
  const sh = FACE_ATLAS[sheet]!;
  const cw = sh.w / 6;
  const ch = sh.h / 4;
  const [ac, ar] = o.anchor ?? [col, row];
  const ref = faceCell(sheet, ac, ar) ?? box;
  const sx = s * (o.squash ?? 0.88);
  const sy = s;
  const dx = (box[0] + box[2] / 2 - col * cw - (ref[0] + ref[2] / 2 - ac * cw)) * sx;
  const dy = (box[1] + box[3] / 2 - row * ch - (ref[1] + ref[3] / 2 - ar * ch)) * sy;
  const w = box[2] * sx;
  const h = box[3] * sy;
  ctx.save();
  ctx.translate(x, y);
  if (o.mirror) ctx.scale(-1, 1);
  ctx.globalAlpha = o.alpha ?? 1;
  if (o.tint) {
    const src = tinted(sheet, box, o.tint);
    if (src) ctx.drawImage(src, dx - w / 2, dy - h / 2, w, h);
  } else if (o.irisColor) {
    const src = recolorIris(sheet, box, o.irisColor);
    if (src) ctx.drawImage(src, dx - w / 2, dy - h / 2, w, h);
  } else {
    ctx.drawImage(img, box[0], box[1], box[2], box[3], dx - w / 2, dy - h / 2, w, h);
  }
  ctx.restore();
}

// 遠くからも表情を読み取れるよう、瞳・上まぶた・反射光を同じ座標系で描く。
export const SIMPLE_EYES = ["round", "bright", "sharp", "droopy"] as const;
export function drawSimpleEye(
  ctx: CanvasRenderingContext2D,
  style: AvatarConfig["eyes"],
  x: number,
  y: number,
  width: number,
  side: number,
  iris = "#9c5536",
  mood = "normal",
) {
  const bright = style === "bright";
  const soft = style === "droopy";
  const sharp = style === "sharp";
  const ink = "#3a2325";
  const size = (width / 64) * (mood === "surprised" ? 1.09 : 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * (mood === "thinking" ? 0.81 : 1));
  const rx = sharp ? 25 : soft ? 26 : bright ? 27 : 24;
  const ry = sharp ? 29 : soft ? 30 : bright ? 34 : 33;
  const oval = (u: number, v: number, w: number, h: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(u, v, w, h, 0, 0, 2 * Math.PI);
    ctx.fill();
  };
  ctx.rotate(side * (soft ? 0.115 : sharp ? -0.018 : 0));
  if (sharp) {
    ctx.beginPath();
    ctx.moveTo(-40, -12 + side * 3);
    ctx.quadraticCurveTo(0, -36, 40, -12 - side * 3);
    ctx.lineTo(40, 40);
    ctx.lineTo(-40, 40);
    ctx.clip();
  }
  if (soft || bright) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(-rx, -5);
    ctx.bezierCurveTo(-rx + 1, -ry - 5, 9, -ry - 13, rx - 5, -ry + 7);
    ctx.quadraticCurveTo(rx + 3, -ry + 12, rx + 12, -ry + 4);
    ctx.quadraticCurveTo(rx + 10, -ry + 16, rx - 1, -ry + 19);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.restore();
  }
  oval(0, 0, rx, ry, ink);
  const glow = ctx.createLinearGradient(0, -ry, 0, ry);
  glow.addColorStop(0, ink);
  glow.addColorStop(0.24, "#42282a");
  glow.addColorStop(1, iris);
  oval(0, 1, rx - 3, ry - 4, glow);
  oval(-side * 1.8 + (mood === "thinking" ? 3 : 0), -4, rx * 0.59, ry * 0.65, "#302025");
  oval(-8, sharp ? -9 : -ry * 0.43, 7.5, 8.1, "#fffdf5");
  if (bright) oval(9, -7, 3.5, 3.5, "#fffdf5");
  oval(7, ry * 0.62, 5.2, 3.3, "rgba(255,224,159,.64)");
  ctx.restore();
}
