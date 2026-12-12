import { Suspense, useEffect, useMemo } from "react";
import { JpMany, JpProp } from "@/factory/jp-props";
import { block, FLAT } from "@/factory/kit";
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

export function ApartmentFront() {
  // 建物・となりの 家・へいの 外の 地面（広場の タイルの 下と 奥。すきまから 空が 見えないように）
  const ground = useMemo(() => {
    const d = ROAD_Z - (FRONT_Z - 16);
    return block(44, 0.02, d, "#e3dccf", { pos: [0, -0.035, ROAD_Z - d / 2] });
  }, []);
  useEffect(() => () => ground.dispose(), [ground]);
  return (
    <Suspense fallback={null}>
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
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
    </Suspense>
  );
}
