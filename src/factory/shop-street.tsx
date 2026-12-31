import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { artPart, mergeArt, PartsArt } from "@/factory/art-parts";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { box, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { leafShade } from "@/factory/leaf-shade";
import type { SurfaceName } from "@/factory/surface-atlas";
import { TownBackdrop } from "@/factory/town-backdrop";
import type { PaintFloor } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";

/**
 * 店の 前の 通り（docs/design/28_画面の見た目の底上げ.md §4）。
 * 道に 面した 小さい 店（不動産屋・はんこ屋・100円の店 など）の まわりに、日本の 商店街を 作る:
 *   店の 2階・天井と 明かり・左右の となりの 店・石だたみの 歩道と 点字ブロック・車の 道・向かいの 町と 空。
 * 店の 中・歩ける 範囲・当たり・押せる 物・カメラは 各場面の まま。文字は 書かない（読む 物を ふやさない）。
 * 形は 1つに まとめる（描画は、形・明かり・歩道・空・町の 5回くらい）。
 */

type Parts = THREE.BufferGeometry[];
type V3 = [number, number, number];

export interface ShopStreetProps {
  /** 店の はば・天井の 高さ・手前の かべの z・おくの かべの z。 */
  w: number;
  h: number;
  front: number;
  back: number;
  /** 2階の かべの 色と、ひさしの 色。 */
  wall?: string;
  accent: string;
  night?: boolean;
  /** 天井を 付ける。 */
  ceiling?: boolean;
  seed?: number;
  /** 歩道に 落ちる 木の かげと 木もれ日 [x, 店から の きょり, 半径]。書かなければ なし。 */
  dapples?: readonly (readonly [number, number, number])[];
}

const GLASS = "#b9dcec";
const NIGHT_GLASS = "#ffdf9e";
const FRAME = "#6d5a50";

function pane(w: number, h: number, color: string, at: V3): THREE.BufferGeometry {
  return paint(new THREE.PlaneGeometry(w, h), color).translate(...at);
}

function ball(r: number, color: string, at: V3): THREE.BufferGeometry {
  return paint(new THREE.IcosahedronGeometry(r, 1), color).translate(...at);
}

/** 花の たば（十字に 組んだ 絵の 板 2まい）。at は 下の まん中。kind は 花の 種類（flower-bunch の ます）。 */
function bunch(size: number, kind: number, at: V3, turn = 0.5): THREE.BufferGeometry[] {
  return [turn, turn + Math.PI / 2].map((yaw) =>
    artPart("flower-bunch", {
      at: [at[0], at[1] + size / 2, at[2]],
      size: [size, size],
      yaw,
      cell: kind % 4,
    }),
  );
}

/** 2階の 窓（わく・さん・手すり）。z は かべの 面。 */
function upperWindow(
  p: Parts,
  glow: Parts,
  x: number,
  y: number,
  z: number,
  w: number,
  night: boolean,
) {
  p.push(box(w + 0.3, 1.5, 0.16, "#fffaf0", { pos: [x, y, z + 0.0], round: 0.07 }));
  (night ? glow : p).push(pane(w, 1.2, night ? NIGHT_GLASS : GLASS, [x, y, z + 0.08]));
  p.push(
    box(0.05, 1.2, 0.03, "#fffaf0", { pos: [x, y, z + 0.09] }),
    box(w + 0.3, 0.07, 0.22, FRAME, { pos: [x, y - 0.72, z + 0.12] }),
    box(w + 0.3, 0.05, 0.05, FRAME, { pos: [x, y - 0.3, z + 0.22] }),
  );
  const n = Math.round((w + 0.3) / 0.16);
  for (let i = 0; i <= n; i += 1)
    p.push(
      box(0.025, 0.4, 0.025, FRAME, {
        pos: [x - (w + 0.3) / 2 + ((w + 0.3) * i) / n, y - 0.5, z + 0.22],
        round: 0,
      }),
    );
}

/** かわらの ひさし（手前へ 下がる）。 */
function eave(p: Parts, x: number, y: number, z: number, w: number, color: string, out = 0.85) {
  p.push(box(w, 0.1, out + 0.2, color, { pos: [x, y, z + out / 2 - 0.05], rot: [0.32, 0, 0] }));
  const n = Math.round(w / 0.32);
  for (let i = 0; i < n; i += 1)
    p.push(
      box(0.07, 0.07, out + 0.2, shade(color, 1.18), {
        pos: [x - w / 2 + (w * (i + 0.5)) / n, y + 0.06, z + out / 2 - 0.05],
        rot: [0.32, 0, 0],
        round: 0,
      }),
    );
  p.push(box(w, 0.09, 0.09, shade(color, 0.8), { pos: [x, y - 0.17, z + out - 0.02] }));
}

/** しまの 日よけ。 */
function awning(p: Parts, x: number, y: number, z: number, w: number, color: string) {
  const n = Math.max(5, Math.round(w / 0.42)) | 1;
  for (let i = 0; i < n; i += 1) {
    const cw = w / n;
    const cx = x - w / 2 + cw * (i + 0.5);
    const c = i % 2 === 0 ? color : "#fffaf0";
    p.push(
      box(cw, 0.05, 1.05, c, { pos: [cx, y, z + 0.46], rot: [0.42, 0, 0], round: 0 }),
      box(cw, 0.14, 0.04, c, { pos: [cx, y - 0.28, z + 0.94], round: 0 }),
      cyl(cw / 2, 0.04, c, { pos: [cx, y - 0.34, z + 0.94], rot: [Math.PI / 2, 0, 0] }, 18),
    );
  }
}

/** 花の 箱。 */
function planter(p: Parts, x: number, z: number, w: number, seed: number) {
  p.push(box(w, 0.32, 0.3, "#cf9a6c", { pos: [x, 0.16, z] }));
  p.push(box(w + 0.05, 0.05, 0.35, "#e3b98a", { pos: [x, 0.33, z] }));
  const n = Math.round(w / 0.24);
  for (let i = 0; i < n; i += 1)
    p.push(
      ...bunch(
        0.4,
        Math.abs(seed) + (i >> 1),
        [x - w / 2 + (w * (i + 0.5)) / n, 0.25, z + (i % 2 ? 0.05 : -0.04)],
        0.35 + (i % 3) * 0.3,
      ),
    );
}

/** 店の かべの 色と 模様・日よけの 色。 */
interface ShopTint {
  wall?: string;
  cloth?: string;
  surf?: SurfaceName;
}

/** となりの 店 3つ（きっさ店・町家・花屋）。x は まん中、z は 手前の かべ。 */
function cafe(
  p: Parts,
  glow: Parts,
  x: number,
  z: number,
  w: number,
  night: boolean,
  { wall = "#fbe9cf", cloth = "#d8685c", surf }: ShopTint = {},
) {
  p.push(box(w, 6, 5, wall, { pos: [x, 3, z - 2.5], surf }));
  p.push(box(w + 0.2, 0.22, 5.2, "#c98d62", { pos: [x, 6.05, z - 2.5] }));
  p.push(box(w * 0.98, 0.7, 0.06, "#c08a5c", { pos: [x, 0.35, z + 0.03] }));
  // 大きい 窓と ドア
  const gw = w * 0.52;
  const gx = x - w * 0.18;
  p.push(box(gw + 0.2, 1.75, 0.08, "#b07c52", { pos: [gx, 1.55, z + 0.04] }));
  p.push(artPart("shop-window", { at: [gx, 1.55, z + 0.09], size: [gw, 1.55], cell: 0 }));
  for (const k of [-1, 0, 1])
    p.push(box(0.05, 1.55, 0.03, "#b07c52", { pos: [gx + (k * gw) / 4, 1.55, z + 0.1] }));
  p.push(box(gw, 0.05, 0.03, "#b07c52", { pos: [gx, 1.95, z + 0.1] }));
  const dx = x + w * 0.3;
  p.push(box(1.12, 2.25, 0.09, "#a06c46", { pos: [dx, 1.12, z + 0.04] }));
  p.push(
    artPart("shop-window", {
      at: [dx, 1.42, z + 0.1],
      size: [0.72, 1.2],
      cell: 0,
      crop: [0.06, 0, 0.36, 1],
    }),
  );
  p.push(ball(0.05, "#e9b75c", [dx - 0.42, 1.05, z + 0.13]));
  awning(p, x, 2.72, z, w * 0.96, cloth);
  upperWindow(p, glow, x - w * 0.24, 4.35, z, 1.4, night);
  upperWindow(p, glow, x + w * 0.24, 4.35, z, 1.4, false);
  planter(p, gx, z + 0.32, gw * 0.9, 1);
}

function machiya(p: Parts, glow: Parts, x: number, z: number, w: number, night: boolean) {
  const wood = "#a87650";
  const dark = "#80604a";
  p.push(box(w, 5.1, 5, "#f3e5cc", { pos: [x, 2.55, z - 2.5] }));
  p.push(box(w, 0.35, 0.1, "#9c958c", { pos: [x, 0.17, z + 0.03] }));
  // 格子（こうし）
  const lw = w * 0.56;
  const lx = x - w * 0.17;
  (night ? glow : p).push(pane(lw, 1.9, night ? "#ffd48a" : "#f0dfc0", [lx, 1.35, z + 0.03]));
  const n = Math.round(lw / 0.13);
  for (let i = 0; i <= n; i += 1)
    p.push(
      box(0.055, 1.95, 0.07, i % 4 ? wood : dark, {
        pos: [lx - lw / 2 + (lw * i) / n, 1.35, z + 0.07],
        round: 0,
      }),
    );
  for (const y of [0.42, 1.1, 2.3])
    p.push(box(lw + 0.1, 0.08, 0.1, dark, { pos: [lx, y, z + 0.07] }));
  // 入口と のれん
  const dx = x + w * 0.3;
  (night ? glow : p).push(pane(1.35, 2.2, night ? "#ffd9a0" : "#cbb594", [dx, 1.1, z + 0.02]));
  p.push(box(1.5, 0.12, 0.14, dark, { pos: [dx, 2.28, z + 0.08] }));
  for (const s of [-1, 1])
    p.push(box(0.1, 2.3, 0.14, dark, { pos: [dx + s * 0.72, 1.15, z + 0.08] }));
  for (let i = 0; i < 3; i += 1)
    p.push(box(0.43, 0.78, 0.02, "#3f5f92", { pos: [dx - 0.45 + i * 0.45, 1.84, z + 0.17] }));
  p.push(cyl(0.16, 0.02, "#fffaf0", { pos: [dx, 1.84, z + 0.19], rot: [Math.PI / 2, 0, 0] }, 16));
  // 赤い ちょうちん
  const lantern = paint(new THREE.SphereGeometry(0.2, 10, 8), "#e2574c").scale(1, 1.3, 1);
  (night ? glow : p).push(lantern.translate(dx + 0.98, 1.9, z + 0.42));
  p.push(box(0.26, 0.05, 0.26, dark, { pos: [dx + 0.98, 2.19, z + 0.42] }));
  eave(p, x, 2.78, z, w + 0.3, "#5f7488");
  // 2階（虫籠窓の ような 白い かべと 窓）
  p.push(box(w, 0.14, 0.14, dark, { pos: [x, 3.2, z + 0.05] }));
  for (const s of [-1, 1]) {
    p.push(box(1.5, 0.95, 0.06, dark, { pos: [x + s * w * 0.23, 3.95, z + 0.03] }));
    for (let i = 0; i < 8; i += 1)
      p.push(
        box(0.07, 0.85, 0.05, "#f3e5cc", {
          pos: [x + s * w * 0.23 - 0.63 + i * 0.18, 3.95, z + 0.08],
          round: 0,
        }),
      );
  }
  eave(p, x, 5.2, z - 0.1, w + 0.5, "#5f7488", 1.05);
}

function florist(
  p: Parts,
  glow: Parts,
  x: number,
  z: number,
  w: number,
  night: boolean,
  { wall = "#e6efe0", surf }: ShopTint = {},
) {
  p.push(box(w, 5.6, 5, wall, { pos: [x, 2.8, z - 2.5], surf }));
  p.push(box(w + 0.2, 0.2, 5.2, "#7f9f86", { pos: [x, 5.66, z - 2.5] }));
  p.push(artPart("shop-window", { at: [x, 1.25, z + 0.03], size: [w * 0.86, 2.1], cell: 1 }));
  for (const k of [-0.43, -0.14, 0.14, 0.43])
    p.push(box(0.07, 2.2, 0.08, "#4f7a63", { pos: [x + w * k, 1.2, z + 0.06] }));
  p.push(box(w * 0.9, 0.12, 0.1, "#4f7a63", { pos: [x, 2.34, z + 0.06] }));
  awning(p, x, 2.76, z, w * 0.94, "#5fa57c");
  // 花の バケツ
  for (let row = 0; row < 2; row += 1) {
    p.push(
      box(w * 0.62, 0.26 + row * 0.26, 0.34, "#ddb585", {
        pos: [x - w * 0.12, (0.26 + row * 0.26) / 2, z + 0.62 - row * 0.36],
      }),
    );
    for (let i = 0; i < 6; i += 1) {
      const cx = x - w * 0.12 - w * 0.26 + (w * 0.52 * i) / 5;
      const y = 0.26 + row * 0.26;
      const cz = z + 0.62 - row * 0.36;
      p.push(cyl(0.11, 0.22, "#f4efe4", { pos: [cx, y + 0.11, cz] }, 8));
      p.push(...bunch(0.44, i + row * 2, [cx, y + 0.12, cz], 0.3 + (i % 3) * 0.4));
    }
  }
  upperWindow(p, glow, x - w * 0.22, 4.2, z, 1.35, night);
  upperWindow(p, glow, x + w * 0.24, 4.2, z, 1.35, night);
}

/** 通りの 向かいや 道の おくに 置く 店。at は 入口の かべの まん中の 地面、yaw は 正面の 向き（0 で +z）。 */
export interface ShopAt extends ShopTint {
  kind: "cafe" | "machiya" | "florist";
  at: [number, number];
  yaw?: number;
  w?: number;
  /** 窓に 明かりが つく（夕方・夜）。 */
  night?: boolean;
}

/** 店を いくつでも 1つの 形に まとめる（mergeArt の 形。FLAT の mesh と PartsArt で 描く）。extra は いっしょに まとめる 形。 */
export function shopRow(shops: readonly ShopAt[], extra: Parts = []): THREE.BufferGeometry {
  const make = { cafe, machiya, florist };
  const all = shops.flatMap(({ kind, at, yaw = 0, w = 5.6, night = false, ...tint }) => {
    const p: Parts = [];
    make[kind](p, p, 0, 0, w, night, tint);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(at[0], 0, at[1]);
    return p.map((g) => g.applyMatrix4(m));
  });
  return mergeArt([...all, ...extra]);
}

/** 歩道（石の 板・点字ブロック・店の 前の やわらかい かげ）。 */
export function pavement(o: { front: number; x: number; d?: number }): PaintFloor {
  return (ctx) => {
    const { front: f, x, d = 3.6 } = o;
    ctx.fillStyle = "#e9ddcb";
    ctx.fillRect(-x, f, x * 2, d);
    // 石だたみ（1まい 45×22.5cm。かどが 少し 丸い。石ごとに 色が 少し ちがう）
    const tones = ["#f1e6d3", "#e4d3bb", "#ecdcc6", "#dccdbb", "#f4ead9", "#e8d6c4", "#d9cfc4"];
    const sw = 0.45;
    const sh = 0.225;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r < d / sh; r += 1)
      for (let c = -Math.ceil(x / sw) - 1; c < x / sw; c += 1) {
        const sx = c * sw + (r % 2 ? sw / 2 : 0);
        const sy = f + r * sh;
        ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]!;
        ctx.beginPath();
        ctx.roundRect(sx + 0.008, sy + 0.008, sw - 0.016, sh - 0.016, 0.028);
        ctx.fill();
        ctx.fillStyle = "#fffaf066";
        ctx.fillRect(sx + 0.03, sy + 0.012, sw - 0.06, 0.014);
        // 石の つぶ
        for (let k = 0; k < 3; k += 1) {
          ctx.fillStyle = k ? "#b79f8433" : "#ffffff55";
          ctx.fillRect(sx + 0.04 + rnd() * 0.34, sy + 0.04 + rnd() * 0.14, 0.022, 0.016);
        }
      }
    // 点字ブロック
    const tz = f + d - 0.88;
    for (let c = -Math.ceil(x / 0.3); c < x / 0.3; c += 1) {
      ctx.fillStyle = c % 2 ? "#f2bf4b" : "#eeb841";
      ctx.fillRect(c * 0.3 + 0.006, tz, 0.288, 0.3);
      ctx.fillStyle = "#ffdc85";
      for (let k = 0; k < 4; k += 1)
        ctx.fillRect(c * 0.3 + 0.035, tz + 0.035 + k * 0.065, 0.23, 0.028);
    }
    const g = ctx.createLinearGradient(0, f, 0, f + 0.9);
    g.addColorStop(0, "#6b556255");
    g.addColorStop(1, "#6b556200");
    ctx.fillStyle = g;
    ctx.fillRect(-x, f, x * 2, 0.9);
  };
}

