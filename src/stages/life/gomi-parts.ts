import * as THREE from "three";
import { block, box, cyl, merge, paint, shade } from "@/factory/kit";
import type { Rect, V3 } from "@/three/layout";
import type { ItemId } from "@/stages/life/gomi-state";
import { pool, random, type PaintFloor } from "@/stages/travel-art/drawing";

/**
 * マンション「コーポさくら」の 1階の 前と ごみ置き場の 形（ごみの ステージ。docs/design/08_ランチと飲み会.md §5-4）。
 * コーポさくらは、区役所の ステージで 住民票に 書いた 住所の 建物（作り物）。
 * 建物は polyfork の street/apartment（正面は +z。正面の かべは z = FRONT_Z）。
 * 手前（+z）に 道。ごみ置き場は 建物の 右の 前に、屋根つきで ある。
 */

/** 建物の 正面の かべ。 */
export const FRONT_Z = -2.2;
/** 道の 手前の はし。 */
export const ROAD_Z = 6.6;
/** 歩ける 広さ（建物の 前の 広場）。 */
export const PLAZA = { minX: -7.4, maxX: 7.4, minZ: FRONT_Z + 0.3, maxZ: ROAD_Z - 0.3 };

/** 入口（ガラスの ドア）の x。 */
export const ENTRANCE_X = 0.6;
/** 掲示板（入口の 左）。まん中の 位置と 大きさ。 */
export const BOARD_POS: V3 = [-1.55, 1.45, FRONT_Z + 0.06];
export const BOARD_W = 1.5;
export const BOARD_H = 1.15;

/** ごみ置き場（屋根つき）。 */
export const OKIBA = { x0: 2.9, x1: 6.8, z0: FRONT_Z + 0.05, z1: 0.6 };
export const ROOF_Y = 2.35;
/** かご（左から 普通ごみ・プラスチック・缶 びん ペットボトル・古紙 衣類）。 */
export type BinId = "futsu" | "pura" | "shigen" | "koshi";
export const BINS: { id: BinId; x: number; color: string; sign: string }[] = [
  { id: "futsu", x: 3.6, color: "#c9ccc4", sign: "#5d6b5f" },
  { id: "pura", x: 4.55, color: "#7fb7e6", sign: "#2d6aa3" },
  { id: "shigen", x: 5.45, color: "#f2cf5b", sign: "#9a6a12" },
  { id: "koshi", x: 6.3, color: "#d8b98a", sign: "#7a5530" },
];
/** かごの 奥行きの まん中。 */
export const BIN_Z = -1.25;
export const BIN_W = 0.78;
export const BIN_H = 0.62;
export const BIN_D = 0.62;
/** かごの 上の 札（かべに はる）。 */
export const SIGN_Y = 1.45;

/** 分別の 台（ごみ置き場の 前）。 */
export const DAI_POS: V3 = [4.7, 0, 1.55];
export const DAI_W = 1.7;
export const DAI_D = 0.6;
export const DAI_Y = 0.74;

/** 管理人さんの 立つ 所。 */
export const KANRININ_POS: V3 = [2.25, 0, 1.2];

/** 門（道へ 出る 所）。 */
export const GATE_X = -5.2;

/** 最初の 3つの 袋（部屋から 持って きた）。 */
export const BAG_SPOTS: Record<"futsu" | "pura" | "koshi", V3> = {
  futsu: [-2.55, 0, -1.2],
  pura: [-3.15, 0, -1.25],
  koshi: [-3.75, 0, -1.2],
};

/** 入れない 所（かご・台・郵便受け・自転車・植木・自動販売機）。 */
export const GOMI_BLOCKS: Rect[] = [
  { minX: OKIBA.x0 + 0.15, maxX: OKIBA.x1, minZ: FRONT_Z, maxZ: BIN_Z + BIN_D / 2 + 0.05 },
  {
    minX: DAI_POS[0] - DAI_W / 2,
    maxX: DAI_POS[0] + DAI_W / 2,
    minZ: DAI_POS[2] - DAI_D / 2,
    maxZ: DAI_POS[2] + DAI_D / 2,
  },
  // 郵便受け
  { minX: -5.0, maxX: -3.9, minZ: FRONT_Z, maxZ: FRONT_Z + 0.45 },
  // 自転車置き場
  { minX: -7.4, maxX: -5.6, minZ: FRONT_Z, maxZ: FRONT_Z + 1.3 },
  // 管理人さん
  {
    minX: KANRININ_POS[0] - 0.25,
    maxX: KANRININ_POS[0] + 0.25,
    minZ: KANRININ_POS[2] - 0.25,
    maxZ: KANRININ_POS[2] + 0.25,
  },
  // 自動販売機（門の 横）
  { minX: -7.4, maxX: -6.4, minZ: 5.1, maxZ: 6.3 },
];

