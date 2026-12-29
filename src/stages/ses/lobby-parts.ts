import * as THREE from "three";
import { box, merge, paint } from "@/factory/kit";
import { flowerVase } from "@/factory/office-parts";
import { wainscot } from "@/factory/room-finish";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { CORAL, MINT, MINT_DEEP } from "@/stages/ses/neon-parts";
import { GATE_LEN, GATE_PITCH } from "@/factory/security-gate";
import type { Rect, V3 } from "@/three/layout";

/**
 * ネオンモール 本社の 1階の ロビー（docs/design/13_はじめての日.md §11 neon-lobby）の 形。
 * 入口（ガラスの 戸）は +z（z = 4）。左の 手前に 受付、まん中の 奥に ゲート 3台、その 向こうに エレベーターホール。
 * 色は ネオンモールの ミントと コーラル（作り物の 会社の 色。本物の 会社の 色を まねない）。大きさは 本物の メートル。
 */

export const LOBBY = { minX: -9, maxX: 9, minZ: -14, maxZ: 4 };
export const LOBBY_CEIL = 4.2;
/** 入口の 戸の 半分の はば。 */
const DOOR_HALF = 1.2;

/** 受付（カウンターの まん中・受付の 人・その 前に 立つ 所）。カウンターは +z を 向く。 */
export const COUNTER: V3 = [-3.8, 0, -2.6];
export const RECEPTION_POS: V3 = [-3.8, 0, -3.3];
/** 受付の 前に 立つ 所（自分・奥田さん）。 */
export const ME_AT_COUNTER: V3 = [-3.3, 0, -1.75];
export const OKUDA_AT_COUNTER: V3 = [-4.35, 0, -1.75];
/** 受付の うしろの かべ（看板「受付」を 付ける）。 */
export const RECEPTION_WALL_Z = -4.3;

/** ゲートの 列の まん中（3本の 道。まん中の 道を 使う）。 */
export const GATE_AT: V3 = [2.5, 0, -6.0];
export const GATE_LANES = 3;
export const MY_LANE = 1;
/** まん中の 道の x。 */
export const LANE_X = GATE_AT[0];
/** ゲートの 前（カードを タッチする 所）と、通った 先。 */
export const GATE_FRONT: [number, number] = [LANE_X, GATE_AT[2] + GATE_LEN / 2 + 0.75];
export const GATE_BEYOND: [number, number] = [LANE_X - 0.6, GATE_AT[2] - GATE_LEN / 2 - 1.1];

/** エレベーター（左が 低層階・右が 高層階）。戸は 奥の かべ（z = -14）。 */
export const LIFT_BACK_Z = LOBBY.minZ;
export const LIFT_LOW_X = 1.0;
export const LIFT_HIGH_X = 4.0;
export const LIFT_SIGN_Y = 3.0;
export const LIFT_DOOR_W = 1.1;
export const LIFT_DOOR_H = 2.3;
/** エレベーターの 前に 立つ 所。 */
export const LIFT_STAND_Z = LIFT_BACK_Z + 1.15;

/** 歩ける 所: 入口から 受付・ゲートの 前まで ／ まん中の ゲートの 道 ／ エレベーターホール。 */
export const LOBBY_WALK: Rect[] = [
  { minX: -8.6, maxX: 8.6, minZ: GATE_AT[2] + 0.1, maxZ: 3.5 },
  { minX: LANE_X - 0.32, maxX: LANE_X + 0.32, minZ: GATE_AT[2] - 1.0, maxZ: GATE_AT[2] + 1.0 },
  { minX: -1.4, maxX: 6.4, minZ: LIFT_BACK_Z + 0.6, maxZ: GATE_AT[2] - 0.4 },
];

/** ゲートの 台（いつも 通れない）。 */
function cabinetBlocks(): Rect[] {
  const out: Rect[] = [];
  for (let i = 0; i <= GATE_LANES; i += 1) {
    const x = GATE_AT[0] + (i - GATE_LANES / 2) * GATE_PITCH;
    out.push({
      minX: x - 0.14,
      maxX: x + 0.14,
      minZ: GATE_AT[2] - GATE_LEN / 2,
      maxZ: GATE_AT[2] + GATE_LEN / 2,
    });
  }
  return out;
}

/** まん中の 道が 閉じて いる ときの 戸の 所。 */
export const LANE_BLOCK: Rect = {
  minX: LANE_X - 0.4,
  maxX: LANE_X + 0.4,
  minZ: GATE_AT[2] - 0.12,
  maxZ: GATE_AT[2] + 0.12,
};