function build(o: Required<Omit<ShopStreetProps, "dapples">>): {
  body: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
} {
  const { w, h, front: f, back, wall, accent, night } = o;
  const p: Parts = [];
  const glow: Parts = [];
  const half = w / 2;
  // 店の 2階（手前の かべ だけ。中からは 見えない）
  const top = h + 3.1;
  const base = h + 0.1;
  p.push(box(w + 0.3, top - base, 0.3, wall, { pos: [0, (top + base) / 2, f - 0.12] }));
  for (const s of [-1, 1])
    p.push(
      box(0.16, top, 0.34, shade(wall, 0.86), { pos: [s * (half + 0.16), top / 2, f - 0.12] }),
    );
  const n = w > 7.5 ? 3 : 2;
  for (let i = 0; i < n; i += 1)
    upperWindow(p, glow, (i - (n - 1) / 2) * (w / n), h + 1.75, f + 0.03, 1.5, night && i !== 1);
  eave(p, 0, top + 0.1, f - 0.1, w + 0.7, "#66798c", 0.9);
  p.push(box(w + 0.3, 0.1, 0.36, accent, { pos: [0, base + 0.05, f - 0.08] }));
  // 天井と 明かり（下からだけ 見える）
  if (o.ceiling) {
    const d = f - back;
    const cz = (f + back) / 2;
    p.push(
      paint(new THREE.PlaneGeometry(w, d), "#f7f0e4")
        .rotateX(Math.PI / 2)
        .translate(0, h - 0.005, cz),
    );
    for (const x of [-w * 0.3, 0, w * 0.3])
      for (const z of [cz - d * 0.24, cz + d * 0.24])
        glow.push(
          paint(new THREE.PlaneGeometry(1.5, 0.34), "#fffdf4")
            .rotateX(Math.PI / 2)
            .translate(x, h - 0.03, z),
        );
  }
  // となりの 店（左に 2けん・右に 2けん）
  const gap = 0.4;
  let left = -half - gap;
  let right = half + gap;
  const order = [cafe, machiya, florist, machiya];
  // すき間を うめる 板（うしろの 地面や 木が のぞかない ように）
  const filler = (x: number, fw: number) =>
    p.push(box(fw, 4.9, 0.14, "#a98468", { pos: [x, 2.45, f - 0.16] }));
  for (const s of [-1, 1]) filler(s * (half + gap / 2), gap + 0.1);
  for (let i = 0; i < 4; i += 1) {
    const fw = 5.4 + ((i + o.seed) % 3) * 0.5;
    const make = order[(i + o.seed) % 4]!;
    if (i % 2 === 0) {
      make(p, glow, right + fw / 2, f + 0.05, fw, night);
      right += fw + 0.25;
      filler(right - 0.125, 0.3);
    } else {
      make(p, glow, left - fw / 2, f + 0.05, fw, night);
      left -= fw + 0.25;
      filler(left + 0.125, 0.3);
    }
  }
  // ふちの 石・車の 道・白い 線・向かいの 歩道
  const wide = 60;
  const road = night ? "#666b7c" : "#a8abad";
  p.push(
    box(wide, 0.1, 3.6, "#e9ddcb", { pos: [0, -0.052, f + 1.8] }),
    box(wide, 0.1, 0.2, "#d9d2c8", { pos: [0, 0.0, f + 3.62] }),
    box(wide, 0.1, 6.6, road, { pos: [0, -0.052, f + 7], surf: "asphalt" }),
    box(wide, 0.1, 0.2, "#d9d2c8", { pos: [0, 0.0, f + 10.4] }),
    box(wide, 0.1, 5, "#e2d6c5", { pos: [0, -0.045, f + 13], surf: "tile" }),
  );
  for (const z of [f + 4.1, f + 9.9]) p.push(box(wide, 0.012, 0.13, "#f7f4ec", { pos: [0, 0, z] }));
  for (let x = -28; x <= 28; x += 4)
    p.push(box(2.2, 0.012, 0.12, "#f7f4ec", { pos: [x, 0, f + 7] }));
  // 歩道の 外側の 花の 箱と 街灯（歩く 所の 外）
  for (const x of [-half - 5.2, half + 4.4]) planter(p, x, f + 3.35, 1.7, Math.round(x));
  for (const x of [-half - 2.9, half + 2.4]) {
    p.push(cyl(0.05, 3.4, "#5b5560", { pos: [x, 1.7, f + 3.4] }));
    p.push(box(0.5, 0.05, 0.05, "#5b5560", { pos: [x, 3.3, f + 3.4] }));
    for (const s of [-1, 1])
      glow.push(
        paint(new THREE.SphereGeometry(0.13, 10, 8), night ? "#ffe6ae" : "#fff6dc").translate(
          x + s * 0.24,
          3.16,
          f + 3.4,
        ),
      );
  }
  return { body: mergeArt(p), glow: merge(glow) };
}

