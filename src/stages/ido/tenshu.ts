import * as THREE from "three";
import { block, box as softBox, cyl, merge, paint } from "@/factory/kit";
import { TENSHU_FRONT, TENSHU_Z } from "@/stages/ido/castle-layout";

/** 遠くから 見る 城なので、かどを 丸めない 箱で 軽く する。 */
const box: typeof softBox = (w, h, d, color, o) => softBox(w, h, d, color, { ...o, round: 0 });

/**
 * 天守閣の 形（ゲームの 中の 作り物。写真は 使わない）。遠く（入口の 広場）からも 天守閣だと 分かる ように、
 * 石の 台・白い かべと 窓・そった 緑の 屋根・三角の 破風・黒と 金の いちばん 上の 階・金の しゃちほこを 作る。
 * かべ（walls）・屋根（roofs）・石の 台（base）の 3つの 形に まとめる（描く 回数を ふやさない ため）。
 */

const WHITE = "#fffdf6";
const EAVE = "#f1ead9";
const WINDOW = "#3b4646";
const ROOF = "#5cbd9f";
const ROOF_SIDE = "#419a83";
const ROOF_DARK = "#2f7f6d";
const GOLD = "#e9bd45";
const BLACK = "#2c2a30";

const BASE_H = 3.2;
/** 階ごとの はばと 高さ（下から）。 */
const TIERS = [
  { w: 7.2, h: 2.1 },
  { w: 6.2, h: 1.8 },
  { w: 5.1, h: 1.7 },
  { w: 4.0, h: 1.6 },
  { w: 3.0, h: 1.7 },
];
/** 屋根の 上への 高さと、かべから 出る 長さ。 */
const ROOF_H = 0.75;
const ROOF_OUT = 0.85;
/** かわらの 1列の はば（遠くから 見るので 太めに して、形を 軽く する）。 */
const TILE_W = 0.6;

type P3 = [number, number, number];

function tris(points: P3[], color: string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points.flat()), 3));
  return paint(g, color);
}

/** 正面（+z）の 形を 4つの 向きに 回す。 */
function around(make: () => THREE.BufferGeometry[], sides = [0, 1, 2, 3]): THREE.BufferGeometry[] {
  return sides.flatMap((k) => make().map((g) => g.rotateY((k * Math.PI) / 2)));
}

/**
 * そった 屋根（四角い すそ）。中の 四角（はば wi・高さ y1）から 外の 四角（はば wo・高さ y0）へ 下がり、
 * 四すみが 上に そる。底の 面（のき）は 白く する。tile は かわらの 1列の はば（m）。
 */
export function skirt(
  wi: number,
  wo: number,
  y1: number,
  y0: number,
  [roof, side, dark]: readonly [string, string, string] = [ROOF, ROOF_SIDE, ROOF_DARK],
  tile = 0.36,
): THREE.BufferGeometry[] {
  // かわらの たての 列（山と 谷を こうたいに）
  const N = Math.round(wo / tile) * 2;
  const M = 4;
  const at = (i: number, j: number, drop = 0): P3 => {
    const u = (i / N) * 2 - 1;
    const v = j / M;
    const half = (wi + (wo - wi) * v) / 2;
    // 上は 急で、下へ 行くほど ゆるい。すみは はねる
    const y = y1 - (y1 - y0) * (1 - (1 - v) ** 1.7) + Math.abs(u) ** 5 * 0.34 * v * v;
    return [u * half, y - drop, half];
  };
  return around(() => {
    const top: [P3[], P3[]] = [[], []];
    const under: P3[] = [];
    const rim: P3[] = [];
    const rib = (i: number) => (i % 2 ? -0.045 : 0.02);
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < M; j += 1) {
        const [u, v] = [rib(i), rib(i + 1)];
        const [a, b, c, d] = [at(i, j, u), at(i + 1, j, v), at(i + 1, j + 1, v), at(i, j + 1, u)];
        top[i % 2]!.push(a, d, c, a, c, b);
      }
      // のきの 裏（屋根の 上に 出ない ように、十分 下げる）
      const [a, b] = [at(i, 1, 0.26), at(i + 1, 1, 0.26)];
      const [c, d] = [at(i + 1, M, 0.2), at(i, M, 0.2)];
      under.push(a, c, d, a, b, c);
      const [e, f] = [at(i, M, rib(i)), at(i + 1, M, rib(i + 1))];
      rim.push(e, d, c, e, c, f);
    }
    return [tris(top[0], roof), tris(top[1], side), tris(under, EAVE), tris(rim, dark)];
  });
}

