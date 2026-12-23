import * as THREE from "three";
import type { AreaTheme } from "@/three/town-layout";

/**
 * ステージ選択の 地球儀（OsakaPlanetScene）の 座標表（docs/design/14_地球儀の配置.md）。
 * 2026-12-16 から 地球儀は 大阪の 川辺の 街（src/three/planet/RiverTown.tsx）。前からの 8つの 座標は 動かさない
 * （2026-12-15 に エリアを 案件ごとに 直した ときも、同じ 座標を 使い回した）。
 */
export const PLANET_RADIUS = 1.76;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * エリアの 球面座標（lat: 緯度 deg, lon: 経度 deg）。ぐるぐる回すと全周に大阪のエリアが現れる。
 * 仕事の エリア（src/app/stage-order.ts の AREA_DEFS の 順）は、前の 8つの 座標を 西へ 順に 使う。
 * 町の 生活1は 前の 8つの 最後の 座標。町の 生活2・3は 川辺の 街の 裏側の あいた 所
 * （川から 40°以上、ほかの 建物・お店から 20°以上 はなれた 所。docs/design/13_週ごとの並び.md §14）。
 */
export const AREA_GLOBE_COORDS: Record<AreaTheme, { lat: number; lon: number; color: string }> = {
  join: { lat: -10, lon: 28, color: "#ff8fb3" },
  tickets: { lat: 18, lon: -17, color: "#f5a04a" },
  protect: { lat: -14, lon: -62, color: "#2ec28b" },
  request: { lat: 24, lon: -100, color: "#f59d36" },
  ses: { lat: 16, lon: 163, color: "#e2543c" },
  aoba: { lat: -8, lon: 110, color: "#8c6be0" },
  deliver: { lat: 22, lon: 73, color: "#2a9a8c" },
  // 自社開発 IDO（2026-12-16 に 足した。表側の あいた 所。川から 20°以上、ほかの 建物・お店から 25°以上）
  ido: { lat: 10, lon: -76, color: "#c4553a" },
  marine: { lat: -44, lon: 100, color: "#2f5f9e" },
  town1: { lat: -10, lon: -152, color: "#38a8e8" },
  town2: { lat: 22, lon: -155, color: "#f2b13d" },
  town3: { lat: 32, lon: -178, color: "#9b7be8" },
  // 町の 生活4（2026-12-23 に 足した。町の 生活2・3の 北の あいた 所。川から 60°以上、ほかの 建物・お店から 25°以上）
  town4: { lat: 46, lon: -146, color: "#e58a3c" },
  // 季節の 行事（2026-12-23 に 足した。町の 生活1の 南の あいた 所。川から 19°・ほかの 建物・お店から 35°以上）
  town5: { lat: -43, lon: -166, color: "#e2557a" },
};

/**
 * 図書館の 建物（押すと /library。エリアでは ない）。表の まん中の 近く、道と 川の あいだの あいた 所。
 * 木は この まわりに 植えない（orchard.ts）。
 */
export const LIBRARY_SITE = { lat: -4, lon: 8 };

/** エリアの ミニチュア（絵の 種類は 5つ＋京都。同じ 種類を 2つの エリアで 使う 所が ある）。 */
export const AREA_MINIATURE: Record<
  AreaTheme,
  "onboarding" | "work" | "team" | "life" | "kurashi" | "kyoto"
> = {
  join: "onboarding",
  tickets: "work",
  protect: "team",
  request: "work",
  ses: "work",
  aoba: "team",
  deliver: "work",
  ido: "kyoto",
  marine: "work",
  town1: "kurashi",
  town2: "life",
  town3: "life",
  town4: "kurashi",
  town5: "kyoto",
};

export function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    radius * cosLat * Math.sin(lon),
    radius * Math.sin(lat),
    radius * cosLat * Math.cos(lon),
  );
}

/** 球面上の位置と外向き法線に合わせた回転を返す。 */
export function surfaceTransform(latDeg: number, lonDeg: number, radius = PLANET_RADIUS) {
  const pos = latLonToVec3(latDeg, lonDeg, radius);
  const normal = pos.clone().normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, normal);
  return { position: pos, quaternion: quat };
}

/** 名所を 置く 高さの 基準（地表より 少し しずめる。今までの 名所と 同じ）。 */
export const GROUND = PLANET_RADIUS - 0.02;