export function ShopStreet({
  w,
  h,
  front,
  back,
  wall = "#f6e7d0",
  accent,
  night = false,
  ceiling = true,
  seed = 0,
  dapples,
}: ShopStreetProps) {
  const { body, glow } = useMemo(
    () => build({ w, h, front, back, wall, accent, night, ceiling, seed }),
    [w, h, front, back, wall, accent, night, ceiling, seed],
  );
  useEffect(
    () => () => {
      body.dispose();
      glow.dispose();
    },
    [body, glow],
  );
  const x = w / 2 + 6;
  const floor = useMemo<PaintFloor>(() => {
    const stones = pavement({ front, x });
    if (!dapples) return stones;
    return (ctx) => {
      stones(ctx);
      for (const [dx, dz, r] of dapples)
        leafShade(ctx, dx, front + dz, r, Math.round(r * 10 + dz * 7));
    };
  }, [front, x, dapples]);
  return (
    <>
      {night ? <SkyDome top="#1f2b5e" bottom="#6b75b5" /> : <SkyDome />}
      <TownBackdrop
        center={[0, front - 2]}
        near={18}
        far={62}
        ground={night ? "#6d7391" : "#dcdcc9"}
        haze={night ? "#6b75b5" : "#e6f4fb"}
        night={night}
        landmark="tower"
        landmarkAt={64}
        seed={11 + seed}
      />
      <mesh geometry={body} material={FLAT} raycast={() => null} />
      <PartsArt geo={body} tone={night ? "#c9bfd6" : undefined} />
      <mesh geometry={glow} raycast={() => null}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <Surface draw={floor} extent={[-x, front + 0.07, x, front + 3.52]} y={0.004} />
    </>
  );
}

