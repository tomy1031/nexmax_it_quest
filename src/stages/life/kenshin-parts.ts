import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { stool } from "@/stages/life/kuyakusho-parts";
import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 健康診断の 会場の 3D の 形（KenshinScene が 使う）。docs/design/25_生活のステージ2.md。
 * 作り物の「わたぐも健診センター」。実在の 病院の 名前・ロゴは 使わない。3D モデルの 素材は 足して いない（プログラムで 作る）。
 *
 * 部屋: x -5.5〜5.5・z -4〜4・高さ 3。入口は 手前の 左。左の かべに 受付。
 *   おくの かべに 1番〜4番の ブース（左から 番号の 順）。大きい 番号の 札が 天井から 下がる。
 */
export const ROOM_W = 11;
export const ROOM_D = 8;
export const WALL_H = 3;
export const DOOR_X = -2.4;
/** 見える 部屋の 高さ・奥行き（入口の 外の ろうかまで）。 */
export const VIEW_H = 3.7;
export const VIEW_D = 12;
export const VIEW_Z = 2;
const KEN_PANEL = { h: 0.96, face: "#f0dcbc", rib: "#e3c79c", cap: "#c39a66", gap: 0.26 };

/** 受付（左の かべの 前。受付の 人は +x を 向く）。 */
export const RECEPTION_POS: V3 = [-4.95, 0, 1.55];
export const UKETSUKE_STAND: V3 = [-3.25, 0, 1.55];
const COUNTER_X = -4.25;
export const COUNTER_Y = 0.74;

/** ブース（1番〜4番）の まん中の x。 */
export const BOOTH_X = [-4.0, -1.35, 1.35, 4.0] as const;
const BOOTH_Z0 = -1.55;
const EDGES = [-2.68, 0, 2.68];
export const SIGN_Z = -1.45;
export const SIGN_Y = 2.42;

/** ブースの 中で 自分が 立つ（すわる）所。 */
export const ST_AT: { pos: V3; yaw: number }[] = [
  { pos: [BOOTH_X[0] - 0.25, 0, -3.05], yaw: 0 },
  { pos: [BOOTH_X[1] - 0.55, 0, -2.75], yaw: Math.PI / 2 },
  { pos: [BOOTH_X[2], 0, -2.95], yaw: Math.PI },
  { pos: [BOOTH_X[3] - 0.65, 0, -2.75], yaw: Math.PI / 2 },
];
/** 検査の 人・先生。 */
export const CREW_AT: { pos: V3; yaw: number; sit?: boolean }[] = [
  { pos: [BOOTH_X[0] + 0.6, 0, -2.6], yaw: -0.9 },
  { pos: [BOOTH_X[1] + 0.65, 0, -2.75], yaw: -Math.PI / 2, sit: true },
  { pos: [BOOTH_X[2] + 0.85, 0, -2.5], yaw: -0.8 },
  { pos: [BOOTH_X[3] + 0.35, 0, -2.75], yaw: -Math.PI / 2, sit: true },
];

/** 待つ いす（2番の 前。人が 多い）。 */
export const WAIT_Z = 0.55;
export const WAIT_XS = [-1.7, -1.05, -0.4] as const;

export const KENSHIN_WALK: Rect[] = [
  { minX: -3.6, maxX: 5.2, minZ: -1.4, maxZ: 3.7 },
  { minX: -5.2, maxX: -3.6, minZ: -1.4, maxZ: 0.3 },
  ...BOOTH_X.map((x) => ({ minX: x - 1.1, maxX: x + 1.1, minZ: -2.0, maxZ: -1.3 })),
  // 1番と 3番は、立って いる 所から 歩いて 出る
  { minX: BOOTH_X[0] - 0.6, maxX: BOOTH_X[0] + 0.1, minZ: -3.1, maxZ: -1.9 },
  { minX: BOOTH_X[2] - 0.4, maxX: BOOTH_X[2] + 0.4, minZ: -3.1, maxZ: -1.9 },
];
export const KENSHIN_BLOCKS: Rect[] = [{ minX: -2.1, maxX: 0, minZ: 0.2, maxZ: 0.95 }];

