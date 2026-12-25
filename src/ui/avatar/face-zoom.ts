import { paintFaceCrop } from "@/three/chibi";
import type { AvatarLook } from "@/three/face-parts";

/**
 * 顔の カードの 絵で 寄る 所: [横, たて, はば]（mm。原点は 頭の まん中・x は 右・y は 下。avatar/head.ts の FACE と 同じ）。
 * 選ぶ 物が、カードの 中で いちばん 大きく 見える 所に する。
 */
const ZOOMS = {
  /** 目から 口まで。 */
  face: [0, 80, 390],
  brow: [0, -17, 290],
  nose: [0, 88, 128],
  mouth: [0, 114, 190],
  /** 片方の ほお（目は 半分だけ）。 */
  cheek: [106, 92, 176],
  /** 口の 横・目の 下・鼻の 上。 */
  lip: [34, 112, 132],
  tear: [104, 76, 150],
  bridge: [0, 76, 190],
} as const satisfies Record<string, readonly [x: number, y: number, w: number]>;
export type Zoom = keyof typeof ZOOMS;

/** paintFaceCrop の "cheek" が 描く はばと、たての まん中（chibi.ts の FACE_CROPS）。 */
const SHEET = { w: 390, y: 80 };

/** 3D の 顔と 同じ 絵を 大きく 描いて、寄る 所だけ 写す。 */
export function paintZoom(canvas: HTMLCanvasElement, look: AvatarLook, zoom: Zoom) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const [x, y, w] = ZOOMS[zoom];
  const { width: W, height: H } = canvas;
  const k = W / w;
  const sheet = document.createElement("canvas");
  sheet.width = Math.round(SHEET.w * k);
  sheet.height = Math.ceil(2 * Math.abs(y - SHEET.y) * k + H);
  paintFaceCrop(sheet, look, "cheek");
  ctx.fillStyle = look.skin;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(sheet, (W - sheet.width) / 2 - x * k, (H - sheet.height) / 2 - (y - SHEET.y) * k);
  // 鼻は はだと 近い 色なので、カードの 中だけ、はだとの ちがいを 大きく する
  if (zoom === "nose") {
    const img = ctx.getImageData(0, 0, W, H);
    const skin = [1, 3, 5].map((i) => parseInt(look.skin.slice(i, i + 2), 16));
    for (let i = 0; i < img.data.length; i += 1)
      if (i % 4 < 3) img.data[i] = skin[i % 4]! + (img.data[i]! - skin[i % 4]!) * 1.7;
    ctx.putImageData(img, 0, 0);
  }
}
