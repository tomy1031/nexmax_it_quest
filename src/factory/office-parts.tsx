import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, cyl, FLAT, glowMaterial, merge, paint } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { makeCanvas, roundRect, toTexture } from "@/factory/text-canvas";

/**
 * オフィスの インテリアの 部品（docs/design/00_全体設計.md「オフィスの インテリア」）。
 * IT の 会社らしさを 出す 物: 机の 画面（コード・ターミナル・ブラウザ）・CI の 大きい 画面・サーバーの たな・技術書・
 * ヘッドホン・ペットボトルの お茶・プロジェクター・カレンダー。
 * 画面の 字は 英語の コード（学生が 読む 日本語では ない）なので ui.json には 入れない。
 * 物が 増えても 描く 回数が 増えない ように、同じ 種類は 1つの 形に まとめる（merge・1まいの 絵に 並べる）。
 */

type V3 = [number, number, number];
const MONO = `"DejaVu Sans Mono", "Menlo", "Consolas", monospace`;

// ── 机の 画面（何まいでも 1回で 描く） ─────────────────────────────

export type ScreenKind = "code" | "terminal" | "browser" | "design" | "chat" | "sheet";

export interface ScreenSpec {
  /** 物（モニター・ノートパソコン）を 置いた 所。 */
  at: V3;
  /** 物の 向き（y の 回転）。 */
  yaw?: number;
  /** 物の 中での 画面の 中心（物の 向きで 回る）。 */
  offset: V3;
  /** 画面の かたむき（x の 回転。ノートパソコンの ふた）。 */
  tilt?: number;
  w: number;
  h: number;
  kind: ScreenKind;
  /** 同じ 種類でも 絵を 少し 変える。 */
  seed?: number;
}

/** モニターアーム（office/monitor-arm）の 画面の 中心と 大きさ（モデルの 行列から 計算: 頭は 上へ 1.05m・前へ 0.15m、前の 面は +0.07m）。 */
export const MONITOR_SCREEN = { offset: [0, 1.0525, 0.222] as V3, w: 0.62, h: 0.25 };

/**
 * 机の 画面を まとめて 描く。全部の 画面を 1まいの 絵（アトラス）に 並べ、板を 1つの 形に まとめる。
 * 何まい 置いても 描く 回数は 1回。光って 見える ように、光の 計算を しない 素材に する。
 */
