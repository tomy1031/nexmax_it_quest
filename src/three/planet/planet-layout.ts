import * as THREE from "three";
import type { AreaTheme } from "@/three/town-layout";

/**
 * ステージ選択の 地球儀（OsakaPlanetScene）の 座標表（docs/design/14_地球儀の配置.md）。
 * 表＝大阪、裏＝京都・神戸・奈良。8エリアの 座標は 動かさない。
 */
export const PLANET_RADIUS = 1.76;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * 8エリアの 球面座標（lat: 緯度 deg, lon: 経度 deg）。ぐるぐる回すと全周に大阪のエリアが現れる。
 * エリアの 並び（src/app/stage-order.ts の AREAS。1日目 → 1週目 → … → 5月から）の 順に、
 * 西へ 45° ずつ 1周 する（星を 同じ 向きに 回すと、次の 日・次の 週が 出て くる）。
 */
export const AREA_GLOBE_COORDS: Record<AreaTheme, { lat: number; lon: number; color: string }> = {
  day1: { lat: -10, lon: 28, color: "#ff8fb3" },
  day1pm: { lat: 18, lon: -17, color: "#f5a04a" },
  week1: { lat: -14, lon: -62, color: "#2ec28b" },
  week1end: { lat: 24, lon: -100, color: "#f59d36" },
  week2: { lat: -10, lon: -152, color: "#38a8e8" },
  weekend2: { lat: 16, lon: 163, color: "#e2543c" },
  week3: { lat: -8, lon: 110, color: "#8c6be0" },
  later: { lat: 22, lon: 73, color: "#2a9a8c" },
};

/** エリアの ミニチュア（絵の 種類は 5つ＋京都。同じ 種類を 2つの エリアで 使う 所が ある）。 */
export const AREA_MINIATURE: Record<
  AreaTheme,
  "onboarding" | "work" | "team" | "life" | "kurashi" | "kyoto"
> = {
  day1: "onboarding",
  day1pm: "work",
  week1: "team",
  week1end: "life",
  week2: "kurashi",
  weekend2: "kyoto",
  week3: "life",
  later: "work",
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