/** 三角の 破風（正面 +z に 出る。z は 前の 面、back は 屋根に 入る 長さ）。 */
function gable(w: number, h: number, y: number, z: number, back: number) {
  const roofs: THREE.BufferGeometry[] = [];
  const walls: THREE.BufferGeometry[] = [];
  const hw = w / 2;
  // 三角の 白い かべと 金の かざり
  walls.push(
    tris(
      [
        [-hw * 0.84, y, z - 0.14],
        [hw * 0.84, y, z - 0.14],
        [0, y + h * 0.84, z - 0.14],
      ],
      WHITE,
    ),
    box(0.16, 0.26, 0.07, GOLD, { pos: [0, y + h * 0.6, z - 0.1] }),
    box(w * 0.34, 0.07, 0.06, GOLD, { pos: [0, y + h * 0.22, z - 0.1] }),
  );
  // 少し そった 2つの 坂
  const S = 5;
  const p = (s: number, i: number): [number, number] => {
    const v = i / S;
    return [s * hw * v, y + h * (1 - v) ** 1.35];
  };
  for (const s of [-1, 1]) {
    const top: P3[] = [];
    const edge: P3[] = [];
    for (let i = 0; i < S; i += 1) {
      const [x0, y0] = p(s, i);
      const [x1, y1] = p(s, i + 1);
      const f: P3[] = [
        [x0, y0, z],
        [x1, y1, z],
        [x1, y1, z - back],
        [x0, y0, z - back],
      ];
      top.push(
        ...(s > 0
          ? [f[0]!, f[1]!, f[2]!, f[0]!, f[2]!, f[3]!]
          : [f[0]!, f[2]!, f[1]!, f[0]!, f[3]!, f[2]!]),
      );
      // 前の ふち（厚み）
      const q: P3[] = [
        [x0, y0, z],
        [x0, y0 - 0.14, z],
        [x1, y1 - 0.14, z],
        [x1, y1, z],
      ];
      edge.push(
        ...(s > 0
          ? [q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!]
          : [q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!]),
      );
    }
    roofs.push(tris(top, ROOF), tris(edge, ROOF_DARK));
  }
  roofs.push(box(0.16, 0.14, back, ROOF_DARK, { pos: [0, y + h + 0.02, z - back / 2] }));
  walls.push(box(0.2, 0.22, 0.08, GOLD, { pos: [0, y + h + 0.03, z + 0.02] }));
  return { roofs, walls };
}

/** 金の しゃちほこ（しっぽを 上に 上げた 魚。s = 向き）。 */
function shachi(x: number, y: number, s: number): THREE.BufferGeometry[] {
  return [0, 1, 2, 3, 4].map((i) =>
    box(0.3 - i * 0.045, 0.24, 0.24 - i * 0.03, GOLD, {
      pos: [x + s * (0.02 + Math.sin(i * 0.55) * 0.13), y + 0.1 + i * 0.17, 0],
      rot: [0, 0, -s * (0.5 - i * 0.28)],
    }),
  );
}

/** 天守台（下が ひろがる そりの ある 石垣。1つの なめらかな 面と、角の 長い 石）。 */
function baseGeometry(): THREE.BufferGeometry {
  const half = Math.abs(TENSHU_Z - TENSHU_FRONT);
  const rows = 8;
  // 下は ゆるく、上は まっすぐ（石垣の そり）
  const at = (k: number): [number, number] => [
    half - 0.78 * Math.sin((k * Math.PI) / 2) ** 0.9,
    k * BASE_H,
  ];
  const parts = around(() => {
    const face: P3[] = [];
    for (let r = 0; r < rows; r += 1) {
      const [h0, y0] = at(r / rows);
      const [h1, y1] = at((r + 1) / rows);
      const [a, b, c, d]: P3[] = [
        [-h0, y0, h0],
        [h0, y0, h0],
        [h1, y1, h1],
        [-h1, y1, h1],
      ];
      face.push(a!, b!, c!, a!, c!, d!);
    }
    return [tris(face, "#cfc6b6")];
  });
  // 角の 石（長い 面を 1段おきに 左右へ）
  const n = 7;
  for (let r = 0; r < n; r += 1) {
    const [h0, y0] = at((r + 0.5) / n);
    const lean = Math.atan2(at(r / n)[0] - at((r + 1) / n)[0], BASE_H / n);
    const long = r % 2 === 0;
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const w = long ? 1.15 : 0.6;
      const d = long ? 0.6 : 1.15;
      parts.push(
        box(w, BASE_H / n - 0.03, d, r % 2 ? "#d8cfbf" : "#c9c0af", {
          pos: [sx * (h0 + 0.05 - w / 2), y0, sz * (h0 + 0.05 - d / 2)],
          rot: [-sz * lean, 0, sx * lean],
          surf: null,
        }),
      );
    }
  }
  const top = at(1)[0];
  parts.push(block(top * 2, 0.1, top * 2, "#d8cfbf", { pos: [0, BASE_H - 0.09, 0] }));
  return merge(parts);
}