/** 家具など（受付の カウンター・うしろの かべ・ソファ・植木）。 */
export const LOBBY_BLOCKS: Rect[] = [
  ...cabinetBlocks(),
  // 受付の カウンター と うしろの かべ・受付の 人
  {
    minX: COUNTER[0] - 1.7,
    maxX: COUNTER[0] + 1.7,
    minZ: COUNTER[2] - 0.45,
    maxZ: COUNTER[2] + 0.45,
  },
  { minX: -6.6, maxX: -1.0, minZ: RECEPTION_WALL_Z - 0.4, maxZ: RECEPTION_WALL_Z + 0.4 },
  { minX: -4.6, maxX: -3.0, minZ: -3.9, maxZ: -2.9 },
  // 右の ソファと テーブル
  { minX: 6.4, maxX: 8.6, minZ: -3.0, maxZ: 1.0 },
  // 植木（入口の 両がわ・すみ）
  { minX: -3.0, maxX: -2.2, minZ: 2.6, maxZ: 3.4 },
  { minX: 2.2, maxX: 3.0, minZ: 2.6, maxZ: 3.4 },
  { minX: -8.6, maxX: -7.8, minZ: -5.9, maxZ: -5.1 },
  { minX: 7.8, maxX: 8.6, minZ: -5.9, maxZ: -5.1 },
];

const WALL = "#fffaf0";
const FLOOR = "#ece4d6";

/** 床・かべ・天井・入口の わく・ゲートの 両がわの 低い ガラスの かべの 台・エレベーターの 戸と わく・床の 案内の 線。 */
const LOBBY_PANEL = { h: 1.1, face: "#efdab6", rib: "#e5c79c", cap: "#cda275", gap: 0.34 };

