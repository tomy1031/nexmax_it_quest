import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { artPart, mergeArt, PartsArt } from "@/factory/art-parts";
import { JpMany, JpProp } from "@/factory/jp-props";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import type { Place } from "@/factory/props";
import { ENTRANCE_X, FRONT_Z, GATE_X, ROAD_Z } from "@/stages/life/gomi-parts";

/**
 * マンション「コーポさくら」の 前の 建物と へい（ごみの ステージ・不在票の ステージで 同じ。docs/design/12_日本の3D素材.md §6 の 順 2）。
 * 日本の 3D 素材（Free Game 3D Assets・CC0）で 見た目だけを 置く。歩ける 範囲・当たり・押せる 物は gomi-parts.ts と 各場面の まま。
 * - 建物: 町の道（ステージ1）の「家」と 同じ アパートの 4・5階を 抜いた 3階建て（apartment/apartment-3f）。
 *   郵便受けの 3階×3部屋（301〜303）に 合わせ、1階ごとに 3部屋ぶんの ベランダと 窓が ある。入口の まん中を ENTRANCE_X に 合わせる。
 * - 道との 間: ブロック塀（apartment/block-wall）と ブロックの 門柱（apartment/block-gate）。門の あきは 今の 門と 同じ。
 * - 広場の 左右: ブロック塀。その 向こうに となりの 家（建物の 横の 空を うめる）。
 * - 道の 向かい: 2階建ての 家（apartment/house。外装だけ）が 3けん。
 * 画質「軽い」でも 建物と へいは 置く（場面の 形が 分かるように）。小物は 各場面で 省く。
 */

/** 建物の 大きさ（町の道と 同じ 0.74 倍。ちびキャラ 約1.2m に 合わせる）。 */
const APT_S = 0.74;
/** 素材の 奥行き（npm run assets:fetch:jp の 表）。正面を z = FRONT_Z に 合わせる。 */
const APT_D = 12.15;

/** ブロック塀 1まい（1.6m の 0.8 倍）。 */
const WALL_S = 0.8;
const WALL_L = 1.6 * WALL_S;
/** 門柱（2本の あいだ 1.6m → 今の 門と 同じ 1.8m に 横だけ のばす）。 */
const GATE_SX = 1.125;
const GATE_SY = 0.85;
const WALL_Z = ROAD_Z - 0.35;
/** 門柱の 上の 明かり（左右）。高さは 門柱の 上の 面。 */
const LAMP_X = [GATE_X - 0.87, GATE_X + 0.87];
const LAMP_Y = 1.326;

/** 広場の 左右の へいの x（広場の はしの 少し 外）。 */
const SIDE_X0 = -8.1;
const SIDE_X1 = 8.1;

/** へいの 1まいずつの 置き場所（門の 左と 右。門柱の まん中から 外へ ならべる）。 */
function walls(): Place[] {
  const left = GATE_X - 0.9;
  const right = GATE_X + 0.9;
  const at: Place[] = [];
  for (let i = 0; i < 2; i += 1)
    at.push({ p: [left - WALL_L / 2 - i * WALL_L, 0, WALL_Z], s: WALL_S });
  for (let i = 0; i < 10; i += 1)
    at.push({ p: [right + WALL_L / 2 + i * WALL_L, 0, WALL_Z], s: WALL_S });
  // 広場の 左右（道の 方から 建物の 方へ）
  for (const x of [SIDE_X0, SIDE_X1])
    for (let i = 0; i < 7; i += 1)
      at.push({ p: [x, 0, WALL_Z - WALL_L / 2 - i * WALL_L], r: Math.PI / 2, s: WALL_S });
  return at;
}
const WALLS = walls();

