/**
 * 声で 言った ことの 見かた（第2章の 受付・ヘンディさんとの 会話）。
 * 聞きとった 文字（Gemini Live の 文字起こし）を、決まった ことばの 組と くらべる。
 * 漢字でも かなでも 聞きとられるので、組には 両方を 書く（content/talks.json）。
 */
import talksJson from "@content/talks.json";
import { annotateRuby, type FuriganaIndex } from "@/lib/text/furigana";

/** カタカナを ひらがなに し、空白・記号を 取る（くらべやすく する）。 */
export function normalizeJa(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(
      /[\s\u3000\u3001\u3002\uff0c\uff0e,.!?\uff01\uff1f\u300c\u300d\u300e\u300f\uff08\uff09()\u30fb\u2026\u301c~\u30fc-]/g,
      "",
    )
    .toLowerCase();
}

/**
 * 声の 聞きとり（Gemini Live）で 別の 似た 音に なりやすい 固有名詞の 言い換え（content/talks.json の heardAliases）。
 * 例: 「ヘンディ」は「ヘンリー」「ヘンデ」「ハンディ」などに 聞きとられる ことが ある。
 */
const HEARD_ALIASES: ReadonlyMap<string, readonly string[]> = (() => {
  const raw = (talksJson as { heardAliases?: Record<string, readonly string[]> }).heardAliases;
  const map = new Map<string, readonly string[]>();
  if (!raw) return map;
  for (const [k, vals] of Object.entries(raw)) {
    const key = normalizeJa(k);
    if (!key) continue;
    const normalized = vals.map(normalizeJa).filter(Boolean);
    if (normalized.length > 0) map.set(key, normalized);
  }
  return map;
})();

function matchesCandidate(normalizedHeard: string, candidate: string): boolean {
  const c = normalizeJa(candidate);
  if (!c) return false;
  // 期限の「いつ？」と、頻度の「いつも」を区別する。空白を除いた「いつ もらえますか」は残す。
  if (/^いつ$/.test(c)) return /いつ(?!も)|いつもら/.test(normalizedHeard);
  if (normalizedHeard.includes(c)) return true;
  const aliases = HEARD_ALIASES.get(c);
  return aliases ? aliases.some((alias) => normalizedHeard.includes(alias)) : false;
}

/** 組の うち、いくつが 聞きとった 文に 入っているか。 */
export function matchedGroups(heard: string, groups: readonly (readonly string[])[]): number {
  const h = normalizeJa(heard);
  if (!h) return 0;
  return groups.filter((alts) => alts.some((a) => matchesCandidate(h, a))).length;
}

/** 決まった セリフを 言えたか。 */
export function repeatOk(heard: string, groups: readonly (readonly string[])[], need: number) {
  return matchedGroups(heard, groups) >= Math.min(need, groups.length);
}

/** 日本語の 答えに なっているか（かな・漢字が 2字 以上）。中身の 正しさは 相手（AI）が 返事で 伝える。 */
export function looksJapanese(heard: string): boolean {
  const jp = heard.match(/[ぁ-ゖァ-ヺ㐀-鿿々]/g);
  return (jp?.length ?? 0) >= 2;
}

/**
 * 学生が 書いた 文から、声で 言えたかを 見る ことばの 組を 作る（朝礼の 報告を 声で 言う。docs/design/09_チケットと朝礼.md §3-2）。
 * 漢字の ことばは 読み方の データ（content/furigana.json）の 読みも 入れる（聞きとりが かなで 返る ことが あるので）。
 * カタカナ・英字・数字は 2字 以上の かたまりを 1つの 組に する。
 */
export function writtenGroups(sentence: string, index: FuriganaIndex): string[][] {
  const groups: string[][] = [];
  const seen = new Set<string>();
  const push = (alts: string[]) => {
    const key = normalizeJa(alts[0] ?? "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    groups.push(alts);
  };
  for (const seg of annotateRuby(sentence, index)) {
    if (seg.reading) {
      push([seg.text, seg.reading]);
      continue;
    }
    for (const m of seg.text.matchAll(/[㐀-鿿々]+|[ァ-ヺー]{2,}|[A-Za-z0-9]{2,}/g)) push([m[0]]);
  }
  return groups;
}

/**
 * 書いた 文を 声で 言えたか。must の 組は 全部、書いた 文の ことばは 半分（切り上げ）が 入って いれば 合格。
 * 書いた とおりに 一字一句 言えなくても よい（みんなの 前で 話す 練習なので、ゆるく 見る）。
 */
export function writtenOk(
  heard: string,
  written: readonly (readonly string[])[],
  must: readonly (readonly string[])[],
): boolean {
  if (matchedGroups(heard, must) < must.length) return false;
  if (written.length === 0) return looksJapanese(heard);
  return matchedGroups(heard, written) >= Math.ceil(written.length / 2);
}
