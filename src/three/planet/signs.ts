import * as T from "three";
import { t } from "@/lib/t";
import type { Craft } from "./craft";

const BASE = import.meta.env.BASE_URL;
const W = 1024;
const H = 1024;

type Rect = [x: number, y: number, w: number, h: number];
/**
 * 看板の 絵を 1枚に まとめる（描く 回数を 1回に する）。
 * tomy さんが 用意した 絵（public/img/globe/）と、道頓堀の 走る 人の 大看板（この 中で 描く）。
 */
const spots = {
  runner: [4, 4, 432, 632],
  shinsekai: [444, 4, 124, 492],
  banner: [576, 4, 444, 110],
  noren: [576, 122, 444, 210],
  station: [576, 340, 444, 220],
  shops: [4, 644, 760, 376],
} satisfies Record<string, Rect>;
/** 店の 看板 8枚（dotonbori-signs.webp の ならびの まま）。 */
export const foods = [
  "takoyaki",
  "udon",
  "kushikatsu",
  "okonomiyaki",
  "ramen",
  "cafe",
  "sushi",
  "gyoza",
] as const;
export type SignKey = Exclude<keyof typeof spots, "shops"> | (typeof foods)[number];

function rectOf(key: SignKey): Rect {
  const i = (foods as readonly string[]).indexOf(key);
  if (i < 0) return spots[key as keyof typeof spots];
  // もとの 絵（1024×512）で 1枚は 242×186。白い ふちは 使わない
  const [x, y, w, h] = spots.shops;
  const kx = w / 1024,
    ky = h / 512;
  return [x + (15 + (i % 4) * 251.5) * kx, y + (i < 4 ? 66 : 260) * ky, 238 * kx, 182 * ky];
}

