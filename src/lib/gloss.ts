import type { WordEntry } from "@/content/schema";
import { ALL_WORDS } from "@/lib/dict";
import { wordById } from "@/lib/words";
import { KANJI, type RubySegment } from "@/lib/text/furigana";
import { registerGloss } from "@/lib/gloss-api";

/**
 * 文の 中から、ことばの 助け（content/words.json）に ある ことばを さがす
 * （docs/design/04_ことばと読む補助.md §3）。画面は src/ui/GlossText.tsx。
 *
 * 決まり:
 * - 左から 順に 見て、その 位置で 当たる いちばん 長い ことばを 取る（「入社式」を「入社」より 先に）。
 * - 漢字で 始まる ことばは、前の 字が 漢字なら 当てない。漢字で 終わる ことばは、後ろの 字が 漢字なら 当てない
 *  （「開始日」の 中の「開始」を 当てない）。
 * - カタカナ（長音を ふくむ）で 始まる・終わる ことばは、その がわの となりが カタカナ・長音なら 当てない
 *  （「テスター」の 中の「テスト」）。
 * - ひらがなで 始まる ことばは、前の 字が ひらがなら 当てない（文は 区切りの 空白の 後から 始まる）。
 * - ただし、となりの 字が **別の ことばとして 当たった 字**なら、となりでも よい
 *  （「予約画面」は「予約」と「画面」の 2つに 当たる。どちらも 学生の 助けに なる）。
 * - 漢字 1字の ことば（日・本・町）は、となりが 漢字なら いつも 当てない（「日本」を「日」と「本」に 切らない）。
 */

export interface GlossHit {
  start: number;
  end: number;
  id: string;
}

export interface GlossSegment {
  text: string;
  wordId?: string;
}

type Surface = { surface: string; id: string };

const HIRAGANA = /[ぁ-ゖ]/;
const KATAKANA = /[ァ-ヺー]/;

function scriptOf(ch: string | undefined): "kanji" | "kata" | "hira" | null {
  if (!ch) return null;
  if (KANJI.test(ch)) return "kanji";
  if (KATAKANA.test(ch)) return "kata";
  if (HIRAGANA.test(ch)) return "hira";
  return null;
}

/** ことばの 表（長い 順）。 */
export function buildSurfaces(words: readonly WordEntry[]): Surface[] {
  const list: Surface[] = [];
  for (const w of words) {
    for (const surface of [w.word, ...(w.forms ?? [])]) {
      if (surface) list.push({ surface, id: w.id });
    }
  }
  return list.sort((a, b) => b.surface.length - a.surface.length);
}

const DEFAULT_SURFACES = buildSurfaces(ALL_WORDS);

/** 1字目で 引く 表（全部の ことばを 文の 1字ごとに 見ない）。中の 順番は もとの 表と 同じ（長い 順）。 */
const byFirst = new WeakMap<readonly Surface[], Map<string, Surface[]>>();
function firstCharTable(surfaces: readonly Surface[]): Map<string, Surface[]> {
  const hit = byFirst.get(surfaces);
  if (hit) return hit;
  const table = new Map<string, Surface[]>();
  for (const s of surfaces) {
    const first = s.surface[0]!;
    const list = table.get(first);
    if (list) list.push(s);
    else table.set(first, [s]);
  }
  byFirst.set(surfaces, table);
  return table;
}

/** 前の 字と つながって いて、当てては いけないか。 */
function blockedLeft(first: string, prev: string | undefined): boolean {
  const a = scriptOf(first);
  const b = scriptOf(prev);
  if (!a || !b) return false;
  if (a === "kanji") return b === "kanji";
  if (a === "kata") return b === "kata";
  if (a === "hira") return b === "hira";
  return false;
}

/** 後ろの 字と つながって いて、当てては いけないか（ひらがなで 終わる ことばは 見ない）。 */
function blockedRight(last: string, next: string | undefined): boolean {
  const a = scriptOf(last);
  const b = scriptOf(next);
  if (!a || !b) return false;
  if (a === "kanji") return b === "kanji";
  if (a === "kata") return b === "kata";
  return false;
}