export function ScreenBank({ items, ppm = 640 }: { items: ScreenSpec[]; ppm?: number }) {
  const key = JSON.stringify(items);
  const { geo, texture } = useMemo(() => {
    const AW = 1024;
    // 棚に 本を 並べる ように、左から 右へ、あふれたら 次の 段へ
    const cells: { x: number; y: number; w: number; h: number }[] = [];
    let cx = 0;
    let cy = 0;
    let rowH = 0;
    for (const it of items) {
      const w = Math.round(it.w * ppm);
      const h = Math.round(it.h * ppm);
      if (cx + w > AW) {
        cx = 0;
        cy += rowH + 2;
        rowH = 0;
      }
      cells.push({ x: cx, y: cy, w, h });
      cx += w + 2;
      rowH = Math.max(rowH, h);
    }
    const AH = THREE.MathUtils.ceilPowerOfTwo(Math.max(16, cy + rowH));
    const [canvas, ctx] = makeCanvas(AW, AH);
    items.forEach((it, i) => {
      const c = cells[i]!;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.beginPath();
      ctx.rect(0, 0, c.w, c.h);
      ctx.clip();
      drawScreen(ctx, c.w, c.h, it.kind, it.seed ?? i);
      ctx.restore();
    });
    const tex = toTexture(canvas);

    const parts = items.map((it, i) => {
      const c = cells[i]!;
      const g = new THREE.PlaneGeometry(it.w, it.h);
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k += 1) {
        const u = uv.getX(k);
        const v = uv.getY(k);
        uv.setXY(k, (c.x + u * c.w) / AW, 1 - (c.y + (1 - v) * c.h) / AH);
      }
      const m = new THREE.Matrix4()
        .makeTranslation(...it.at)
        .multiply(new THREE.Matrix4().makeRotationY(it.yaw ?? 0))
        .multiply(new THREE.Matrix4().makeTranslation(...it.offset))
        .multiply(new THREE.Matrix4().makeRotationX(it.tilt ?? 0));
      g.applyMatrix4(m);
      return g;
    });
    const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    merged.computeBoundingSphere();
    return { geo: merged, texture: tex };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ppm]);
  useEffect(
    () => () => {
      geo.dispose();
      texture.dispose();
    },
    [geo, texture],
  );
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** 0〜1 の 決まった ゆらぎ（同じ seed なら 同じ 絵）。 */
function rnd(seed: number, k: number): number {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const CODE_LINES = [
  ["const", " page ", "= ", "await ", "fetch", "(url);"],
  ["if ", "(!page.ok) ", "{"],
  ["  ", "return ", "showError", "(page);"],
  ["}"],
  ["export ", "function ", "Header", "() {"],
  ["  ", "return ", "<nav ", "class=", '"menu"', ">"],
  ["const ", "jobs ", "= ", "data", ".filter", "(open);"],
  ["// TODO: ", "entry form"],
  ["test", "(", '"login"', ", ", "async ", "() => {"],
  ["  ", "expect", "(btn).", "toBeVisible", "();"],
  ["});"],
  ["git ", "commit ", "-m ", '"fix: search"'],
];
const CODE_COLORS = ["#c792ea", "#e7edf7", "#89ddff", "#82aaff", "#c3e88d", "#ffcb6b"];

/** 画面の 絵（英語の コード・ターミナル・ブラウザ など）。 */
export function drawScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: ScreenKind,
  seed: number,
) {
  const fs = Math.max(7, h * 0.085);
  if (kind === "code") {
    ctx.fillStyle = "#1f2433";
    ctx.fillRect(0, 0, w, h);
    // 左の ファイルの 一覧
    ctx.fillStyle = "#262c3e";
    ctx.fillRect(0, 0, w * 0.18, h);
    for (let i = 0; i < 7; i += 1) {
      ctx.fillStyle = i === 2 ? "#3b4561" : "#2f3649";
      ctx.fillRect(w * 0.02, h * (0.08 + i * 0.12), w * (0.1 + rnd(seed, i) * 0.05), h * 0.06);
    }
    // タブ
    ctx.fillStyle = "#2b3247";
    ctx.fillRect(w * 0.18, 0, w * 0.82, h * 0.1);
    ctx.fillStyle = "#1f2433";
    ctx.fillRect(w * 0.19, h * 0.02, w * 0.16, h * 0.08);
    ctx.font = `${fs}px ${MONO}`;
    ctx.textBaseline = "alphabetic";
    const start = Math.floor(rnd(seed, 9) * CODE_LINES.length);
    const lh = fs * 1.25;
    for (let i = 0; i * lh + h * 0.2 < h; i += 1) {
      const y = h * 0.1 + lh * (i + 1);
      ctx.fillStyle = "#4b5573";
      ctx.fillText(String(i + 1).padStart(2, " "), w * 0.2, y);
      let x = w * 0.27;
      const line = CODE_LINES[(start + i) % CODE_LINES.length]!;
      line.forEach((tok, k) => {
        ctx.fillStyle = CODE_COLORS[(k + i) % CODE_COLORS.length]!;
        ctx.fillText(tok, x, y);
        x += ctx.measureText(tok).width;
      });
    }
    // カーソル
    ctx.fillStyle = "#ffcc00";
    ctx.fillRect(w * 0.6, h * 0.1 + lh * 2.2, Math.max(1, fs * 0.12), fs);
  } else if (kind === "terminal") {
    ctx.fillStyle = "#14181f";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2a303b";
    ctx.fillRect(0, 0, w, h * 0.1);
    ["#ff6159", "#ffbd2e", "#28c941"].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(h * 0.06 + i * h * 0.07, h * 0.05, h * 0.025, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.font = `${fs}px ${MONO}`;
    const rows: [string, string][] = [
      ["#8be9fd", "$ npm run test"],
      ["#e7edf7", " PASS  src/login.test.ts"],
      ["#e7edf7", " PASS  src/search.test.ts"],
      ["#50fa7b", " Tests: 42 passed, 42 total"],
      ["#8be9fd", "$ git push origin main"],
      ["#e7edf7", " Enumerating objects: 9, done."],
      ["#50fa7b", " main -> main"],
      ["#8be9fd", "$ _"],
    ];
    const lh = fs * 1.3;
    const off = Math.floor(rnd(seed, 3) * 3);
    rows.slice(off).forEach(([c, s], i) => {
      ctx.fillStyle = c;
      ctx.fillText(s, w * 0.03, h * 0.12 + lh * (i + 1));
    });
  } else if (kind === "browser") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e9ecf1";
    ctx.fillRect(0, 0, w, h * 0.12);
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, w * 0.1, h * 0.025, w * 0.6, h * 0.07, h * 0.03);
    ctx.fill();
    ctx.fillStyle = "#7b8596";
    ctx.font = `${fs * 0.8}px ${MONO}`;
    ctx.fillText(seed % 2 ? "aoba-recruit.dev" : "test-shop.dev", w * 0.12, h * 0.08);
    // サイトの 見出しの 帯・写真・カード
    const hue = seed % 2 ? "#4caf7d" : "#ef8a5b";
    ctx.fillStyle = hue;
    ctx.fillRect(0, h * 0.12, w, h * 0.08);
    ctx.fillStyle = "#fdf3e7";
    ctx.fillRect(0, h * 0.2, w, h * 0.36);
    ctx.fillStyle = shadeHex(hue, 0.85);
    ctx.fillRect(w * 0.06, h * 0.28, w * 0.36, h * 0.06);
    ctx.fillRect(w * 0.06, h * 0.38, w * 0.24, h * 0.04);
    ctx.fillStyle = "#cfe8f6";
    ctx.fillRect(w * 0.55, h * 0.24, w * 0.38, h * 0.28);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(w * 0.66, h * 0.32, h * 0.04, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = "#f1f3f6";
      ctx.fillRect(w * (0.06 + i * 0.31), h * 0.62, w * 0.27, h * 0.32);
      ctx.fillStyle = "#d4d9e1";
      ctx.fillRect(w * (0.08 + i * 0.31), h * 0.82, w * 0.18, h * 0.04);
    }
  } else if (kind === "design") {
    ctx.fillStyle = "#e7e9ee";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2c2f36";
    ctx.fillRect(0, 0, w, h * 0.09);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, h * 0.09, w * 0.14, h);
    ctx.fillRect(w * 0.86, h * 0.09, w * 0.14, h);
    // 画面の 下書き（フレーム）
    const frames = [
      [0.2, 0.18, 0.18, 0.7],
      [0.42, 0.18, 0.18, 0.7],
      [0.64, 0.18, 0.18, 0.7],
    ] as const;
    frames.forEach(([x, y, fw, fh], i) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(w * x, h * y, w * fw, h * fh);
      ctx.fillStyle = ["#4caf7d", "#7aa7e8", "#f0b44c"][(i + seed) % 3]!;
      ctx.fillRect(w * x, h * y, w * fw, h * 0.12);
      ctx.fillStyle = "#d9dde4";
      ctx.fillRect(w * (x + 0.02), h * (y + 0.2), w * (fw - 0.04), h * 0.18);
      ctx.fillRect(w * (x + 0.02), h * (y + 0.44), w * (fw - 0.08), h * 0.04);
      ctx.fillRect(w * (x + 0.02), h * (y + 0.52), w * (fw - 0.06), h * 0.04);
    });
    ctx.strokeStyle = "#1e88ff";
    ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.strokeRect(w * 0.42, h * 0.18, w * 0.18, h * 0.7);
  } else if (kind === "chat") {
    ctx.fillStyle = "#f6f7fb";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1b2a5c";
    ctx.fillRect(0, 0, w * 0.22, h);
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i === 1 ? "#38e1ff" : "#3a4a82";
      ctx.fillRect(w * 0.03, h * (0.12 + i * 0.12), w * 0.15, h * 0.05);
    }
    for (let i = 0; i < 4; i += 1) {
      const mine = (i + seed) % 3 === 2;
      const bw = w * (0.28 + rnd(seed, i) * 0.25);
      const x = mine ? w * 0.95 - bw : w * 0.3;
      ctx.fillStyle = mine ? "#cfeedd" : "#ffffff";
      roundRect(ctx, x, h * (0.1 + i * 0.21), bw, h * 0.14, h * 0.04);
      ctx.fill();
      ctx.fillStyle = "#c5cad6";
      ctx.fillRect(x + w * 0.02, h * (0.15 + i * 0.21), bw * 0.7, h * 0.03);
    }
  } else {
    // 表（スプレッドシート）
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1f8a4c";
    ctx.fillRect(0, 0, w, h * 0.1);
    ctx.strokeStyle = "#d7dce3";
    ctx.lineWidth = 1;
    for (let y = h * 0.18; y < h; y += h * 0.1) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = w * 0.08; x < w; x += w * 0.14) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.1);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i === 2 ? "#ffe9a8" : "#e9f5ee";
      ctx.fillRect(
        w * 0.08 + 1,
        h * (0.18 + i * 0.1) + 1,
        w * 0.14 * (1 + (i % 3)) - 2,
        h * 0.1 - 2,
      );
    }
  }
}

