import { SkyDome } from "@/factory/props";
import type { RoomSun } from "@/factory/room-light";

/**
 * ネオンモール（30階・1階の ロビー）の 昼の 光。窓の 方から 強い 日、手前から よわい 照り返し。
 * 日だまり・かべの 明かりは RoomLight（src/factory/room-light.tsx）が 上から のせる。
 */

/** 30階の おくの 窓（z の マイナスの 方）から さす 日。 */
export const HIGH_SUN: RoomSun = { dir: [1.9, -1.75, 6], color: "#f8f1e6", power: 0.32 };
/** かべの 上から おりる 間接照明。 */
export const NEON_WASH = { glow: 0.13, color: "#fff0d8", foot: 0.1, corner: 0.11 };

/** side = 日が 来る 方（z の 向き。30階は −1、ロビーの 入口は 1）。 */
export function NeonDaylight({ side = -1 }: { side?: 1 | -1 }) {
  return (
    <>
      <hemisphereLight args={["#eff4ff", "#ffead4", 1.9]} />
      <directionalLight position={[-2.2, 5, 6.5 * side]} intensity={2.1} color="#fff0d6" />
      <directionalLight position={[2.5, 5, -5 * side]} intensity={1.45} color="#fff1e2" />
      <ambientLight intensity={0.4} color="#fff8ee" />
    </>
  );
}

/**
 * 30階の 窓の 空。日が 窓の 方から 来るので、ふつうの 空だと 太陽の にじみで 窓が まっ白に なる
 * （「かるい」は 遠くの 町の 絵が ないので、よく 見える）。にじみを 弱めて、地平線まで 水色に する。
 */
export function HighSky() {
  return <SkyDome bottom="#c4e4f9" sun="#8f8672" />;
}