/** 文の 中の ことばの 位置（重ならない・前から 順）。 */
export function findGloss(
  text: string,
  surfaces: readonly Surface[] = DEFAULT_SURFACES,
): GlossHit[] {
  const table = firstCharTable(surfaces);
  // i の 位置で 当たる ことば（leftJoined: 前の 字が 当たった ことばの 字）
  const memo = new Map<string, Surface | null>();
  const matchAt = (i: number, leftJoined: boolean): Surface | null => {
    const key = `${i}:${leftJoined ? 1 : 0}`;
    if (memo.has(key)) return memo.get(key)!;
    let found: Surface | null = null;
    for (const s of table.get(text[i]!) ?? []) {
      if (!text.startsWith(s.surface, i)) continue;
      const oneKanji = s.surface.length === 1 && KANJI.test(s.surface);
      if ((!leftJoined || oneKanji) && blockedLeft(s.surface[0]!, text[i - 1])) continue;
      const end = i + s.surface.length;
      if (
        blockedRight(s.surface[s.surface.length - 1]!, text[end]) &&
        (oneKanji || !matchAt(end, true))
      )
        continue;
      found = s;
      break;
    }
    memo.set(key, found);
    return found;
  };

  const hits: GlossHit[] = [];
  let i = 0;
  while (i < text.length) {
    const joined = hits.length > 0 && hits[hits.length - 1]!.end === i;
    const hit = matchAt(i, joined);
    if (hit) {
      hits.push({ start: i, end: i + hit.surface.length, id: hit.id });
      i += hit.surface.length;
    } else {
      i += 1;
    }
  }
  return hits;
}

