import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { innerWall } from "@/factory/office-design";
import { wainscot } from "@/factory/room-finish";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { CORAL_DEEP, MINT, MINT_DEEP } from "@/stages/ses/neon-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * ネオンモール 本社 32階の 社員食堂の 形と 絵（docs/design/19_案件の構成.md §2-3）。
 * おくの かべ（-z）は 大きい 窓。右の かべ（+x）に そって、トレーの 台 → 見本の ケース → タッチの 機械 → カウンター → レジ の 順に 並ぶ。
 * 手前の かべ（+z）の 右に 入口（エレベーターから 来る）、左に トレーを 返す 所。長い テーブルは 窓と 同じ 向き。
 */

export const ROOM = { minX: -7, maxX: 7, minZ: -5, maxZ: 5 };
export const ROOM_H = 3.2;
/** 入口（手前の かべの 開いた 所）。 */
export const ENTRY = { minX: 4.0, maxX: 6.0 };

/** 右の かべに そって 並ぶ 物の x（前の 面が -x を 向く）。 */
export const LINE_X = 6.35;
export const TRAYS_Z = 3.6;
export const CASE_Z = 2.25;
export const KIOSK_Z = 0.95;
export const COUNTER_Z = -0.75;
export const REGISTER_Z = -2.55;
export const CONDIMENT: V3 = [6.4, 0, -4.1];
/** カウンターの 上の 自分の トレー（料理を もらう 所）。 */
export const COUNTER_TRAY: V3 = [5.88, 0.95, COUNTER_Z + 0.35];
/** レジの 前の カードを 読む 機械（前の 面）。 */
export const READER: V3 = [5.93, 1.02, REGISTER_Z + 0.25];

/** 長い テーブル（窓と 同じ 向き）。row の z は テーブルの まん中。 */
export const TABLE_Y = 0.72;
export const TABLE_D = 0.8;
export const ROWS = [
  {
    z: -3.55,
    segs: [
      [-6.2, -0.1],
      [0.7, 4.3],
    ] as [number, number][],
    back: false,
  },
  {
    z: -0.75,
    segs: [
      [-6.2, -0.9],
      [0.0, 4.3],
    ] as [number, number][],
    back: true,
  },
  { z: 2.05, segs: [[-6.2, -0.9]] as [number, number][], back: true },
] as const;
/** いすの 間（テーブルの 長い 辺に そって）。 */
const CHAIR_STEP = 0.8;
/** テーブルの 辺から いすの まん中まで。 */
const CHAIR_OFF = 0.85;

/** 自分の 席（窓の 列。窓の 方を 向く）。 */
export const MY_SEAT: V3 = [-1.15, 0, ROWS[0].z + CHAIR_OFF];
export const MY_STAND: V3 = [-1.15, 0, ROWS[0].z + 1.5];
export const OKUDA_SEAT: V3 = [-1.95, 0, ROWS[0].z + CHAIR_OFF];
export const MORI_SEAT: V3 = [-0.35, 0, ROWS[0].z + CHAIR_OFF];
/** となりの テーブルの 人（窓の 列の 右の テーブル）。 */
export const NEIGHBOR_SEAT: V3 = [1.35, 0, ROWS[0].z + CHAIR_OFF];
/** 食べて いる 人（右の テーブルの おく）。 */
export const CUSTOMER_SEAT: V3 = [3.55, 0, ROWS[0].z + CHAIR_OFF];
/** 食べて いる 人（2つ目の 列。画質「軽い」では 出さない）。 */
export const EATER_SEAT: V3 = [-3.95, 0, ROWS[1].z - CHAIR_OFF];
/** トレーを 返す 所（手前の かべの 左）。 */
export const RETURN: V3 = [2.3, 0, ROOM.maxZ - 0.3];