/**
 * 地表の 1点の 向き（4×4 の 行列）。x＝東、y＝外向き（上）、z＝正面。
 * 正面は 赤道の 側（北半球は 南向き、南半球は 北向き。14章 §1）。flip で 反対を 向く。yaw は 上の 軸の まわりの 回し（ラジアン）。
 */
export function frameMatrix(
  lat: number,
  lon: number,
  opts: { lift?: number; flip?: boolean; yaw?: number; radius?: number } = {},
): THREE.Matrix4 {
  const la = THREE.MathUtils.degToRad(lat);
  const lo = THREE.MathUtils.degToRad(lon);
  const n = new THREE.Vector3(
    Math.cos(la) * Math.sin(lo),
    Math.sin(la),
    Math.cos(la) * Math.cos(lo),
  );
  const east = new THREE.Vector3(Math.cos(lo), 0, -Math.sin(lo));
  const south = new THREE.Vector3().crossVectors(east, n);
  const faceNorth = lat < 0 !== Boolean(opts.flip);
  if (faceNorth) {
    east.negate();
    south.negate();
  }
  const m = new THREE.Matrix4().makeBasis(east, n, south);
  if (opts.yaw) m.multiply(new THREE.Matrix4().makeRotationY(opts.yaw));
  const r = (opts.radius ?? GROUND) + (opts.lift ?? 0);
  m.setPosition(n.multiplyScalar(r));
  return m;
}

/** 地表テクスチャの 画素の 位置（14章 §1。x=((経度+90) mod 360)/360×幅、y=(0.5−緯度/180)×高さ）。 */
export function texturePoint(lat: number, lon: number, w: number, h: number): [number, number] {
  return [(((((lon + 90) % 360) + 360) % 360) / 360) * w, (0.5 - lat / 180) * h];
}

type LL = { lat: number; lon: number };

/** 名所の 座標（14章 §2〜§4 の 表。番号も 同じ）。 */
export const LANDMARK = {
  O1_castle: { lat: 52, lon: 4 },
  O2_umeda: { lat: 40, lon: -46 },
  O2_gridTower: { lat: 42, lon: -50 },
  O3_redWheel: { lat: 36, lon: -40 },
  O4_station: { lat: 27, lon: -58 },
  O6_river: { lat: -30, lon0: -34, lon1: -10 },
  O7_bridge: { lat: -30, lon: -22 },
  O9_runner: { lat: -33, lon: -24 },
  O10_tako: { lat: -33, lon: -15 },
  O11_takoyaki: { lat: -24, lon: -2 },
  O12_tsutenkaku: { lat: -44, lon: 4 },
  O14_abeno: { lat: -38, lon: 28 },
  O15_shotengai: { lat: 10, lon: 52 },
  O16_bayWheel: { lat: -36, lon: -68 },
  K1_inari: { lat: 16, lon: 163 },
  K2_kinkaku: { lat: 40, lon: 150 },
  K3_pagoda: { lat: 22, lon: 140 },
  K4_bamboo: { lat: 32, lon: 182 },
  K5_kyotoTower: { lat: -2, lon: 142 },
  K6_machiya: { lat: 6, lon: 134 },
  K7_neonMall: { lat: -22, lon: 152 },
  B1_portTower: { lat: -34, lon: -130 },
  B2_harbor: { lat: -44, lon: -132 },
  B3_ijinkan: { lat: 34, lon: -130 },
  B4_rokko: { lat: 48, lon: -135 },
  N1_daibutsu: { lat: 36, lon: 112 },
  N3_kasugaTorii: { lat: 16, lon: 122 },
} as const;

/** 奈良の 鹿（N2）。 */
export const DEER: readonly LL[] = [
  { lat: 24, lon: 108 },
  { lat: 26, lon: 116 },
  { lat: 20, lon: 114 },
  { lat: 28, lon: 100 },
  { lat: 22, lon: 102 },
];

/** 今までの 家（40,108 は 大仏殿と 重なるので 消した）。[緯度, 経度, かべ, 屋根] */
export const HOUSES: readonly [number, number, string, string][] = [
  [18, 2, "#fff5df", "#ff8c78"],
  [-26, 56, "#f2f8ff", "#6db6f5"],
  [42, -98, "#fff4e6", "#f2a65a"],
  [-18, 128, "#f7f1ff", "#9b80e0"],
  [-24, -124, "#fff2f6", "#f07da0"],
  [26, -152, "#eef8ff", "#5fa8e6"],
  [14, -118, "#fff7e2", "#e88b52"],
];

