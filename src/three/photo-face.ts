import { useEffect, useState } from "react";
import * as THREE from "three";
import { faceModeOf, useGame, useSettings } from "@/lib/store";
import { usePhotoUrl } from "@/ui/use-photo";

/**
 * 写真の 顔（docs/design/00_全体設計.md §7「自分の 顔」）。
 * 設定で「写真の 顔」を 選んだ ときだけ、自分の ちびキャラの 顔の 前に 写真を まるく 切って 貼る。
 * 写真は 端末の 中だけ（src/lib/photo.ts）。ここでも どこにも 送らない。
 */

/**
 * 写真を 貼る 形（観光地の「顔はめパネル」のように、アバターの 顔が 見える 所を ほぼ 全部 おおう）。
 * 頭の 半径（HEAD_R）を 1 と した 長さ。y は 頭の 中心からの 高さ、rx・ry は 横・たての 半径。
 * 横は 頭の 幅の 約7割（ほお まで）、上は 前髪の 下に 少し かくれ、下は あごまで。
 */
export const PHOTO_SHAPE = { y: -0.3, rx: 0.84, ry: 0.7 };
/** 角の まるい 形の 強さ（2 = だ円。大きいほど 四角に 近い）。 */
export const SQUIRCLE = 2.6;
/** 顔が 見つからない ときの 切り方: 写真の 横の うち 形に 入れる わりあいと、中心の 高さ（上寄り。証明写真の ように 頭が 上に ある 写真が 多い）。 */
const FALLBACK = { zoom: 0.7, y: 0.42 };

/**
 * 写真の 中の 顔の だいたいの 場所（はだの 色の 点の まとまり）。見つからなければ null。
 * 小さく した 写真で、はだの 色（YCbCr の よく 使われる はば）の 点を 数え、
 * 上の 4分の3 の 中で いちばん 多い 所の まわりの 重心と 広がりを 顔と みなす（首や 手は 下に あるので 外れやすい）。
 */
export function findFace(
  img: CanvasImageSource,
  w: number,
  h: number,
): { x: number; y: number; size: number } | null {
  const N = 48;
  const c = document.createElement("canvas");
  c.width = N;
  c.height = N;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h, 0, 0, N, N);
  const d = ctx.getImageData(0, 0, N, N).data;
  const skin: [number, number][] = [];
  for (let y = 0; y < N * 0.8; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const i = (y * N + x) * 4;
      const r = d[i]!;
      const g = d[i + 1]!;
      const b = d[i + 2]!;
      const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
      if (cb > 77 && cb < 127 && cr > 135 && cr < 173 && r > 60) skin.push([x, y]);
    }
  }
  if (skin.length < N * N * 0.02) return null;
  // いちばん 上の まとまり（顔）を 取る: はだの 点が 多い 行の うち、上から 最初の 山
  const rows = new Array<number>(N).fill(0);
  for (const [, y] of skin) rows[y]! += 1;
  const peak = Math.max(...rows);
  let top = rows.findIndex((n) => n >= peak * 0.35);
  if (top < 0) top = 0;
  const near = skin.filter(([, y]) => y >= top && y < top + N * 0.45);
  if (near.length < 10) return null;
  const mx = near.reduce((a, [x]) => a + x, 0) / near.length;
  const my = near.reduce((a, [, y]) => a + y, 0) / near.length;
  const sx = Math.sqrt(near.reduce((a, [x]) => a + (x - mx) ** 2, 0) / near.length);
  // 顔の はば ≒ 横の 広がり × 3.6（一様な だ円の 標準偏差は 半径の 半分）
  const size = Math.min(1, Math.max(0.15, (sx * 3.6) / N));
  return { x: (mx / N) * w, y: (my / N) * h, size: size * w };
}

/** 角の まるい 形（スーパーだ円）の 道を かく。 */
function squirclePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, a: number, b: number) {
  ctx.beginPath();
  const n = 96;
  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + a * Math.sign(c) * Math.abs(c) ** (2 / SQUIRCLE);
    const y = cy + b * Math.sign(s) * Math.abs(s) ** (2 / SQUIRCLE);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * 写真を 顔の 形（角の まるい だ円）に 切った 絵を 作る（まわりは すきとおる）。
 * 絵の 横:たて は PHOTO_SHAPE の rx:ry と 同じ（3D に 貼っても のびない）。
 * ふちは 白い 細い 線で「わざと 顔に した」ように 見せる。
 */
export function paintPhotoFace(
  img: CanvasImageSource,
  w: number,
  h: number,
  size: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const cw = size;
  const ch = Math.round((size * PHOTO_SHAPE.ry) / PHOTO_SHAPE.rx);
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const line = size * 0.022;
  const a = cw / 2 - line / 2;
  const b = ch / 2 - line / 2;
  // 写真の 切り出し（横:たて を 形に 合わせる）。顔が 見つかれば 顔を 真ん中に、無ければ 上寄りの 中央
  const face = findFace(img, w, h);
  let sw = face ? face.size * 1.18 : w * FALLBACK.zoom;
  let sh = (sw * ch) / cw;
  if (sh > h) {
    sh = h;
    sw = (sh * cw) / ch;
  }
  if (sw > w) {
    sw = w;
    sh = (sw * ch) / cw;
  }
  const fx = face ? face.x : w / 2;
  // はだの 重心は 目より 少し 下（ほお）なので、少し 上に ずらす
  const fy = face ? face.y - sh * 0.04 : h * FALLBACK.y;
  const sx = Math.min(Math.max(fx - sw / 2, 0), w - sw);
  const sy = Math.min(Math.max(fy - sh / 2, 0), h - sh);
  ctx.save();
  squirclePath(ctx, cw / 2, ch / 2, a, b);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
  // ふちを 少し 明るく（はだに なじませる）
  const glow = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(a, b) * 0.75, cw / 2, ch / 2, a);
  glow.addColorStop(0, "rgba(255,248,240,0)");
  glow.addColorStop(1, "rgba(255,248,240,0.35)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cw, ch);
  ctx.restore();
  // ふちどり（白）
  ctx.lineWidth = line;
  ctx.strokeStyle = "#fffaf3";
  squirclePath(ctx, cw / 2, ch / 2, a, b);
  ctx.stroke();
  return canvas;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("photo load failed"));
    img.src = url;
  });
}

/**
 * 自分の 写真の 顔の 絵（3D 用）。アバターの 顔の ときは null。
 * 設定の 写真を 変えた・消した（"nexmax-photo" の 合図）ときは 作り直し、前の 絵は すてる（dispose）。
 */
export function usePhotoFace(): THREE.Texture | null {
  const mode = useGame((s) => faceModeOf(s.profile));
  const url = usePhotoUrl();
  const low = useSettings((s) => s.quality) === "low";
  const [made, setMade] = useState<{ key: string; tex: THREE.Texture } | null>(null);
  const want = mode === "photo" ? url : null;
  const key = want ? `${want}|${low ? 256 : 512}` : "";

  useEffect(() => {
    if (!want) return;
    let alive = true;
    let tex: THREE.Texture | null = null;
    void loadImage(want)
      .then((img) => {
        if (!alive) return;
        const canvas = paintPhotoFace(img, img.naturalWidth, img.naturalHeight, low ? 256 : 512);
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = low ? 1 : 4;
        setMade({ key: `${want}|${low ? 256 : 512}`, tex });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      // 前の 絵は すてる（写真を 変えた・消した・アバターの 顔に もどした）
      tex?.dispose();
    };
  }, [want, low]);

  return want && made?.key === key ? made.tex : null;
}