function shadeHex(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

// ── 小さい 物（形を 1つに まとめて 置く） ─────────────────────────────

export interface Spot {
  p: V3;
  r?: number;
}

/** 1つの 物の 形を、いくつもの 所に 置いて、1つの 形に まとめる。 */
export function mergeAt(part: THREE.BufferGeometry, at: Spot[]): THREE.BufferGeometry {
  return merge(
    at.map((s) =>
      part
        .clone()
        .applyMatrix4(
          new THREE.Matrix4()
            .makeTranslation(...s.p)
            .multiply(new THREE.Matrix4().makeRotationY(s.r ?? 0)),
        ),
    ),
  );
}

/** ヘッドホン（机の 上に 立てて 置く。耳の 所で 立ち、上に 輪）。 */
export function headphonesGeo(color = "#2f3440", pad = "#8a93a6"): THREE.BufferGeometry {
  const band = paint(new THREE.TorusGeometry(0.08, 0.008, 5, 12, Math.PI), color);
  band.translate(0, 0.07, 0);
  const side = (s: number) => [
    cyl(0.042, 0.028, color, { pos: [s * 0.08, 0.044, 0], rot: [0, 0, Math.PI / 2] }, 12),
    cyl(0.034, 0.008, pad, { pos: [s * 0.062, 0.044, 0], rot: [0, 0, Math.PI / 2] }, 12),
    box(0.008, 0.03, 0.01, color, { pos: [s * 0.08, 0.075, 0] }),
  ];
  return merge([band, ...side(1), ...side(-1)]);
}

/**
 * 会議の 長い 机（木の 天板は 舟の 形に ふくらむ。足は 2つの T 字）。長い 向きは along。
 * wide は まん中の はば、top は 天板の 上の 面の 高さ。
 */
export function meetingTable(o: {
  at: [number, number];
  long: number;
  wide: number;
  top: number;
  along: "x" | "z";
  color?: string;
}): THREE.BufferGeometry[] {
  const { long: L, wide: W, top } = o;
  const color = o.color ?? "#e8c79c";
  const shape = new THREE.Shape();
  const n = 8;
  const edge = (s: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const k = ((i / n) * 2 - 1) * s;
      const end = 0.07 * Math.max(0, Math.abs(k) - 0.93) * 14;
      return [(k * L) / 2, (s * W * (1 - 0.13 * k * k) - s * end) / 2] as const;
    });
  [...edge(1), ...edge(-1)].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const board = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelSize: 0.01,
    bevelThickness: 0.006,
    bevelSegments: 1,
  });
  board.computeVertexNormals();
  const parts = [
    paint(board.rotateX(-Math.PI / 2).translate(0, top - 0.034, 0), color, "wood", o.along),
    // 天板の 下の はり・足
    box(L * 0.66, 0.05, 0.12, "#cda074", { pos: [0, top - 0.07, 0], surf: null }),
    ...[-1, 1].flatMap((s) => [
      box(0.07, top - 0.1, W * 0.5, "#fff6e6", { pos: [s * L * 0.32, (top - 0.02) / 2, 0] }),
      box(0.12, 0.04, W * 0.72, "#cda074", { pos: [s * L * 0.32, 0.02, 0], surf: null }),
    ]),
    // まん中の 電源の ふた
    box(0.3, 0.006, 0.1, "#8d959c", { pos: [L * 0.2, top + 0.002, 0], round: 0 }),
  ];
  const turn = o.along === "z" ? Math.PI / 2 : 0;
  return parts.map((g) => g.rotateY(turn).translate(o.at[0], 0, o.at[1]));
}