/** 窓の 前の 通りの 並木（手前の 歩道）。 */
const roadTrees = (z0: number): TreeAt[] =>
  [-19.5, -13, -6.5, 0, 6.5, 13].map((x, i) => ({
    kind: i % 3 === 1 ? "sakura" : "round",
    p: [x, 0, z0 + 3.2],
    s: 0.8,
    r: i * 1.7,
    far: true,
  }));

/** 窓の 前の 通り（歩道・点字ブロック・道・向かいの 歩道と 店）。 */
function roadGeometry(front: number, evening: boolean): THREE.BufferGeometry {
  const c = (hex: string) => (evening ? shade(hex, 0.66) : hex);
  const z0 = front + 0.25;
  const flat = { round: 0 } as const;
  const p: Parts = [
    box(64, 0.06, 4, c("#ebe5dd"), { pos: [0, -0.05, z0 + 2], surf: "tile", ...flat }),
    box(64, 0.02, 0.3, c("#ffe08a"), { pos: [0, -0.012, z0 + 1.5], surf: "tenji", ...flat }),
    box(64, 0.16, 0.18, c("#d9d2c4"), { pos: [0, -0.02, z0 + 4.05], surf: "concrete", ...flat }),
    box(64, 0.05, 5.6, c("#a8abad"), { pos: [0, -0.07, z0 + 6.9], surf: "asphalt", ...flat }),
    box(64, 0.16, 0.18, c("#d9d2c4"), { pos: [0, -0.02, z0 + 9.7], surf: "concrete", ...flat }),
    box(64, 0.1, 6, c("#ebe5dd"), { pos: [0, -0.05, z0 + 12.7], surf: "tile", ...flat }),
  ];
  for (let x = -30; x <= 30; x += 3)
    p.push(box(1.5, 0.02, 0.14, c("#fdfbf4"), { pos: [x, -0.035, z0 + 6.9], ...flat }));
  for (let x = -24; x <= 24; x += 8)
    p.push(
      box(3, 0.34, 0.5, c("#d9b58a"), { pos: [x, 0.16, z0 + 10.3], surf: "wood" }),
      ...[-1, 0, 1].flatMap((k) => bunch(0.55, Math.abs(x / 8) + k, [x + k, 0.22, z0 + 10.3])),
    );
  const z = z0 + 13.2;
  const kinds: Omit<ShopAt, "at">[] = [
    { kind: "florist" },
    { kind: "machiya" },
    { kind: "cafe", wall: "#e7a981", surf: "brick" },
    { kind: "machiya" },
    { kind: "florist", wall: "#fbe3c2", surf: "stucco" },
    { kind: "cafe", wall: "#cfe3d6", cloth: "#4f9a86", surf: "siding" },
    { kind: "machiya" },
  ];
  return shopRow(
    kinds.map((k, i) => ({ ...k, at: [(i - 3) * 5.85, z], yaw: Math.PI, night: evening })),
    p,
  );
}