/** 広場の 地面・道・向かいの 歩道（1回の 描画）。広場の れんがは plazaPaint を 上に 重ねる。 */
export function groundGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const d = ROAD_Z - FRONT_Z;
  parts.push(
    block(16, 0.02, d, "#eddfc8", { pos: [0, -0.02, FRONT_Z + d / 2], surf: "tile", round: 0 }),
  );
  // 歩道の ふち（ブロック）と 道路（パステルの 灰色）・白い 線
  for (let x = -20; x < 20; x += 1)
    parts.push(
      block(0.985, 0.08, 0.25, "#d9d2c4", {
        pos: [x + 0.5, -0.02, ROAD_Z + 0.12],
        surf: "concrete",
      }),
    );
  parts.push(
    block(40, 0.01, 5, "#b3b6c0", { pos: [0, -0.03, ROAD_Z + 2.75], surf: "asphalt", round: 0 }),
  );
  for (let x = -18; x < 18; x += 3)
    parts.push(
      block(1.6, 0.012, 0.14, "#ffffff", { pos: [x, -0.03, ROAD_Z + 2.75], surf: null, round: 0 }),
    );
  parts.push(block(40, 0.06, 3, "#ece0ca", { pos: [0, -0.02, ROAD_Z + 6.7], surf: "tile" }));
  // ごみ置き場の 床（コンクリート）
  parts.push(
    block(OKIBA.x1 - OKIBA.x0, 0.03, OKIBA.z1 - OKIBA.z0, "#d6d2c6", {
      pos: [(OKIBA.x0 + OKIBA.x1) / 2, 0, (OKIBA.z0 + OKIBA.z1) / 2],
      surf: "concrete",
    }),
  );
  return merge(parts);
}

/** 広場の 小さい 舗装れんが（24cm × 12cm。段ごとに ずらす）・入口へ つづく 色ちがいの 帯・まわりの ふち。 */
export const PLAZA_EXTENT: [number, number, number, number] = [-8, FRONT_Z, 8, ROAD_Z];
export const plazaPaint: PaintFloor = (ctx) => {
  const [x0, z0, x1, z1] = PLAZA_EXTENT;
  const rnd = random(303);
  const base = ["#efe0c6", "#eadabd", "#f3e6cf", "#e6d5b8", "#eedcc0"];
  const warm = ["#dca57f", "#d69c74", "#e2b08b", "#d9a47c"];
  ctx.fillStyle = "#cdb996";
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  for (let r = 0; z0 + r * 0.12 < z1; r += 1)
    for (let k = -1; x0 + k * 0.24 < x1; k += 1) {
      const [x, z] = [x0 + k * 0.24 + (r % 2) * 0.12, z0 + r * 0.12];
      const [cx, cz] = [x + 0.12, z + 0.06];
      const path = Math.abs(cx - ENTRANCE_X) < 1.16 && cz < 4.9;
      ctx.fillStyle = shade(base[Math.floor(rnd() * 5)]!, path ? 1.045 : 1);
      ctx.beginPath();
      ctx.roundRect(x + 0.006, z + 0.006, 0.228, 0.108, 0.016);
      ctx.fill();
    }
  // 入口から 門の ほうへ のびる 道の ふちと、広場の ふちの 帯（色ちがいの れんがを まっすぐ ならべる）
  const band = (x: number, z: number, w: number, d: number) => {
    ctx.fillStyle = "#b98f6c";
    ctx.fillRect(x, z, w, d);
    const [bw, bd] = w > d ? [0.12, d] : [w, 0.12];
    for (let u = x; u < x + w - 0.01; u += bw)
      for (let v = z; v < z + d - 0.01; v += bd) {
        ctx.fillStyle = warm[Math.floor(rnd() * 4)]!;
        ctx.beginPath();
        ctx.roundRect(u + 0.006, v + 0.006, bw - 0.012, bd - 0.012, 0.016);
        ctx.fill();
      }
  };
  for (const s of [-1, 1]) band(ENTRANCE_X + s * 1.16 - 0.12, z0, 0.24, 5.04 - z0);
  band(x0, 5.04, x1 - x0, 0.24);
  // 建物の きわ・へいの きわの うすい かげと、雨の あと
  pool(ctx, 0, FRONT_Z, 9, 0.8, "#9a7a5a4a");
  for (const x of [x0, x1]) pool(ctx, x, 2.2, 0.9, 5, "#8f78603c");
  for (let i = 0; i < 9; i += 1)
    pool(ctx, x0 + rnd() * 16, z0 + rnd() * 8.6, 0.5 + rnd(), 0.3 + rnd() * 0.5, "#b89f7a22");
};