/** 花を いけた つぼ（式の 台・受付の カウンター）。at は つぼの 底、s は 大きさ、tones は 花の 色と、さいごの 2つが 葉の 色。low は「かるい」（花の 面を へらす）。 */
export function flowerVase(
  [x, y, z]: [number, number, number],
  s = 1,
  tones = ["#ffffff", "#ffd3e0", "#ffb3c8", "#fff2c9", "#7fb86a", "#5f9e58"],
  low = false,
): THREE.BufferGeometry[] {
  const parts = [
    cyl(0.1 * s, 0.22 * s, "#f7f4ec", { pos: [x, y + 0.11 * s, z], surf: null }, 12),
    cyl(0.125 * s, 0.04 * s, "#e9e4d8", { pos: [x, y + 0.23 * s, z], surf: null }, 12),
  ];
  // 半球の 上に すきまなく ならべた 花（下の 段は 葉）
  const n = 26;
  for (let i = 0; i < n; i += 1) {
    const up = 1 - (i + 0.5) / n;
    const a = i * 2.4;
    const r = Math.sqrt(1 - up * up);
    const leaf = i >= n - 8;
    const tone = leaf ? tones.length - 1 - (i % 2) : i % (tones.length - 2);
    const size = (leaf ? 0.075 : 0.066 + (i % 3) * 0.008) * s;
    parts.push(
      paint(new THREE.IcosahedronGeometry(size, low ? 0 : 1), tones[tone]!, "leaf")
        .scale(1, leaf ? 0.55 : 0.8, 1)
        .translate(
          x + Math.cos(a) * r * 0.2 * s,
          y + (0.28 + up * 0.2) * s,
          z + Math.sin(a) * r * 0.2 * s,
        ),
    );
  }
  return parts;
}

