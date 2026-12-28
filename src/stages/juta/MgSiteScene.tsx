import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { Suspense, useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import * as THREE from "three";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { AR_RUBY, drawRuby, roundRect } from "@/factory/text-canvas";
import { SkyDome } from "@/factory/props";
import { Halos, type Halo } from "@/factory/atmosphere";
import { pool, RoomLight, sunOn, wallLight } from "@/factory/room-light";
import { plankFloor, stoneFloor, wainscot } from "@/factory/room-finish";
import { TownBackdrop } from "@/factory/town-backdrop";
import { Surface } from "@/stages/travel-art/surfaces";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 受託 %client%の 場面（docs/design/19_案件の構成.md §18。ステージ youken の s03・s04）。
 * 左は 夜の 建物の 入口（明るい ドアの 横に、入口で 働く スタッフ）。右は 事務所の 部屋（おくの かべに 画面 いっぱいの
 * Excel の シフト表、右の かべに 時計と タイムカード、机に パソコン）。会社の 名前は content/clients.json（看板は %client% の 言葉）。
 * 進むのに 要る 字（看板・表・カード）は 3D の 中に 描く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: outside（建物の 前の 道）・office（事務所の 部屋の 前）
 *   押せる 物・アップ: mg-staff・mg-excel・mg-timecard・mg-desk
 */

const FACADE_Z = -4;
const DOOR_X = -5.6;
const STAFF: V3 = [-4.3, 0, -3.3];
/** 事務所の 部屋（x 1〜9・z -4〜2。手前が 開いて いる）。 */
const ROOM = { minX: 1, maxX: 9, back: -4, front: 2 };
const EXCEL = { x: 5, y: 1.75, w: 4.2, h: 2.1 };
const CARD = { z: -0.9, y: 1.45 };
const DESK: V3 = [4.4, 0, -1.6];

const MG_PANEL = { h: 0.95, face: "#ecd0a4", rib: "#dfbb88", cap: "#c2935f", gap: 0.28 };
/** 事務所の 木の 床と、外の 歩道（docs/design/28_画面の見た目の底上げ.md §5）。 */
const OFFICE_FLOOR: [number, number, number, number] = [
  ROOM.minX,
  ROOM.back,
  ROOM.maxX,
  ROOM.front,
];
const officeFloor = plankFloor(OFFICE_FLOOR, {
  tones: ["#d9b183", "#cfa374", "#e2bd92", "#c99a6a"],
  lamps: [[(ROOM.minX + ROOM.maxX) / 2, -1.4]],
});
const PAVE: [number, number, number, number] = [-13, -4, 13, 6.5];
const pave = stoneFloor(PAVE, {
  a: "#d9c6b4",
  b: "#cbb6a5",
  step: 0.5,
  grout: "#7a5f5040",
  lamps: [
    [DOOR_X, -1.6],
    [-1.6, 1.2],
  ],
});

const WALK: Rect[] = [
  { minX: -9.5, maxX: 8.4, minZ: -1.3, maxZ: 6.5 },
  { minX: 1.5, maxX: 8.4, minZ: -3.4, maxZ: -1.3 },
];
const BLOCKS: Rect[] = [
  { minX: DESK[0] - 0.9, maxX: DESK[0] + 0.9, minZ: DESK[2] - 0.5, maxZ: DESK[2] + 0.5 },
  { minX: 0.85, maxX: 1.15, minZ: -4, maxZ: -1.6 },
];

const SHOTS: Record<string, Shot> = {
  "mg-staff": { pos: [-2.9, 1.5, -0.4], look: [-4.6, 1.05, -3.4], fov: 48 },
  "mg-excel": { pos: [EXCEL.x, 1.8, 0.9], look: [EXCEL.x, EXCEL.y, ROOM.back], fov: 52 },
  "mg-timecard": { pos: [6.0, 1.8, CARD.z], look: [ROOM.maxX, 1.75, CARD.z], fov: 50 },
  "mg-desk": { pos: [DESK[0], 1.9, 0.5], look: [DESK[0], 0.85, DESK[2]], fov: 50 },
};

/** 事務所の 天井の 明かり（3つ）。 */
const LAMP_XS = [3, 5, 7];
const LAMP_Z = -0.2;

/** 机: 木の 天板・細い 足・引き出し・上の くらしの 物（マグカップ・ペン立て・紙・小さい 緑）。 */
function deskParts(): THREE.BufferGeometry[] {
  const [x, , z] = DESK;
  const top = 0.74;
  return [
    box(1.7, 0.05, 0.85, "#e6c096", { pos: [x, top - 0.025, z] }),
    ...[-0.78, 0.78].flatMap((dx) =>
      [-0.36, 0.36].map((dz) =>
        box(0.06, top - 0.05, 0.06, "#c08c5a", { pos: [x + dx, (top - 0.05) / 2, z + dz] }),
      ),
    ),
    // うしろの 板・引き出し
    box(1.5, 0.34, 0.03, "#d6aa78", { pos: [x, 0.5, z - 0.34] }),
    box(0.42, 0.52, 0.66, "#fff6e6", { pos: [x + 0.52, 0.42, z] }),
    ...[0, 1, 2].flatMap((i) => [
      box(0.38, 0.14, 0.02, "#efdcc0", { pos: [x + 0.52, 0.25 + i * 0.165, z + 0.335] }),
      box(0.12, 0.02, 0.02, "#a9713f", { pos: [x + 0.52, 0.27 + i * 0.165, z + 0.35], round: 0 }),
    ]),
    // マグカップ・ペン立て・紙・ふせん
    cyl(0.04, 0.09, "#ff9d84", { pos: [x - 0.42, top + 0.045, z + 0.2] }, 16),
    cyl(0.034, 0.004, "#7a4c32", { pos: [x - 0.42, top + 0.089, z + 0.2] }, 16),
    cyl(0.045, 0.1, "#4fae9d", { pos: [x + 0.46, top + 0.05, z - 0.2] }, 16),
    ...["#ffd166", "#5b8fd1", "#ef7f6b"].map((c, i) =>
      cyl(0.007, 0.17, c, {
        pos: [x + 0.44 + i * 0.02, top + 0.12, z - 0.2],
        rot: [0.12, 0, 0.12 - i * 0.12],
      }),
    ),
    box(0.24, 0.02, 0.32, "#fffdf6", { pos: [x + 0.58, top + 0.01, z + 0.12], rot: [0, 0.1, 0] }),
    box(0.09, 0.012, 0.09, "#ffe08a", { pos: [x + 0.36, top + 0.006, z + 0.26] }),
    cyl(0.05, 0.07, "#fff6e6", { pos: [x - 0.62, top + 0.035, z - 0.2] }, 14),
    ...[0, 1, 2, 3].map((i) =>
      paint(new THREE.IcosahedronGeometry(0.045, 1), i % 2 ? "#6fae7a" : "#8cc487").translate(
        x - 0.62 + Math.cos(i * 1.6) * 0.03,
        top + 0.1 + (i % 2) * 0.03,
        z - 0.2 + Math.sin(i * 1.6) * 0.03,
      ),
    ),
  ];
}

/** おくの かべの 左の 本の 棚（ファイルと 小さい 緑）。 */
function shelfParts(): THREE.BufferGeometry[] {
  const [x, z, w, h, d] = [1.95, ROOM.back + 0.2, 1.3, 1.5, 0.36];
  const colors = ["#4fae9d", "#ffd98a", "#f3a48e", "#fff3dc", "#8db8dd"];
  const out: THREE.BufferGeometry[] = [
    box(w, h, 0.03, "#f3dfc2", { pos: [x, h / 2, z - d / 2 + 0.02] }),
    ...[-1, 1].map((s) => box(0.04, h, d, "#d3a873", { pos: [x + s * (w / 2), h / 2, z] })),
    ...[0.06, 0.52, 0.98, h].map((y) => box(w + 0.04, 0.04, d, "#d3a873", { pos: [x, y, z] })),
  ];
  for (let r = 0; r < 3; r += 1)
    for (let i = 0; i < 11; i += 1) {
      if ((i + r * 4) % 7 === 5) continue;
      const hh = 0.28 + ((i * 3 + r) % 3) * 0.03;
      out.push(
        box(0.075, hh, 0.24, colors[(i * 2 + r) % 5]!, {
          pos: [x - 0.52 + i * 0.104, 0.08 + r * 0.46 + hh / 2, z],
          surf: null,
        }),
      );
    }
  out.push(cyl(0.09, 0.13, "#fff6e6", { pos: [x + 0.3, h + 0.085, z] }, 16));
  for (let i = 0; i < 6; i += 1)
    out.push(
      paint(new THREE.IcosahedronGeometry(0.085, 1), i % 2 ? "#6fae7a" : "#8cc487").translate(
        x + 0.3 + Math.cos(i * 1.05) * 0.07,
        h + 0.2 + (i % 3) * 0.04,
        z + Math.sin(i * 1.05) * 0.06,
      ),
    );
  return out;
}

/** 建物の 上の 階の 窓（x・y）。 */
const FRONT_WINDOWS: [number, number][] = [-9, -6.7, -3.5, -1.6].flatMap((x) =>
  [3.95, 5.6].map((y): [number, number] => [x, y]),
);
/** 事務所の 植木（右の かべぎわ・左の 手前）。 */
const GREENS: GreenAt[] = [
  { p: [8.35, 0, 1.4], kind: "leafy" },
  { p: [1.5, 0, 1.3], kind: "palm", s: 0.75 },
];

/**
 * 夜の 光: 事務所の 3つの 明かりが 床と かべに おりる・入口の ドアから 歩道へ こぼれる 光・街灯の 下の 明かり。
 * まわりは 青むらさきに しずめて、明るい 所が あたたかく 見える ように する。
 */
const LAMP = "#ffe7c6";
const MG_WASH = { glow: 0, foot: 0.12, corner: 0.16 };
const LIGHT = [
  // 事務所
  sunOn(ROOM.minX, ROOM.back, ROOM.maxX, ROOM.front, 0.054, { k: 0, base: -0.07, edge: 0.16 }),
  wallLight("z", ROOM.back, ROOM.minX, ROOM.maxX, 0.7, 3.2, 1, MG_WASH),
  wallLight("x", ROOM.maxX, ROOM.back, ROOM.front, 0.98, 3.2, -1, MG_WASH),
  ...LAMP_XS.flatMap((x) => [
    pool([x, 0.056, LAMP_Z - 0.3], 1.75, 1.9, 0.36, LAMP),
    pool([x, 2.35, ROOM.back + 0.022], 1.5, 1.35, 0.28, "#ffdcc8", "z+"),
  ]),
  pool([ROOM.maxX - 0.022, 2.1, LAMP_Z - 0.6], 2.6, 1.5, 0.26, "#ffdcc8", "x-"),
  pool([DESK[0], 0.057, DESK[2]], 1.25, 0.75, -0.34),
  // 建物の 入口と 歩道
  sunOn(PAVE[0], -1.38, ROOM.minX - 0.1, PAVE[3], 0.016, { k: 0, base: -0.07, hue: 0.8 }),
  pool([DOOR_X, 0.018, -0.9], 2.4, 2.4, 0.5, "#ffd9a0"),
  pool([DOOR_X, 0.075, -2.6], 2.6, 1.6, 0.9, "#ffd9a0"),
  pool([DOOR_X, 1.7, FACADE_Z + 0.03], 2.6, 1.9, 0.42, "#ffd28a", "z+"),
  pool([-1.6, 0.018, 1.0], 2.6, 2.3, 0.34, "#ffdfa8"),
  ...FRONT_WINDOWS.filter((_, i) => i % 4 !== 1).map(([x, y]) =>
    pool([x, y, FACADE_Z + 0.022], 1.35, 0.95, 0.34, "#ffd28a", "z+"),
  ),
];
const GLOWS: Halo[] = [
  ...LAMP_XS.map((x): Halo => [x, 2.82, LAMP_Z, 1.15]),
  [DOOR_X, 1.5, FACADE_Z + 0.4, 2.6],
  ...FRONT_WINDOWS.filter((_, i) => i % 4 !== 1).map(([x, y]): Halo => [x, y, FACADE_Z + 0.2, 1.3]),
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function MgSiteScene() {
  useSceneLayout({
    anchors: {
      outside: { pos: [-3, 0, 3.6], yaw: Math.PI },
      office: { pos: [5, 0, 1.2], yaw: Math.PI },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: SHOTS,
    camera: { mode: "follow", distance: 4.4, height: 2.4, yaw: 0 },
    bounds: { minX: -11, maxX: 8.8, minZ: -3.7, maxZ: 10, maxY: 6 },
    showPlayer: true,
  });
  const staffOn = useWaiting("mg-staff");
  const excelOn = useWaiting("mg-excel");
  const cardOn = useWaiting("mg-timecard");
  const deskOn = useWaiting("mg-desk");

  const solid = useMemo(
    () =>
      merge([
        // 道と 歩道
        block(40, 0.02, 24, "#77789a", { pos: [-0.5, -0.03, 5] }),
        // 歩道の ふち・車道の 白い 線・横断歩道
        block(26, 0.06, 0.24, "#d8cdc6", { pos: [-0.5, -0.01, 6.6] }),
        ...Array.from({ length: 7 }, (_, i) =>
          block(1.8, 0.012, 0.14, "#d9dced", { pos: [-10 + i * 3.4, 0, 9.4] }),
        ),
        ...Array.from({ length: 5 }, (_, i) =>
          block(0.5, 0.012, 2.6, "#d9dced", { pos: [-6 + i * 0.95, 0, 8.4] }),
        ),
        block(11, 0.05, 2.6, "#cdbfb4", {
          surf: "stone",
          pos: [-5.4, 0, -2.7],
        }),
        // 建物（クリーム色の かべ）
        block(10, 6.4, 4, "#f2e6d4", {
          surf: "stucco",
          pos: [-5.5, 0, FACADE_Z - 2],
        }),
        block(10.2, 0.25, 4.2, "#c4a98a", { pos: [-5.5, 6.4, FACADE_Z - 2] }),
        // れんがの こし・階の 間の 線・右の はしの はしら・植えこみ
        block(4.0, 0.9, 0.1, "#d29a7c", {
          surf: "brick",
          pos: [-8.52, 0, FACADE_Z + 0.05],
        }),
        block(1.9, 0.9, 0.1, "#d29a7c", {
          surf: "brick",
          pos: [-1.45, 0, FACADE_Z + 0.05],
        }),
        block(10.1, 0.14, 0.16, "#fff6e6", { pos: [-5.5, 3.02, FACADE_Z + 0.06] }),
        block(10.1, 0.1, 0.12, "#fff6e6", { pos: [-5.5, 4.86, FACADE_Z + 0.05] }),
        ...[-10.35, -0.65].map((x) =>
          block(0.36, 6.4, 0.16, "#fbeedb", { pos: [x, 0, FACADE_Z + 0.06] }),
        ),
        ...[-9.2, -7.6, -1.5].flatMap((x) => [
          block(1.3, 0.42, 0.5, "#c08c62", { pos: [x, 0.03, FACADE_Z + 0.42] }),
          ...Array.from({ length: 5 }, (_, k) =>
            paint(
              new THREE.IcosahedronGeometry(0.2 + (k % 3) * 0.02, 1),
              ["#67a87a", "#86c088", "#569a70"][k % 3]!,
            ).translate(x - 0.5 + k * 0.25, 0.54 + (k % 2) * 0.05, FACADE_Z + 0.42),
          ),
        ]),
        // 事務所の 中: 木の こしの 板・天井の はり・本の 棚・夜の 窓の わく
        ...wainscot("x", ROOM.back, ROOM.minX, ROOM.maxX, 1, { ...MG_PANEL, h: 0.66 }),
        ...wainscot("z", ROOM.maxX, ROOM.back, ROOM.front, -1, MG_PANEL),
        box(ROOM.maxX - ROOM.minX, 0.16, 0.2, "#c99a6c", {
          pos: [(ROOM.minX + ROOM.maxX) / 2, 3.12, ROOM.back + 0.06],
        }),
        box(0.2, 0.16, ROOM.front - ROOM.back, "#c99a6c", {
          pos: [ROOM.maxX - 0.06, 3.12, (ROOM.back + ROOM.front) / 2],
        }),
        // 床の はしの 木の ふち（道との さかい）
        block(ROOM.maxX - ROOM.minX, 0.12, 0.16, "#b98458", {
          pos: [(ROOM.minX + ROOM.maxX) / 2, -0.04, ROOM.front + 0.06],
        }),
        // 入口の 戸（木の わく・まん中で 開く 2まいの ガラス戸・長い 取っ手・マット）
        ...[-0.86, 0, 0.86].map((x) =>
          box(x ? 0.12 : 0.07, 2.42, 0.16, "#b98458", { pos: [DOOR_X + x, 1.21, FACADE_Z + 0.08] }),
        ),
        ...[0.09, 2.38].map((y) =>
          box(1.84, y < 1 ? 0.18 : 0.12, 0.15, "#b98458", { pos: [DOOR_X, y, FACADE_Z + 0.08] }),
        ),
        ...[-1, 1].map((s) =>
          box(0.03, 0.62, 0.04, "#f0d9a8", {
            pos: [DOOR_X + s * 0.1, 1.12, FACADE_Z + 0.18],
            surf: "metal",
          }),
        ),
        block(1.7, 0.02, 0.8, "#8f5f4a", { pos: [DOOR_X, 0.05, FACADE_Z + 0.75], surf: "carpet" }),
        // 上の 階の 窓の わく・台・まん中の さん
        ...FRONT_WINDOWS.flatMap(([x, y]) => [
          box(1.44, 0.08, 0.14, "#fff6e6", { pos: [x, y + 0.44, FACADE_Z + 0.05] }),
          box(1.5, 0.1, 0.22, "#c99a6c", { pos: [x, y - 0.45, FACADE_Z + 0.09] }),
          ...[-0.66, 0, 0.66].map((dx) =>
            box(dx ? 0.1 : 0.05, 0.86, 0.12, "#fff6e6", { pos: [x + dx, y, FACADE_Z + 0.05] }),
          ),
        ]),
        // 入口の ひさし
        box(2.6, 0.12, 1.1, "#a9713f", { pos: [DOOR_X, 2.75, FACADE_Z + 0.5] }),
        // 事務所の 部屋: 床・おくの かべ・右の かべ・左の 低い しきり
        block(ROOM.maxX - ROOM.minX, 0.04, ROOM.front - ROOM.back, "#e9e2d6", {
          pos: [(ROOM.minX + ROOM.maxX) / 2, 0, (ROOM.back + ROOM.front) / 2],
        }),
        block(ROOM.maxX - ROOM.minX, 3.2, 0.15, "#fff8ea", {
          pos: [(ROOM.minX + ROOM.maxX) / 2, 0, ROOM.back - 0.07],
        }),
        block(0.15, 3.2, ROOM.front - ROOM.back, "#fff4e2", {
          pos: [ROOM.maxX + 0.07, 0, (ROOM.back + ROOM.front) / 2],
        }),
        block(0.12, 1.05, 2.4, "#e2bd90", { pos: [ROOM.minX, 0, -2.8] }),
        block(0.18, 0.05, 2.46, "#a9713f", { pos: [ROOM.minX, 1.05, -2.8] }),
        // 机と パソコン
        ...deskParts(),
        ...shelfParts(),
        // 天井の はり 3本と、下がる 明かりの かさ
        ...LAMP_XS.flatMap((x) => [
          box(0.12, 0.14, ROOM.front - ROOM.back, "#c99a6c", {
            pos: [x, 3.13, (ROOM.back + ROOM.front) / 2],
          }),
          cyl(0.012, 0.14, "#6a5240", { pos: [x, 3.02, LAMP_Z] }),
          paint(new THREE.CylinderGeometry(0.06, 0.24, 0.16, 20, 1, true), "#4fae9d").translate(
            x,
            2.9,
            LAMP_Z,
          ),
        ]),
        box(0.5, 0.03, 0.36, "#3a3f4b", { pos: [DESK[0], 0.76, DESK[2] + 0.1] }),
        // タイムカードの 台（右の かべ）
        block(0.28, 0.82, 1.3, "#e6c49a", { pos: [ROOM.maxX - 0.16, 0, CARD.z] }),
        block(0.34, 0.04, 1.38, "#fff6e6", { pos: [ROOM.maxX - 0.18, 0.82, CARD.z] }),
        ...[-0.325, 0.325].flatMap((dz) => [
          box(0.02, 0.66, 0.6, "#d3a873", { pos: [ROOM.maxX - 0.31, 0.42, CARD.z + dz] }),
          box(0.025, 0.025, 0.14, "#7a5a3a", {
            pos: [ROOM.maxX - 0.33, 0.66, CARD.z + dz],
            round: 0.01,
          }),
        ]),
      ]),
    [],
  );
  // 光る 所（窓・ドア・パソコンの 画面）
  const glow = useMemo(() => {
    const parts = [];
    FRONT_WINDOWS.forEach(([x, y], i) => {
      const lit = i % 4 !== 1;
      parts.push(
        box(1.3, 0.84, 0.04, lit ? "#ffe2a0" : "#7f8ab8", { pos: [x, y, FACADE_Z + 0.02] }),
        // 中の カーテン（右と 左）と 天井の 明かり
        ...[-1, 1].map((s) =>
          box(0.2, 0.8, 0.02, lit ? "#f7c98a" : "#6d78a8", {
            pos: [x + s * 0.5, y, FACADE_Z + 0.045],
          }),
        ),
      );
      if (lit) parts.push(box(0.5, 0.06, 0.02, "#fffbe8", { pos: [x, y + 0.3, FACADE_Z + 0.045] }));
    });
    for (const x of LAMP_XS)
      parts.push(
        paint(new THREE.SphereGeometry(0.075, 14, 10), "#fff1c4").translate(x, 2.85, LAMP_Z),
      );
    // 入口の ガラスごしの 中（あたたかい かべ・木の 床・受付の 台・丸い 明かり 3つ）
    parts.push(
      box(1.62, 2.24, 0.04, "#ffdfa6", { pos: [DOOR_X, 1.24, FACADE_Z + 0.03] }),
      box(1.62, 0.5, 0.01, "#d9a574", { pos: [DOOR_X, 0.38, FACADE_Z + 0.056] }),
      box(0.62, 0.62, 0.01, "#a9713f", { pos: [DOOR_X + 0.42, 0.72, FACADE_Z + 0.062] }),
      box(0.68, 0.06, 0.01, "#fff3dc", { pos: [DOOR_X + 0.42, 1.05, FACADE_Z + 0.064] }),
      box(0.5, 0.42, 0.01, "#6fb3a6", { pos: [DOOR_X + 0.42, 1.55, FACADE_Z + 0.06] }),
      ...[-0.6, -0.36, -0.12].map((x) =>
        paint(new THREE.CircleGeometry(0.09, 20), "#fffdf0").translate(
          DOOR_X + x,
          1.98,
          FACADE_Z + 0.062,
        ),
      ),
    );
    parts.push(
      box(0.46, 0.3, 0.02, "#bfe3ff", {
        pos: [DESK[0], 0.94, DESK[2] - 0.06],
        rot: [-0.25, 0, 0],
      }),
    );
    return merge(parts);
  }, []);

  useEffect(
    () => () => {
      solid.dispose();
      glow.dispose();
    },
    [solid, glow],
  );

  return (
    <>
      <Lights preset="night" />
      <SkyDome top="#1d2857" bottom="#6b78bd" clouds={0.3} cloudColor="#8f9be0" />
      <TownBackdrop
        near={25}
        far={74}
        ground="#6a7196"
        haze="#6b78bd"
        landmark="tower"
        landmarkAt={236}
        seed={17}
        night
      />
      <pointLight
        position={[DOOR_X, 2.6, FACADE_Z + 1.2]}
        intensity={7}
        distance={8}
        color="#ffe2b0"
      />
      <pointLight position={[5, 2.9, -1]} intensity={13} distance={12} color="#ffedd0" />
      <mesh geometry={solid} material={FLAT} />
      <mesh geometry={glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <Surface extent={OFFICE_FLOOR} y={0.044} draw={officeFloor} />
      <Surface extent={PAVE} y={0.004} draw={pave} />
      <RoomLight patches={LIGHT} />
      <Halos at={GLOWS} color="#ffd28a" strength={0.38} />
      <WalkSurface size={[20, 12]} center={[-0.5, 1.5]} />
      <OfficeGreens at={GREENS} />
      <Suspense fallback={null}>
        <Prop url="street/lamp" position={[-1.6, 0, 0.6]} />
        <Prop url="office/task-chair" position={[DESK[0], 0, DESK[2] + 0.75]} rotationY={Math.PI} />
      </Suspense>

      {/* 入口の 看板（会社の 名前は content/clients.json）。高いと 上の「いま する こと」に かくれるので、ひさしの 前に 付ける */}
      <CanvasPanel
        width={3}
        height={0.55}
        ppm={260}
        position={[DOOR_X, 2.75, FACADE_Z + 1.07]}
        emissive
        fontText={t("youken.3d.sign")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1d3a5f";
          roundRect(ctx, 0, 0, w, h, 18);
          ctx.fill();
          drawRuby(ctx, t("youken.3d.sign"), w / 2, h * 0.74, {
            size: h * 0.52,
            color: "#ffffff",
            rubyColor: AR_RUBY,
            align: "center",
          });
        }}
      />

      {/* 入口で 働く スタッフ */}
      <Interactable
        id="mg-staff"
        approach={[STAFF[0], -1.2]}
        marker={[STAFF[0], 2.15, STAFF[2]]}
        disabled={!staffOn}
      >
        <group position={STAFF}>
          <Suspense fallback={null}>
            <Chibi
              detail="far"
              config={{
                ...npcLook(4, "suit"),
                suit: "#2b3a5c",
                pants: "#2b3a5c",
                tie: "#c9a227",
                bag: false,
              }}
              motion="idle"
            />
          </Suspense>
        </group>
      </Interactable>

      {/* 画面 いっぱいの Excel の シフト表 */}
      <Interactable
        id="mg-excel"
        approach={[EXCEL.x, -2.4]}
        marker={[EXCEL.x, EXCEL.y + EXCEL.h / 2 + 0.25, ROOM.back + 0.1]}
        disabled={!excelOn}
      >
        <CanvasPanel
          width={EXCEL.w}
          height={EXCEL.h}
          ppm={240}
          position={[EXCEL.x, EXCEL.y, ROOM.back + 0.03]}
          emissive
          fontText={t("youken.3d.excel")}
          draw={drawExcel}
        />
      </Interactable>

      {/* 右の かべの 時計と タイムカード */}
      <Interactable
        id="mg-timecard"
        approach={[7.6, CARD.z]}
        marker={[ROOM.maxX - 0.1, 2.85, CARD.z]}
        disabled={!cardOn}
      >
        <CanvasPanel
          width={1.3}
          height={1.1}
          ppm={300}
          position={[ROOM.maxX - 0.03, CARD.y, CARD.z]}
          rotation={[0, -Math.PI / 2, 0]}
          fontText={t("youken.card")}
          draw={drawCards}
        />
        <CanvasPanel
          width={0.6}
          height={0.6}
          ppm={300}
          position={[ROOM.maxX - 0.03, 2.4, CARD.z]}
          rotation={[0, -Math.PI / 2, 0]}
          transparent
          draw={drawClock}
        />
      </Interactable>

      {/* 机の パソコン（会社サイトを 調べる） */}
      <Interactable
        id="mg-desk"
        approach={[DESK[0], DESK[2] + 0.9]}
        marker={[DESK[0], 1.45, DESK[2]]}
        disabled={!deskOn}
      >
        <mesh position={[DESK[0], 0.9, DESK[2]]}>
          <boxGeometry args={[1.0, 0.5, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Ready />
    </>
  );
}

/** シフト表（Excel の ような 表。人は A〜F、日は 1〜7）。 */
function drawExcel(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const head = h * 0.16;
  ctx.fillStyle = "#1f7a4d";
  ctx.fillRect(0, 0, w, head);
  drawRuby(ctx, t("youken.3d.excel"), w * 0.03, head * 0.82, {
    size: head * 0.5,
    color: "#ffffff",
    rubyColor: AR_RUBY,
  });
  const cols = 8;
  const rows = 7;
  const top = head + h * 0.03;
  const cw = w / cols;
  const rh = (h - top) / rows;
  const times = ["9-18", "20-5", "9-18", "13-22", "", "8-12", "9-18"];
  ctx.font = `700 ${Math.round(rh * 0.45)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = top + r * rh;
      const label = r === 0 || c === 0;
      if (label) ctx.fillStyle = "#e3efe7";
      else if ((r * 3 + c) % 5 === 0) ctx.fillStyle = "#ffe9a8";
      else if ((r + c) % 4 === 0) ctx.fillStyle = "#d9e8fb";
      else ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y, cw, rh);
      ctx.strokeStyle = "#b9c3bd";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, cw, rh);
      ctx.fillStyle = "#26303a";
      const text =
        r === 0 && c === 0
          ? ""
          : r === 0
            ? String(c)
            : c === 0
              ? String.fromCharCode(64 + r)
              : times[(r * 2 + c) % times.length]!;
      ctx.fillText(text, x + cw / 2, y + rh / 2);
    }
}

/** タイムカードの 台（6まいの カード）。 */
function drawCards(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#7a5a3a";
  roundRect(ctx, 0, 0, w, h, 16);
  ctx.fill();
  drawRuby(ctx, t("youken.card"), w / 2, h * 0.2, {
    size: h * 0.11,
    color: "#ffffff",
    rubyColor: AR_RUBY,
    align: "center",
  });
  const cw = w / 6.6;
  for (let i = 0; i < 6; i++) {
    const x = cw * 0.3 + i * cw * 1.05;
    ctx.fillStyle = "#fff7df";
    ctx.fillRect(x, h * 0.3, cw * 0.9, h * 0.62);
    ctx.fillStyle = "#26303a";
    ctx.font = `800 ${Math.round(h * 0.11)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String.fromCharCode(65 + i), x + cw * 0.45, h * 0.4);
    ctx.fillStyle = "#c95b4a";
    for (let k = 0; k < 3; k++)
      ctx.fillRect(x + cw * 0.12, h * (0.52 + k * 0.12), cw * 0.66, h * 0.03);
  }
}

/** かべの 時計（18時 10分）。 */
function drawClock(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = Math.min(w, h) / 2 - 4;
  const cx = w / 2;
  const cy = h / 2;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#2b3a5c";
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#26303a";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(a) * r * 0.78, cy - Math.cos(a) * r * 0.78, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  const hand = (a: number, len: number, width: number) => {
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len);
    ctx.stroke();
  };
  ctx.strokeStyle = "#26303a";
  hand(((6 + 10 / 60) / 12) * Math.PI * 2, r * 0.5, r * 0.1);
  hand((10 / 60) * Math.PI * 2, r * 0.75, r * 0.06);
}