/** 看板の 板を ためて、最後に 1つの 形に する。 */
export class Signs {
  private pos: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  /** c の いまの 置き場所の 上に、正面（+z）を 向けて はる。 */
  add(
    c: Craft,
    key: SignKey,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    opts: { yaw?: number; tilt?: number } = {},
  ) {
    const [rx, ry, rw, rh] = rectOf(key);
    const m = c.m
      .clone()
      .multiply(new T.Matrix4().makeTranslation(x, y, z))
      .multiply(new T.Matrix4().makeRotationY(opts.yaw ?? 0))
      .multiply(new T.Matrix4().makeRotationX(-(opts.tilt ?? 0)));
    const start = this.pos.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const p = new T.Vector3((u - 0.5) * w, (v - 0.5) * h, 0).applyMatrix4(m);
      this.pos.push(p.x, p.y, p.z);
      this.uv.push((rx + u * rw) / W, 1 - (ry + (1 - v) * rh) / H);
    }
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * 道頓堀の 走る 人の 大看板。両手を 高く 上げて ゴールする 人・朝日・青い 空・陸上の トラック。
 * だれが 見ても 道頓堀と わかる 形に しつつ、実在の 会社の 名前・ロゴ・絵は 写さない（14章 §1）。
 */
function paintRunner(ctx: CanvasRenderingContext2D, [x, y, w, h]: Rect) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, "#0b4fae");
  sky.addColorStop(0.62, "#1f8fe0");
  sky.addColorStop(1, "#8fdcff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2,
    cy = h * 0.42;
  // 朝日と 光の すじ
  ctx.fillStyle = "#ffffff2e";
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 700, cy + Math.sin(a) * 700);
    ctx.lineTo(cx + Math.cos(a + 0.17) * 700, cy + Math.sin(a + 0.17) * 700);
    ctx.fill();
  }
  const sun = ctx.createRadialGradient(cx, cy, 20, cx, cy, 178);
  sun.addColorStop(0, "#fff7cf");
  sun.addColorStop(0.72, "#ffd54a");
  sun.addColorStop(1, "#ff9d2e");
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(cx, cy, 172, 0, Math.PI * 2);
  ctx.fill();
  // 遠くの 町
  ctx.fillStyle = "#0d3f86";
  for (let i = 0; i < 14; i++) {
    const bh = 26 + ((i * 37) % 50);
    ctx.fillRect(i * 33 - 6, h * 0.7 - bh, 29, bh);
  }
  // トラック（手前へ 広がる 線）
  ctx.fillStyle = "#d8452c";
  ctx.fillRect(0, h * 0.7, w, h * 0.3);
  ctx.strokeStyle = "#fff6e6";
  ctx.lineWidth = 8;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 38, h * 0.7);
    ctx.lineTo(cx + i * 128, h);
    ctx.stroke();
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const limb = (pts: [number, number][], width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.stroke();
  };
  const blob = (a: number, b: number, rx: number, ry: number, color: string, turn = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(a, b, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
  };
  const line = "#1b2c52",
    skin = "#ffc99b";
  const arms: [number, number][][] = [
    [
      [170, 232],
      [102, 168],
      [70, 66],
    ],
    [
      [262, 232],
      [330, 168],
      [362, 66],
    ],
  ];
  const stand: [number, number][] = [
    [196, 392],
    [190, 478],
    [182, 566],
  ];
  const lifted: [number, number][] = [
    [240, 392],
    [312, 436],
    [262, 512],
  ];
  const shirt = () => {
    ctx.beginPath();
    ctx.moveTo(162, 212);
    ctx.lineTo(192, 204);
    ctx.quadraticCurveTo(216, 240, 240, 204);
    ctx.lineTo(270, 212);
    ctx.lineTo(258, 376);
    ctx.lineTo(174, 376);
    ctx.closePath();
  };
  const shorts = () => {
    ctx.beginPath();
    ctx.moveTo(172, 360);
    ctx.lineTo(260, 360);
    ctx.lineTo(292, 412);
    ctx.lineTo(262, 446);
    ctx.lineTo(220, 412);
    ctx.lineTo(214, 446);
    ctx.lineTo(166, 442);
    ctx.closePath();
  };
  // 太い 濃い 線を 先に 引いて、小さく 見えても 人の 形が 出るように する
  for (const a of arms) limb(a, 50, line);
  limb(stand, 58, line);
  limb(lifted, 58, line);
  for (const path of [shirt, shorts]) {
    path();
    ctx.strokeStyle = line;
    ctx.lineWidth = 20;
    ctx.stroke();
  }
  blob(216, 132, 62, 70, line);
  for (const a of arms) limb(a, 32, skin);
  limb(stand, 40, skin);
  limb(lifted, 40, skin);
  for (const [a, b] of [
    [68, 56],
    [364, 56],
  ] as const) {
    blob(a, b, 27, 29, line);
    blob(a, b, 19, 21, skin);
  }
  // くつ
  blob(170, 584, 42, 22, line);
  blob(170, 582, 33, 14, "#ffffff");
  blob(252, 528, 24, 38, line, 0.5);
  blob(252, 527, 15, 29, "#ffffff", 0.5);
  limb(
    [
      [216, 186],
      [216, 214],
    ],
    36,
    skin,
  );
  shorts();
  ctx.fillStyle = "#1d4fc0";
  ctx.fill();
  shirt();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  // むねの しるし（会社の 名前は 書かない）
  ctx.fillStyle = "#e4322b";
  ctx.fillRect(170, 270, 92, 34);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 27px 'M PLUS Rounded 1c','Zen Maru Gothic',sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t("planet.signGoal"), 216, 288, 84);
  ctx.restore();
  // 顔
  blob(216, 132, 51, 59, skin);
  ctx.fillStyle = "#2c1b18";
  ctx.beginPath();
  ctx.arc(216, 116, 54, Math.PI * 0.98, Math.PI * 2.02);
  ctx.quadraticCurveTo(232, 90, 162, 116);
  ctx.fill();
  blob(196, 134, 6, 8, "#2c1b18");
  blob(236, 134, 6, 8, "#2c1b18");
  ctx.beginPath();
  ctx.arc(216, 150, 22, 0.05 * Math.PI, 0.95 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = "#b3261e";
  ctx.fill();
  ctx.restore();
}

export function signAtlas(): T.CanvasTexture {
  const paper = document.createElement("canvas");
  paper.width = W;
  paper.height = H;
  const ctx = paper.getContext("2d")!;
  ctx.fillStyle = "#c63a2b";
  ctx.fillRect(0, 0, W, H);
  paintRunner(ctx, spots.runner);
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const load = (file: string, to: Rect, from: Rect = [0, 0, 1, 1]) => {
    const img = new Image();
    // 読めない ときは 赤い 板の まま（地球儀は 止めない）
    img.onload = () => {
      const { naturalWidth: iw, naturalHeight: ih } = img;
      ctx.drawImage(img, from[0] * iw, from[1] * ih, from[2] * iw, from[3] * ih, ...to);
      map.needsUpdate = true;
    };
    img.src = `${BASE}img/globe/${file}`;
  };
  load("tsutenkaku-sign.webp", spots.shinsekai, [0.1, 0.06, 0.8, 0.9]);
  load("shotengai-banner.webp", spots.banner);
  load("takoyaki-noren.webp", spots.noren, [0.05, 0.12, 0.9, 0.8]);
  load("osaka-station-sign.webp", spots.station);
  load("dotonbori-signs.webp", spots.shops);
  return map;
}