/** ペットボトルの お茶（緑茶。うすい 緑の ボトル・ラベル・白い ふた）。 */
export function teaBottleGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.032, 0.15, "#cfe6c2", { pos: [0, 0.075, 0] }, 10),
    cyl(0.0335, 0.06, "#3f8f4e", { pos: [0, 0.085, 0] }, 10),
    cyl(0.022, 0.03, "#d8ebd0", { pos: [0, 0.165, 0] }, 10),
    cyl(0.016, 0.018, "#f6f6f2", { pos: [0, 0.188, 0] }, 10),
  ]);
}

/** モニターの ふちに はった 付せん（3まい）。前の 面の 右上・左下。at は モニターを 置いた 所。 */
export type DeskLife = "photo" | "pens" | "notes" | "plant";

/** 机の 上の くらしの 小物。1つずつ 作って mergeAt で 机へ 置く。原点は 天板・正面は +z。 */
export function deskLifeGeo(kind: DeskLife): THREE.BufferGeometry {
  if (kind === "photo") {
    // 木の わくの 写真立て（空と 草の 前の 2人の 写真）
    const lean = -0.2;
    const flat = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) =>
      box(w, h, d, c, { pos: [x, y, z], round: 0, surf: null });
    const dot = (r: number, c: string, x: number, y: number) =>
      paint(new THREE.CircleGeometry(r, 10), c).translate(x, y, 0.0085);
    return merge([
      flat(0.17, 0.13, 0.012, "#d29a62", 0, 0.065, 0),
      flat(0.146, 0.106, 0.002, "#fffaf0", 0, 0.065, 0.0065),
      flat(0.122, 0.05, 0.002, "#a9dcf0", 0, 0.084, 0.0072),
      flat(0.122, 0.034, 0.002, "#a5d17e", 0, 0.042, 0.0072),
      dot(0.015, "#f3c7a0", -0.022, 0.072),
      dot(0.015, "#e2ab80", 0.02, 0.07),
      flat(0.03, 0.03, 0.001, "#ff9f87", -0.022, 0.045, 0.0085),
      flat(0.03, 0.03, 0.001, "#6fb3c9", 0.02, 0.043, 0.0085),
    ]).rotateX(lean);
  }
  if (kind === "pens")
    return merge([
      cyl(0.034, 0.085, "#f2c879", { pos: [0, 0.043, 0] }, 12),
      cyl(0.0345, 0.014, "#fffaf0", { pos: [0, 0.03, 0] }, 12),
      ...(
        [
          ["#4f9d96", -0.012, 0.16],
          ["#e9786a", 0.012, -0.14],
          ["#5b7bb0", 0.002, 0.04],
        ] as const
      ).map(([c, x, a]) =>
        cyl(0.0055, 0.13, c, { pos: [x, 0.1, x * 0.8], rot: [a * 0.6, 0, a] }, 6),
      ),
    ]);
  if (kind === "notes")
    return merge(
      ["#ffe27a", "#ffb9c6", "#a9e0c8"].map((c, i) =>
        box(0.066, 0.012, 0.066, c, {
          pos: [i * 0.074 - 0.074, 0.006, (i % 2) * 0.012],
          rot: [0, i * 0.12, 0],
          round: 0,
          surf: null,
        }),
      ),
    );
  // 小さな 植木（丸い 葉の かたまり）
  return merge([
    cyl(0.045, 0.06, "#f6e7d2", { pos: [0, 0.03, 0] }, 12),
    ...(
      [
        [0, 0.105, 0, 0.05, "#7dbb62"],
        [-0.035, 0.085, 0.015, 0.034, "#5fa35c"],
        [0.034, 0.088, -0.01, 0.034, "#5fa35c"],
        [0.008, 0.128, 0.022, 0.028, "#a9d878"],
      ] as const
    ).map(([x, y, z, r, c]) => paint(new THREE.IcosahedronGeometry(r, 1), c).translate(x, y, z)),
  ]);
}

