import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { t, type UiKey } from "@/lib/t";
import { useSettings } from "@/lib/store";
import { artGeometry, ArtQuads, type ArtItem } from "@/factory/art";
import { block, box, FLAT, glowMaterial, merge, PASTEL, pastelize } from "@/factory/kit";
import { surfaced, type SurfaceName } from "@/factory/surface-atlas";
import { player } from "@/three/player";
import {
  drawRuby,
  ensureFont,
  FONT_FAMILY,
  makeCanvas,
  roundRect,
  toTexture,
} from "@/factory/text-canvas";

/**
 * 地下の駅の部品（「8番出口」の地下通路の空気をまねる: 白いタイルのかべ・同じポスターのならび・
 * 長い蛍光灯・黄色の出口の看板）。どれも同じテクスチャを使い回して、数を置いても重くしない。
 */

// ---------- 白いタイルのかべ ----------

const tileCache = new Map<string, THREE.CanvasTexture>();

/** つやの ある 白い タイル 4×4 まい。かどが 丸く、上の ふちに 光、まわりに へこんだ 目地。 */
function tileTexture(color: string, grout: string): THREE.CanvasTexture {
  const key = `${color}|${grout}`;
  const hit = tileCache.get(key);
  if (hit) return hit;
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, size, size);
  const s = size / 4;
  const base = new THREE.Color(color);
  for (let i = 0; i < 4; i += 1)
    for (let j = 0; j < 4; j += 1) {
      const [x, y] = [i * s, j * s];
      // タイルごとに、ほんの 少し 明るさを 変える
      const k = 0.985 + (((i * 7 + j * 13) % 5) / 5) * 0.03;
      const tone = (m: number) =>
        `#${base
          .clone()
          .multiplyScalar(k * m)
          .getHexString()}`;
      const face = ctx.createLinearGradient(x, y, x + s * 0.4, y + s);
      face.addColorStop(0, tone(1.03));
      face.addColorStop(0.55, tone(1));
      face.addColorStop(1, tone(0.955));
      ctx.fillStyle = "rgba(120,96,72,0.16)";
      roundRect(ctx, x + 4, y + 5, s - 6, s - 6, 9);
      ctx.fill();
      ctx.fillStyle = face;
      roundRect(ctx, x + 3, y + 3, s - 7, s - 7, 9);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      roundRect(ctx, x + 11, y + 9, s - 24, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      roundRect(ctx, x + 9, y + 12, 4, s * 0.4, 2);
      ctx.fill();
    }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tileCache.set(key, tex);
  return tex;
}

/**
 * タイルのかべ（板1枚）。size は [横, たて]（m）。板の正面（+z）が見える側。
 * tile はタイル1枚の大きさ（m）。band を渡すと、線の色の帯を腰の高さに引く。
 * surf を 渡すと タイルでは なく、その 模様の かべ（しっくい など）に する。
 */
export function TileWall({
  size,
  position,
  rotationY = 0,
  tile = 0.2,
  color = "#fffdf8",
  grout = "#ddd7cd",
  band,
  bandY = 1.0,
  surf,
}: {
  size: [number, number];
  position: [number, number, number];
  rotationY?: number;
  tile?: number;
  color?: string;
  grout?: string;
  band?: string;
  /** 帯の高さ（板の下のはしから）。 */
  bandY?: number;
  surf?: SurfaceName;
}) {
  const [w, h] = size;
  const map = useMemo(() => {
    const tex = tileTexture(color, grout).clone();
    tex.repeat.set(w / (tile * 4), h / (tile * 4));
    tex.needsUpdate = true;
    return tex;
  }, [color, grout, w, h, tile]);
  useEffect(() => () => map.dispose(), [map]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: surf ? null : map,
      color: surf ? color : "#ffffff",
      roughness: surf ? 0.85 : 0.35,
      metalness: 0.02,
    });
    return surf ? surfaced(m, surf) : m;
  }, [map, surf, color]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh raycast={() => null} material={mat}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {band && (
        <mesh position={[0, -h / 2 + bandY, 0.01]} raycast={() => null}>
          <planeGeometry args={[w, 0.22]} />
          <meshStandardMaterial color={band} roughness={0.4} />
        </mesh>
      )}
    </group>
  );
}