/** 天守閣（中心は TENSHU_Z）。 */
export function tenshuGeometry(): {
  base: THREE.BufferGeometry;
  walls: THREE.BufferGeometry;
  roofs: THREE.BufferGeometry;
} {
  const walls: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  let y = BASE_H;
  TIERS.forEach(({ w, h }, i) => {
    const top = i === TIERS.length - 1;
    walls.push(block(w, h + 0.3, w, top ? BLACK : WHITE, { pos: [0, y, 0] }));
    if (!top) {
      // 窓（2つずつ ならぶ 黒い 格子）と、下の 帯
      const n = 4 - (i > 1 ? 1 : 0);
      walls.push(
        ...around(() =>
          Array.from({ length: n }, (_, k) => ((k + 0.5) / n - 0.5) * w * 0.9).flatMap((x) =>
            [-0.2, 0.2].map((d) =>
              box(0.26, 0.56, 0.06, WINDOW, { pos: [x + d, y + h * 0.5, w / 2 + 0.01] }),
            ),
          ),
        ),
        box(w + 0.08, 0.1, w + 0.08, "#d9d0bd", { pos: [0, y + 0.05, 0] }),
      );
      const nextW = TIERS[i + 1]!.w;
      const y1 = y + h + ROOF_H;
      const y0 = y + h - 0.05;
      const wo = w + ROOF_OUT * 2;
      roofs.push(...skirt(nextW - 0.1, wo, y1, y0, undefined, TILE_W));
      // 破風: 正面と うしろは 1・3 階、左右は 2階に 大きい 三角
      const g = [
        { w: 3.4, h: 1.5, sides: [0, 2] },
        { w: 2.9, h: 1.35, sides: [1, 3] },
        { w: 2.4, h: 1.15, sides: [0, 2] },
        { w: 1.7, h: 0.8, sides: [1, 3] },
      ][i]!;
      roofs.push(...around(() => gable(g.w, g.h, y0 + 0.24, wo / 2 - 0.22, 1.5).roofs, g.sides));
      walls.push(...around(() => gable(g.w, g.h, y0 + 0.24, wo / 2 - 0.22, 1.5).walls, g.sides));
      y = y1 - 0.05;
      return;
    }
    // いちばん 上の 階: 黒い かべに 金の かざり・白い 上の 帯・まわりの 手すり
    walls.push(
      block(w + 0.7, 0.12, w + 0.7, "#6b3f30", { pos: [0, y - 0.02, 0] }),
      block(w + 0.04, 0.42, w + 0.04, WHITE, { pos: [0, y + h - 0.32, 0] }),
      ...around(() => [
        box(w + 0.7, 0.06, 0.06, "#a24a38", { pos: [0, y + 0.52, w / 2 + 0.32] }),
        ...[-1.75, -1.05, -0.35, 0.35, 1.05, 1.75].map((x) =>
          box(0.06, 0.44, 0.06, "#a24a38", { pos: [x, y + 0.3, w / 2 + 0.32] }),
        ),
        ...[-0.95, 0, 0.95].map((x) =>
          box(0.56, 0.62, 0.05, "#f5e6b8", { pos: [x, y + 0.94, w / 2 + 0.01] }),
        ),
        ...[-1.32, -0.47, 0.47, 1.32].map((x) =>
          box(0.16, 0.3, 0.06, GOLD, { pos: [x, y + 0.94, w / 2 + 0.02] }),
        ),
      ]),
    );
    const y0 = y + h;
    const wo = w + 1.7;
    roofs.push(...skirt(1.9, wo, y0 + 0.72, y0, undefined, TILE_W));
    // 上の 切妻（むねは 左右の 向き。三角が 左右に 見える）と 正面の 小さい 破風
    const ridge = y0 + 1.55;
    const len = 2.5;
    roofs.push(
      ...around(() => gable(2.5, 1.05, y0 + 0.5, len / 2, len / 2).roofs, [1, 3]),
      ...around(() => gable(1.5, 0.62, y0 + 0.16, wo / 2 - 0.2, 1.2).roofs, [0, 2]),
      box(len, 0.16, 0.22, ROOF_DARK, { pos: [0, ridge + 0.06, 0] }),
    );
    walls.push(
      ...around(() => gable(2.5, 1.05, y0 + 0.5, len / 2, len / 2).walls, [1, 3]),
      ...around(() => gable(1.5, 0.62, y0 + 0.16, wo / 2 - 0.2, 1.2).walls, [0, 2]),
      ...shachi(-len / 2 + 0.16, ridge + 0.12, -1),
      ...shachi(len / 2 - 0.16, ridge + 0.12, 1),
    );
  });
  // 入口（階段の 上の 小さい 屋根と とびら）
  const front = TIERS[0]!.w / 2;
  walls.push(
    box(1.5, 1.5, 0.12, "#5a4636", { pos: [0, BASE_H + 0.75, front + 0.02] }),
    ...[-0.95, 0.95].map((x) =>
      cyl(0.08, 1.7, "#3e3530", { pos: [x, BASE_H + 0.85, front + 0.55] }),
    ),
  );
  const porch = gable(2.5, 0.7, BASE_H + 1.62, front + 0.8, 0.9);
  roofs.push(...porch.roofs);
  walls.push(...porch.walls);
  const put = (g: THREE.BufferGeometry) => g.translate(0, 0, TENSHU_Z);
  return { base: put(baseGeometry()), walls: put(merge(walls)), roofs: put(merge(roofs)) };
}