export function monitorStickiesGeo(): THREE.BufferGeometry {
  const [, oy, oz] = MONITOR_SCREEN.offset;
  const z = oz - 0.06;
  return merge([
    box(0.05, 0.05, 0.004, "#ffe27a", { pos: [0.3, oy + 0.12, z + 0.065] }),
    box(0.05, 0.05, 0.004, "#ffb3c7", { pos: [0.3, oy + 0.06, z + 0.065], rot: [0, 0, 0.15] }),
    box(0.05, 0.05, 0.004, "#a7e3ff", { pos: [-0.31, oy - 0.1, z + 0.065], rot: [0, 0, -0.1] }),
  ]);
}

// ── 技術書の 本だな（たなの 上に 本を 並べる） ─────────────────────────────

const BOOK_TITLES = [
  "JavaScript",
  "TypeScript",
  "React",
  "Git",
  "Linux",
  "SQL",
  "HTML & CSS",
  "Docker",
  "AWS",
  "Python",
  "UX Design",
  "Testing",
  "Node.js",
  "HTTP",
  "Security",
  "Algorithms",
];
const BOOK_COLORS = ["#e9b44c", "#4c7fbd", "#5fb3a1", "#d9675b", "#8e6fbf", "#f0d9a8", "#3f5a7a"];

