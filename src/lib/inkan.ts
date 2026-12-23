/**
 * 自分の 印鑑（docs/design/27_買い物と印鑑.md §4）。はんこの 店で 作り、修了証・郵便の 受け取りで 使う。
 * 印鑑は 名前（カタカナ 6字まで）と、字の 向き（縦・横）だけ。端末の 中に 保存する。
 */
import { t } from "@/lib/t";

export interface InkanSpec {
  text: string;
  /** true = 縦（上から 下）、false = 横（左から 右）。 */
  tate: boolean;
}

/** 長音（のばす 音）の 字。 */
export const CHOON = String.fromCharCode(0x30fc);
export const INKAN_MAX = 6;
const KATAKANA = /^[ァ-ヴ][ァ-ヴー]*$/;

/** 名前の 字を そろえる（半角カタカナ → 全角。空白は 取る）。 */
export const cleanInkanName = (raw: string): string =>
  raw
    .normalize("NFKC")
    .replace(/[\s\u3000]/g, "")
    .replace(/[-－―—‐]/g, CHOON);

export type InkanNameError = "empty" | "kana" | "long";
/** 注文書の 名前を 見る。よければ null。 */
export function inkanNameError(raw: string): InkanNameError | null {
  const s = cleanInkanName(raw);
  if (!s) return "empty";
  if (!KATAKANA.test(s.replace(/・/g, ""))) return "kana";
  if (/・/.test(s)) return "long";
  return s.length > INKAN_MAX ? "long" : null;
}

/** 注文して いない 人（とちゅうの 場面から 始めた とき）の 印鑑。名前の 中の、印鑑に できる 部分を 使う。 */
export function fallbackInkan(names: string[], sample: string): InkanSpec {
  const parts = names.flatMap((n) => n.split(/[\s\u3000・]+/));
  return {
    text: cleanInkanName(parts.find((p) => inkanNameError(p) === null) ?? sample),
    tate: true,
  };
}

/** 形が にて いる 字（content/ui.json の inkan.nite。2字ずつ）。 */
const NITERU: Record<string, string> = Object.fromEntries(
  t("inkan.nite")
    .split(" ")
    .flatMap((p) => [
      [p[1]!, p[0]!],
      [p[0]!, p[1]!],
    ])
    .reverse(),
);
/** 受け取りの とき くらべる、字が 1つ ちがう 印鑑 2つ。 */
export function similarInkan(text: string): [string, string] {
  const chars = [...text];
  const out: string[] = [];
  const add = (i: number, c: string) => {
    const s = chars.map((x, k) => (k === i ? c : x)).join("");
    if (s !== text && !out.includes(s) && out.length < 2) out.push(s);
  };
  chars.forEach((c, i) => NITERU[c] && add(i, NITERU[c]!));
  for (const c of t("inkan.niteEnd")) add(chars.length - 1, c);
  return [out[0]!, out[1]!];
}

export type PressResult = "nashi" | "usui" | "zure" | "ok";
/** これより 短いと うすい（ミリ秒）。 */
export const PRESS_MS = 450;
/** 1回 押した 結果。dist は まるの まん中からの 遠さ ÷ まるの 半径。 */
export function judgePress(o: { ink: boolean; ms: number; dist: number }): PressResult {
  if (!o.ink) return "nashi";
  if (o.dist > 0.55) return "zure";
  return o.ms < PRESS_MS ? "usui" : "ok";
}

/** 字の ならべ方: 縦は 右の 列から、横は 上の 行から。3字までは 1列・1行。 */
export function inkanCells(spec: InkanSpec): { ch: string; col: number; row: number }[] {
  const chars = [...spec.text];
  const per = chars.length <= 3 ? chars.length : Math.ceil(chars.length / 2);
  const lines = Math.ceil(chars.length / per);
  return chars.map((ch, i) => {
    const line = Math.floor(i / per);
    const at = i % per;
    return spec.tate ? { ch, col: lines - 1 - line, row: at } : { ch, col: at, row: line };
  });
}
