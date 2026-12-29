import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { PANYA_LAMPS } from "@/stages/life/shop-light-plans";
import type { Rect, V3 } from "@/three/layout";

/**
 * よく 行く パン屋の 3D の 形（PanyaScene が 使う）。docs/design/16_社長の話.md §12。
 * 架空の 店。形は 全部 プログラム（新しい モデルは 足して いない）。
 *
 * 部屋: x -3.25〜3.25・z -2.75〜2.75・高さ 2.9。入口は 手前（+z）の 右。外（z 2.75〜5.5）は 歩道。
 *   おく = カウンターと レジ・パンの たな／左の かべ = パンの たな／右の かべ = 昨日 残った パンの 箱
 */
export const ROOM_W = 6.5;
export const ROOM_D = 5.5;
export const WALL_H = 2.9;
export const FRONT_Z = 2.75;
export const DOOR_X = 1.7;
const DOOR_W = 1.5;
export const COUNTER_Z = -0.75;
export const COUNTER_Y = 0.84;
export const TENSHU_POS: V3 = [0.45, 0.26, -1.45];
/** 予約を 書いた 紙（カウンターの 上）。 */
export const YOYAKU_AT: V3 = [-0.62, COUNTER_Y + 0.02, -0.62];

export const PANYA_WALK: Rect[] = [
  { minX: -2.35, maxX: 2.3, minZ: -0.15, maxZ: 2.5 },
  { minX: DOOR_X - 0.5, maxX: DOOR_X + 0.5, minZ: 2.3, maxZ: 3.3 },
  { minX: -3.6, maxX: 3.6, minZ: 3.15, maxZ: 5.0 },
];
export const PANYA_BLOCKS: Rect[] = [{ minX: -2.1, maxX: 2.1, minZ: -1.2, maxZ: -0.3 }];

/** パン屋の 店長（名前の 無い 人。白い 服）。 */
export const TENSHU_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#6b4a35",
  hairStyle: "bun",
  eyes: "smile",
  height: 160,
  suit: "#fffaf0",
  shirt: "#f7e2c0",
  tie: "#d9793a",
  pants: "#6d5442",
  bag: false,
} as AvatarConfig;

const WALL = "#fdf1dc";
const WOOD = "#c98f58";
const LIGHT = "#e6bd85";
const DARK = "#8f6238";
const CRUST = ["#d99a4e", "#c98238", "#e2ad62"] as const;

/** 焼き色（上は こんがり、下の ふちは 明るい きつね色）。位置を 動かす 前に 1回 使う。 */
const PALE = new THREE.Color("#f9dba0");
function baked(g: THREE.BufferGeometry, k = 0.75): THREE.BufferGeometry {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.getAttribute("position");
  const c = g.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const up = (p.getY(i) - min.y) / (max.y - min.y || 1);
    const f = k * Math.max(0, 1 - up * 1.9);
    c.setXYZ(
      i,
      c.getX(i) + (PALE.r - c.getX(i)) * f,
      c.getY(i) + (PALE.g - c.getY(i)) * f,
      c.getZ(i) + (PALE.b - c.getZ(i)) * f,
    );
  }
  return g;
}

/** 丸い パン。 */
function bun(x: number, y: number, z: number, r: number, color: string): THREE.BufferGeometry {
  return baked(paint(new THREE.SphereGeometry(r, 11, 6, 0, Math.PI * 2, 0, Math.PI / 2), color))
    .scale(1, 0.85, 1)
    .translate(x, y, z);
}

/** クロワッサン（三日月の 形。まん中が 太い）。 */
function croissant(x: number, y: number, z: number, turn: number): THREE.BufferGeometry[] {
  return [-2, -1, 0, 1, 2].map((i) => {
    const a = i * 0.42;
    const r = 0.052 - Math.abs(i) * 0.0095;
    return baked(paint(new THREE.SphereGeometry(1, 7, 5), i % 2 ? "#c67a30" : "#dc9a48"), 0.5)
      .scale(0.03, r * 0.9, r)
      .rotateY(-a)
      .translate(Math.sin(a) * 0.085, r * 0.8, Math.cos(a) * 0.085 - 0.085)
      .rotateY(turn)
      .translate(x, y, z);
  });
}