export const TEAL = "#1f7a72";
/** 番号の 札の 色（白い 字が 読める こい 色）。 */
export const ST_COLOR = ["#1f7a72", "#a8443c", "#3f5f9e", "#7a5a2e"] as const;

const BASE = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  hairStyle: "lowbuns",
  hair: "#3a2a20",
  height: 158,
  eyes: "softRound",
  figure: "f",
  suitNeck: "open",
  shirt: "#ffffff",
  tie: "#1f7a72",
  pants: "#3b4350",
  bag: false,
  bagStyle: "none",
} as const;
/** 会場の 人（名前の 無い 人）。0 = 受付、1〜3 = 検査の 人、4 = 先生。 */
export const CREW: AvatarConfig[] = [
  { ...BASE, suit: "#9fdcd3" } as AvatarConfig,
  {
    ...BASE,
    suit: "#f4c6d4",
    hair: "#2a211d",
    hairStyle: "twoblock",
    eyes: "softCool",
    figure: "m",
  } as AvatarConfig,
  {
    ...BASE,
    suit: "#f4c6d4",
    hair: "#5a3a26",
    hairStyle: "ponytail",
    eyes: "softSparkle",
  } as AvatarConfig,
  {
    ...BASE,
    suit: "#bcd4f2",
    hairStyle: "mash",
    eyes: "softSmall",
    figure: "m",
    height: 171,
  } as AvatarConfig,
  {
    ...BASE,
    suit: "#ffffff",
    shirt: "#cfe8f6",
    hair: "#6a6662",
    hairStyle: "tucked",
    eyes: "softAlmond",
    cheek: "oval",
    wrinkle: true,
    glasses: true,
    glassesStyle: "round",
  } as AvatarConfig,
];

const boothShot = (i: number, look: V3): Shot => ({
  pos: [BOOTH_X[i]! - 0.75, 1.62, 0.15],
  look,
  fov: 46,
});
export const KENSHIN_SHOTS: Record<string, Shot> = {
  reception: { pos: [-2.35, 1.65, 2.75], look: [-4.7, 0.85, 1.4], fov: 44 },
  "st-1": boothShot(0, [BOOTH_X[0] + 0.1, 1.05, -2.9]),
  "st-2": boothShot(1, [BOOTH_X[1] + 0.05, 0.85, -2.75]),
  "st-3": boothShot(2, [BOOTH_X[2] + 0.1, 1.05, -2.9]),
  "st-4": boothShot(3, [BOOTH_X[3] - 0.1, 0.85, -2.75]),
};

const WALL = "#fffdf6";
const STEEL = "#c7cfd8";
const DARK = "#3b4350";
const WHITE = "#ffffff";

/** すわる 所の 高さ（アバターの 腰の 下に 合わせる）。 */
const SIT_Y = 0.2;

/** 1番: 身長計と 体重計（自分が のる 台）。 */
function height(): THREE.BufferGeometry[] {
  const [x, , z] = ST_AT[0]!.pos;
  return [
    block(0.52, 0.025, 0.52, "#dfe7ee", { pos: [x, 0, z] }),
    box(0.4, 0.004, 0.4, "#8fb7c4", { pos: [x, 0.027, z + 0.02] }),
    box(0.07, 2.05, 0.05, WHITE, { pos: [x, 1.05, z - 0.29] }),
    ...Array.from({ length: 16 }, (_, i) =>
      box(i % 5 === 0 ? 0.06 : 0.035, 0.008, 0.004, DARK, {
        pos: [x, 0.5 + i * 0.1, z - 0.262],
      }),
    ),
    box(0.16, 0.025, 0.34, TEAL, { pos: [x, 1.79, z - 0.12] }),
    // 体重の 数を 出す 機械（数字は 出さない）
    cyl(0.02, 0.95, STEEL, { pos: [x - 0.42, 0.48, z] }),
    box(0.24, 0.15, 0.05, DARK, { pos: [x - 0.42, 1.0, z], rot: [-0.3, 0.3, 0] }),
  ];
}