/** すわる 人の いすの 場所（ちょうど 人が すわる 所には 置かない。人の 下にも いすは 置く）。 */
export function chairSpots(): { p: V3; r: number }[] {
  const out: { p: V3; r: number }[] = [];
  for (const row of ROWS) {
    for (const [x0, x1] of row.segs) {
      for (let x = x0 + 0.45; x <= x1 - 0.35; x += CHAIR_STEP) {
        out.push({ p: [x, 0, row.z + CHAIR_OFF], r: Math.PI });
        if (row.back) out.push({ p: [x, 0, row.z - CHAIR_OFF], r: 0 });
      }
    }
  }
  // 人が すわる 所は、いすを 人の 場所に そろえる
  const seats = [MY_SEAT, OKUDA_SEAT, MORI_SEAT, NEIGHBOR_SEAT, CUSTOMER_SEAT, EATER_SEAT];
  for (const s of seats) {
    let best = -1;
    let bestD = Infinity;
    out.forEach((c, i) => {
      const d = Math.hypot(c.p[0] - s[0], c.p[2] - s[2]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0 && bestD < 0.6) out[best] = { p: [s[0], 0, s[2]], r: out[best]!.r };
  }
  return out;
}

const WALL = "#fffaf0";
const WOOD = "#dcb585";
const METAL = "#d5dbdf";

/** 部屋（床・天井・かべ・窓の 枠）と、長い テーブル・見本の ケース・タッチの 機械・レジの 台・返す 棚・調味料の 台。 */
const PANEL = { h: 0.95, face: "#e6c79d", rib: "#d8b083", cap: "#b98450", gap: 0.26 };

/** 料理の 絵（右の かべ・カウンターの 上）の z。 */
export const DISH_ZS = [0.1, -0.75, -1.6] as const;

export function shokudoGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = ROOM;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const H = ROOM_H;
  const parts: THREE.BufferGeometry[] = [
    // 床（明るい 木）・天井
    box(W, 0.1, D, "#e8dcc6", { pos: [0, -0.05, 0] }),
    box(W, 0.1, D, "#fffdf7", { pos: [0, H + 0.05, 0], surf: "ceiling" }),
    // こしの 板（左・手前の かべ）と、天井の 木の はり
    ...wainscot("z", minX, minZ + 0.2, maxZ, 1, PANEL),
    ...wainscot("x", maxZ, minX, RETURN[0] - 0.7, -1, PANEL),
    ...[-3.4, -1.1, 1.2, 3.5].map((z) => box(W, 0.16, 0.2, "#dcb282", { pos: [0, H - 0.08, z] })),
    // 左右の かべ
    box(0.2, H, D, WALL, { surf: null, pos: [minX - 0.1, H / 2, 0] }),
    box(0.2, H, D, WALL, { surf: null, pos: [maxX + 0.1, H / 2, 0] }),
    // 右の かべ: 料理を もらう 列は 明るい タイル・上に 木の 線
    box(0.04, 1.5, 8.6, "#dff0ea", { pos: [maxX - 0.02, 0.75, -0.4], surf: "tile" }),
    box(0.07, 0.05, 8.6, WOOD, { pos: [maxX - 0.035, 1.52, -0.4] }),
    // 料理の 絵の わく（絵は 場面で はる）
    ...DISH_ZS.map((z) => box(0.03, 0.72, 0.72, WOOD, { pos: [maxX - 0.015, 2.3, z] })),
    // 手前の かべ（右に 入口）。入った 時の カメラは かべの 外に いるので、内がわの 面だけ
    innerWall(ENTRY.minX - minX, H, WALL, [(minX + ENTRY.minX) / 2, H / 2, maxZ]),
    innerWall(maxX - ENTRY.maxX, H, WALL, [(maxX + ENTRY.maxX) / 2, H / 2, maxZ]),
    innerWall(ENTRY.maxX - ENTRY.minX, H - 2.4, WALL, [
      (ENTRY.minX + ENTRY.maxX) / 2,
      2.4 + (H - 2.4) / 2,
      maxZ,
    ]),
    ...[ENTRY.minX - 0.04, ENTRY.maxX + 0.04].map((x) =>
      innerWall(0.08, 2.44, WOOD, [x, 1.22, maxZ - 0.01]),
    ),
    // 入口の 外（エレベーターの ホール。少し 暗い）
    box(ENTRY.maxX - ENTRY.minX + 0.6, 0.1, 1.6, "#d9d3c8", {
      pos: [(ENTRY.minX + ENTRY.maxX) / 2, -0.05, maxZ + 0.9],
    }),
    innerWall(ENTRY.maxX - ENTRY.minX + 0.6, H, "#efe6d6", [
      (ENTRY.minX + ENTRY.maxX) / 2,
      H / 2,
      maxZ + 1.6,
    ]),
    // 窓の かべ: 低い 台・上の かべ・たての 枠（2m ごと）
    box(W, 0.14, 0.35, "#efe7da", { pos: [0, 0.07, minZ - 0.05] }),
    box(W, 0.28, 0.25, WALL, { surf: null, pos: [0, H - 0.14, minZ - 0.08] }),
    ...Array.from({ length: 8 }, (_, i) =>
      box(0.07, H, 0.12, METAL, { pos: [minX + i * 2, H / 2, minZ - 0.04] }),
    ),
    box(0.07, H, 0.12, METAL, { pos: [maxX, H / 2, minZ - 0.04] }),
  ];

  // 長い テーブル（白い 天板・木の ふち・2本の 足の 板）
  for (const row of ROWS) {
    for (const [x0, x1] of row.segs) {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      parts.push(
        block(len, 0.05, TABLE_D, "#fbf8f2", { pos: [cx, TABLE_Y - 0.05, row.z] }),
        block(len + 0.02, 0.02, TABLE_D + 0.02, WOOD, { pos: [cx, TABLE_Y - 0.065, row.z] }),
        block(0.06, TABLE_Y - 0.07, TABLE_D - 0.2, "#9aa1aa", { pos: [x0 + 0.3, 0, row.z] }),
        block(0.06, TABLE_Y - 0.07, TABLE_D - 0.2, "#9aa1aa", { pos: [x1 - 0.3, 0, row.z] }),
      );
    }
  }

  // トレーの 台（台車の 形）と 重ねた トレーの 下の 段
  parts.push(
    block(0.55, 0.85, 0.6, "#e6c49a", { pos: [LINE_X, 0, TRAYS_Z] }),
    block(0.6, 0.04, 0.65, "#fbf6ea", { pos: [LINE_X, 0.85, TRAYS_Z] }),
  );

  // 見本の ケース（下の 台・ガラスの 箱の 枠。ガラスは 別の 材料）
  parts.push(
    block(0.6, 0.9, 1.7, "#e6c49a", { pos: [LINE_X, 0, CASE_Z] }),
    block(0.62, 0.03, 1.72, "#fbf6ea", { pos: [LINE_X, 0.9, CASE_Z] }),
    // ガラスの 箱の 細い 銀色の わく（上の 4辺と 4すみの 柱。中が よく 見える）
    ...[-0.295, 0.295].map((dx) =>
      box(0.022, 0.022, 1.7, METAL, { pos: [LINE_X + dx, 1.42, CASE_Z] }),
    ),
    ...[-0.845, 0.845].flatMap((dz) => [
      box(0.6, 0.022, 0.022, METAL, { pos: [LINE_X, 1.42, CASE_Z + dz] }),
      ...[-0.295, 0.295].map((dx) =>
        box(0.022, 0.5, 0.022, METAL, { pos: [LINE_X + dx, 1.17, CASE_Z + dz] }),
      ),
    ]),
    // ケースの おくの 明るい 板
    box(0.02, 0.48, 1.66, "#fff3dc", { pos: [LINE_X + 0.28, 1.17, CASE_Z], surf: null }),
  );

  // タッチの 機械（細い 台と 画面の 箱。画面は 絵）
  parts.push(
    block(0.36, 0.95, 0.36, "#e9edf2", { pos: [LINE_X, 0, KIOSK_Z] }),
    box(0.12, 0.62, 0.5, "#3a3f4c", {
      pos: [LINE_X - 0.02, 1.28, KIOSK_Z],
      rot: [0, 0, 0.18],
    }),
  );

  // レジの 台（低い カウンター）と カードを 読む 機械の 台
  parts.push(
    block(0.7, 0.92, 1.3, "#e9e2d5", { pos: [LINE_X, 0, REGISTER_Z] }),
    block(0.74, 0.03, 1.34, WOOD, { pos: [LINE_X, 0.92, REGISTER_Z] }),
    block(0.1, 0.1, 0.14, "#3a3f4c", { pos: [READER[0] + 0.02, 0.95, READER[2]] }),
  );

  // 調味料の 台（小さい 木の 台）
  parts.push(
    block(0.5, 0.86, 0.8, WOOD, { pos: CONDIMENT }),
    block(0.54, 0.03, 0.84, "#f4efe6", { pos: [CONDIMENT[0], 0.86, CONDIMENT[2]] }),
  );

  // トレーを 返す 棚（3段。段の 板と 横の 板）
  const [rx, , rz] = RETURN;
  parts.push(
    block(1.3, 1.4, 0.04, METAL, { pos: [rx, 0, rz + 0.22] }),
    block(0.04, 1.4, 0.5, METAL, { pos: [rx - 0.64, 0, rz] }),
    block(0.04, 1.4, 0.5, METAL, { pos: [rx + 0.64, 0, rz] }),
    ...[0.25, 0.65, 1.05, 1.38].map((y) =>
      block(1.26, 0.03, 0.46, "#dfe3e8", { pos: [rx, y, rz] }),
    ),
  );

  // 天井の 明かりの 台（丸い 照明の ふち）
  for (const [x, z] of LAMPS) parts.push(cyl(0.34, 0.04, "#e6e2da", { pos: [x, H - 0.02, z] }, 16));
  return merge(parts);
}

/** 天井の 丸い 明かりの 場所。 */
export const LAMPS: [number, number][] = [
  [-4.5, -3.5],
  [-1.5, -3.5],
  [1.5, -3.5],
  [-4.5, -0.7],
  [-1.5, -0.7],
  [1.5, -0.7],
  [-4.5, 2.0],
  [-1.5, 2.0],
  [4.6, 0.6],
  [4.6, -2.6],
];

/** 明かりの 光る 面（丸）。 */
export function lampsGeometry(): THREE.BufferGeometry {
  return merge(
    LAMPS.map(([x, z]) => cyl(0.3, 0.02, "#ffffff", { pos: [x, ROOM_H - 0.05, z] }, 16)),
  );
}

/** 重ねた トレー（n 枚。上の 面の 高さを 返す）。 */
export function trayStackGeometry(n: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i += 1)
    parts.push(
      block(0.44, 0.025, 0.34, i % 2 ? "#c98d5c" : "#d79c69", {
        pos: [LINE_X, 0.89 + i * 0.03, TRAYS_Z],
      }),
    );
  return merge(parts);
}