/** ごみ置き場の 屋根・柱・横の ブロック塀・かべの 板（1回の 描画）。 */
export function okibaGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cx = (OKIBA.x0 + OKIBA.x1) / 2;
  const w = OKIBA.x1 - OKIBA.x0 + 0.3;
  const d = OKIBA.z1 - OKIBA.z0 + 0.35;
  // 屋根（うすい 緑の トタン。前に 少し 下がる）
  parts.push(
    box(w, 0.06, d, "#7fc3a0", {
      surf: "metal",
      pos: [cx, ROOF_Y, (OKIBA.z0 + OKIBA.z1) / 2 + 0.1],
      rot: [0.06, 0, 0],
    }),
  );
  // 屋根の 前の ふち（札を はる 所）
  parts.push(box(w, 0.26, 0.05, "#4f9a78", { pos: [cx, ROOF_Y - 0.14, OKIBA.z1 + 0.27] }));
  // 屋根の たての すじ
  for (let x = OKIBA.x0; x <= OKIBA.x1; x += 0.3)
    parts.push(
      box(0.05, 0.03, d, "#93d3b2", {
        pos: [x, ROOF_Y + 0.04, (OKIBA.z0 + OKIBA.z1) / 2 + 0.1],
        rot: [0.06, 0, 0],
        round: 0,
      }),
    );
  // 柱（前の 2本）
  for (const x of [OKIBA.x0 + 0.05, OKIBA.x1 - 0.05])
    parts.push(cyl(0.05, ROOF_Y, "#9aa3a0", { pos: [x, ROOF_Y / 2, OKIBA.z1 + 0.2] }));
  // 横の ブロック塀（半分の 高さ。40cm × 19cm の ブロックを 5段、目地が 見える）
  const len = OKIBA.z1 - OKIBA.z0;
  for (const x of [OKIBA.x0, OKIBA.x1]) {
    parts.push(
      block(0.12, 1.0, len, "#a9a496", {
        pos: [x, 0, (OKIBA.z0 + OKIBA.z1) / 2],
        surf: null,
        round: 0,
      }),
    );
    for (let r = 0; r < 5; r += 1) {
      const n = Math.round(len / 0.4);
      const step = len / n;
      for (let k = 0; k <= n; k += 1) {
        const a = Math.max(0, (k - (r % 2) * 0.5) * step);
        const b = Math.min(len, (k + 1 - (r % 2) * 0.5) * step);
        if (b - a < 0.05) continue;
        parts.push(
          block(0.145, 0.186, b - a - 0.014, ["#d8d3c6", "#d0cabc", "#dedacd"][(r + k) % 3]!, {
            pos: [x, 0.007 + r * 0.2, OKIBA.z0 + (a + b) / 2],
            surf: "concrete",
            round: 0,
          }),
        );
      }
    }
    // 上の かさ木
    parts.push(
      block(0.2, 0.07, len + 0.04, "#e6e1d5", {
        pos: [x, 1.0, (OKIBA.z0 + OKIBA.z1) / 2],
        surf: "concrete",
      }),
    );
  }
  // 奥の かべの 板（札を はる。建物の かべの 前）と、下の ぬれた ところ・上の わく
  parts.push(
    block(w - 0.3, 2.0, 0.04, "#f8f0e2", { pos: [cx, 0.02, FRONT_Z + 0.04], surf: "siding" }),
    block(w - 0.3, 0.3, 0.046, "#cbbd9f", { pos: [cx, 0.02, FRONT_Z + 0.04], surf: "concrete" }),
    box(w - 0.24, 0.07, 0.07, "#4f9a78", { pos: [cx, 2.04, FRONT_Z + 0.05] }),
  );
  return merge(parts);
}

