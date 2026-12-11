/**
 * 日本の 3D 素材（Free Game 3D Assets）の取り寄せで使う、純粋な処理（scripts/fetch_assets_jp.mjs から使う）。
 * 単体テストは tests/jp-assets.test.ts。設計は docs/design/12_日本の3D素材.md。
 */

/** assets-jp.json の1行（キットの中の1つの形）。 */
export interface JpAsset {
  /** public/models/jp/<file>.glb */
  file: string;
  /** サイトの素材の slug。 */
  slug: string;
  /** 残すノードの名前の先頭（どれかに合えば残す）。なければ全部。 */
  pick?: string[];
  /** 除くノードの名前の先頭（pick に合っても除く）。 */
  drop?: string[];
  /** 絵の長い辺（px）。 */
  tex: number;
  /** できたファイルの上限（KB）。 */
  maxKB: number;
  /** 正面を +z に向けるための回し（度。y の軸のまわり）。 */
  rotY?: number;
  /** 絵の名前の一部 → [元の色, 新しい色] の並び。絵の色を置きかえる（例: コンビニの帯の色）。 */
  retex?: Record<string, [string, string][]>;
  /** 名前の先頭 → 動かす量（m）。キットの中で離れて置かれた形を寄せるとき。 */
  move?: Record<string, [number, number, number]>;
  /** メモ（何の形か）。 */
  note?: string;
}

export const LICENSE_OK = "CC0-1.0";

/** 名前が pick のどれかで始まり、drop のどれでも始まらない物を残す。 */
export function keepName(name: string, pick?: string[], drop?: string[]): boolean {
  if (drop?.some((d) => name.startsWith(d))) return false;
  if (!pick || pick.length === 0) return true;
  return pick.some((p) => name.startsWith(p));
}

/** "#rrggbb" → [r, g, b]（0〜255）。 */
export function hexRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`色の書き方がちがう: ${hex}`);
  const v = parseInt(m[1]!, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** 色が、置きかえる元の色に近いか（それぞれ 12 まで）。 */
export function recolorHit(
  c: readonly [number, number, number] | number[],
  from: readonly [number, number, number],
  tol = 12,
): boolean {
  return (
    Math.abs(c[0]! - from[0]) <= tol &&
    Math.abs(c[1]! - from[1]) <= tol &&
    Math.abs(c[2]! - from[2]) <= tol
  );
}

/** ガラスの素材か（名前か、半透明か）。 */
export function isGlassMaterial(name: string, alpha: number, alphaMode: string): boolean {
  if (/glass|windowpane|ガラス/i.test(name)) return true;
  return alphaMode === "BLEND" && alpha < 0.85;
}

/** 名前に合う動かす量（いちばん長い先頭が勝つ）。無ければ null。 */
export function moveOf(
  name: string,
  move?: Record<string, [number, number, number]>,
): [number, number, number] | null {
  if (!move) return null;
  let best: string | null = null;
  for (const k of Object.keys(move))
    if (name.startsWith(k) && (!best || k.length > best.length)) best = k;
  return best ? move[best]! : null;
}

/** 足もとのまん中を原点にする動かし方（x・z はまん中、y は下の面が 0）。 */
export function footOffset(
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): [number, number, number] {
  const r = (v: number) => Math.round(v * 1e4) / 1e4 || 0;
  return [r(-(min[0] + max[0]) / 2), r(-min[1]), r(-(min[2] + max[2]) / 2)];
}

/** API の返す素材の情報を確かめ、GLB のファイルの情報を返す。ライセンスがちがえば止める。 */
export function glbFileOf(meta: {
  slug?: string;
  license?: string;
  files?: { role: string; download_url: string | null; size: number; sha256: string }[];
}): { download_url: string; size: number; sha256: string } {
  if (meta.license !== LICENSE_OK)
    throw new Error(`ライセンスが ${LICENSE_OK} ではない: ${meta.slug} (${meta.license})`);
  const f = meta.files?.find((x) => x.role === "glb");
  if (!f || !f.download_url) throw new Error(`GLB のファイルが無い: ${meta.slug}`);
  return { download_url: f.download_url, size: f.size, sha256: f.sha256 };
}

const START = "<!-- free-game-3d-assets:start -->";
const END = "<!-- free-game-3d-assets:end -->";

/** CREDITS.md の Free Game 3D Assets の節を作る。 */
export function jpCreditSection(rows: { file: string; slug: string }[]): string {
  const bySlug = new Map<string, string[]>();
  for (const r of rows) bySlug.set(r.slug, [...(bySlug.get(r.slug) ?? []), r.file]);
  return [
    START,
    "",
    "## Free Game 3D Assets（CC0 1.0）",
    "",
    "`npm run assets:fetch:jp` が `assets-jp.json` から作る。手で直さない。",
    "https://3d.freegameui.net の素材（CC0 1.0。クレジットは義務ではないが、出どころを残す）。",
    "取り寄せたあと、使う形だけを切り出して小さくし、`public/models/jp/` に置いている。",
    "",
    ...[...bySlug.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(
        ([slug, files]) =>
          `- ${files
            .sort()
            .map((f) => `public/models/jp/${f}.glb`)
            .join("・")}: ${slug}（https://3d.freegameui.net/models/${slug}）`,
      ),
    "",
    END,
  ].join("\n");
}

/** CREDITS.md の中から Free Game 3D Assets の節を取り出す（無ければ空）。 */
export function extractJpSection(text: string): string {
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (a < 0 || b < a) return "";
  return text.slice(a, b + END.length);
}

/** CREDITS.md の Free Game 3D Assets の節を入れかえる（無ければ最後に足す）。ほかの節は残す。 */
export function replaceJpSection(text: string, section: string): string {
  const old = extractJpSection(text);
  if (old) return text.replace(old, section);
  return `${text.replace(/\n*$/, "")}\n\n${section}\n`;
}

/** 大きさの表（ファイル・KB・寸法 m）。 */
export function sizeTable(
  rows: { file: string; kb: number; size: [number, number, number]; maxKB: number }[],
): string {
  const lines = [
    "| file | KB | 上限 KB | 幅×高さ×奥行き (m) |",
    "| ---- | -: | ------: | ------------------ |",
  ];
  let total = 0;
  for (const r of rows) {
    total += r.kb;
    lines.push(
      `| ${r.file} | ${r.kb} | ${r.maxKB} | ${r.size.map((v) => v.toFixed(2)).join(" × ")} |`,
    );
  }
  lines.push(`| 合計 | ${total} | | |`);
  return lines.join("\n");
}