/** 1枚の トレー（茶色の 木の 色。原点は 下の 面の まん中。長い 辺は x）。 */
export function trayGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.44, 0.02, 0.34, "#c98d5c", { pos: [0, 0, 0] }),
    block(0.44, 0.02, 0.015, "#a9713f", { pos: [0, 0.02, 0.165] }),
    block(0.44, 0.02, 0.015, "#a9713f", { pos: [0, 0.02, -0.165] }),
    block(0.015, 0.02, 0.34, "#a9713f", { pos: [0.215, 0.02, 0] }),
    block(0.015, 0.02, 0.34, "#a9713f", { pos: [-0.215, 0.02, 0] }),
  ]);
}

/** カレーライスの 皿（3D の 料理が 無いので 工場の 形。下の 面が y=0）。 */
export function curryGeometry(): THREE.BufferGeometry {
  const rice = new THREE.SphereGeometry(1, 12, 8);
  rice.scale(0.065, 0.03, 0.075);
  rice.translate(-0.03, 0.02, 0);
  const roux = new THREE.SphereGeometry(1, 12, 8);
  roux.scale(0.07, 0.018, 0.08);
  roux.translate(0.035, 0.016, 0);
  return merge([
    cyl(0.12, 0.015, "#ffffff", { pos: [0, 0.0075, 0] }, 20),
    paint(rice, "#fbf7ee"),
    paint(roux, "#a2611f"),
    block(0.03, 0.02, 0.025, "#e8a33a", { pos: [0.05, 0.02, 0.03] }),
    block(0.025, 0.02, 0.025, "#d9772b", { pos: [0.02, 0.02, -0.035] }),
  ]);
}

