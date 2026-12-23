import { useMemo } from "react";
import * as THREE from "three";
import { JpMany, JpProp } from "@/factory/jp-props";
import { FLAT, cyl, merge, paint } from "@/factory/kit";
import type { Place } from "@/factory/props";

/**
 * 日本の 3D 素材（Free Game 3D Assets・CC0）の 料理（docs/design/12_日本の3D素材.md §6「食べ物」・§10）。
 * 素材の 料理は 皿が 無い 物が 多いので、皿（food/plate など）と 料理（food/karaage など）を ここで 組んで 1皿に する。
 * キャベツ・ごはん・みそしる・レモンのような 小さい 添え物だけ、工場の 形（FLAT）で 足す。
 * 大きさは 本物と 同じ（m）。ちびキャラの 店では scale で 少し 大きく 見せる（席から 見える ように）。
 * 下の 面が y=0。正面（食べる 人の 側）は +z。
 */

type V3 = [number, number, number];

/** 3D の 料理が ある 皿の id。 */
export type DishId =
  | "karaage"
  | "tonkatsu"
  | "yakizakana"
  | "yakitori"
  | "tempura-udon"
  | "tsukimi-udon"
  | "zarusoba"
  | "onigiri"
  | "sushi";

/** 小さい 添え物（工場の 形）。 */
function blob(rx: number, ry: number, rz: number, color: string, pos: V3): THREE.BufferGeometry {
  const g = paint(new THREE.SphereGeometry(1, 14, 10), color);
  g.scale(rx, ry, rz);
  g.translate(...pos);
  return g;
}

function useSide(build: () => THREE.BufferGeometry[]): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => merge(build()), []);
  return geo;
}

/** きざみキャベツ（うすい 緑の 山）と、くし切りの レモン。 */
function cabbage(at: V3, lemon = true): THREE.BufferGeometry[] {
  return [
    blob(0.036, 0.018, 0.032, "#e6f5c4", at),
    blob(0.026, 0.016, 0.024, "#d2ec9e", [at[0] + 0.016, at[1] + 0.008, at[2] - 0.008]),
    blob(0.02, 0.012, 0.02, "#f0f9d8", [at[0] - 0.012, at[1] + 0.01, at[2] + 0.006]),
    ...(lemon
      ? [blob(0.016, 0.01, 0.026, "#ffe14d", [at[0] - 0.026, at[1] + 0.002, at[2] + 0.034])]
      : []),
  ];
}

/** からあげ（皿に n こ。n = 1 は 最後の 1こ）。 */
function Karaage({ count = 5 }: { count?: number }) {
  const side = useSide(() => cabbage([-0.055, 0.02, -0.045]));
  const at: Place[] = Array.from({ length: count }, (_, i) => {
    if (count === 1) return { p: [0.015, 0.012, 0.02] as V3, r: 0.4, s: 1.25 };
    const a = (i / count) * Math.PI * 2 + 0.5;
    const r = i === count - 1 && count > 4 ? 0 : 0.046;
    return {
      p: [Math.cos(a) * r + 0.01, 0.012 + (r === 0 ? 0.022 : 0), Math.sin(a) * r + 0.012] as V3,
      r: i * 1.7,
      s: 1.25,
    };
  });
  return (
    <>
      <JpProp url="food/plate" position={[0, 0, 0]} scale={0.82} />
      <JpMany url="food/karaage" at={at} />
      <mesh geometry={side} material={FLAT} raycast={() => null} />
    </>
  );
}

function Tonkatsu() {
  const side = useSide(() => cabbage([-0.03, 0.018, -0.055]));
  return (
    <>
      <JpProp url="food/plate-square" position={[0, 0, 0]} scale={[1.05, 1, 0.95]} />
      <JpProp url="food/tonkatsu" position={[0.01, 0.017, 0.025]} rotationY={0.12} />
      <mesh geometry={side} material={FLAT} raycast={() => null} />
    </>
  );
}

/** 焼き魚（あじの 開きと、大根おろし）。 */
function Yakizakana() {
  const side = useSide(() => [
    blob(0.022, 0.014, 0.02, "#fbf7ee", [0.07, 0.022, 0.05]),
    blob(0.008, 0.004, 0.008, "#e8b04a", [0.07, 0.036, 0.05]),
  ]);
  return (
    <>
      <JpProp url="food/plate-square" position={[0, 0, 0]} scale={[1.2, 1, 0.75]} />
      <JpProp url="food/aji-hiraki" position={[-0.01, 0.016, -0.005]} />
      <mesh geometry={side} material={FLAT} raycast={() => null} />
    </>
  );
}

