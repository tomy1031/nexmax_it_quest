import { useEffect, useState } from "react";
import * as THREE from "three";
import { faceModeOf, useGame, useSettings } from "@/lib/store";
import { usePhotoUrl } from "@/ui/use-photo";

/**
 * 写真の 顔（docs/design/00_全体設計.md §7「自分の 顔」）。
 * 設定で「写真の 顔」を 選んだ ときだけ、自分の ちびキャラの 顔の 前に 写真を まるく 切って 貼る。
 * 写真は 端末の 中だけ（src/lib/photo.ts）。ここでも どこにも 送らない。
 */

/** 写真の まるの 中に 入る 部分（写真の 1辺に 対する わりあい。少し 寄せて 顔を 大きく 見せる）。 */
const ZOOM = 0.62;

/**
 * 写真を まるく 切った 絵を 作る（まわりは すきとおる）。
 * ふちは やわらかく ぼかし、白い ふちどりと パステルの 線で「わざと まるく した」顔に 見せる。
 */
export function paintPhotoFace(
  img: CanvasImageSource,
  w: number,
  h: number,
  size: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const c = size / 2;
  const r = size * 0.47;
  // 写真（中央を 正方形に 切って、少し 寄せる）
  const side = Math.min(w, h) * ZOOM;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, c - r, c - r, r * 2, r * 2);
  // まわりを 少し 明るく（顔の はだに なじませる）
  const glow = ctx.createRadialGradient(c, c, r * 0.72, c, c, r);
  glow.addColorStop(0, "rgba(255,248,240,0)");
  glow.addColorStop(1, "rgba(255,248,240,0.45)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  // ふちどり（白・パステルの ピンク）
  ctx.lineWidth = size * 0.028;
  ctx.strokeStyle = "#fffaf3";
  ctx.beginPath();
  ctx.arc(c, c, r - ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = size * 0.012;
  ctx.strokeStyle = "#f7b6c8";
  ctx.beginPath();
  ctx.arc(c, c, r + size * 0.004, 0, Math.PI * 2);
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