export function lobbyGeometry(low = false): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = LOBBY;
  const W = maxX - minX;
  const cx = (minX + maxX) / 2;
  const H = LOBBY_CEIL;
  // おくへ 長い 面は z=0 で 2つに 分ける。1枚が カメラの 後ろまで 続くと、画面カードの 無い PC で
  // かどの 線が 手前の 物の 上に 出る（docs/design/28_画面の見た目の底上げ.md §7）
  const spans: [number, number][] = [
    [minZ, 0],
    [0, maxZ],
  ];
  const long = (w: number, h: number, color: string, x: number, y: number) =>
    spans.map(([a, b]) => box(w, h, b - a, color, { pos: [x, y, (a + b) / 2] }));
  const parts: THREE.BufferGeometry[] = [
    // 床（石の 市松）
    ...long(W, 0.1, FLOOR, cx, -0.05),
    // 天井
    ...spans.map(([a, b]) =>
      box(W, 0.1, b - a, "#fffdf7", { pos: [cx, H + 0.05, (a + b) / 2], surf: "ceiling" }),
    ),
    // 左右と 奥の かべ
    ...long(0.2, H, WALL, minX - 0.1, H / 2),
    ...long(0.2, H, WALL, maxX + 0.1, H / 2),
    box(W, H, 0.2, WALL, { surf: null, pos: [cx, H / 2, minZ - 0.1] }),
    // 入口の かべ（戸の 上と 両がわの 柱。ガラスは 場面で 足す）
    box(W, H - 2.7, 0.25, WALL, { surf: null, pos: [cx, 2.7 + (H - 2.7) / 2, maxZ + 0.1] }),
    box(0.3, 2.7, 0.3, "#d8dde2", { pos: [-DOOR_HALF - 0.15, 1.35, maxZ + 0.1] }),
    box(0.3, 2.7, 0.3, "#d8dde2", { pos: [DOOR_HALF + 0.15, 1.35, maxZ + 0.1] }),
    box(0.3, 2.7, 0.3, "#d8dde2", { pos: [minX + 0.15, 1.35, maxZ + 0.1] }),
    box(0.3, 2.7, 0.3, "#d8dde2", { pos: [maxX - 0.15, 1.35, maxZ + 0.1] }),
    // 入口の ガラスの 細い わく（床に のびる かげと 同じ 所）
    ...[-7.5, -4.5, 4.5, 7.5].map((x) =>
      box(0.1, 2.7, 0.12, "#d8dde2", { pos: [x, 1.35, maxZ + 0.1], surf: "metal" }),
    ),
    // かべの 下の ミントの 帯
    ...long(0.04, 0.18, MINT, minX + 0.02, 0.09),
    ...long(0.04, 0.18, MINT, maxX - 0.02, 0.09),
  ];
  // かべの 木の 板・天井の 木の 線
  parts.push(
    ...spans.flatMap(([a, b]) => [
      ...wainscot("z", minX, a, b, 1, LOBBY_PANEL),
      ...wainscot("z", maxX, a, b, -1, LOBBY_PANEL),
    ]),
    ...[-7.6, -3.6, 0.4, 4.4, 8.2].flatMap((x) => long(0.5, 0.07, "#e4bf92", x, H - 0.035)),
    // エレベーターの かべの 石と 木
    ...(
      [
        [-6.9, 1.5],
        [-4.8, 1.5],
        [-2.1, 2.6],
        [6.6, 1.5],
      ] as const
    ).map(([x, w]) => box(w, H - 0.5, 0.05, "#dfb98c", { pos: [x, (H - 0.5) / 2, minZ + 0.03] })),
  );
  // 受付の うしろの 板の 両がわの 木の こうし
  for (let i = 0; i < 9; i += 1)
    for (const s of [-1, 1])
      parts.push(
        box(0.05, 2.8, 0.05, "#d9a876", {
          pos: [COUNTER[0] + s * (2.0 + i * 0.075), 1.42, RECEPTION_WALL_Z + 0.13],
          surf: null,
        }),
      );

  // 受付の うしろの かべ（ミントの 布の 板を 6まい。間に 細い みぞ・上に やわらかい 明かり）
  parts.push(box(5.2, 2.9, 0.16, "#9fd4c6", { pos: [COUNTER[0], 1.45, RECEPTION_WALL_Z] }));
  for (let i = 0; i < 6; i += 1)
    parts.push(
      box(0.635, 2.86, 0.03, "#cdeae1", {
        pos: [COUNTER[0] + (i - 2.5) * 0.65, 1.45, RECEPTION_WALL_Z + 0.085],
        surf: "fabric",
      }),
    );
  parts.push(box(5.3, 0.12, 0.26, "#d9a876", { pos: [COUNTER[0], 2.95, RECEPTION_WALL_Z] }));
  parts.push(box(3.9, 0.02, 0.05, "#fff6dc", { pos: [COUNTER[0], 2.88, RECEPTION_WALL_Z + 0.13] }));
  // 看板の 板（木の ふち）
  for (const [w, h, y] of [
    [1.38, 0.58, 2.35],
    [1.98, 0.58, 1.6],
  ] as const)
    parts.push(box(w, h, 0.05, "#c99a6c", { pos: [COUNTER[0], y, RECEPTION_WALL_Z + 0.125] }));
  // カウンターの 前と 右はしの 木の 板（たての こうし）・足もとの 明かり
  const front = COUNTER[2] + 0.415;
  parts.push(
    box(3.24, 0.6, 0.02, "#b98a5e", { pos: [COUNTER[0], 0.37, front] }),
    box(3.24, 0.03, 0.03, "#fff0c8", { pos: [COUNTER[0], 0.05, front + 0.01] }),
    ...[-1, 1].map((s) =>
      box(0.03, 0.72, 0.82, "#dcb080", { pos: [COUNTER[0] + s * 1.62, 0.37, COUNTER[2]] }),
    ),
    ...Array.from({ length: 36 }, (_, i) =>
      box(0.062, 0.58, 0.025, i % 3 ? "#dcb080" : "#e8c59b", {
        pos: [COUNTER[0] - 1.575 + i * 0.09, 0.37, front + 0.02],
        surf: null,
      }),
    ),
  );

  // カウンターの 右の はしの 花（会社の 色の コーラルと ミント）
  parts.push(
    ...flowerVase(
      [COUNTER[0] + 1.36, 0.81, COUNTER[2] - 0.05],
      0.72,
      ["#ff9d84", "#ffd3c4", "#ffffff", "#fff0c4", "#7fc0a0", "#69ad82"],
      low,
    ),
  );

  // ゲートの 両がわの 低い かべの 台（上に ガラスを のせる）
  const gl = GATE_AT[0] - (GATE_LANES / 2) * GATE_PITCH - 0.12;
  const gr = GATE_AT[0] + (GATE_LANES / 2) * GATE_PITCH + 0.12;
  parts.push(box(gl - minX, 0.3, 0.2, "#d8dde2", { pos: [(minX + gl) / 2, 0.15, GATE_AT[2]] }));
  parts.push(box(maxX - gr, 0.3, 0.2, "#d8dde2", { pos: [(maxX + gr) / 2, 0.15, GATE_AT[2]] }));

  // エレベーター（わく・2まいの 戸・よぶ ボタンの 板）
  for (const x of [LIFT_LOW_X, LIFT_HIGH_X]) {
    parts.push(
      box(LIFT_DOOR_W + 0.3, LIFT_DOOR_H + 0.2, 0.12, "#c9ced6", {
        pos: [x, (LIFT_DOOR_H + 0.2) / 2, LIFT_BACK_Z + 0.05],
      }),
    );
    for (const s of [-1, 1])
      parts.push(
        box(LIFT_DOOR_W / 2 - 0.01, LIFT_DOOR_H, 0.06, "#dfe4e7", {
          surf: "metal",
          pos: [x + s * (LIFT_DOOR_W / 4), LIFT_DOOR_H / 2, LIFT_BACK_Z + 0.13],
        }),
      );
    parts.push(
      box(0.14, 0.3, 0.05, "#c9ced6", {
        pos: [x + LIFT_DOOR_W / 2 + 0.35, 1.15, LIFT_BACK_Z + 0.06],
      }),
    );
  }

  // 床の 案内の 線（コーラル = 受付へ・ミント = ゲートへ）
  const line = (ax: number, az: number, bx: number, bz: number, color: string) => {
    const len = Math.hypot(bx - ax, bz - az);
    parts.push(
      box(0.09, 0.012, len + 0.09, color, {
        pos: [(ax + bx) / 2, 0.012, (az + bz) / 2],
        rot: [0, Math.atan2(bx - ax, bz - az), 0],
      }),
    );
  };
  line(-0.35, 3.4, -0.35, -0.6, CORAL);
  line(-0.35, -0.6, ME_AT_COUNTER[0] + 0.2, -0.6, CORAL);
  line(ME_AT_COUNTER[0] + 0.2, -0.6, ME_AT_COUNTER[0] + 0.2, -1.3, CORAL);
  line(0.35, 3.4, 0.35, -3.9, MINT);
  line(0.35, -3.9, LANE_X, -3.9, MINT);
  line(LANE_X, -3.9, LANE_X, GATE_AT[2] + GATE_LEN / 2 + 0.25, MINT);
  // 線の さきの 足あとの まる
  parts.push(
    paint(new THREE.CylinderGeometry(0.22, 0.22, 0.014, 20), CORAL).translate(
      ME_AT_COUNTER[0] + 0.2,
      0.013,
      -1.45,
    ),
  );
  return merge(parts);
}