// ---------- 蛍光灯の列 ----------

/** 天井の蛍光灯の列。xs の位置に、z の向きへ長く並べる。 */
export function LightStrips({
  xs,
  y,
  from,
  to,
  rotationY = 0,
}: {
  xs: number[];
  y: number;
  from: number;
  to: number;
  rotationY?: number;
}) {
  const geo = useMemo(() => {
    if (xs.length === 0) return null;
    const p: THREE.BufferGeometry[] = [];
    for (const x of xs) {
      for (let z = from; z < to - 0.6; z += 1.5) {
        p.push(box(0.16, 0.05, 1.3, "#ffffff", { pos: [x, y, z + 0.65] }));
      }
    }
    return merge(p);
  }, [xs, y, from, to]);
  const housing = useMemo(() => {
    if (xs.length === 0) return null;
    const p: THREE.BufferGeometry[] = [];
    for (const x of xs)
      p.push(box(0.3, 0.06, to - from, "#e6dfd2", { pos: [x, y + 0.05, (from + to) / 2] }));
    return merge(p);
  }, [xs, y, from, to]);
  const glow = useMemo(() => glowMaterial("#fff8e8", 1.35), []);
  if (!geo || !housing) return null;
  return (
    <group rotation={[0, rotationY, 0]}>
      <mesh geometry={housing} material={FLAT} raycast={() => null} />
      <mesh geometry={geo} material={glow} raycast={() => null} />
    </group>
  );
}

// ---------- ポスター ----------

export type PosterKind = "manner" | "osaka" | "cafe" | "rush" | "nexmax" | "ginkgo";
export const POSTER_KINDS: PosterKind[] = ["manner", "osaka", "cafe", "rush", "nexmax", "ginkgo"];

/** ポスターの 列に 入れる 物: 案内の ポスターか、日本の 景色（posters-japan の ます目 0〜7）。 */
export type PosterItem = PosterKind | number;
/** 日本の 景色の ポスター（横4×たて2）: 城と 桜・赤い 鳥居・富士山・奈良／いちょう・お茶・神戸の 港・夕方の まち。 */
export const JAPAN_GRID: [number, number] = [4, 2];

const PW = 0.73;
const PH = 1.03;
const PPM = 520;
const posterCache = new Map<string, THREE.CanvasTexture>();

function txt(key: UiKey): string {
  return t(key);
}

function center(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  // 濃い背景（白い字）のときは、ふりがなも白。明るい背景では青
  const rubyColor = color.toLowerCase() === "#ffffff" ? "#ffffff" : "#0a6bd6";
  drawRuby(ctx, text, x, y, { size, color, align: "center", rubyColor });
}