/** 今までの 木 12本（道頓堀・商店街と 重なる 2本は 5° ずらした）。 */
export const TREES: readonly [number, number][] = [
  [34, 34],
  [32, -28],
  [-28, 22],
  [-23, -22],
  [6, 63],
  [4, -62],
  [36, 136],
  [-34, 146],
  [-32, -142],
  [46, 168],
  [-48, 88],
  [-48, -110],
];

/** 箱ビル 1つ（InstancedMesh の 1こ）。low＝低画質でも 置く。sign＝②の 何番目の 札を 正面に 貼るか。glb＝高画質では GLB に 置きかえる。 */
export type BoxBuilding = {
  m: THREE.Matrix4;
  w: number;
  d: number;
  h: number;
  color: string;
  low: boolean;
  sign?: number;
  glb?: "zakkyo1";
  /** 屋根を 足す 箱（machiya＝京都の 町家の 黒い 屋根、ijinkan＝神戸の 家の 急な 屋根）。 */
  roof?: "machiya" | "ijinkan";
};

const UMEDA_COLORS = ["#eaf4ff", "#bcd9f5", "#f4f8ff", "#d6e8fa"];
const DOTON_COLORS = ["#f6a49a", "#ffe08a", "#fffaf0", "#f8b8a0"];
const SHIN_COLORS = ["#ffd9a8", "#ffe9c4", "#f9c0b0", "#fff3dc"];
const SHOTEN_COLORS = ["#fff1d8", "#ffe4cc", "#f2f8ff", "#ffeedd"];

function box(
  lat: number,
  lon: number,
  w: number,
  d: number,
  h: number,
  color: string,
  low: boolean,
  extra: Partial<BoxBuilding> & { flip?: boolean; yaw?: number; local?: [number, number] } = {},
): BoxBuilding {
  const m = frameMatrix(lat, lon, { flip: extra.flip, yaw: extra.yaw });
  if (extra.local)
    m.multiply(new THREE.Matrix4().makeTranslation(extra.local[0], 0, extra.local[1]));
  return { m, w, d, h, color, low, sign: extra.sign, glb: extra.glb, roof: extra.roof };
}