/** 道の 向かいの 家（正面を -z。奥行き 10.26m の 0.8 倍）。 */
const HOUSE_S = 0.8;
const HOUSE_FRONT_Z = ROAD_Z + 8.3;
const HOUSE_D = 10.26 * HOUSE_S;
const HOUSES: Place[] = [
  ...[-8.2, -0.4, 7.4].map((x, i) => ({
    p: [x, 0, HOUSE_FRONT_Z + HOUSE_D / 2] as [number, number, number],
    r: Math.PI,
    s: HOUSE_S * (i === 1 ? 0.96 : 1),
  })),
  // となりの 家（広場の 左右の へいの 向こう。正面は +z）
  { p: [SIDE_X0 - 4.4, 0, FRONT_Z - 2.6], s: HOUSE_S },
  { p: [SIDE_X1 + 5.4, 0, FRONT_Z - 2.6], s: HOUSE_S },
];

/**
 * 既存の庇・ガラスと表札をそのまま使う。上階のひさしの下から入口まで
 * 木の小口と石の腰壁をつなぎ、表札は二本の脚に載せる。
 * 歩ける敷地には立体物を置かず、すべて地面と同じ非操作メッシュにまとめる。
 */
function portico(night: boolean) {
  const x = ENTRANCE_X;
  const z = FRONT_Z;
  const metal = "#58413b";
  const gold = "#cc9954";
  const oak = "#ae7351";
  const plaster = "#dfc8ab";
  const p = [
    box(2.78, 0.15, 1.45, metal, { pos: [x, 2.558, z + 0.411] }),
    box(2.82, 0.038, 1.49, gold, { pos: [x, 2.622, z + 0.411] }),
    box(1.875, 0.47, 0.092, metal, { pos: [x, 2.86, z + 1.043] }),
    box(1.783, 0.397, 0.024, gold, { pos: [x, 2.86, z + 1.099] }),
    box(1.88, 0.043, 0.028, "#69726f", { pos: [x, 2.012, z + 0.087] }),
    box(1.86, 0.087, 0.03, "#756356", { pos: [x, 0.134, z + 0.086] }),
    box(2.44, 0.044, 0.047, "#8b7465", { pos: [x, 0.036, z + 0.794] }),
    // 掲示板を支える石張りと軒下のタイル。
    box(1.708, 2.408, 0.198, plaster, { pos: [-1.55, 1.204, z - 0.116] }),
    box(1.584, 1.235, 0.044, metal, { pos: [-1.55, 1.45, z + 0.004] }),
    box(1.546, 1.192, 0.02, gold, { pos: [-1.55, 1.45, z + 0.035] }),
    box(3.49, 0.655, 0.088, "#a38873", { pos: [-2.45, 0.331, z - 0.028] }),
    box(3.49, 0.052, 0.091, plaster, { pos: [-2.45, 0.667, z - 0.019] }),
    box(1.184, 0.12, 0.296, "#7e604d", { pos: [-4.45, 0.062, z + 0.166] }),
    box(1.31, 0.08, 0.552, oak, { pos: [-4.45, 2.073, z + 0.185] }),
    box(1.33, 0.039, 0.568, metal, { pos: [-4.45, 2.114, z + 0.185] }),
    // 夜（不在票の ステージ）だけ: 掲示板の はり紙（字の 無い 絵）と、郵便受けの 上の 明かり。
    // ごみの ステージは、同じ 所に 曜日の 表の 掲示板が かかる
    ...(night
      ? [
          artPart("notice-board", { at: [-1.55, 1.45, z + 0.0465], size: [1.52, 1.171] }),
          box(1.0, 0.035, 0.1, "#ffe9b4", { pos: [-4.45, 2.024, z + 0.36], surf: null }),
        ]
      : []),
  ];
  for (const side of [-1, 1]) {
    const post = x + side * 1.154;
    p.push(
      // ランタン、蹴込みと真鍮の縁。支柱は敷地の歩行範囲外。
      box(0.31, 2.48, 0.344, plaster, { pos: [post, 1.24, z - 0.074] }),
      box(0.345, 0.25, 0.365, "#9c7e65", { pos: [post, 0.125, z - 0.064] }),
      box(0.162, 0.544, 0.053, metal, { pos: [post, 1.577, z + 0.109] }),
      box(0.117, 0.459, 0.065, gold, { pos: [post, 1.577, z + 0.138] }),
      box(0.1, 0.409, 0.084, "#ffe3a0", { pos: [post, 1.577, z + 0.16] }),
      box(0.059, 0.175, 0.074, metal, { pos: [x + side * 0.668, 2.654, z + 1.008] }),
      box(0.025, 0.445, 0.042, gold, { pos: [x + side * 0.074, 1.111, z + 0.131] }),
      ...[0.894, 1.328].map((y) =>
        box(0.029, 0.029, 0.055, metal, { pos: [x + side * 0.074, y, z + 0.106] }),
      ),
      cyl(0.118, 0.035, metal, { pos: [x + side * 0.816, 2.47, z + 0.684] }, 12),
      cyl(0.084, 0.032, "#ffdda1", { pos: [x + side * 0.816, 2.453, z + 0.684] }, 12),
    );
  }
  // 道路側の木格子と、低い石の花台。掲示板・郵便受け・宅配箱にかからない範囲。
  for (const [cx, w, y0] of [
    [-5.32, 0.527, 0.08],
    // 腰壁の 上から
    [-3.092, 1.355, 0.69],
    [2.405, 0.77, 0.08],
  ] as const) {
    p.push(box(w, 2.474, 0.134, metal, { pos: [cx, 1.237, z - 0.104] }));
    const n = Math.round(w / 0.106);
    for (let i = 0; i < n; i++)
      p.push(
        box(0.061, 2.43 - y0, 0.055, i % 4 === 0 ? "#bd8659" : oak, {
          pos: [cx - w / 2 + (w * (i + 0.5)) / n, (2.43 + y0) / 2, z - 0.004],
        }),
      );
  }
  for (let i = 0; i < 4; i++) {
    p.push(box(3.47, 0.009, 0.008, "#c6ad92", { pos: [-2.45, 0.14 + i * 0.137, z + 0.019] }));
  }
  // 門柱の 上の 明かり（灯は 昼でも 見える。夜の 光は NightWindows）
  for (const lx of LAMP_X)
    p.push(
      box(0.18, 0.03, 0.18, metal, { pos: [lx, LAMP_Y + 0.015, WALL_Z], round: 0 }),
      box(0.14, 0.19, 0.14, "#fff0cc", { pos: [lx, LAMP_Y + 0.12, WALL_Z], surf: null }),
      box(0.19, 0.03, 0.19, metal, { pos: [lx, LAMP_Y + 0.23, WALL_Z] }),
    );
  // 植栽は既存の壁に寄せて、歩ける範囲 (z + 0.3 以降) の手前で収める。
  for (const cx of [-5.328, 2.405]) {
    p.push(
      box(0.484, 0.357, 0.23, "#bc8062", { pos: [cx, 0.183, z + 0.13] }),
      box(0.508, 0.054, 0.247, "#daaa80", { pos: [cx, 0.369, z + 0.131] }),
    );
    for (let i = 0; i < 4; i++) {
      const stem = cx - 0.18 + i * 0.12;
      const y = 0.55 + 0.088 * Math.sin(2 * i);
      p.push(
        box(0.022, 0.234, 0.029, "#517245", { pos: [stem, 0.484, z + 0.134] }),
        ...[-1, 1].map((s) =>
          box(0.077, 0.154, 0.083, s === 1 ? "#76a465" : "#427851", {
            pos: [stem + s * 0.039, y - 0.088, z + 0.153],
            rot: [0, 0, -0.68 * s],
          }),
        ),
        cyl(
          0.063,
          0.055,
          i % 2 === 0 ? "#de6280" : "#ffd3b3",
          { pos: [stem, y + 0.035, z + 0.183], rot: [Math.PI / 2, 0, 0] },
          7,
        ),
        cyl(
          0.022,
          0.028,
          "#fdd077",
          { pos: [stem, y + 0.035, z + 0.208], rot: [Math.PI / 2, 0, 0] },
          6,
        ),
      );
    }
  }
  return p;
}