/**
 * 技術書の 列（x の 方向に 並ぶ。背表紙は +z を 向く）。本は 1つの 形・背表紙の 字は 1まいの 透明な 絵。
 * width は 並べる はば（m）。
 */
export function BookRow({
  position,
  rotationY = 0,
  width,
  seed = 0,
}: {
  position: V3;
  rotationY?: number;
  width: number;
  seed?: number;
}) {
  const books = useMemo(() => {
    const list: { x: number; w: number; h: number; d: number; color: string; title: string }[] = [];
    let x = -width / 2;
    let i = 0;
    while (x < width / 2 - 0.03) {
      const w = 0.028 + rnd(seed, i) * 0.025;
      if (x + w > width / 2) break;
      list.push({
        x: x + w / 2,
        w,
        h: 0.2 + rnd(seed, i + 40) * 0.07,
        d: 0.15 + rnd(seed, i + 80) * 0.04,
        color: BOOK_COLORS[(i * 3 + seed) % BOOK_COLORS.length]!,
        title: BOOK_TITLES[(i * 5 + seed) % BOOK_TITLES.length]!,
      });
      x += w + 0.002;
      i += 1;
      // ところどころ すき間（本が 少し 足りない たなの 方が 本物らしい）
      if (rnd(seed, i + 120) > 0.86) x += 0.05;
    }
    return list;
  }, [width, seed]);
  const geo = useMemo(
    () =>
      merge(
        books.map((b) => box(b.w, b.h, b.d, b.color, { pos: [b.x, b.h / 2, -b.d / 2 + 0.09] })),
      ),
    [books],
  );
  const H = 0.28;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      <CanvasPanel
        width={width}
        height={H}
        ppm={700}
        position={[0, H / 2, 0.0915]}
        transparent
        deps={[books]}
        draw={(ctx, w, h) => {
          const k = w / width;
          for (const b of books) {
            const cx = (b.x + width / 2) * k;
            const top = h - b.h * k;
            // 背表紙の 帯と 書名（たてに）
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            ctx.fillRect(cx - b.w * k * 0.38, top + b.h * k * 0.08, b.w * k * 0.76, b.h * k * 0.05);
            ctx.save();
            ctx.translate(cx, top + b.h * k * 0.2);
            ctx.rotate(Math.PI / 2);
            ctx.fillStyle = b.color === "#f0d9a8" ? "#3a2f24" : "#ffffff";
            ctx.font = `700 ${Math.min(b.w * k * 0.62, 13)}px ${MONO}`;
            ctx.textBaseline = "middle";
            ctx.fillText(b.title, 0, 0, b.h * k * 0.72);
            ctx.restore();
          }
        }}
      />
    </group>
  );
}

// ── サーバーの たな（ランプが ちかちか する） ─────────────────────────────

