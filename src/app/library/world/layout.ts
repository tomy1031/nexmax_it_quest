import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 3D の 図書館の 間取り（docs/design/11_ネクストメイクライブラリ.md §9）。
 * 部屋: x -6〜6・z -5〜4.5・高さ 3.2。手前（+z）は かべを 置かない（カメラが 手前から 見る）。
 *
 *   おくの かべ（左から）: まんがの たな ／ 読みものの たな ／ ゲームコーナー（ゲーム機 2台）
 *   左の かべ: 窓・出口の ドア（手前）／ 左の 手前: 案内の 板（本の リスト）
 *   まん中: 読む 机と いす ／ 右の かべ: ソファ
 */

export const ROOM = { minX: -6, maxX: 6, minZ: -5, maxZ: 4.5, h: 3.2 };
/** おくの かべの 内がわの 面。 */
export const BACK_Z = -4.9;

/** 本だな（おくの かべに つける。+z を 向く）。 */
export const SHELF = { w: 2.6, d: 0.42, h: 2.05 };
export const MANGA_SHELF_X = -3.95;
export const READING_SHELF_X = -0.75;
export const SHELF_FRONT_Z = BACK_Z + SHELF.d;
/** 表紙を 見せて 置く 段（この 段の 板の 上に 立てる）。 */
export const COVER_SHELF_Y = 0.92;
export const COVER = { w: 0.44, h: 0.6 };
/** 表紙の 間の きょり（たなの まん中から）。 */
export const COVER_XS = [-0.93, -0.31, 0.31, 0.93];

/** ゲーム機（おくの かべに つける。+z を 向く）。 */
export const CABINET = { w: 0.86, d: 0.82, h: 1.98 };
export const CABINET_XS = { kuuki: 2.75, quest: 4.75 } as const;
export const CABINET_FRONT_Z = BACK_Z + CABINET.d;
/** ゲーム機の 画面（中心。少し 上を 向く）。 */
export const SCREEN = { w: 0.64, h: 0.5, y: 1.28, tilt: -0.17 };
export const SCREEN_Z = BACK_Z + 0.42;
/** ゲームコーナーの じゅうたん。 */
export const CORNER = { minX: 1.7, maxX: 5.85, minZ: BACK_Z, maxZ: -1.6 };

/** 出口の ドア（左の かべ。+x を 向く）。 */
export const DOOR = { z: 2.55, w: 1.05, h: 2.15 };
/** 案内の 板（左の 手前。右 手前を 向く）。 */
export const BOARD_POS: V3 = [-4.85, 0, 0.35];
export const BOARD_YAW = Math.PI / 2 - 0.55;

/** 読む 机（まん中の 左）。 */
export const TABLE_POS: V3 = [-1.7, 0, 0.9];
/** ソファ（右の かべ。-x を 向く）。 */
export const SOFA_POS: V3 = [5.35, 0, 1.0];

/** 立つ 所。 */
export const SPAWN: V3 = [-0.6, 0, 2.3];
export const cabinetStand = (x: number): [number, number] => [x, CABINET_FRONT_Z + 0.62];
export const coverStand = (shelfX: number, dx: number): [number, number] => [
  shelfX + dx * 0.6,
  SHELF_FRONT_Z + 0.75,
];
export const DOOR_STAND: [number, number] = [ROOM.minX + 0.75, DOOR.z];
export const BOARD_STAND: [number, number] = [BOARD_POS[0] + 0.85, BOARD_POS[2] + 0.75];

export const WALK: Rect[] = [{ minX: -5.6, maxX: 5.6, minZ: -4.1, maxZ: 4.1 }];
export const BLOCKS: Rect[] = [
  // 本だな
  { minX: -5.6, maxX: READING_SHELF_X + SHELF.w / 2, minZ: -5, maxZ: SHELF_FRONT_Z },
  // ゲーム機
  ...Object.values(CABINET_XS).map((x) => ({
    minX: x - CABINET.w / 2,
    maxX: x + CABINET.w / 2,
    minZ: -5,
    maxZ: CABINET_FRONT_Z,
  })),
  // 読む 机と いす
  {
    minX: TABLE_POS[0] - 0.75,
    maxX: TABLE_POS[0] + 0.75,
    minZ: TABLE_POS[2] - 0.45,
    maxZ: TABLE_POS[2] + 0.45,
  },
  // ソファ
  { minX: SOFA_POS[0] - 0.5, maxX: 6, minZ: SOFA_POS[2] - 1.05, maxZ: SOFA_POS[2] + 1.05 },
  // 案内の 板
  {
    minX: BOARD_POS[0] - 0.35,
    maxX: BOARD_POS[0] + 0.35,
    minZ: BOARD_POS[2] - 0.35,
    maxZ: BOARD_POS[2] + 0.35,
  },
  // すみの 植木
  { minX: 5.2, maxX: 6, minZ: -1.4, maxZ: -0.6 },
  { minX: -6, maxX: -5.2, minZ: 3.6, maxZ: 4.5 },
];

/** ゲーム機の アップ（画面の 少し 上の 手前から。わくの まわりに ゲーム機と 図書館が 少し 見える）。 */
export function cabinetShot(x: number): Shot {
  return {
    pos: [x, SCREEN.y + 0.2, SCREEN_Z + 1.25],
    look: [x, SCREEN.y - 0.02, SCREEN_Z],
    fov: 44,
  };
}