function Yakitori() {
  return (
    <>
      <JpProp url="food/plate-square" position={[0, 0, 0]} scale={[1.7, 1, 1]} />
      <JpProp url="food/yakitori" position={[0, 0.016, 0]} />
    </>
  );
}

function Onigiri() {
  return (
    <>
      <JpProp url="food/plate" position={[0, 0, 0]} scale={0.7} />
      <JpProp url="food/onigiri" position={[-0.045, 0.012, 0]} rotationY={0.3} />
      <JpProp url="food/onigiri" position={[0.05, 0.012, 0.01]} rotationY={-0.3} />
    </>
  );
}

function Sushi() {
  return (
    <>
      <JpProp url="food/geta" position={[0, 0, 0]} />
      <JpProp url="food/sushi" position={[0, 0.045, 0]} />
    </>
  );
}

/** 1皿（料理と 皿）。 */
export function JpDish({
  dish,
  position,
  rotationY = 0,
  scale = 1,
  count,
}: {
  dish: DishId;
  position: V3;
  rotationY?: number;
  scale?: number;
  /** からあげの 数。 */
  count?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {dish === "karaage" && <Karaage count={count} />}
      {dish === "tonkatsu" && <Tonkatsu />}
      {dish === "yakizakana" && <Yakizakana />}
      {dish === "yakitori" && <Yakitori />}
      {dish === "onigiri" && <Onigiri />}
      {dish === "sushi" && <Sushi />}
      {(dish === "tempura-udon" || dish === "tsukimi-udon" || dish === "zarusoba") && (
        <JpProp url={`food/${dish}`} position={[0, 0, 0]} />
      )}
    </group>
  );
}

/** ごはん（茶わん）と みそしる（おわん）。 */
function RiceAndSoup() {
  const geo = useSide(() => [
    blob(0.047, 0.026, 0.047, "#fffdf6", [0, 0.05, 0]),
    // みそしるの 面と、ねぎ・とうふ
    cyl(0.05, 0.004, "#c98a4a", { pos: [0.13, 0.05, 0] }, 16),
    blob(0.009, 0.003, 0.009, "#7cc46a", [0.12, 0.053, 0.012]),
    blob(0.008, 0.003, 0.008, "#7cc46a", [0.142, 0.053, -0.01]),
    blob(0.011, 0.005, 0.011, "#fffaf0", [0.135, 0.052, 0.014]),
  ]);
  return (
    <>
      <JpProp url="food/chawan" position={[0, 0, 0]} />
      <JpProp url="food/owan" position={[0.13, 0, 0]} />
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
    </>
  );
}

/**
 * 店で 出す 料理（content/foods.json の id → 皿と、定食なら ごはんと みそしる）。
 * ここに 無い 料理は 3D の 料理が 無い（今までどおり 絵の 板で 出す）。
 */
export const SERVED: Record<string, { dish: DishId; teishoku: boolean }> = {
  karaage: { dish: "karaage", teishoku: true },
  tonkatsu: { dish: "tonkatsu", teishoku: true },
  yakizakana: { dish: "yakizakana", teishoku: true },
  "tempura-udon": { dish: "tempura-udon", teishoku: false },
  "tsukimi-udon": { dish: "tsukimi-udon", teishoku: false },
  // 社員食堂の 日替わり定食（今日は からあげ。docs/design/19_案件の構成.md §2）
  higawari: { dish: "karaage", teishoku: true },
};

/**
 * おぼんの 上の 料理（おぼんの まん中が 原点。食べる 人は +z）。
 * 定食は、おくに おかず、手前の 左に ごはん、右に みそしる。
 */
export function ServedFood({
  foodId,
  position,
  rotationY = 0,
  scale = 1,
}: {
  foodId: string;
  position: V3;
  rotationY?: number;
  scale?: number;
}) {
  const s = SERVED[foodId];
  if (!s) return null;
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {s.teishoku ? (
        <>
          <JpDish dish={s.dish} position={[0, 0, -0.065]} />
          <group position={[-0.065, 0, 0.1]}>
            <RiceAndSoup />
          </group>
        </>
      ) : (
        <JpDish dish={s.dish} position={[0, 0, 0]} />
      )}
    </group>
  );
}