/**
 * 窓口の ある 店や 役所の、手前の 窓の 外。向かいの 店の 通りと 町。front は 手前の かべの z。
 * far を false に すると、空と 遠くの 町を 描かない（窓が 低くて、向かいの 店しか 見えない とき）。
 */
export function ShopOutside({
  front,
  evening = false,
  seed = 31,
  far = true,
}: {
  front: number;
  evening?: boolean;
  seed?: number;
  far?: boolean;
}) {
  const road = useMemo(() => roadGeometry(front, evening), [front, evening]);
  const trees = useMemo(() => roadTrees(front + 0.25), [front]);
  useEffect(() => () => road.dispose(), [road]);
  return (
    <>
      {far && (evening ? <SkyDome top="#6a74b8" bottom="#ffc79a" /> : <SkyDome />)}
      <mesh geometry={road} material={FLAT} raycast={() => null} />
      <PartsArt geo={road} tone={evening ? "#d9c3c4" : undefined} />
      <Foliage trees={trees} tone={evening ? "#dcc2ba" : undefined} />
      {far && (
        <TownBackdrop
          kind="city"
          y={-0.12}
          near={26}
          far={66}
          rise={0.6}
          haze={evening ? "#c795a0" : "#dff2fb"}
          mist={0.1}
          ground={evening ? "#8d7c8c" : "#d3d8c4"}
          night={evening}
          seed={seed}
        />
      )}
    </>
  );
}