/** 箱ビル 64（大阪 50＝梅田14・道頓堀14・新世界8・商店街10・駅前4、裏 14＝町家8・神戸6）。低画質は 32。 */
export function boxBuildings(): BoxBuilding[] {
  const list: BoxBuilding[] = [];
  // O2 梅田（中心 40,-46 半径 8°）。高い ビルの 群れ
  const U = LANDMARK.O2_umeda;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.4;
    const cosLat = Math.cos(THREE.MathUtils.degToRad(U.lat));
    let r = i % 2 === 0 ? 7.5 : 4.2;
    // 赤い 観覧車ビル（36,-40）と グリッドの 高い ビル（42,-50）の 足もとは あける
    const near = (rr: number) =>
      [LANDMARK.O3_redWheel, LANDMARK.O2_gridTower].some(
        (p) =>
          Math.hypot(
            U.lat + Math.sin(a) * rr - p.lat,
            Math.cos(a) * rr - (p.lon - U.lon) * cosLat,
          ) < 4,
      );
    if (near(r)) r = near(r + 4) ? r - 3 : r + 4;
    const lat = U.lat + Math.sin(a) * r;
    const lon = U.lon + (Math.cos(a) * r) / cosLat;
    const h = 0.16 + ((i * 37) % 9) * 0.035;
    list.push(
      box(lat, lon, 0.075, 0.07, h, UMEDA_COLORS[i % 4]!, i % 7 < 3, { yaw: (i % 3) * 0.2 - 0.2 }),
    );
  }
  // O8 道頓堀の 店（南岸 -33・北岸 -27、経度 -34〜-10。両岸 7こずつ。北岸の 2こは 雑居ビルの GLB）
  const SOUTH = [-33, -29, -24, -20, -15, -12, -9];
  const NORTH = [-33, -29.5, -26, -22.5, -18, -14, -10];
  SOUTH.forEach((lon, i) => {
    const h = lon === -24 ? 0.11 : 0.08 + (i % 3) * 0.025;
    list.push(box(-33, lon, 0.085, 0.07, h, DOTON_COLORS[i % 4]!, i !== 5 && i !== 1, { sign: i }));
  });
  NORTH.forEach((lon, i) => {
    const glb = i === 1 || i === 4 ? ("zakkyo1" as const) : undefined;
    list.push(
      box(
        -27,
        lon,
        0.085,
        0.07,
        0.08 + ((i + 1) % 3) * 0.025,
        DOTON_COLORS[(i + 2) % 4]!,
        i !== 2 && i !== 6,
        {
          flip: true,
          sign: (i + 3) % 8,
          glb,
        },
      ),
    );
  });
  // O13 新世界（通天閣の まわり 半径 6°）
  const T = LANDMARK.O12_tsutenkaku;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const lat = T.lat + Math.sin(a) * 6;
    const lon = T.lon + (Math.cos(a) * 6) / Math.cos(THREE.MathUtils.degToRad(T.lat));
    list.push(
      box(lat, lon, 0.075, 0.065, 0.07 + (i % 3) * 0.02, SHIN_COLORS[i % 4]!, i % 2 === 0, {
        sign: (i + 5) % 8,
      }),
    );
  }
  // O15 商店街（南北の アーケードの 両がわに 5こずつ）
  const S = LANDMARK.O15_shotengai;
  for (let i = 0; i < 10; i += 1) {
    const side = i < 5 ? -1 : 1;
    const z = -0.17 + (i % 5) * 0.085;
    list.push(
      box(
        S.lat,
        S.lon,
        0.06,
        0.075,
        0.075 + (i % 2) * 0.015,
        SHOTEN_COLORS[i % 4]!,
        i % 5 === 1 || i % 5 === 3,
        {
          local: [side * 0.085, z],
        },
      ),
    );
  }
  // 駅前（大阪駅の まわり）
  const ST = LANDMARK.O4_station;
  [
    [ST.lat + 5, ST.lon - 6],
    [ST.lat + 6, ST.lon + 5],
    [ST.lat - 5, ST.lon + 7],
    [ST.lat + 9, ST.lon],
  ].forEach(([lat, lon], i) =>
    list.push(box(lat!, lon!, 0.08, 0.07, 0.18 + i * 0.03, UMEDA_COLORS[(i + 1) % 4]!, i < 2)),
  );
  // K6 京都の 町家の 列（中心 6,134。低い 箱8。黒い 屋根は 京都の 形に ある）
  const K = LANDMARK.K6_machiya;
  for (let i = 0; i < 8; i += 1) {
    const row = i < 4 ? -1 : 1;
    list.push(
      box(
        K.lat + row * 2.4,
        K.lon - 5.25 + (i % 4) * 3.5,
        0.09,
        0.06,
        0.05,
        "#e9dcc4",
        i % 2 === 0,
        { flip: row < 0, roof: "machiya" },
      ),
    );
  }
  // 神戸（港の 倉庫 4・異人館の となりの 家 2）
  const H = LANDMARK.B2_harbor;
  [
    [H.lat + 6, H.lon - 9],
    [H.lat + 6.5, H.lon - 4],
    [H.lat + 7, H.lon + 5],
    [H.lat + 6, H.lon + 10],
  ].forEach(([lat, lon], i) =>
    list.push(box(lat!, lon!, 0.09, 0.06, 0.06, i % 2 ? "#d9c7b0" : "#c9d6e3", i % 2 === 0)),
  );
  const B = LANDMARK.B3_ijinkan;
  list.push(box(B.lat - 1, B.lon - 6, 0.08, 0.07, 0.09, "#fff4ea", false, { roof: "ijinkan" }));
  list.push(box(B.lat - 1, B.lon + 6, 0.08, 0.07, 0.09, "#f1f6ec", false, { roof: "ijinkan" }));
  return list;
}

/** 季節の 木の 葉の 色。 */
export function seasonTreeColor(season: string): string {
  return season === "spring"
    ? "#ffc4e0"
    : season === "summer"
      ? "#74d670"
      : season === "autumn"
        ? "#f5be3d"
        : "#edf4fa";
}