/** 天井の あかり（光る 板）。 */
export function lobbyLightsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let x = -6; x <= 6; x += 4)
    for (let z = -11; z <= 2; z += 4.3)
      parts.push(box(1.6, 0.04, 0.5, "#ffffff", { pos: [x, LOBBY_CEIL - 0.02, z] }));
  return merge(parts);
}

/** 受付の 看板（こい ティールの 地に 白い 字。ふりがなも 白）。 */
export function drawUketsukeSign(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("neon.uketsuke"), w / 2, h * 0.8, {
    size: h * 0.5,
    color: "#ffffff",
    align: "center",
  });
}

/**
 * エレベーターの 上の 看板（V6）。2つとも 同じ 色（色で 答えが 分からない ように）。
 * 上の 段に「低層階」「高層階」、下の 段に「1〜15階」「16〜30階」。こい 地に 白い 字。
 */
export function drawLiftSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: "low" | "high",
): void {
  ctx.fillStyle = "#2a3550";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = MINT;
  ctx.lineWidth = h * 0.04;
  roundRect(ctx, h * 0.05, h * 0.05, w - h * 0.1, h * 0.9, h * 0.1);
  ctx.stroke();
  const name = t(kind === "low" ? "neon.liftLow" : "neon.liftHigh");
  const floors = t(kind === "low" ? "neon.liftLowFloors" : "neon.liftHighFloors");
  drawRuby(ctx, name, w / 2, h * 0.5, { size: h * 0.28, color: "#ffffff", align: "center" });
  drawRuby(ctx, floors, w / 2, h * 0.86, { size: h * 0.24, color: "#ffffff", align: "center" });
}
