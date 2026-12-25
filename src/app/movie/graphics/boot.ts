import "@/styles/fonts.css";
import { makeEasel, type Part } from "@/app/movie/graphics/tools";

/** 組ごとに 別の ファイル。その 時だけ 読む（1つの 書きまちがいが、ほかの 組を 止めない）。 */
const FILES = import.meta.glob<{ default: Part[] }>("./graphics-*.ts");
export const GRAPHICS = Object.keys(FILES).map((p) => p.slice(2, -3));

export type GraphicsFrame = { over: string | null; light: string | null } | null;
export type GraphicsOptions = {
  /** 1 で 1600×900 */
  scale?: number;
  /** 動きの ぶれの ために 何回 描くか */
  samples?: number;
};
/** 1コマの 間に シャッターが 開いて いる 長さ（FilmStage と 同じ）。 */
const SHUTTER = 0.55 / 24;

/**
 * 動く 絵の 層（/factory?film=graphics-1 など）。動画の 頭からの 秒 t の 絵を 返す 式を 作る。
 * over は 透けた webp・light は 黒地の jpeg（足す 光）。何も 無い コマは null。
 * 重ねるのは scripts/film/compose.py と preview.py。
 */
export async function openGraphics(id: string) {
  const load = FILES[`./${id}.ts`];
  if (!load) throw new Error(`no graphics file: ${id} (${GRAPHICS.join(" ")})`);
  const parts = (await load()).default;
  const easels = new Map<number, ReturnType<typeof makeEasel>>();
  const film = async (t: number, o: GraphicsOptions = {}): Promise<GraphicsFrame> => {
    const { scale = 1, samples = 1 } = o;
    let easel = easels.get(scale);
    if (!easel) easels.set(scale, (easel = makeEasel(scale)));
    const { over, light } = await easel(parts, t, samples, SHUTTER);
    if (!over && !light) return null;
    return {
      over: over?.toDataURL("image/webp", 0.95) ?? null,
      light: light?.toDataURL("image/jpeg", 0.95) ?? null,
    };
  };
  /** 部品が ある 所の はじめと おわりの 秒。 */
  const range = [Math.min(...parts.map((p) => p.from)), Math.max(...parts.map((p) => p.to))];
  return Object.assign(film, { range });
}
