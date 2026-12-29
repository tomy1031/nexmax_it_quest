import * as THREE from "three";
import type { V3 } from "@/three/layout";

/** 花火の 明かりを 川の 水へ わたす（Fireworks → SkyWater）。 */

/** 水に うつる 花火の 数（新しい 順）。 */
export const SPLASHES = 4;
/** 川の 素材と 花火が いっしょに 使う 値。 */
export const splashes = {
  /** 場所（x・y・z）と 明るさ。 */
  burstAt: { value: Array.from({ length: SPLASHES }, () => new THREE.Vector4(0, 0, 0, 0)) },
  /** 色（r・g・b）と 大きさ（m）。 */
  burstC: { value: Array.from({ length: SPLASHES }, () => new THREE.Vector4(0, 0, 0, 1)) },
};
const tmp = new THREE.Color();
/** i ばんめの 花火の 明かりを 川に わたす（毎こま。k が 0 なら うつらない）。 */
export function splash(i: number, at: V3, color: string, r: number, k: number): void {
  splashes.burstAt.value[i]!.set(at[0], at[1], at[2], k);
  if (k <= 0) return;
  tmp.set(color);
  splashes.burstC.value[i]!.set(tmp.r, tmp.g, tmp.b, r);
}