/** かご（上が あいた 箱。網の 目の かわりに 横の 線）。 */
export function binGeometry(id: BinId, color: string): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const t = 0.03;
  if (id === "futsu") {
    // 普通ごみは、地面に 置く 所（マット）と、たたんだ 緑の ネット
    parts.push(block(BIN_W + 0.1, 0.02, BIN_D + 0.1, "#b8beb4", { pos: [0, 0, 0] }));
    for (let i = -2; i <= 2; i += 1)
      parts.push(
        block(BIN_W + 0.1, 0.022, 0.02, shade("#b8beb4", 0.85), { pos: [0, 0, i * 0.13] }),
      );
    return merge(parts);
  }
  parts.push(block(BIN_W, t, BIN_D, shade(color, 0.85), { pos: [0, 0.02, 0] }));
  for (const s of [-1, 1]) {
    parts.push(block(BIN_W, BIN_H, t, color, { pos: [0, 0, (s * (BIN_D - t)) / 2] }));
    parts.push(block(t, BIN_H, BIN_D, color, { pos: [(s * (BIN_W - t)) / 2, 0, 0] }));
  }
  // 網の 目（横の 線）
  for (let y = 0.12; y < BIN_H; y += 0.12) {
    parts.push(box(BIN_W + 0.012, 0.018, 0.012, shade(color, 0.7), { pos: [0, y, BIN_D / 2] }));
    parts.push(box(0.012, 0.018, BIN_D + 0.012, shade(color, 0.7), { pos: [BIN_W / 2, y, 0] }));
    parts.push(box(0.012, 0.018, BIN_D + 0.012, shade(color, 0.7), { pos: [-BIN_W / 2, y, 0] }));
  }
  // 上の ふち
  parts.push(box(BIN_W + 0.03, 0.04, 0.04, shade(color, 0.75), { pos: [0, BIN_H, BIN_D / 2] }));
  parts.push(box(BIN_W + 0.03, 0.04, 0.04, shade(color, 0.75), { pos: [0, BIN_H, -BIN_D / 2] }));
  return merge(parts);
}

/** 分別の 台（おりたたみの 机）。 */
export function daiGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(box(DAI_W, 0.04, DAI_D, "#f6f1e6", { pos: [0, DAI_Y - 0.02, 0] }));
  parts.push(box(DAI_W, 0.06, 0.02, "#c9bfae", { pos: [0, DAI_Y - 0.05, DAI_D / 2] }));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(
        cyl(0.018, DAI_Y - 0.04, "#9aa0a6", {
          pos: [(sx * (DAI_W - 0.12)) / 2, (DAI_Y - 0.04) / 2, (sz * (DAI_D - 0.1)) / 2],
        }),
      );
  return merge(parts);
}

const LIE: V3 = [Math.PI / 2, 0, 0];