/** メロンパン（うすい 黄緑。こうしの すじ）。 */
function melonpan(x: number, y: number, z: number): THREE.BufferGeometry[] {
  return [
    paint(new THREE.SphereGeometry(0.082, 11, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#f0dc8c")
      .scale(1, 0.8, 1)
      .translate(x, y, z),
    ...[-0.03, 0.03].flatMap((d) =>
      [0, Math.PI / 2].map((a) =>
        box(0.1, 0.006, 0.006, "#d6b75c", { pos: [0, 0.06, d], round: 0 })
          .rotateY(a + 0.5)
          .translate(x, y, z),
      ),
    ),
  ];
}

/** 布を しいた あみかご（中の パンは fill）。 */
function wicker(
  x: number,
  y: number,
  z: number,
  r: number,
  cloth: string,
  fill: (y: number) => THREE.BufferGeometry[],
): THREE.BufferGeometry[] {
  return [
    paint(new THREE.CylinderGeometry(r, r * 0.84, 0.11, 16, 1, true), "#b9824b").translate(
      x,
      y + 0.055,
      z,
    ),
    ...[0.03, 0.075].map((dy, i) =>
      cyl(r * (0.9 + i * 0.07), 0.012, "#94602f", { pos: [x, y + dy, z] }, 16),
    ),
    cyl(r * 1.05, 0.02, "#cf9a5e", { pos: [x, y + 0.112, z] }, 16),
    // 布（ふちから 少し 出る）
    cyl(r * 0.97, 0.014, cloth, { pos: [x, y + 0.119, z] }, 12),
    box(r * 1.36, 0.012, r * 1.36, cloth, {
      pos: [x, y + 0.116, z],
      rot: [0, 0.6, 0],
      surf: "fabric",
    }),
    ...fill(y + 0.122).map((g) => g.translate(x, 0, z)),
  ];
}

/** 天井から 下げた 電球の かさ（ほうろう）。at は かさの まん中。 */
export function pendantLamp(at: V3, top: number, color: string): THREE.BufferGeometry[] {
  const [x, y, z] = at;
  return [
    cyl(0.007, top - y - 0.08, "#6b4a35", { pos: [x, (top + y + 0.08) / 2, z] }, 6),
    cyl(0.03, 0.07, "#b98545", { pos: [x, y + 0.1, z] }, 10),
    paint(new THREE.CylinderGeometry(0.035, 0.17, 0.12, 18, 1, true), color).translate(
      x,
      y + 0.01,
      z,
    ),
    paint(
      new THREE.CylinderGeometry(0.03, 0.163, 0.116, 18, 1, true).scale(-1, 1, 1),
      "#fff3cf",
    ).translate(x, y + 0.008, z),
    cyl(0.173, 0.012, "#d9a45a", { pos: [x, y - 0.048, z] }, 18),
    paint(new THREE.SphereGeometry(0.058, 12, 8), "#fff6c4").translate(x, y - 0.05, z),
  ];
}

/** 長い パン（切れ目つき）。 */
function baguette(x: number, y: number, z: number, long: number): THREE.BufferGeometry[] {
  const body = baked(
    paint(new THREE.CapsuleGeometry(0.045, long, 3, 9), CRUST[1]).rotateX(Math.PI / 2),
  ).translate(x, y + 0.045, z);
  const cuts = [-0.3, 0, 0.3].map((k) =>
    box(0.05, 0.008, 0.02, "#f5dba6", {
      pos: [x, y + 0.09, z + k * long],
      rot: [0, 0.6, 0],
    }),
  );
  return [body, ...cuts];
}

/** 食パン。 */
function loaf(x: number, y: number, z: number): THREE.BufferGeometry[] {
  return [
    box(0.17, 0.15, 0.3, CRUST[0], { pos: [x, y + 0.075, z] }),
    cyl(0.085, 0.3, CRUST[1], { pos: [x, y + 0.15, z], rot: [Math.PI / 2, 0, 0] }, 14),
    box(0.14, 0.13, 0.006, "#fbe9c6", { pos: [x, y + 0.08, z + 0.152] }),
  ];
}

/** パンの 1段（かご と パン）。kind で パンの 種類を 変える。 */
function tray(cx: number, y: number, z: number, w: number, kind: number): THREE.BufferGeometry[] {
  const out = [box(w, 0.04, 0.4, "#b9824b", { pos: [cx, y + 0.02, z] })];
  const n = Math.floor(w / 0.2);
  for (let i = 0; i < n; i += 1) {
    const x = cx - w / 2 + (w / n) * (i + 0.5);
    if (kind === 0) out.push(...loaf(x, y + 0.04, z));
    else if (kind === 1) out.push(...baguette(x, y + 0.04, z, 0.22));
    else
      for (const dz of [-0.1, 0.1])
        out.push(
          bun(x, y + 0.04, z + dz, 0.085, CRUST[(i + kind) % 3]!),
          ...(kind === 3 ? [bun(x, y + 0.095, z + dz, 0.028, "#7b3f1d")] : []),
        );
  }
  return out;
}

/** low = 画質「かるい」。足した パンや 小物の 数を へらす。 */
export function panyaGeometry(low = false): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  const parts: THREE.BufferGeometry[] = [
    // 床（山の 形に 組んだ 木の 絵は ShopFloor）
    box(ROOM_W, 0.1, ROOM_D, "#dcb98a", { pos: [0, -0.05, 0] }),
    box(ROOM_W + 8, 0.1, 4.5, "#cfd3d6", { pos: [0, -0.06, 5] }),
    box(ROOM_W, WALL_H, 0.15, WALL, { pos: [0, WALL_H / 2, -2.825] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [-3.325, WALL_H / 2, 0] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [3.325, WALL_H / 2, 0] }),
    // こしの 高さまで 木の かべ
    ...[-1, 1].map((s) => box(0.03, 0.9, ROOM_D, LIGHT, { pos: [s * 3.24, 0.45, 0] })),
    // カウンター
    block(4.0, COUNTER_Y - 0.05, 0.66, WOOD, { pos: [0, 0, COUNTER_Z] }),
    box(4.15, 0.06, 0.82, "#f0cd9a", { pos: [0, COUNTER_Y - 0.03, COUNTER_Z] }),
    ...[-1.35, 0, 1.35].map((x) =>
      box(1.2, 0.55, 0.02, LIGHT, { pos: [x, 0.4, COUNTER_Z + 0.34] }),
    ),
    // 店長の 足もとの 台
    block(1.6, TENSHU_POS[1], 0.6, WOOD, { pos: [TENSHU_POS[0], 0, TENSHU_POS[2] - 0.1] }),
    // レジ
    block(0.4, 0.12, 0.34, "#e9e4da", { pos: [1.35, COUNTER_Y, -0.72] }),
    box(0.36, 0.24, 0.03, "#3a4350", { pos: [1.35, COUNTER_Y + 0.26, -0.78], rot: [-0.25, 0, 0] }),
    // 電話（予約は 電話で 来る）
    block(0.2, 0.06, 0.2, "#4b5a6b", { pos: [-1.15, COUNTER_Y, -0.72] }),
    box(0.05, 0.05, 0.22, "#2f3a46", { pos: [-1.2, COUNTER_Y + 0.09, -0.72] }),
    // 予約の 紙（はさむ 板の 上）と ペン
    box(0.26, 0.012, 0.34, DARK, { pos: [YOYAKU_AT[0], COUNTER_Y + 0.006, YOYAKU_AT[2]] }),
    cyl(0.008, 0.16, "#2f6fb0", {
      pos: [YOYAKU_AT[0] + 0.19, COUNTER_Y + 0.012, YOYAKU_AT[2]],
      rot: [Math.PI / 2, 0, 0.2],
    }),
    // 手前の かべ（ガラスの わく）と 看板の 台
    box(ROOM_W + 0.3, 0.7, 0.3, "#d9793a", { pos: [0, 2.6, FRONT_Z + 0.1] }),
    box(l + 3.25, 0.7, 0.12, WOOD, { pos: [(l - 3.25) / 2, 0.35, FRONT_Z] }),
    box(3.25 - r, 0.7, 0.12, WOOD, { pos: [(r + 3.25) / 2, 0.35, FRONT_Z] }),
    ...[-3.2, -1.1, l, r, 3.2].map((x) => box(0.08, 2.3, 0.1, DARK, { pos: [x, 1.15, FRONT_Z] })),
    box(DOOR_W, 0.012, 0.8, "#a5754a", { pos: [DOOR_X, 0.005, 2.2] }),
  ];
  // カウンターの 上の かご（左 = クロワッサン・右 = メロンパン）
  const dz = COUNTER_Z + 0.06;
  parts.push(
    ...wicker(-1.72, COUNTER_Y, dz, 0.24, "#fff6ea", (y) =>
      (low
        ? [
            [-0.08, 0, 0.3],
            [0.09, 0.02, -0.5],
          ]
        : [
            [-0.1, 0.07, 0.3],
            [0.09, 0.09, -0.5],
            [-0.08, -0.06, 1.2],
            [0.1, -0.05, 2.6],
            [0, 0.03, 0.8, 0.07],
          ]
      ).flatMap(([x, z, a, up = 0]) => croissant(x!, y + up, z!, a!)),
    ),
    ...wicker(1.83, COUNTER_Y, dz, 0.23, "#e8574a", (y) =>
      (low
        ? [
            [-0.08, 0],
            [0.09, 0.03],
          ]
        : [
            [-0.1, 0.05],
            [0.09, 0.06],
            [0, -0.1],
            [0, 0.0, 0.075],
          ]
      ).flatMap(([x, z, up = 0]) => melonpan(x!, y + up, z!)),
    ),
    // 電球の かさ（天井から 下げる。店長の 顔と 看板に かからない 所）
    ...PANYA_LAMPS.flatMap((at, i) => pendantLamp([...at], WALL_H, i < 2 ? "#e2674a" : "#4f8f7a")),
  );
  // たなの 上の 細長い かご（バゲットを 立てる）
  for (const x of low ? [2.55] : [-2.55, 2.55])
    parts.push(
      paint(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 14, 1, true), "#b9824b").translate(
        x,
        2.22,
        -2.5,
      ),
      cyl(0.155, 0.02, "#94602f", { pos: [x, 2.33, -2.5] }, 14),
      ...[-1, 0, 1].map((i) =>
        paint(new THREE.CapsuleGeometry(0.042, 0.36, 3, 9), CRUST[(i + 1) % 3]!)
          .rotateZ(-i * 0.2)
          .translate(x + i * 0.07, 2.4, -2.5 + (i ? 0.03 : -0.04)),
      ),
    );
  // おくの たな（左右に 1つずつ。3段）
  for (const [k, cx] of [-1.95, 1.95].entries()) {
    parts.push(
      box(2.0, 2.1, 0.04, "#d9ab74", { pos: [cx, 1.05, -2.72] }),
      ...[-1, 1].map((s) => box(0.05, 2.1, 0.46, DARK, { pos: [cx + s, 1.05, -2.5] })),
    );
    for (const [i, y] of [0.3, 0.9, 1.5].entries())
      parts.push(
        box(1.98, 0.04, 0.46, WOOD, { pos: [cx, y, -2.5] }),
        ...tray(cx, y + 0.02, -2.48, 1.8, (i + k * 2) % 4),
      );
  }
  // 左の かべの 低い たな（2段。お客さんが 取る）
  const side: THREE.BufferGeometry[] = [];
  for (const [i, y] of [0.42, 0.86].entries()) {
    side.push(box(2.6, 0.05, 0.6 - i * 0.14, WOOD, { pos: [0, y, -i * 0.07] }));
    for (const [j, x] of [-0.65, 0.65].entries())
      side.push(...tray(x, y + 0.025, -i * 0.07, 1.15, (i * 2 + j + 1) % 4));
  }
  side.push(...[-1.28, 0, 1.28].map((x) => box(0.05, 0.86, 0.5, DARK, { pos: [x, 0.43, -0.05] })));
  parts.push(...side.map((g) => g.rotateY(Math.PI / 2).translate(-2.85, 0, 0.95)));
  // 右の かべ: 昨日 残った パンの 箱（浅い 箱を 3つ 重ねる。上だけ 中が 見える）
  for (let i = 0; i < 3; i += 1)
    parts.push(
      box(0.62, 0.02, 0.86, "#e8d3a7", { pos: [2.85, 0.03 + i * 0.22, 0.55] }),
      ...[-1, 1].flatMap((s) => [
        box(0.62, 0.18, 0.02, "#d8b478", { pos: [2.85, 0.12 + i * 0.22, 0.55 + s * 0.42] }),
        box(0.02, 0.18, 0.86, "#d8b478", { pos: [2.85 + s * 0.3, 0.12 + i * 0.22, 0.55] }),
      ]),
    );
  for (let i = 0; i < 3; i += 1)
    for (let j = 0; j < 5; j += 1)
      parts.push(bun(2.66 + i * 0.19, 0.5, 0.21 + j * 0.17, 0.08, CRUST[(i + j) % 3]!));
  return merge(parts);
}

export function panyaGlass(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  return merge([
    box(l + 3.25, 1.55, 0.02, "#ffffff", { pos: [(l - 3.25) / 2, 1.475, FRONT_Z] }),
    box(3.25 - r, 1.55, 0.02, "#ffffff", { pos: [(r + 3.25) / 2, 1.475, FRONT_Z] }),
  ]);
}
