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
  /** 絵の名前の一部 → 色。絵を1色にぬる（字の入ったポスターを消す）。 */
  fill?: Record<string, string>;
  /** 素材の名前の一部 → 色。絵のむらを残して色合いを変える（灰色の なみ板を パステルに）。 */
  tint?: Record<string, string>;
  /** false なら、絵を1枚にまとめない（アトラスにしない）。 */
  atlas?: boolean;
  /** 名前の先頭 → 動かす量（m）。キットの中で離れて置かれた形を寄せるとき。 */
  move?: Record<string, [number, number, number]>;
  /**
   * [下, 上]（m）。この高さの間の階を抜いて、上の物（屋根）を下へ寄せる（5階建てを3階建てにするとき）。
   * 間に まるごと入る三角形は消し、上の点は (上 - 下) だけ下げ、間の点は 下 にそろえる。
   */
  cutY?: [number, number];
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

/**
 * 高さ lo〜hi の間を抜いて、上を下へ寄せる（cutY。形の中の座標で、動かしていないノード用）。
 * - 三角形の3点が全部 [lo, hi) にあれば消す（抜く階の かべ・床・手すり・窓）。
 * - hi 以上の点は (hi - lo) 下げる（屋根）。lo と hi の間の点は lo にそろえる（全部の階を通る かべ・たて どい）。
 * - 絵の v は、たての辺の「高さあたりの v」で そろえて動かす（絵がのびないように。素材の UV は高さに比例している）。
 * pos は [x,y,z,...]、uv は [u,v,...]（無ければ null）、index は三角形の点の番号。新しい index を返す（pos と uv は書きかえる）。
 */
export function cutBand(
  pos: Float32Array | number[],
  uv: Float32Array | number[] | null,
  index: ArrayLike<number>,
  lo: number,
  hi: number,
): number[] {
  const eps = 0.01;
  const y = (i: number) => pos[i * 3 + 1]!;
  const out: number[] = [];
  // たての辺（x・z が同じ）から、高さあたりの v を出す（中央値）
  const rates: number[] = [];
  for (let t = 0; t + 2 < index.length; t += 3) {
    const tri = [index[t]!, index[t + 1]!, index[t + 2]!];
    const ys = tri.map(y);
    if (Math.min(...ys) >= lo - eps && Math.max(...ys) < hi - eps) continue;
    out.push(...tri);
    if (!uv) continue;
    for (let k = 0; k < 3; k += 1) {
      const a = tri[k]!;
      const b = tri[(k + 1) % 3]!;
      const dy = y(b) - y(a);
      const flat =
        Math.abs(pos[b * 3]! - pos[a * 3]!) < 1e-3 &&
        Math.abs(pos[b * 3 + 2]! - pos[a * 3 + 2]!) < 1e-3;
      if (flat && Math.abs(dy) > 0.1) rates.push((uv[b * 2 + 1]! - uv[a * 2 + 1]!) / dy);
    }
  }
  rates.sort((a, b) => a - b);
  const rate = rates.length ? rates[Math.floor(rates.length / 2)]! : 0;
  const n = pos.length / 3;
  for (let i = 0; i < n; i += 1) {
    const v = y(i);
    let to = v;
    if (v >= hi - eps) to = v - (hi - lo);
    else if (v > lo) to = lo;
    if (to === v) continue;
    pos[i * 3 + 1] = to;
    if (uv) uv[i * 2 + 1] = uv[i * 2 + 1]! + (to - v) * rate;
  }
  return out;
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

/** 1枚にまとめた絵（アトラス）の中の、1つの絵の場所（px。まわりの のりしろは ふくまない）。 */
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 建物の絵を1枚にまとめる（描く回数を減らす）ための並べ方。高い絵から順に、棚のように左から並べる。
 * 絵のまわりには pad（px）の のりしろを付ける（くり返しの絵の つなぎ目が にじまないように。のりしろは絵の反対がわの写し）。
 * 幅は、全部の面積の平方根（いちばん広い絵より狭くしない）。幅と高さは 4 の倍数にする。
 */
export function packAtlas(
  tiles: readonly { w: number; h: number }[],
  pad: number,
): { width: number; height: number; rects: AtlasRect[] } {
  const area = tiles.reduce((s, t) => s + (t.w + pad * 2) * (t.h + pad * 2), 0);
  const widest = Math.max(0, ...tiles.map((t) => t.w + pad * 2));
  const width = Math.ceil(Math.max(widest, Math.sqrt(area)) / 4) * 4;
  const order = tiles.map((_, i) => i).sort((a, b) => tiles[b]!.h - tiles[a]!.h);
  const rects: AtlasRect[] = new Array(tiles.length);
  let x = 0;
  let y = 0;
  let row = 0;
  for (const i of order) {
    const t = tiles[i]!;
    const w = t.w + pad * 2;
    const h = t.h + pad * 2;
    if (x + w > width) {
      x = 0;
      y += row;
      row = 0;
    }
    rects[i] = { x: x + pad, y: y + pad, w: t.w, h: t.h };
    x += w;
    row = Math.max(row, h);
  }
  const height = Math.ceil((y + row) / 4) * 4;
  return { width, height, rects };
}

/** アトラスの中の場所を、UV の [左, 上, 幅, 高さ]（0〜1）にする。絵の UV は (u, v) → 左上 + fract(u, v) × 幅高さ。 */
export function atlasUv(
  r: AtlasRect,
  width: number,
  height: number,
): [number, number, number, number] {
  return [r.x / width, r.y / height, r.w / width, r.h / height];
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