/** 郵便受け（集合ポスト。1つずつに 口・札・丸い ダイヤル）。 */
export function mailboxGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    block(1.1, 1.15, 0.36, "#8fa3a8", { pos: [-4.45, 0.75, FRONT_Z + 0.18], surf: "metal" }),
  );
  for (let r = 0; r < 3; r += 1)
    for (let c = 0; c < 3; c += 1) {
      const [x, y, z] = [-4.8 + c * 0.35, 1.0 + r * 0.355, FRONT_Z + 0.37];
      parts.push(
        box(0.325, 0.33, 0.02, "#dfe6e4", { pos: [x, y, z], surf: "metal" }),
        // 入れる 口（ふた つき）
        box(0.24, 0.045, 0.012, "#5d6d73", { pos: [x, y + 0.095, z + 0.009], round: 0 }),
        box(0.25, 0.02, 0.022, "#f3f6f4", { pos: [x, y + 0.122, z + 0.012], round: 0 }),
        // 部屋の 札の わく
        box(0.13, 0.05, 0.01, "#fffaf0", { pos: [x - 0.045, y - 0.005, z + 0.01], round: 0 }),
        // 丸い ダイヤル
        cyl(0.03, 0.022, "#7f8d92", { pos: [x + 0.08, y - 0.085, z + 0.016], rot: LIE }, 14),
        cyl(0.012, 0.03, "#f2c65a", { pos: [x + 0.08, y - 0.085, z + 0.018], rot: LIE }, 8),
      );
    }
  // 下の 台
  parts.push(block(1.1, 0.75, 0.3, "#c2a67e", { pos: [-4.45, 0, FRONT_Z + 0.15], surf: "wood" }));
  return merge(parts);
}

/** 入口（ガラスの 戸の わく・ひさし・階段 1段）。 */
export function entranceGeometry(): THREE.BufferGeometry {
  const x = ENTRANCE_X;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(box(1.9, 0.08, 0.04, "#8a8f95", { pos: [x, 2.28, FRONT_Z + 0.05] }));
  for (const s of [-1, 1])
    parts.push(box(0.08, 2.3, 0.06, "#8a8f95", { pos: [x + s * 0.95, 1.15, FRONT_Z + 0.05] }));
  parts.push(box(0.04, 2.24, 0.05, "#8a8f95", { pos: [x, 1.13, FRONT_Z + 0.06] }));
  // ひさし
  parts.push(box(2.6, 0.1, 1.1, "#e9e2d2", { pos: [x, 2.55, FRONT_Z + 0.55] }));
  parts.push(block(2.4, 0.08, 0.8, "#d8cfbf", { pos: [x, 0, FRONT_Z + 0.4] }));
  return merge(parts);
}

/**
 * 建物の まわりの ひくい 植え込みの 土（道との 間）。
 * 門柱と ブロック塀は 日本の 3D 素材（apartment-front.tsx の ApartmentFront）で 置く。
 */
export function gateGeometry(): THREE.BufferGeometry {
  // 植え込みの 土（門の ところは あける）
  return block(10.3, 0.12, 0.6, "#b89b7a", { pos: [1.0, 0.0, ROAD_Z - 0.8] });
}

/** 半透明の ごみ袋（ふくらんだ 形と、上の むすび目）。 */
export function bagGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.24, 14, 10);
  body.scale(1, 1.15, 0.9);
  body.translate(0, 0.27, 0);
  const knot = new THREE.ConeGeometry(0.07, 0.14, 8);
  knot.translate(0, 0.6, 0);
  const merged = merge([body.toNonIndexed(), knot.toNonIndexed()]);
  merged.computeVertexNormals();
  return merged;
}

/** 古紙の たば（新聞を ひもで 十文字に しばった）。 */
export function koshiGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i += 1)
    parts.push(block(0.42, 0.05, 0.3, i % 2 ? "#ece6d8" : "#f6f1e6", { pos: [0, i * 0.05, 0] }));
  parts.push(block(0.44, 0.26, 0.02, "#c9a77a", { pos: [0, -0.005, 0] }));
  parts.push(block(0.02, 0.26, 0.32, "#c9a77a", { pos: [0, -0.005, 0] }));
  return merge(parts);
}

/** カラス（黒くしない。こい 灰青の パステル）。くちばしは +z。 */
export function crowGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.16, 10, 8);
  body.scale(0.8, 0.75, 1.25);
  body.translate(0, 0.2, 0);
  const head = new THREE.SphereGeometry(0.1, 10, 8);
  head.translate(0, 0.36, 0.13);
  const beak = new THREE.ConeGeometry(0.035, 0.12, 6);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, 0.35, 0.26);
  const tail = new THREE.BoxGeometry(0.12, 0.03, 0.2);
  tail.rotateX(-0.4);
  tail.translate(0, 0.17, -0.24);
  const parts = [
    paintGeo(body, "#3f4658"),
    paintGeo(head, "#3a4152"),
    paintGeo(beak, "#2c3140"),
    paintGeo(tail, "#363c4d"),
  ];
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.018, 6, 4);
    eye.translate(s * 0.065, 0.39, 0.2);
    parts.push(paintGeo(eye, "#ffffff"));
    const leg = new THREE.CylinderGeometry(0.01, 0.01, 0.1, 4);
    leg.translate(s * 0.05, 0.05, 0);
    parts.push(paintGeo(leg, "#5a5f6e"));
  }
  return merge(parts);
}