/** 2番: 血を とる 台。 */
function blood(): THREE.BufferGeometry[] {
  const x = BOOTH_X[1];
  const z = ST_AT[1]!.pos[2];
  const tubes = ["#c0392b", "#7a5bc7", "#d9a441"];
  return [
    block(0.5, 0.5, 0.95, "#f1f4f6", { pos: [x + 0.02, 0, z] }),
    box(0.54, 0.03, 1.0, WHITE, { pos: [x + 0.02, 0.515, z] }),
    box(0.34, 0.07, 0.2, "#cfe9f1", { pos: [x - 0.04, 0.565, z + 0.15] }),
    box(0.2, 0.03, 0.26, "#8fb7c4", { pos: [x + 0.08, 0.545, z - 0.26] }),
    ...tubes.flatMap((c, i) => [
      cyl(0.012, 0.1, WHITE, { pos: [x + 0.02 + i * 0.05, 0.6, z - 0.26] }),
      cyl(0.014, 0.025, c, { pos: [x + 0.02 + i * 0.05, 0.66, z - 0.26] }),
    ]),
    ...stool([ST_AT[1]!.pos[0], 0, z], "#e89aa4", SIT_Y),
    ...stool([CREW_AT[1]!.pos[0], 0, z], DARK, SIT_Y),
  ];
}

/** 3番: レントゲンの 機械（胸を つける 板と、うしろの 柱）。 */
function xray(): THREE.BufferGeometry[] {
  const x = BOOTH_X[2];
  return [
    box(2.6, 2.2, 0.03, "#dbe3f0", { pos: [x, 1.1, -3.96] }),
    box(0.12, 2.2, 0.12, STEEL, { pos: [x, 1.1, -3.72] }),
    box(0.62, 0.62, 0.12, WHITE, { pos: [x, 1.15, -3.58] }),
    box(0.5, 0.5, 0.01, "#4a5b78", { pos: [x, 1.15, -3.515] }),
    box(0.03, 0.03, 0.3, STEEL, { pos: [x - 0.36, 1.05, -3.45] }),
    box(0.03, 0.03, 0.3, STEEL, { pos: [x + 0.36, 1.05, -3.45] }),
    box(0.9, 0.02, 0.9, "#c3cee0", { pos: [x, 0.01, -3.0] }),
    // 動かす 機械
    block(0.4, 1.0, 0.36, "#e9edf1", { pos: [x + 1.0, 0, -3.3] }),
    box(0.32, 0.2, 0.03, DARK, { pos: [x + 1.0, 1.12, -3.32], rot: [-0.3, 0, 0] }),
  ];
}

/** 4番: 先生の 机。 */
function doctor(): THREE.BufferGeometry[] {
  const x = BOOTH_X[3];
  return [
    block(1.5, 0.58, 0.55, "#f1f4f6", { pos: [x + 0.2, 0, -3.65] }),
    box(0.5, 0.32, 0.03, "#2a2d33", { pos: [x + 0.35, 0.84, -3.75] }),
    cyl(0.02, 0.12, DARK, { pos: [x + 0.35, 0.64, -3.77] }),
    box(0.24, 0.015, 0.3, WHITE, { pos: [x - 0.2, 0.59, -3.6] }),
    ...stool([ST_AT[3]!.pos[0], 0, ST_AT[3]!.pos[2]], "#8fd0e8", SIT_Y),
    ...stool([CREW_AT[3]!.pos[0], 0, CREW_AT[3]!.pos[2]], DARK, SIT_Y),
  ];
}

/** かべに はる 健康の 絵 3まいの z。 */
export const POSTER_ZS = [3.1, 3.95, 4.8] as const;

