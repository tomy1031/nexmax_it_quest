import { useMemo } from "react";
import * as THREE from "three";
import { box, FLAT, merge } from "@/factory/kit";
import { pool, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";

/**
 * 部屋の 仕上げ（床の 絵・こしの 板・がく。docs/design/28_画面の見た目の底上げ.md §5）。
 * 無地の 床と かべを、日本の 駅や 会社らしい 石・木・じゅうたんに する。
 * 床は 1まいの 絵、板は 部屋の 形に まとめる ので、描く 回数は ほとんど ふえない。見た目だけ。当たりは 変えない。
 */

type Extent = [x0: number, z0: number, x1: number, z1: number];

/** やわらかい 光の すじ（天井の 明かりが 床に うつる）。 */
function glow(ctx: CanvasRenderingContext2D, lamps: [number, number][], c = "#ffffff") {
  for (const [x, z] of lamps) {
    pool(ctx, x, z, 1.9, 1.5, `${c}66`);
    pool(ctx, x, z, 0.8, 0.9, `${c}77`);
  }
}

/** かべぎわを 少し こく する（部屋の 奥行き）。 */
function edge(ctx: CanvasRenderingContext2D, [x0, z0, x1, z1]: Extent, k: number) {
  const side = (g: CanvasGradient, x: number, z: number, w: number, d: number) => {
    g.addColorStop(0, `rgba(96,74,92,${k})`);
    g.addColorStop(1, "rgba(96,74,92,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, z, w, d);
  };
  side(ctx.createLinearGradient(x0, 0, x0 + 1.1, 0), x0, z0, 1.1, z1 - z0);
  side(ctx.createLinearGradient(x1, 0, x1 - 1.1, 0), x1 - 1.1, z0, 1.1, z1 - z0);
  side(ctx.createLinearGradient(0, z0, 0, z0 + 1.1), x0, z0, x1 - x0, 1.1);
}

interface FloorOpts {
  lamps?: [number, number][];
  /** 上から 描く 物（案内の 線・点字ブロック・マットなど）。 */
  marks?: PaintFloor;
}

/** みがいた 石の 床。a・b の 2色を まぜて 敷く。 */
export function stoneFloor(
  ext: Extent,
  o: FloorOpts & { a: string; b: string; step?: number; grout?: string; checker?: boolean },
): PaintFloor {
  return (ctx) => {
    const [x0, z0, x1, z1] = ext;
    const s = o.step ?? 0.9;
    const r = random(41);
    ctx.fillStyle = o.a;
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
    for (let i = 0, x = x0; x < x1; x += s, i += 1)
      for (let j = 0, z = z0; z < z1; z += s, j += 1) {
        if (o.checker ? (i + j) % 2 : r() < 0.42) {
          ctx.fillStyle = o.b;
          ctx.fillRect(x, z, s, s);
        }
        ctx.fillStyle = r() < 0.5 ? "#ffffff1c" : "#6b56630d";
        ctx.fillRect(x, z, s, s);
        // 目地と、石の 上の はしの 光
        ctx.fillStyle = o.grout ?? "#8d7f7a55";
        ctx.fillRect(x, z, s, 0.014);
        ctx.fillRect(x, z, 0.014, s);
        ctx.fillStyle = "#ffffff70";
        ctx.fillRect(x + 0.014, z + 0.014, s - 0.02, 0.012);
      }
    for (let i = 0; i < 2600; i += 1) {
      ctx.fillStyle = r() < 0.55 ? "#ffffff55" : "#6050652a";
      ctx.fillRect(x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), 0.02, 0.02);
    }
    glow(ctx, o.lamps ?? []);
    edge(ctx, ext, 0.2);
    o.marks?.(ctx);
  };
}

/** 木の 床（x の 向きに 長い 板）。 */
export function plankFloor(
  ext: Extent,
  o: FloorOpts & { tones: string[]; wide?: number },
): PaintFloor {
  const paint: PaintFloor = (ctx) => {
    const [x0, z0, x1, z1] = ext;
    const w = o.wide ?? 0.2;
    const r = random(23);
    for (let z = z0; z < z1; z += w) {
      let x = x0 - r() * 1.4;
      while (x < x1) {
        const len = 1.1 + r() * 0.9;
        ctx.fillStyle = o.tones[Math.floor(r() * o.tones.length)]!;
        ctx.fillRect(x, z, len, w);
        ctx.fillStyle = "#6b3f2618";
        for (let k = 0; k < 3; k += 1)
          ctx.fillRect(x + r() * len * 0.4, z + r() * w, len * (0.3 + r() * 0.4), 0.01);
        ctx.fillStyle = "#6b3f2650";
        ctx.fillRect(x, z, 0.012, w);
        ctx.fillRect(x, z, len, 0.01);
        ctx.fillStyle = "#fff6df55";
        ctx.fillRect(x + 0.012, z + 0.01, len, 0.01);
        x += len;
      }
    }
    glow(ctx, o.lamps ?? [], "#fff3d6");
    edge(ctx, ext, 0.2);
    o.marks?.(ctx);
  };
  paint.surf = "wood";
  return paint;
}

/** タイルカーペット（日本の 会社の 床）。 */
export function carpetFloor(
  ext: Extent,
  o: FloorOpts & { a: string; b: string; line?: string },
): PaintFloor {
  const paint: PaintFloor = (ctx) => {
    const [x0, z0, x1, z1] = ext;
    const r = random(67);
    const s = 0.5;
    for (let i = 0, x = x0; x < x1; x += s, i += 1)
      for (let j = 0, z = z0; z < z1; z += s, j += 1) {
        ctx.fillStyle = r() < 0.32 ? o.b : o.a;
        ctx.fillRect(x, z, s + 0.01, s + 0.01);
        // 1まい おきに 毛の 向きを かえる
        ctx.fillStyle = "#ffffff16";
        for (let k = 0; k < 7; k += 1)
          if ((i + j) % 2) ctx.fillRect(x + 0.03 + k * 0.07, z, 0.022, s);
          else ctx.fillRect(x, z + 0.03 + k * 0.07, s, 0.022);
        ctx.fillStyle = o.line ?? "#4a3a5e14";
        ctx.fillRect(x, z, s, 0.01);
        ctx.fillRect(x, z, 0.01, s);
      }
    glow(ctx, o.lamps ?? []);
    edge(ctx, ext, 0.2);
    o.marks?.(ctx);
  };
  paint.surf = "carpet";
  return paint;
}

/** 点字ブロックの 線（黄色。まっすぐ）。 */
export function tactile(ctx: CanvasRenderingContext2D, x: number, z0: number, z1: number, w = 0.4) {
  ctx.fillStyle = "#b9873e40";
  ctx.fillRect(x - w / 2 - 0.02, z0, w + 0.05, z1 - z0);
  for (let z = z0; z < z1; z += w) {
    const d = Math.min(w, z1 - z);
    ctx.fillStyle = "#f7c548";
    ctx.fillRect(x - w / 2, z, w, d - 0.012);
    ctx.fillStyle = "#ffe08e";
    for (let k = 0; k < 4; k += 1)
      ctx.fillRect(x - w / 2 + w * (0.12 + k * 0.215), z + 0.03, w * 0.1, d - 0.07);
  }
}

export interface PanelOpts {
  /** 板の 高さ。 */
  h?: number;
  face?: string;
  rib?: string;
  cap?: string;
  /** たての 線の 間（0 なら 平らな 板）。 */
  gap?: number;
}

/**
 * こしの 板（かべの 下の 木の 板と 細い ふち）。from・to は かべに そった はし、at は かべの 面の 所。
 * along = "x" は z = at の かべ、"z" は x = at の かべ。out は 部屋の 内がわの 向き（1 か -1）。
 */
export function wainscot(
  along: "x" | "z",
  at: number,
  from: number,
  to: number,
  out: 1 | -1,
  { h = 0.95, face = "#e2bb8a", rib = "#cf9f6a", cap = "#b98350", gap = 0.24 }: PanelOpts = {},
): Parts {
  const len = to - from;
  const mid = (from + to) / 2;
  const put = (l: number, hh: number, d: number, c: string, u: number, y: number, off: number) =>
    along === "x"
      ? box(l, hh, d, c, { pos: [u, y, at + out * off] })
      : box(d, hh, l, c, { pos: [at + out * off, y, u] });
  const p: Parts = [
    put(len, h, 0.03, face, mid, h / 2, 0.015),
    put(len, 0.12, 0.05, cap, mid, 0.06, 0.025),
    put(len, 0.05, 0.07, cap, mid, h, 0.035),
  ];
  if (gap > 0) {
    const n = Math.max(1, Math.round(len / gap));
    for (let i = 0; i < n; i += 1)
      p.push(
        put(
          (len / n) * 0.42,
          h - 0.2,
          0.02,
          rib,
          from + ((i + 0.5) * len) / n,
          h / 2 + 0.03,
          0.035,
        ),
      );
  }
  return p;
}

const pictures = new Map<string, THREE.CanvasTexture>();

/** 今 ある 絵の 一部を、小さい 絵に して 使い回す（大きい 絵を そのまま GPU に のせない）。 */
function picture(src: string, aspect: number, crop: [number, number, number]): THREE.CanvasTexture {
  const key = `${src}|${aspect.toFixed(3)}|${crop.join()}`;
  const hit = pictures.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = aspect >= 1 ? 640 : 384;
  canvas.height = Math.round(canvas.width / aspect);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f3e7d3";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    // crop = [左, 上, はば]（絵の 大きさを 1 と する）。高さは 形に 合わせる
    const w = img.width * crop[2];
    ctx.drawImage(
      img,
      img.width * crop[0],
      img.height * crop[1],
      w,
      w / aspect,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    tex.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}img/${src}`;
  pictures.set(key, tex);
  return tex;
}

/** かべに かける 絵（木の わくと 白い ふち）。正面は +z。字は 書かない。 */
export function WallPicture({
  src,
  w,
  h,
  position,
  yaw = 0,
  crop = [0, 0, 1],
  frame = "#a9744a",
}: {
  /** public/img/ からの 名前。 */
  src: string;
  w: number;
  h: number;
  position: [number, number, number];
  yaw?: number;
  crop?: [number, number, number];
  frame?: string;
}) {
  const [a, b, c] = crop;
  const map = useMemo(() => picture(src, w / h, [a, b, c]), [src, w, h, a, b, c]);
  const geo = useMemo(
    () =>
      merge([
        box(w + 0.16, h + 0.16, 0.04, frame),
        box(w + 0.09, h + 0.09, 0.02, "#fffaf0", { pos: [0, 0, 0.018] }),
      ]),
    [w, h, frame],
  );
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      <mesh position={[0, 0, 0.032]} raycast={() => null}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={map} color="#f7f3ee" toneMapped={false} />
      </mesh>
    </group>
  );
}
