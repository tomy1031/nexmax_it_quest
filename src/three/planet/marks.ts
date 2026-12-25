import { Vector3 } from "three";
import { earth, frame, rad, type Site } from "./craft";
import { latLonToVec3 } from "./planet-layout";

/** 名所の 建物の 置き方（RiverTown の model と 札で 同じ 式を 使う）。 */
export function modelFrame([x, y]: Site, yaw: number, s: number) {
  const tilt = Math.max(49, Math.min(68, 62 + y * 0.4));
  const lift = Math.max(0.02, Math.sin((tilt - y) * rad) * s * 0.098);
  return { tilt, lift, matrix: frame([x, y], yaw, lift, tilt) };
}
const roof = (site: Site, yaw: number, height: number, s: number) =>
  new Vector3(0, height * s, 0).applyMatrix4(modelFrame(site, yaw, s).matrix);
const mark = <const Id extends string>(id: Id, site: Site, point: Vector3) => ({
  id,
  point,
  normal: latLonToVec3(site[1], site[0], 1),
});
/**
 * 名所の 名前の 札を 出す 点。名前は content/ui.json の planet.mark.<id>（英語は planet.markEn.<id>）。
 * 高い 建物は、上の ボタンに かからない ように 足元に 出す。道頓堀は 大看板を かくさない ように 橋の 上に 出す。
 * 看板に 名前が 出て いる 店と、エリアの 建物には 付けない。
 */
export const MARKS = [
  mark("castle", [2, 42], earth([2, 32], 0.04)),
  mark("shinsekai", [33, 25], earth([33, 14.5], 0.04)),
  mark("dotonbori", [-20, -21.5], earth([0, -13], 0.08)),
  mark("danjiri", [-19, 3.4], earth([-19, 7], 0.15)),
  mark("shotengai", [21, -40], roof([21, -40], -16, 0.86, 0.4)),
  mark("kofun", [0, 77], earth([0, 77], 0.1)),
  mark("tea", [172, 71], earth([172, 71], 0.08)),
  mark("daibutsu", [97, 47], roof([97, 47], -4, 1.12, 0.5)),
  mark("kinkaku", [157, 51], roof([157, 51], 8, 1.24, 0.46)),
  mark("torii", [168, -7], earth([168, -7], 0.17)),
  mark("ijinkan", [-88, 50], roof([-88, 50], 16, 1.08, 0.4)),
  mark("port", [-126, -45], roof([-126, -45], 12, 1.5, 0.52)),
  mark("airport", [4, -73], earth([4, -73], 0.07)),
  mark("bay", [-38, -62], earth([-38, -62], 0.03)),
  mark("bridge", [185, -62], earth([185, -62], 0.24)),
] as const;
/** 道頓堀の 大看板の まん中。名所の 札を 重ねない（いちばん 見て ほしい 絵なので）。 */
export const BIG_SIGN = {
  point: new Vector3(0, 0.55 * 0.5 * 1.25, 0).applyMatrix4(frame([-20, -21.5], 10, 0.075, 62)),
  normal: latLonToVec3(-21.5, -20, 1),
};