/** 手前の 低い かべ（木の ふちと、上の 緑）。 */
function lowWall(a: number, b: number): THREE.BufferGeometry[] {
  const [w, x] = [b - a, (a + b) / 2];
  const n = Math.round(w / 0.13);
  return [
    box(w, 0.31, 0.14, "#f6e3c6", { pos: [x, 0.155, 4], surf: "wood" }),
    box(w + 0.03, 0.045, 0.2, "#c39a66", { pos: [x, 0.33, 4] }),
    box(w - 0.12, 0.05, 0.11, "#8a6248", { pos: [x, 0.355, 4], surf: null }),
    ...Array.from({ length: n }, (_, i) =>
      paint(
        new THREE.IcosahedronGeometry(1, 1),
        ["#9ad08f", "#7fbf83", "#b9dd9a", "#8cc98a"][(i * 3) % 4]!,
      )
        .scale(0.1 + ((i * 7) % 5) * 0.012, 0.055 + ((i * 3) % 4) * 0.012, 0.075)
        .rotateY(i * 1.3)
        .translate(
          a + 0.14 + ((i + 0.2) * (w - 0.26)) / n,
          0.39 + ((i * 5) % 3) * 0.018,
          4 + ((i % 3) - 1) * 0.015,
        ),
    ),
  ];
}

/** 受付の うしろの 棚（木の わくに、色の ファイル）。 */
function cabinet(): THREE.BufferGeometry[] {
  const [x, z, w, h] = [-5.34, 1.55, 1.8, 1.8];
  const colors = ["#7fcfc3", "#f3d27a", "#f2a3b3", "#9cc7ef", "#fff3dc"];
  const out: THREE.BufferGeometry[] = [
    box(0.03, h, w, "#fbecd2", { pos: [x - 0.12, h / 2, z] }),
    block(0.3, 0.62, w, "#e6c49a", { pos: [x, 0, z] }),
    ...[-0.45, 0.45].map((dz) =>
      box(0.02, 0.5, 0.84, "#f3dcb9", { pos: [x + 0.15, 0.33, z + dz] }),
    ),
    ...[-1, 0, 1].map((s) => box(0.3, h, 0.04, "#dcb585", { pos: [x, h / 2, z + s * (w / 2)] })),
    ...[0.64, 1.02, 1.4, h].map((y) => box(0.32, 0.035, w + 0.04, "#dcb585", { pos: [x, y, z] })),
  ];
  for (let r = 0; r < 3; r += 1)
    for (let i = 0; i < 16; i += 1) {
      if ((i * 5 + r * 3) % 9 === 4) continue;
      const hh = 0.24 + ((i + r) % 3) * 0.025;
      out.push(
        box(0.2, hh, 0.075, colors[(i + r * 2) % 5]!, {
          pos: [x + 0.02, 0.66 + r * 0.38 + hh / 2, z - 0.8 + i * 0.106],
          surf: null,
        }),
      );
    }
  return out;
}