function english(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.font = `700 ${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
  ctx.textAlign = "left";
}

/** ポスターの絵（形だけ。人の顔やキャラクターは描かない）。 */
const DRAW: Record<PosterKind, (ctx: CanvasRenderingContext2D, w: number, h: number) => void> = {
  manner: (ctx, w, h) => {
    ctx.fillStyle = "#eaf6ff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1f6fd6";
    ctx.fillRect(0, 0, w, h * 0.12);
    // 電話と ×
    ctx.fillStyle = "#26303d";
    roundRect(ctx, w * 0.36, h * 0.2, w * 0.28, h * 0.34, w * 0.04);
    ctx.fill();
    ctx.fillStyle = "#7fd0ff";
    ctx.fillRect(w * 0.39, h * 0.235, w * 0.22, h * 0.25);
    ctx.strokeStyle = "#e5303a";
    ctx.lineWidth = w * 0.05;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.37, w * 0.27, 0, Math.PI * 2);
    ctx.moveTo(w * 0.31, h * 0.24);
    ctx.lineTo(w * 0.69, h * 0.5);
    ctx.stroke();
    center(ctx, txt("poster.manner.title"), w / 2, h * 0.72, w * 0.075, "#13233d");
    english(ctx, txt("poster.manner.en"), w / 2, h * 0.86, w * 0.05, "#3b4c66");
  },
  osaka: (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#ff9a5a");
    g.addColorStop(0.55, "#ffd48a");
    g.addColorStop(1, "#fff4dc");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // お城のかげ（石垣と屋根の重なり）
    ctx.fillStyle = "#3a2f4a";
    ctx.fillRect(w * 0.2, h * 0.5, w * 0.6, h * 0.08);
    const roof = (y: number, half: number) => {
      ctx.beginPath();
      ctx.moveTo(w / 2 - half, y);
      ctx.lineTo(w / 2 + half, y);
      ctx.lineTo(w / 2 + half * 0.7, y - h * 0.045);
      ctx.lineTo(w / 2 - half * 0.7, y - h * 0.045);
      ctx.closePath();
      ctx.fill();
    };
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(
        w / 2 - w * (0.2 - i * 0.04),
        h * (0.5 - (i + 1) * 0.06),
        w * (0.4 - i * 0.08),
        h * 0.06,
      );
      roof(h * (0.5 - i * 0.06), w * (0.26 - i * 0.04));
    }
    center(ctx, txt("poster.osaka.title"), w / 2, h * 0.74, w * 0.1, "#3a2f4a");
    english(ctx, txt("poster.osaka.en"), w / 2, h * 0.86, w * 0.06, "#6a4a3a");
  },
  cafe: (ctx, w, h) => {
    ctx.fillStyle = "#3b2a22";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f4e9dc";
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.25);
    ctx.lineTo(w * 0.7, h * 0.25);
    ctx.lineTo(w * 0.64, h * 0.52);
    ctx.lineTo(w * 0.36, h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c98a4a";
    ctx.fillRect(w * 0.31, h * 0.31, w * 0.38, h * 0.06);
    ctx.strokeStyle = "#f4e9dc";
    ctx.lineWidth = w * 0.02;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w * (0.42 + i * 0.08), h * 0.22);
      ctx.quadraticCurveTo(w * (0.46 + i * 0.08), h * 0.17, w * (0.42 + i * 0.08), h * 0.12);
      ctx.stroke();
    }
    center(ctx, txt("poster.cafe.title"), w / 2, h * 0.68, w * 0.1, "#ffffff");
    center(ctx, txt("poster.cafe.sub"), w / 2, h * 0.8, w * 0.075, "#ffffff");
    english(ctx, txt("poster.cafe.en"), w / 2, h * 0.9, w * 0.05, "#ffffff");
  },
  rush: (ctx, w, h) => {
    ctx.fillStyle = "#fff6d6";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f2c21b";
    ctx.fillRect(0, h * 0.88, w, h * 0.12);
    // 走る人の記号（信号の人と同じ、記号の形）と、閉まるドア
    ctx.fillStyle = "#9aa3ad";
    ctx.fillRect(w * 0.6, h * 0.14, w * 0.14, h * 0.42);
    ctx.fillRect(w * 0.78, h * 0.14, w * 0.14, h * 0.42);
    ctx.strokeStyle = "#e5303a";
    ctx.fillStyle = "#e5303a";
    ctx.lineCap = "round";
    ctx.lineWidth = w * 0.05;
    const cx = w * 0.36;
    ctx.beginPath();
    ctx.arc(cx + w * 0.04, h * 0.2, w * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.27);
    ctx.lineTo(cx - w * 0.04, h * 0.4);
    ctx.lineTo(cx - w * 0.16, h * 0.52);
    ctx.moveTo(cx - w * 0.04, h * 0.4);
    ctx.lineTo(cx + w * 0.1, h * 0.5);
    ctx.moveTo(cx, h * 0.3);
    ctx.lineTo(cx - w * 0.14, h * 0.36);
    ctx.moveTo(cx, h * 0.3);
    ctx.lineTo(cx + w * 0.12, h * 0.33);
    ctx.stroke();
    center(ctx, txt("poster.rush.title"), w / 2, h * 0.7, w * 0.078, "#a01d24");
    english(ctx, txt("poster.rush.en"), w / 2, h * 0.81, w * 0.05, "#5a4a2a");
  },
  nexmax: (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#0b1d4a");
    g.addColorStop(1, "#1aa3d9");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(120,230,255,0.5)";
    ctx.lineWidth = w * 0.006;
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, h * (0.1 + i * 0.05));
      ctx.lineTo(w, h * (0.05 + i * 0.06));
      ctx.stroke();
    }
    english(ctx, "NEXMAX", w / 2, h * 0.36, w * 0.16, "#ffffff");
    english(ctx, "IT QUEST", w / 2, h * 0.47, w * 0.11, "#ffffff");
    center(ctx, txt("poster.nexmax.title"), w / 2, h * 0.72, w * 0.085, "#ffffff");
    english(ctx, txt("poster.nexmax.en"), w / 2, h * 0.84, w * 0.05, "#ffffff");
  },
  ginkgo: (ctx, w, h) => {
    ctx.fillStyle = "#fff8e1";
    ctx.fillRect(0, 0, w, h);
    // イチョウの葉（おうぎの形）
    ctx.fillStyle = "#f2b705";
    for (let i = 0; i < 7; i += 1) {
      const x = w * (0.18 + ((i * 37) % 64) / 100);
      const y = h * (0.12 + ((i * 23) % 40) / 100);
      const r = w * (0.09 + (i % 3) * 0.02);
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.9);
      ctx.arc(x, y + r * 0.9, r, Math.PI * 1.2, Math.PI * 1.8);
      ctx.closePath();
      ctx.fill();
    }
    center(ctx, txt("poster.ginkgo.title"), w / 2, h * 0.7, w * 0.1, "#7a4a00");
    english(ctx, txt("poster.ginkgo.en"), w / 2, h * 0.82, w * 0.05, "#7a5a2a");
  },
};

/** 字の 帯の 色（絵に 合う こい 色）。 */
const POSTER_BAND: Record<PosterKind, string> = {
  manner: "#22588f",
  osaka: "#a34a3a",
  cafe: "#5a3a28",
  rush: "#a03540",
  nexmax: "#1c3170",
  ginkgo: "#8a5a14",
};

const POSTER_FONT_TEXT = POSTER_KINDS.map((k) => t(`poster.${k}.title` as UiKey)).join("");

function drawIllustratedPoster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: PosterKind,
  img: HTMLImageElement,
) {
  const artH = Math.round(h * 0.7);
  // cover クロップで上の絵の枠にきれいに合わせる
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const targetRatio = w / artH;
  const imgRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = kind === "cafe" || kind === "nexmax" ? Math.round((ih - sh) * 0.55) : 0;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, artH);

  // 下 30% は 濃い帯（ポスターごとの 色）で、文字・ふりがなとも必ず白
  ctx.fillStyle = POSTER_BAND[kind];
  ctx.fillRect(0, artH, w, h - artH);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(w * 0.08, artH, w * 0.84, Math.max(2, Math.round(h * 0.005)));

  const title = txt(`poster.${kind}.title` as UiKey);
  const en = txt(`poster.${kind}.en` as UiKey);
  if (kind === "cafe") {
    center(ctx, title, w / 2, artH + (h - artH) * 0.34, w * 0.09, "#ffffff");
    center(ctx, txt("poster.cafe.sub"), w / 2, artH + (h - artH) * 0.64, w * 0.07, "#ffffff");
    english(ctx, en, w / 2, artH + (h - artH) * 0.86, w * 0.046, "#ffffff");
    return;
  }
  if (kind === "nexmax") {
    english(ctx, "NEXMAX IT QUEST", w / 2, artH + (h - artH) * 0.25, w * 0.072, "#7fe7ff");
    center(ctx, title, w / 2, artH + (h - artH) * 0.6, w * 0.085, "#ffffff");
    english(ctx, en, w / 2, artH + (h - artH) * 0.84, w * 0.046, "#ffffff");
    return;
  }
  const size = kind === "manner" || kind === "rush" ? w * 0.072 : w * 0.092;
  center(ctx, title, w / 2, artH + (h - artH) * 0.48, size, "#ffffff");
  english(ctx, en, w / 2, artH + (h - artH) * 0.8, w * 0.048, "#ffffff");
}

function posterTexture(kind: PosterKind, furigana: boolean): THREE.CanvasTexture {
  const key = `${kind}|${furigana}`;
  const hit = posterCache.get(key);
  if (hit) return hit;
  const W = Math.round(PW * PPM);
  const H = Math.round(PH * PPM);
  const [canvas, ctx] = makeCanvas(W, H);
  const tex = toTexture(canvas);
  let loadedImg: HTMLImageElement | null = null;
  const paint = () => {
    ctx.clearRect(0, 0, W, H);
    if (loadedImg) drawIllustratedPoster(ctx, W, H, kind, loadedImg);
    else DRAW[kind](ctx, W, H);
    tex.needsUpdate = true;
  };
  paint();
  const img = new Image();
  img.onload = () => {
    loadedImg = img;
    paint();
  };
  img.src = `${import.meta.env.BASE_URL}img/posters/${kind}.webp`;
  void ensureFont(POSTER_FONT_TEXT + "120").then(paint);
  posterCache.set(key, tex);
  return tex;
}

/** ポスター（B1 の大きさ・銀のわく）。position はポスターの中心。正面は +z。 */
export function Poster({
  kind,
  position,
  rotationY = 0,
}: {
  kind: PosterKind;
  position: [number, number, number];
  rotationY?: number;
}) {
  const furigana = useSettings((s) => s.furigana);
  const map = useMemo(() => posterTexture(kind, furigana), [kind, furigana]);
  const frame = useMemo(() => box(PW + 0.06, PH + 0.06, 0.03, "#c9a77f", { surf: null }), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} raycast={() => null} />
      <mesh position={[0, 0, 0.017]} raycast={() => null}>
        <planeGeometry args={[PW, PH]} />
        <meshStandardMaterial map={map} roughness={0.5} />
      </mesh>
    </group>
  );
}

/** 日本の 景色の ポスターの 大きさ（光る 箱）。 */
const JW = 0.84;
const JH = 1.12;

/** 同じ 絵の ポスターを まとめて 1回で はる。 */
function PosterFaces({ kind, geo }: { kind: PosterKind; geo: THREE.BufferGeometry }) {
  const furigana = useSettings((s) => s.furigana);
  const map = useMemo(() => posterTexture(kind, furigana), [kind, furigana]);
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial map={map} roughness={0.5} />
    </mesh>
  );
}

/**
 * ポスターを等間隔にならべる（「8番出口」の通路のように）。わくは 1つ、同じ 絵は 1回で 描く。
 * kinds に 数字を 入れると、日本の 景色の ポスター（光る 箱）に なる。
 */
export function PosterRow({
  kinds,
  x,
  y = 1.55,
  zs,
  rotationY,
}: {
  kinds: PosterItem[];
  x: number;
  y?: number;
  zs: number[];
  rotationY: number;
}) {
  const key = JSON.stringify([kinds, x, y, zs, rotationY]);
  const { frames, faces, japan } = useMemo(() => {
    const out = Math.sin(rotationY);
    const rot: [number, number, number] = [0, rotationY, 0];
    const frame: THREE.BufferGeometry[] = [];
    const byKind = new Map<PosterKind, ArtItem[]>();
    const art: ArtItem[] = [];
    zs.forEach((z, i) => {
      const kind = kinds[i % kinds.length]!;
      const big = typeof kind === "number";
      const [w, h] = big ? [JW, JH] : [PW, PH];
      frame.push(box(w + 0.08, h + 0.08, 0.05, "#c9a77f", { pos: [x, y, z], rot, surf: null }));
      const item: ArtItem = {
        at: [x + out * 0.028, y, z],
        size: [w, h],
        yaw: rotationY,
        cell: big ? kind : 0,
      };
      if (big) art.push(item);
      else byKind.set(kind, [...(byKind.get(kind) ?? []), item]);
    });
    return {
      frames: merge(frame),
      faces: [...byKind].map(([kind, items]) => ({ kind, geo: artGeometry(items) })),
      japan: art,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(
    () => () => {
      frames.dispose();
      faces.forEach((f) => f.geo.dispose());
    },
    [frames, faces],
  );
  return (
    <>
      <mesh geometry={frames} material={FLAT} raycast={() => null} />
      {faces.map((f) => (
        <PosterFaces key={f.kind} kind={f.kind} geo={f.geo} />
      ))}
      {japan.length > 0 && <ArtQuads name="posters-japan" grid={JAPAN_GRID} items={japan} />}
    </>
  );
}

/** ホームの床の乗車位置のしるし（ドアの前）。 */
export function BoardingMarks({ x, zs, color }: { x: number; zs: number[]; color: string }) {
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [];
    for (const z of zs) {
      p.push(box(0.5, 0.012, 1.3, "#ffffff", { pos: [x, 0.008, z] }));
      p.push(box(0.4, 0.014, 1.2, color, { pos: [x, 0.01, z] }));
      p.push(box(0.12, 0.016, 0.4, "#ffffff", { pos: [x, 0.012, z] }));
    }
    return merge(p);
  }, [x, zs, color]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

// ---------- 柱（カメラと自分の間に入ると、うすく透ける） ----------

/**
 * 駅の柱。かどの 丸い 白い タイルの 角柱・腰の高さに線の色の帯・かどの 金属の あて・下に幅木。
 * カメラと自分（プレイヤー）の間に入った柱は、うすく透けて、前が見えるようにする。
 */
export function Pillars({
  list,
  height,
  band,
  size = 0.62,
}: {
  list: [number, number][];
  height: number;
  band: string;
  size?: number;
}) {
  const geo = useMemo(
    () =>
      merge([
        block(size, height, size, "#ffffff", { round: 0, surf: "tile" }),
        // かどの 金属の あて（タイルの はしを かくす）
        ...[-1, 1].flatMap((sx) =>
          [-1, 1].map((sz) =>
            block(0.07, height, 0.07, "#efe8dc", {
              pos: [sx * (size / 2 - 0.028), 0, sz * (size / 2 - 0.028)],
              round: 0.03,
              surf: null,
            }),
          ),
        ),
        block(size + 0.02, 0.2, size + 0.02, band, { pos: [0, 1.02, 0], round: 0.03 }),
        ...[1.0, 1.22].map((y) =>
          block(size + 0.034, 0.022, size + 0.034, "#e9dfcd", { pos: [0, y, 0], round: 0.01 }),
        ),
        // 足もとの 石と、天井の 受け
        block(size + 0.06, 0.2, size + 0.06, "#b9a58d", { round: 0.05, surf: "stone" }),
        block(size + 0.1, 0.1, size + 0.1, "#e9dfcd", { pos: [0, height - 0.16, 0], round: 0.04 }),
      ]),
    [size, height, band],
  );
  const key = JSON.stringify(list);
  const mats = useMemo(
    () =>
      list.map(() =>
        pastelize(
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            flatShading: true,
            roughness: 0.7,
            metalness: 0.02,
            transparent: true,
            opacity: 1,
          }),
          { ...PASTEL, surf: true },
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(({ camera }, dt) => {
    const cx = camera.position.x;
    const cz = camera.position.z;
    const px = player.pos.x;
    const pz = player.pos.z;
    const dx = px - cx;
    const dz = pz - cz;
    const len2 = dx * dx + dz * dz || 1;
    list.forEach(([x, z], i) => {
      // 柱の中心から、カメラ→自分の線までの近さ
      const u = ((x - cx) * dx + (z - cz) * dz) / len2;
      let block = false;
      if (u > 0 && u < 1) {
        const qx = cx + dx * u - x;
        const qz = cz + dz * u - z;
        block = qx * qx + qz * qz < (size * 0.5 + 0.35) ** 2;
      }
      const m = mats[i]!;
      const want = block ? 0.05 : 1;
      m.opacity += (want - m.opacity) * Math.min(1, dt * 10);
      m.depthWrite = m.opacity > 0.95;
    });
  });
  return (
    <>
      {list.map(([x, z], i) => (
        <mesh key={`${x},${z}`} geometry={geo} material={mats[i]} position={[x, 0, z]} />
      ))}
    </>
  );
}
