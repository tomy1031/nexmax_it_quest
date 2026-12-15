import * as THREE from "three";

/** 水路と南岸の大通りより南を一周。車体もレールも同じ曲線に乗る。 */
export function loopRailPoint(phase: number, radius: number, target: THREE.Vector3) {
  const lon = phase;
  const lat = THREE.MathUtils.degToRad(-48 + 4 * Math.sin(phase * 3 - 0.6));
  const xz = radius * Math.cos(lat);
  return target.set(xz * Math.sin(lon), radius * Math.sin(lat), xz * Math.cos(lon));
}