/** 会場の 形（床・かべ・ブース・受付・いす。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // 床・かべ・天井。入口の 外の ろうかまで つづけて 見せる（カメラが さがる 所）
    box(ROOM_W, 0.1, VIEW_D, "#e9efe6", { pos: [0, -0.05, VIEW_Z] }),
    box(ROOM_W, VIEW_H, 0.2, WALL, { pos: [0, VIEW_H / 2, -4.1] }),
    box(0.2, VIEW_H, VIEW_D, WALL, { pos: [-5.6, VIEW_H / 2, VIEW_Z] }),
    box(0.2, VIEW_H, VIEW_D, WALL, { pos: [5.6, VIEW_H / 2, VIEW_Z] }),
    box(ROOM_W + 0.4, 0.1, VIEW_D, "#fffdf6", {
      pos: [0, VIEW_H + 0.05, VIEW_Z],
      surf: "ceiling",
    }),
    box(ROOM_W, 0.26, 0.03, "#8fd0c4", { pos: [0, 3.34, -3.98] }),
    box(ROOM_W, 0.05, 0.04, "#d8b98d", { pos: [0, 3.19, -3.975] }),
    ...wainscot("z", 5.5, -1.5, 8, -1, KEN_PANEL),
    ...wainscot("z", -5.5, -1.5, 0.6, 1, KEN_PANEL),
    ...wainscot("z", -5.5, 2.5, 8, 1, KEN_PANEL),
    // 左の かべの 健康の 絵の わく（絵は KenshinScene で はる）
    ...POSTER_ZS.map((z) => box(0.03, 0.89, 0.7, "#e0bb8c", { pos: [-5.485, 1.78, z] })),
    // 受付の 札を 左の かべから 出す うで（横の ぼう・ささえ・かべの 金具）
    cyl(0.014, 1.86, STEEL, { pos: [-4.57, 2.105, 2.2], rot: [0, 0, Math.PI / 2] }),
    cyl(0.01, 0.5, STEEL, { pos: [-5.31, 1.93, 2.2], rot: [0, 0, -Math.PI / 4] }),
    box(0.03, 0.46, 0.1, STEEL, { pos: [-5.485, 1.93, 2.2] }),
    box(ROOM_W, 0.12, 0.02, "#a7c9c3", { pos: [0, 0.06, -3.99] }),
    // 手前の ひくい かべ（入口は あける）
    ...lowWall(-5.5, DOOR_X - 0.8),
    ...lowWall(DOOR_X + 0.8, 5.5),
    // 受付の カウンター
    block(0.55, COUNTER_Y - 0.03, 2.3, "#d2ab7c", { pos: [COUNTER_X, 0, 1.55] }),
    box(0.65, 0.05, 2.36, "#fbf7ef", { pos: [COUNTER_X + 0.02, COUNTER_Y - 0.02, 1.55] }),
    box(0.02, 0.07, 2.3, "#7fcfc3", { pos: [COUNTER_X + 0.285, COUNTER_Y - 0.2, 1.55] }),
    box(0.03, 0.3, 0.46, "#2a2d33", { pos: [COUNTER_X - 0.12, COUNTER_Y + 0.2, 2.35] }),
    cyl(0.03, 0.08, DARK, { pos: [COUNTER_X - 0.12, COUNTER_Y + 0.04, 2.35] }),
    ...cabinet(),
    // もらった 紙を 入れる 箱
    box(0.3, 0.06, 0.4, "#8fb7c4", { pos: [COUNTER_X + 0.02, COUNTER_Y + 0.035, 0.85] }),
    box(0.22, 0.01, 0.3, WHITE, { pos: [COUNTER_X + 0.02, COUNTER_Y + 0.07, 0.85] }),
    // 待つ いす（3つ つながった いす）
    ...WAIT_XS.flatMap((x) => [
      box(0.62, 0.09, 0.48, "#8fd0e0", { pos: [x, 0.19, WAIT_Z], round: 0.035, surf: "fabric" }),
      box(0.62, 0.42, 0.08, "#8fd0e0", {
        pos: [x, 0.45, WAIT_Z + 0.27],
        round: 0.035,
        surf: "fabric",
      }),
    ]),
    box(2.0, 0.05, 0.1, "#d3a873", { pos: [WAIT_XS[1], 0.13, WAIT_Z] }),
    ...[-0.8, 0.8].map((d) => block(0.06, 0.16, 0.4, STEEL, { pos: [WAIT_XS[1] + d, 0, WAIT_Z] })),
    ...height(),
    ...blood(),
    ...xray(),
    ...doctor(),
  ];
  // ブースの 間の しきり
  for (const x of EDGES)
    parts.push(
      box(0.08, 1.75, 2.4, "#def0ea", { pos: [x, 0.875, -2.75], surf: "fabric" }),
      box(0.11, 0.05, 2.44, "#dcb585", { pos: [x, 1.77, -2.75] }),
    );
  // 札を 下げる ぼう（横に 1本）と 金具
  parts.push(cyl(0.02, ROOM_W, STEEL, { pos: [0, 2.86, SIGN_Z], rot: [0, 0, Math.PI / 2] }));
  for (const x of BOOTH_X)
    for (const s of [-0.7, 0.7]) parts.push(cyl(0.008, 0.2, STEEL, { pos: [x + s, 2.77, SIGN_Z] }));
  // ブースの 床の 色（番号の 色の 帯）
  BOOTH_X.forEach((x, i) =>
    parts.push(box(2.2, 0.006, 0.12, ST_COLOR[i]!, { pos: [x, 0.006, BOOTH_Z0] })),
  );
  return merge(parts);
}

/** 会場の 名前の 板。 */
export const NAME_POS: V3 = [-5.48, 2.35, 1.55];