function paintGeo(g: THREE.BufferGeometry, c: string): THREE.BufferGeometry {
  return paint(g, c);
}

/** 半透明の 袋の 素材（中が 見える）。 */
export const BAG_MAT = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  transparent: true,
  opacity: 0.42,
  roughness: 0.35,
  depthWrite: false,
});

/** 物の 形（台に 置く 向き。下が y = 0）。少し 大きめ（読める・押せる ように）。 */
export function itemGeometry(id: ItemId): THREE.BufferGeometry {
  switch (id) {
    case "pet":
      return merge([
        cyl(0.045, 0.2, "#bfe6f5", { pos: [0, 0.1, 0] }, 12),
        cyl(0.047, 0.06, "#5fb86a", { pos: [0, 0.1, 0] }, 12),
        cyl(0.02, 0.03, "#bfe6f5", { pos: [0, 0.215, 0] }),
        cyl(0.022, 0.03, "#f08a3c", { pos: [0, 0.24, 0] }),
      ]);
    case "bottle":
      return merge([
        cyl(0.045, 0.2, "#bfe6f5", { pos: [0, 0.1, 0] }, 12),
        cyl(0.02, 0.03, "#bfe6f5", { pos: [0, 0.215, 0] }),
      ]);
    case "cap":
      return cyl(0.03, 0.04, "#f08a3c", { pos: [0, 0.02, 0] }, 10);
    case "label":
      return merge([
        box(0.15, 0.06, 0.006, "#5fb86a", { pos: [0, 0.03, 0] }),
        box(0.05, 0.03, 0.008, "#ffffff", { pos: [0, 0.03, 0.002] }),
      ]);
    case "bento":
      return merge([
        block(0.22, 0.05, 0.15, "#3b3f46", { pos: [0, 0, 0] }),
        block(0.22, 0.012, 0.15, "#dff1fb", { pos: [0, 0.05, 0] }),
      ]);
    case "can":
      return merge([
        cyl(0.035, 0.12, "#c8ccd4", { pos: [0, 0.06, 0] }, 12),
        cyl(0.036, 0.05, "#e0645a", { pos: [0, 0.06, 0] }, 12),
      ]);
    case "bin":
      return merge([
        cyl(0.04, 0.14, "#a5703f", { pos: [0, 0.07, 0] }, 12),
        cyl(0.018, 0.06, "#a5703f", { pos: [0, 0.17, 0] }),
      ]);
    case "pack":
      // 洗って 開いた 紙パック（平らな 紙）
      return merge([
        block(0.2, 0.008, 0.16, "#ffffff", { pos: [0, 0, 0] }),
        block(0.2, 0.01, 0.04, "#7fb7e6", { pos: [0, 0, 0.05] }),
      ]);
    case "nama": {
      const g = new THREE.SphereGeometry(0.075, 10, 8);
      g.scale(1.2, 0.8, 1);
      g.translate(0, 0.06, 0);
      return merge([
        paint(g, "#e8d6b8"),
        box(0.12, 0.025, 0.03, "#f4d35e", { pos: [0.02, 0.12, 0], rot: [0, 0.3, 0.4] }),
      ]);
    }
    case "denchi":
      return merge([
        cyl(0.02, 0.09, "#3b3f46", { pos: [0, 0.02, 0], rot: [0, 0, Math.PI / 2] }, 10),
        cyl(0.021, 0.03, "#e6b54a", { pos: [0.035, 0.02, 0], rot: [0, 0, Math.PI / 2] }, 10),
        cyl(0.008, 0.01, "#c9ccd3", { pos: [0.05, 0.02, 0], rot: [0, 0, Math.PI / 2] }),
      ]);
  }
}