/** 文を、ことばの 所と それ以外に 分ける。 */
export function glossSegments(
  text: string,
  surfaces: readonly Surface[] = DEFAULT_SURFACES,
): GlossSegment[] {
  const out: GlossSegment[] = [];
  let at = 0;
  for (const h of findGloss(text, surfaces)) {
    if (h.start > at) out.push({ text: text.slice(at, h.start) });
    out.push({ text: text.slice(h.start, h.end), wordId: h.id });
    at = h.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

export interface GlossGroup {
  /** ことばの id（ことばで ない 所は 無し）。 */
  wordId?: string;
  /** やさしい（N5 の）ことば。点線を うすく する。 */
  easy?: boolean;
  /** ふりがなの 断片（文 全体に ふりがなを 付けた 結果を、そのまま 分けた もの）。 */
  parts: RubySegment[];
}

/**
 * 文 全体に 付けた ふりがなの 断片を、ことばの 所で まとめる。
 * ふりがなは 文 全体で 付けた ものの まま（切り方で 読みが 変わらない）。
 * ことばの 境目が ふりがなの 断片の 途中に 来た ときは、ことばの 方を その 断片の はしまで 広げる。
 */
export function groupRuby(
  text: string,
  ruby: readonly RubySegment[],
  surfaces: readonly Surface[] = DEFAULT_SURFACES,
): GlossGroup[] {
  return groupHits(text, ruby, findGloss(text, surfaces));
}

function groupHits(
  text: string,
  ruby: readonly RubySegment[],
  hits: readonly GlossHit[],
): GlossGroup[] {
  if (hits.length === 0) return [{ parts: [...ruby] }];

  // ふりがなの 断片を、ふりがなの 無い 所だけ ことばの 境目で 切る
  const cuts = new Set<number>();
  for (const h of hits) {
    cuts.add(h.start);
    cuts.add(h.end);
  }
  const pieces: { start: number; end: number; seg: RubySegment }[] = [];
  let at = 0;
  for (const seg of ruby) {
    const end = at + seg.text.length;
    if (seg.reading) {
      pieces.push({ start: at, end, seg });
    } else {
      let from = at;
      for (let p = at + 1; p < end; p += 1) {
        if (cuts.has(p)) {
          pieces.push({ start: from, end: p, seg: { text: text.slice(from, p) } });
          from = p;
        }
      }
      pieces.push({ start: from, end, seg: { text: text.slice(from, end) } });
    }
    at = end;
  }

  const groups: (GlossGroup & { hit: number })[] = [];
  let hi = 0;
  for (const piece of pieces) {
    while (hi < hits.length && hits[hi]!.end <= piece.start) hi += 1;
    const h = hits[hi];
    const inWord = h && piece.start < h.end && piece.end > h.start;
    const hit = inWord ? hi : -1;
    const last = groups[groups.length - 1];
    // 同じ ことばの 中・ことばで ない 所どうしは、つなげる
    if (last && last.hit === hit) last.parts.push(piece.seg);
    else groups.push({ wordId: inWord ? h.id : undefined, parts: [piece.seg], hit });
  }
  return groups.map(({ wordId, parts }) => {
    if (!wordId) return { parts };
    return wordById(wordId)?.jlpt === "N5" ? { wordId, easy: true, parts } : { wordId, parts };
  });
}

/**
 * ことばの 意味を 聞く 問い（「最終」は、どんな 意味ですか／「最終」の 意味は）の、「」の 中の 位置。
 * ここを 押せると 答えが 出て しまうので、画面では 押せない ように する。
 */
const ASKS_MEANING =
  /「([^「」]+)」(?:(?:と いう ことば)?は、? ?(?:どんな|どう いう|どういう|何の) ?意味|の 意味は)/g;

export function askedRanges(text: string): { start: number; end: number }[] {
  if (!/意味/.test(text)) return [];
  return [...text.matchAll(ASKS_MEANING)]
    .filter((m) => /ですか|？|\?|(?:の 意味は)$/.test(text.slice(m.index)))
    .map((m) => ({ start: m.index + 1, end: m.index + 1 + m[1]!.length }));
}

/** 画面で 押せる ことば（答えに なる ことばは 除く）。文ごとの 結果を 覚えて 使い回す。 */
const screenHits = new Map<string, readonly GlossHit[]>();
/** 学生が 打った 文も 通るので、たまりすぎたら はじめから。 */
const HITS_MAX = 4000;

export function glossHitsFor(text: string): readonly GlossHit[] {
  const known = screenHits.get(text);
  if (known) return known;
  const asked = askedRanges(text);
  const hits = findGloss(text).filter(
    (h) => !asked.some((a) => h.start < a.end && h.end > a.start),
  );
  if (screenHits.size >= HITS_MAX) screenHits.clear();
  screenHits.set(text, hits);
  return hits;
}

/** 画面の 文（RubyText）の ことばの まとまり。同じ ふりがなの 断片には 同じ 結果を 返す。 */
const screenGroups = new WeakMap<readonly RubySegment[], GlossGroup[]>();
function screenGroupsFor(text: string, ruby: readonly RubySegment[]): GlossGroup[] {
  const known = screenGroups.get(ruby);
  if (known) return known;
  const groups = groupHits(text, ruby, glossHitsFor(text));
  screenGroups.set(ruby, groups);
  return groups;
}

/** 「ことば」の 札に 出す 数（多すぎると 場所を 取る）。 */
export const CHIPS_MAX = 5;

/**
 * 選択肢などの 文（ボタンの 中で 押せない）に ある ことばを、札に する 分だけ 選ぶ。出た 順・重なり なし。
 * N5 の やさしい ことばは 出さない。ask（問いの 文）が 意味を 聞いて いる ことばも 出さない。
 * 「内科」「歯科」の ように 選ぶ 物が ことば 1つだけの ときは、札が 無い 物が あると 答えが 目立つので、1つも 出さない。
 */
export function chipWords(texts: readonly string[], ask = ""): WordEntry[] {
  const asked = askedRanges(ask).flatMap((a) =>
    findGloss(ask.slice(a.start, a.end)).map((h) => h.id),
  );
  const seen = new Set<string>(asked);
  const out: WordEntry[] = [];
  const shown = (text: string) =>
    glossHitsFor(text).some(({ id }) => {
      const word = wordById(id);
      return word !== undefined && word.jlpt !== "N5";
    });
  const single = (text: string) =>
    glossHitsFor(text).some((h) => h.start === 0 && h.end === text.length);
  if (ask && texts.some(single) && !texts.every(shown)) return out;
  for (const text of texts) {
    for (const { id } of glossHitsFor(text)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const word = wordById(id);
      if (!word || word.jlpt === "N5") continue;
      out.push(word);
      if (out.length >= CHIPS_MAX) return out;
    }
  }
  return out;
}

registerGloss({ groups: screenGroupsFor, chips: chipWords });