/** 歩ける 所（部屋の 中と 入口）。 */
export const WALK: Rect[] = [
  { minX: ROOM.minX + 0.3, maxX: 5.75, minZ: ROOM.minZ + 0.35, maxZ: ROOM.maxZ - 0.3 },
  { minX: ENTRY.minX + 0.2, maxX: ENTRY.maxX - 0.2, minZ: ROOM.maxZ - 0.4, maxZ: ROOM.maxZ + 0.6 },
];

/** 入れない 所（テーブルと いすの 列・右の かべの 物・返す 棚）。 */
export const BLOCKS: Rect[] = [
  ...ROWS.flatMap((row) =>
    row.segs.map(([x0, x1]) => ({
      minX: x0,
      maxX: x1,
      minZ: row.z - (row.back ? CHAIR_OFF + 0.15 : TABLE_D / 2 + 0.6),
      maxZ: row.z + CHAIR_OFF - 0.25,
    })),
  ),
  { minX: LINE_X - 0.35, maxX: ROOM.maxX, minZ: REGISTER_Z - 0.7, maxZ: TRAYS_Z + 0.35 },
  {
    minX: CONDIMENT[0] - 0.3,
    maxX: ROOM.maxX,
    minZ: CONDIMENT[2] - 0.45,
    maxZ: CONDIMENT[2] + 0.45,
  },
  { minX: RETURN[0] - 0.7, maxX: RETURN[0] + 0.7, minZ: RETURN[2] - 0.3, maxZ: ROOM.maxZ },
];