export function ApartmentFront({ night = false }: { night?: boolean }) {
  // 建物・となりの 家・へいの 外の 地面（広場の タイルの 下と 奥。すきまから 空が 見えないように）
  const ground = useMemo(() => {
    const d = ROAD_Z - (FRONT_Z - 16);
    return mergeArt([
      // となりの 家の 庭（草）
      block(44, 0.02, d, "#c3d59c", { pos: [0, -0.035, ROAD_Z - d / 2], surf: "grass" }),
      ...portico(night),
    ]);
  }, [night]);
  useEffect(() => () => ground.dispose(), [ground]);
  return (
    <>
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <PartsArt geo={ground} tone={night ? "#d9cdd6" : undefined} />
      {/* 建物・へい・家が そろってから 幕を 開ける（戸や 植えこみの 土だけが ういて 見えない ように） */}
      <JpProp
        url="apartment/apartment-3f"
        position={[ENTRANCE_X, 0, FRONT_Z - (APT_D * APT_S) / 2]}
        scale={APT_S}
      />
      <JpMany url="apartment/block-wall" at={WALLS} />
      <JpProp
        url="apartment/block-gate"
        position={[GATE_X, 0, WALL_Z]}
        scale={[GATE_SX, GATE_SY, 1]}
      />
      <JpMany url="apartment/house" at={HOUSES} />
    </>
  );
}

