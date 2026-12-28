/** 頼む 絵の 1まい（tools/look_pictures/pictures.json）の うち、ここで 使う 所。 */
interface Asked {
  file: string;
  gen: string;
  w: number;
  h: number;
  prompt: string;
}
/** 1点 4つの 色（または 1点 1つの 明るさ）の 列。 */
type Pixels = Uint8Array | Uint8ClampedArray | number[];

export function usedArea(p: Asked): [number, number];
export function bodyOf(p: Asked): string;
export function promptFor(p: Asked): string;
export function evenSurface(px: ArrayLike<number>, size: number, std: number): Uint8Array;
export function cutKey<T extends Pixels>(
  rgba: T,
  w: number,
  h: number,
  key?: "green" | "magenta",
): T;
export function cutBlack<T extends Pixels>(rgba: T): T;
export function joinSides(parts: Pixels[], w: number, h: number, band: number): Uint8Array;