// ── 絵（CanvasPanel） ─────────────────────────────

/** 板の まん中に 字を 1行（ふりがなつき。地が こい 色なら 白い 字）。 */
export function drawLabel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  bg: string,
  fg = "#ffffff",
  size = 0.42,
) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, text, w / 2, h * 0.66, { size: h * size, color: fg, align: "center" });
}

/** 入口の 上の 看板「社員食堂」（ミントの 地に 白い 字）。 */
export function drawShokudoSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = MINT;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  drawRuby(ctx, t("shokudo.sign"), w / 2, h * 0.66, {
    size: h * 0.4,
    color: "#ffffff",
    align: "center",
  });
}

/** 見本の ケースの 上の 札「今日の 日替わり定食 からあげ 500円」（コーラルの 地に 白い 字）。 */
export function drawTodayBoard(ctx: CanvasRenderingContext2D, w: number, h: number, price: number) {
  ctx.fillStyle = CORAL_DEEP;
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("shokudo.today"), w / 2, h * 0.4, {
    size: h * 0.24,
    color: "#ffffff",
    align: "center",
  });
  drawRuby(ctx, `${t("shokudo.todayDish")} ${t("shokudo.yen", { n: price })}`, w / 2, h * 0.83, {
    size: h * 0.24,
    color: "#ffffff",
    align: "center",
  });
}

/** 見本の 料理の 名前と ねだんの 小さい 札（白い 地に こい 字）。 */
export function drawSampleTag(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
  price: number,
) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#a9875e";
  ctx.lineWidth = h * 0.05;
  ctx.strokeRect(0, 0, w, h);
  drawRuby(ctx, name, w / 2, h * 0.47, { size: h * 0.25, color: "#3b2c23", align: "center" });
  drawRuby(ctx, t("shokudo.yen", { n: price }), w / 2, h * 0.88, {
    size: h * 0.22,
    color: CORAL_DEEP,
    align: "center",
  });
}