/** サーバーの たな（polyfork の server-rack）と、ガラスの 戸の 中の ランプ。ランプは 2組で かわりばんこに 光る。 */
export function ServerRack({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const [geoA, geoB, units] = useMemo(() => {
    const a: THREE.BufferGeometry[] = [];
    const b: THREE.BufferGeometry[] = [];
    const u: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i += 1) {
      const y = 0.22 + i * 0.15;
      // サーバーの 本体（こい 灰色の 板）
      u.push(box(0.46, 0.1, 0.01, "#353b47", { pos: [-0.02, y, 0.262] }));
      for (let k = 0; k < 4; k += 1) {
        const led = box(0.014, 0.014, 0.006, "#ffffff", {
          pos: [0.12 + k * 0.025, y + 0.02, 0.269],
        });
        ((i + k) % 2 === 0 ? a : b).push(led);
      }
    }
    return [merge(a), merge(b), merge(u)];
  }, []);
  const matA = useMemo(() => glowMaterial("#5cf28c", 1.4), []);
  const matB = useMemo(() => glowMaterial("#4fc3ff", 1.4), []);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    matA.emissiveIntensity = Math.sin(t * 5.3) > 0 ? 1.8 : 0.2;
    matB.emissiveIntensity = Math.sin(t * 3.7 + 1) > 0.2 ? 1.8 : 0.2;
  });
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Prop url="office/server-rack" position={[0, 0, 0]} />
      <mesh geometry={units} material={FLAT} />
      <mesh geometry={geoA} material={matA} />
      <mesh geometry={geoB} material={matB} />
    </group>
  );
}

// ── プロジェクター（天井から つるす） ─────────────────────────────

/** 天井の プロジェクター。position は 本体の 中心、-z の 方へ うつす。ceiling は 天井の 高さ（つる 棒の 長さ）。 */
export function Projector({
  position,
  rotationY = 0,
  ceiling,
}: {
  position: V3;
  rotationY?: number;
  ceiling: number;
}) {
  const geo = useMemo(() => {
    const rod = Math.max(0.05, ceiling - position[1] - 0.06);
    return merge([
      box(0.34, 0.11, 0.3, "#eef0f2", { pos: [0, 0, 0] }),
      box(0.3, 0.012, 0.26, "#cfd3d8", { pos: [0, 0.061, 0] }),
      cyl(0.045, 0.03, "#2b2f36", { pos: [0.08, -0.005, -0.16], rot: [Math.PI / 2, 0, 0] }, 12),
      box(0.1, 0.02, 0.003, "#c4c9cf", { pos: [-0.08, 0.02, -0.151] }),
      cyl(0.012, rod, "#b9bec6", { pos: [0, 0.06 + rod / 2, 0] }, 6),
      box(0.14, 0.02, 0.14, "#b9bec6", { pos: [0, 0.06 + rod, 0] }),
    ]);
  }, [ceiling, position]);
  const lens = useMemo(() => glowMaterial("#e8f6ff", 1.2), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      <mesh position={[0.08, -0.005, -0.177]} material={lens}>
        <circleGeometry args={[0.028, 12]} />
      </mesh>
      {/* 電源の ランプ */}
      <mesh position={[-0.13, 0.02, -0.152]} material={lens}>
        <planeGeometry args={[0.012, 0.012]} />
      </mesh>
    </group>
  );
}

/** かべに 付けて 巻いて ある スクリーン（使わない ときの 姿）。x の 方向に のびる。 */
export function rolledScreenGeo(length: number): THREE.BufferGeometry {
  return merge([
    cyl(0.055, length, "#f2f2ef", { pos: [0, 0, 0], rot: [0, 0, Math.PI / 2] }, 10),
    box(0.05, 0.11, 0.11, "#d9dbde", { pos: [length / 2 + 0.02, 0, 0] }),
    box(0.05, 0.11, 0.11, "#d9dbde", { pos: [-length / 2 - 0.02, 0, 0] }),
    box(0.02, 0.06, 0.02, "#9aa0a8", { pos: [0, -0.085, 0.02] }),
  ]);
}

/** 話す 台の マイク（細い 首と 先）。 */
export function podiumMicGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.03, 0.02, "#2b2f36", { pos: [0, 0.01, 0] }, 10),
    cyl(0.006, 0.26, "#3b404a", { pos: [0, 0.14, 0.04], rot: [0.35, 0, 0] }, 6),
    cyl(0.014, 0.05, "#1f2329", { pos: [0, 0.28, 0.09], rot: [0.9, 0, 0] }, 8),
  ]);
}