/** 建物の 正面の 窓（素材の ガラスの 場所。x0・x1・y0・y1）で、夜に 明かりが ついて いる 部屋。 */
const LIT_ROOMS: [number, number, number, number][] = [
  [-2.11, 0.41, 3.41, 5.33],
  [0.99, 2.21, 4.19, 5.33],
  [6.39, 7.61, 4.19, 5.33],
  [-7.51, -4.99, 6.21, 8.13],
  [3.29, 5.81, 6.21, 8.13],
];
/** 家の 正面の 窓（となりの 家は 近いので、どちらも つける）。 */
const LIT_HOUSE: [number, number, number, number][] = [
  [0.35, 2.35, 1.1, 2.32],
  [-2.58, -1.02, 4.1, 5.17],
];

/** 夜の 明かり（建物の いくつかの 部屋の 窓・まわりの 家の 窓・門柱の 灯）。1つの 形に まとめて、1回で 描く。 */
export function NightWindows() {
  const geo = useMemo(() => {
    const pane = (
      [x0, x1, y0, y1]: [number, number, number, number],
      color: string,
      s: number,
      at: [number, number, number],
      turn = false,
    ) => {
      const [w, h] = [x1 - x0, y1 - y0];
      // ガラスの すぐ 前に 明かり、その 前に 左右の カーテンと まん中の わく
      const part = (pw: number, px: number, z: number, c: string) =>
        paint(new THREE.PlaneGeometry(pw, h), c).translate((x0 + x1) / 2 + px, (y0 + y1) / 2, z);
      const g = merge([
        part(w, 0, 3.9, color),
        ...[-1, 1].map((k) => part(w * 0.17, k * w * 0.415, 3.915, "#f7d9a4")),
        part(0.07, 0, 3.93, "#c79a6b"),
      ]);
      g.scale(s, s, s);
      if (turn) g.rotateY(Math.PI);
      return g.translate(...at);
    };
    const colors = ["#ffefc9", "#fff4de", "#ffe9bb"];
    return merge([
      // 門柱の 上の 明かり
      ...LAMP_X.map((x) =>
        box(0.155, 0.185, 0.155, "#fff0cf", { pos: [x, LAMP_Y + 0.12, WALL_Z], surf: null }),
      ),
      ...LIT_ROOMS.map((w, i) =>
        pane(w, colors[i % 3]!, APT_S, [ENTRANCE_X, 0, FRONT_Z - (APT_D * APT_S) / 2]),
      ),
      ...HOUSES.flatMap((h, i) =>
        LIT_HOUSE.filter((_, k) => i > 2 || (i + k) % 3 !== 0).map((w, k) =>
          pane(w, colors[(i + k) % 3]!, HOUSE_S, h.p as [number, number, number], Boolean(h.r)),
        ),
      ),
    ]);
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.82} />
    </mesh>
  );
}