/** タッチの 機械の 画面（上に「ここを タッチ」、下に 料理の 名前の ボタン 3つ）。 */
export function drawKiosk(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  items: { name: string; price: number }[],
) {
  ctx.fillStyle = "#fffaf3";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h * 0.2);
  drawRuby(ctx, t("shokudo.kiosk"), w / 2, h * 0.15, {
    size: h * 0.09,
    color: "#ffffff",
    align: "center",
  });
  items.forEach((it, i) => {
    const y = h * (0.25 + i * 0.25);
    ctx.fillStyle = i === 0 ? "#ffe3da" : "#e6f6f2";
    ctx.fillRect(w * 0.06, y, w * 0.88, h * 0.21);
    drawRuby(ctx, it.name, w / 2, y + h * 0.12, {
      size: h * 0.07,
      color: "#3b2c23",
      align: "center",
    });
    drawRuby(ctx, t("shokudo.yen", { n: it.price }), w / 2, y + h * 0.19, {
      size: h * 0.055,
      color: CORAL_DEEP,
      align: "center",
    });
  });
}

/** レジの 画面に 出す 買い物（はらった 金額と、もらう ポイント。items = 買った 物の 名前）。 */
export interface Paid {
  yen: number;
  pt: number;
  items?: string;
}

/** カードを 読む 機械の 画面（ふだんは「入館証を タッチ」。払うと、金額と ポイント）。 */
export function drawReader(ctx: CanvasRenderingContext2D, w: number, h: number, paid: Paid | null) {
  ctx.fillStyle = paid !== null ? "#1f8a5b" : "#2f5f8f";
  ctx.fillRect(0, 0, w, h);
  if (paid === null) {
    drawRuby(ctx, t("shokudo.cardHere"), w / 2, h * 0.62, {
      size: h * 0.22,
      color: "#ffffff",
      align: "center",
    });
    return;
  }
  const top = paid.items ?? t("shokudo.paid");
  const base = { size: h * 0.15, color: "#ffffff" };
  // 板の 幅に 収まる 大きさに 縮める（「ありがとう ございました」が 切れないように）。
  const fit = Math.min(1, (w * 0.9) / measureRuby(ctx, top, base));
  drawRuby(ctx, top, w / 2, h * 0.27, { ...base, size: base.size * fit, align: "center" });
  drawRuby(ctx, t("shokudo.yen", { n: paid.yen }), w / 2, h * 0.58, {
    size: h * 0.21,
    color: "#ffffff",
    align: "center",
  });
  drawRuby(ctx, t("neon.pointsN", { n: paid.pt }), w / 2, h * 0.92, {
    size: h * 0.21,
    color: "#ffe9a8",
    align: "center",
  });
}

/** 調味料の びんの 札「味の友」（赤い 地に 白い 字。作り物の 名前）。 */
export function drawAjinotomo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#c8453a";
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("shokudo.ajinotomo"), w / 2, h * 0.68, {
    size: h * 0.36,
    color: "#ffffff",
    align: "center",
  });
}

/** 言いすぎた ときの ふきだし（「ポイントの 計算は……」。白い 地に こい 字）。 */
export function drawBubble(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#c8453a";
  ctx.lineWidth = h * 0.05;
  const r = h * 0.25;
  ctx.beginPath();
  ctx.moveTo(r, h * 0.05);
  ctx.lineTo(w - r, h * 0.05);
  ctx.quadraticCurveTo(w * 0.98, h * 0.05, w * 0.98, r);
  ctx.lineTo(w * 0.98, h * 0.7 - r * 0.5);
  ctx.quadraticCurveTo(w * 0.98, h * 0.72, w - r, h * 0.72);
  ctx.lineTo(w * 0.32, h * 0.72);
  ctx.lineTo(w * 0.2, h * 0.95);
  ctx.lineTo(w * 0.22, h * 0.72);
  ctx.lineTo(r, h * 0.72);
  ctx.quadraticCurveTo(w * 0.02, h * 0.72, w * 0.02, h * 0.7 - r * 0.5);
  ctx.lineTo(w * 0.02, r);
  ctx.quadraticCurveTo(w * 0.02, h * 0.05, r, h * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawRuby(ctx, text, w / 2, h * 0.5, { size: h * 0.24, color: "#3b2c23", align: "center" });
}

/** 「！」の 印（まわりの 人が こちらを 見た。赤い 丸に 白い 字）。 */
export function drawAlert(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#e0533f";
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${h * 0.62}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", w / 2, h * 0.54);
}
