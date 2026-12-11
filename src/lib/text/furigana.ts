/**
 * ルビ合成 — コンテンツはプレーンテキスト＋読み辞書で持ち、表示時にここが合成する
 * （AGENTS.md 規律2 / 設計03 §1.3-2）。
 *
 * 旧アプリはデータに `{漢字|ふりがな}` を手書きし、それを innerHTML に流していた。
 * そのため「表示用ルビつきテキスト」と「判定用プレーンテキスト」の二重管理が起き、
 * 読みの取り違えが頻発した。ここでは:
 *   - データは常にプレーン（スキーマの plainText が HTML を弾く）
 *   - 読みは辞書（[表記, よみ] の配列）に集約し、複合語を優先（最長一致）
 *   - 数字＋助数詞（1人・2人・4人・10人・4日・15分・7月・10時 など）は共通ルールで統一
 *   - かな・カタカナ前接の連濁・文脈読み（ごみ袋・レジ袋・やり方 など）も辞書から直接引ける
 *   - 出力は HTML 文字列ではなくセグメント配列。React が <ruby> を組み立てる
 */

/** [表記, よみ] のペア。スキーマの furiganaEntrySchema と対応する。 */
export type FuriganaEntry = readonly [string, string];

/** 最長一致で引くための索引。 */
export interface FuriganaIndex {
  /** 長い表記から順に並べたエントリ。 */
  readonly entries: readonly FuriganaEntry[];
  /** 表記の最大長（走査の打ち切りに使う）。 */
  readonly maxLength: number;
  /** 先頭1文字ごとのエントリ一覧（各バケット内は長い順）。高速検索とかな前接語のために使う。 */
  readonly byFirstChar?: ReadonlyMap<string, readonly FuriganaEntry[]>;
}

/** ルビつき／なしの断片。 */
export interface RubySegment {
  readonly text: string;
  /** 読み。undefined ならルビなしの地の文。 */
  readonly reading?: string;
}

/**
 * 漢字1文字の判定。**ルビ合成と検査で必ずこれを共用する。**
 * 検査側が別の範囲（例: `[一-鿿]`）を書くと、「エンジンには漢字・検査には漢字でない」
 * 字（拡張Aなど）が生まれ、検査は緑なのに画面ではルビの無い漢字が出る。
 */
export const KANJI = /[㐀-鿿々]/;

/** 半角・全角の数字。 */
const DIGITS = "0123456789\uff10\uff11\uff12\uff13\uff14\uff15\uff16\uff17\uff18\uff19";
/** 伏せ字の丸（「〇月〇日」「〇時」など）。 */
const PLACEHOLDER_CIRCLE = "\u3007"; // 〇
const WAVE = "\u301c"; // 〜

/** 「か月」の数え方（か・ヶ・ヵ・カ・ケ の後の「月」）。 */
const MONTH = "\u6708"; // 月
const GETSU = "\u3052\u3064"; // げつ
const GATSU = "\u304c\u3064"; // がつ
const COUNTER_KA = "\u304b\u30f6\u30f5\u30ab\u30b1";

/** 「〜分」の「分」。数字の あとは「ふん」（1の位が 2・5・7・9）か「ぷん」（それ以外）。 */
const MINUTE = "\u5206"; // 分
const FUN_DIGITS = [2, 5, 7, 9];

/** 「〜時」の「時」。数字・〇の あとは「じ」（後ろに「時間」等の複合語が無いとき）。 */
const HOUR = "\u6642"; // 時
const JI = "\u3058"; // じ

/**
 * 「4日」のような日の数え方。数字のあとの「日」が特別な読みのときは、数字ごとルビをつける（4日 → よっか）。
 * それ以外の数字（1日・11日・21日など）や「〇日」は「にち」（「4月1日」は辞書の「月1日 → がつついたち」が優先）。
 */
const DAY = "\u65e5"; // 日
const NICHI = "\u306b\u3061"; // にち
const DAY_READINGS: Record<number, string> = {
  2: "\u3075\u3064\u304b", // ふつか
  3: "\u307f\u3063\u304b", // みっか
  4: "\u3088\u3063\u304b", // よっか
  5: "\u3044\u3064\u304b", // いつか
  6: "\u3080\u3044\u304b", // むいか
  7: "\u306a\u306e\u304b", // なのか
  8: "\u3088\u3046\u304b", // ようか
  9: "\u3053\u3053\u306e\u304b", // ここのか
  10: "\u3068\u304a\u304b", // とおか
  14: "\u3058\u3085\u3046\u3088\u3063\u304b", // じゅうよっか
  20: "\u306f\u3064\u304b", // はつか
  24: "\u306b\u3058\u3085\u3046\u3088\u3063\u304b", // にじゅうよっか
};

/**
 * 「1人・2人・4人・10人」のような人数の数え方。
 * 1人・2人・4人は数字ごと特別な読みを付け、それ以外の整数（3・5〜9・10・11…）は「人」に「にん」を付ける。
 */
const PERSON = "\u4eba"; // 人
const NIN = "\u306b\u3093"; // にん
const PERSON_READINGS: Record<number, string> = {
  1: "\u3072\u3068\u308a", // ひとり
  2: "\u3075\u305f\u308a", // ふたり
  4: "\u3088\u306b\u3093", // よにん
};

/**
 * 日付のあとの（ ）の中の曜日 1字（「4月20日（火）」の「火」は「か」）。
 */
const WEEKDAY_READING: Record<string, string> = {
  "\u6708": "\u3052\u3064", // 月 → げつ
  "\u706b": "\u304b", // 火 → か
  "\u6c34": "\u3059\u3044", // 水 → すい
  "\u6728": "\u3082\u304f", // 木 → もく
  "\u91d1": "\u304d\u3093", // 金 → きん
  "\u571f": "\u3069", // 土 → ど
  "\u65e5": "\u306b\u3061", // 日 → にち
};
const PAREN_OPEN = "\uff08(";
const PAREN_CLOSE = "\uff09)";

/** 読み辞書から索引を作る。複合語を単漢字より先に当てるため、表記の長い順に並べる。 */
export function buildFuriganaIndex(entries: readonly FuriganaEntry[] = []): FuriganaIndex {
  const cleaned = entries.filter(
    ([surface, reading]) => surface.length > 0 && reading.length > 0 && KANJI.test(surface),
  );
  const sorted = [...cleaned].sort((a, b) => b[0].length - a[0].length);
  const maxLength = sorted.reduce((max, [surface]) => Math.max(max, surface.length), 0);
  const byFirstChar = new Map<string, FuriganaEntry[]>();
  for (const entry of sorted) {
    const ch = entry[0][0]!;
    const bucket = byFirstChar.get(ch);
    if (bucket) bucket.push(entry);
    else byFirstChar.set(ch, [entry]);
  }
  return { entries: sorted, maxLength, byFirstChar };
}

/** プレーンテキストを、辞書にある表記だけルビつきにしたセグメント列へ分解する。 */
export function annotateRuby(text: string, index: FuriganaIndex): RubySegment[] {
  return annotateWords(text, index).flatMap(splitOkurigana);
}

/** かな（ひらがな・カタカナ・長音）または空白1文字。 */
const KANA_OR_SPACE = /^[\u3041-\u309f\u30a0-\u30ff\u30fc\s]$/;
const KANA = /^[\u3041-\u309f\u30a0-\u30ff\u30fc]$/;

function foldKanaChar(ch: string): string {
  const code = ch.charCodeAt(0);
  return code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : ch;
}

/**
 * 送りがな（と 前のかな・カタカナ・空白）をルビの外に出す。
 * 「何を（なにを）」→「何（なに）」＋「を」。
 * 「ごみ袋（ごみぶくろ）」→「ごみ」＋「袋（ぶくろ）」。
 * 「レジ袋（れじぶくろ）」→「レジ」＋「袋（ぶくろ）」。
 * 表記と読みのはしのかなが同じときだけ切る（読みが合わないときはそのまま）。
 */
export function splitOkurigana(segment: RubySegment): RubySegment[] {
  const { text, reading } = segment;
  if (!reading) return [segment];
  let head = 0;
  while (
    head < text.length - 1 &&
    head < reading.length - 1 &&
    KANA_OR_SPACE.test(text[head] ?? "") &&
    foldKanaChar(text[head]!) === foldKanaChar(reading[head]!)
  ) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < text.length - head - 1 &&
    tail < reading.length - head - 1 &&
    KANA.test(text[text.length - 1 - tail] ?? "") &&
    foldKanaChar(text[text.length - 1 - tail]!) ===
      foldKanaChar(reading[reading.length - 1 - tail]!)
  ) {
    tail += 1;
  }
  if (head === 0 && tail === 0) return [segment];
  const core = text.slice(head, text.length - tail);
  const coreReading = reading.slice(head, reading.length - tail);
  if (!core || !coreReading || !KANJI.test(core)) return [segment];
  const out: RubySegment[] = [];
  if (head > 0) out.push({ text: text.slice(0, head) });
  out.push({ text: core, reading: coreReading });
  if (tail > 0) out.push({ text: text.slice(text.length - tail) });
  return out;
}

/** インデックスから位置 pos で始まる最長一致エントリを引く。 */
function findEntryAt(text: string, pos: number, index: FuriganaIndex): FuriganaEntry | undefined {
  const ch = text[pos];
  if (!ch) return undefined;
  const bucket = index.byFirstChar?.get(ch);
  if (bucket) {
    return bucket.find(([surface]) => text.startsWith(surface, pos));
  }
  if (index.byFirstChar) return undefined;
  return index.entries.find(
    ([surface]) =>
      surface.length <= index.maxLength && text.startsWith(surface, pos) && surface.length > 0,
  );
}

/** 位置 i の直前に続く整数（半角・全角数字）を読み取る。直前が数字でなければ null。 */
function precedingInteger(
  text: string,
  i: number,
): { start: number; num: number; lastDigit: number } | null {
  if (i <= 0) return null;
  const prev = text[i - 1] ?? "";
  const lastIdx = DIGITS.indexOf(prev);
  if (lastIdx < 0) return null;
  let start = i;
  while (start > 0 && DIGITS.includes(text[start - 1] ?? "")) start -= 1;
  // 小数点の後（例: 1.5日）は助数詞の特別読みにしない
  if (start > 0 && text[start - 1] === ".") return null;
  const num = Number([...text.slice(start, i)].map((c) => DIGITS.indexOf(c) % 10).join(""));
  return { start, num, lastDigit: lastIdx % 10 };
}

interface CounterMatch {
  readonly start: number;
  readonly end: number;
  readonly reading: string;
}

/**
 * 位置 i の漢字が「曜日」または「数字・記号に続く助数詞」として読まれるべきならマッチを返す。
 * 複合語（例: 「月1日」「1時間」）が辞書にある場合は、辞書側を優先して null を返す。
 */
function matchCounterAt(
  text: string,
  i: number,
  plainStart: number,
  index: FuriganaIndex,
): CounterMatch | null {
  const ch = text[i] ?? "";
  const prev = i > 0 ? (text[i - 1] ?? "") : "";

  // 1. 「（火）」のように（ ）の中に 1字だけある曜日
  const weekday = WEEKDAY_READING[ch];
  if (
    weekday &&
    i > 0 &&
    PAREN_OPEN.includes(prev) &&
    PAREN_CLOSE.includes(text[i + 1] ?? "\u0000")
  ) {
    return { start: i, end: i + 1, reading: weekday };
  }

  // 2. 「3か月」「1ヶ月」の「月」→ げつ
  if (ch === MONTH && i > 0 && COUNTER_KA.includes(prev)) {
    return { start: i, end: i + 1, reading: GETSU };
  }

  // 3. 数字・〇の直後の「月」→ がつ（「4月1日」のように「月1日」が辞書にあればそちらを優先）
  if (ch === MONTH && i > 0 && (DIGITS.includes(prev) || prev === PLACEHOLDER_CIRCLE)) {
    const dictHit = findEntryAt(text, i, index);
    if (dictHit && dictHit[0].length > 1 && /[0-9０-９㐀-鿿々]/.test(dictHit[0][1] ?? "")) {
      return null;
    }
    return { start: i, end: i + 1, reading: GATSU };
  }

  // 4. 数字の直後の「人」→ 1人(ひとり)・2人(ふたり)・4人(よにん)・それ以外は 人(にん)
  if (ch === PERSON) {
    const numInfo = precedingInteger(text, i);
    if (numInfo) {
      const special = PERSON_READINGS[numInfo.num];
      if (special && numInfo.start >= plainStart) {
        return { start: numInfo.start, end: i + 1, reading: special };
      }
      if (numInfo.num >= 3) {
        return { start: i, end: i + 1, reading: NIN };
      }
    }
  }

  // 5. 数字・〇の直後の「日」→ 特別読み（2〜10, 14, 20, 24日）は数字ごと、その他は 日(にち)
  if (ch === DAY && i > 0) {
    const numInfo = precedingInteger(text, i);
    if (numInfo) {
      const special = DAY_READINGS[numInfo.num];
      if (special && numInfo.start >= plainStart) {
        return { start: numInfo.start, end: i + 1, reading: special };
      }
      return { start: i, end: i + 1, reading: NICHI };
    }
    if (prev === PLACEHOLDER_CIRCLE) {
      return { start: i, end: i + 1, reading: NICHI };
    }
  }

  // 6. 数字・〇の直後の「時」→ じ（「1時間」など辞書に複合語があるときは辞書を優先）
  if (ch === HOUR && i > 0 && (DIGITS.includes(prev) || prev === PLACEHOLDER_CIRCLE)) {
    const dictHit = findEntryAt(text, i, index);
    if (dictHit && dictHit[0].length > 1 && KANJI.test(dictHit[0][1] ?? "")) {
      return null;
    }
    return { start: i, end: i + 1, reading: JI };
  }

  // 7. 数字・〜の直後の「分」→ ふん / ぷん
  if (ch === MINUTE && i > 0) {
    if (prev === WAVE) {
      return { start: i, end: i + 1, reading: "ふん" };
    }
    const numInfo = precedingInteger(text, i);
    if (numInfo) {
      return {
        start: i,
        end: i + 1,
        reading: FUN_DIGITS.includes(numInfo.lastDigit) ? "ふん" : "ぷん",
      };
    }
  }

  return null;
}

/** 辞書の ことばの 単位で 切る（送りがなは 切らない）。ことばの 境目を 見る 所が 使う。 */
function annotateWords(text: string, index: FuriganaIndex): RubySegment[] {
  if (!text) return [];
  if (index.entries.length === 0) return [{ text }];

  const segments: RubySegment[] = [];
  let plainStart = 0;
  let i = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) segments.push({ text: text.slice(plainStart, end) });
  };

  while (i < text.length) {
    const ch = text[i] ?? "";

    // 漢字の位置: まず助数詞・曜日ルール、次に辞書の最長一致
    if (KANJI.test(ch)) {
      const counter = matchCounterAt(text, i, plainStart, index);
      if (counter) {
        flushPlain(counter.start);
        segments.push({ text: text.slice(counter.start, counter.end), reading: counter.reading });
        i = counter.end;
        plainStart = i;
        continue;
      }
      const hit = findEntryAt(text, i, index);
      if (!hit) {
        i += 1;
        continue;
      }
      flushPlain(i);
      segments.push({ text: hit[0], reading: hit[1] });
      i += hit[0].length;
      plainStart = i;
      continue;
    }

    // 漢字でない位置（かな・カタカナ等）: 辞書にその文字で始まる連濁・文脈見出しがあれば引く
    const hit = findEntryAt(text, i, index);
    if (hit) {
      const hitEnd = i + hit[0].length;
      // 安全ガード: 見出し内の最初の漢字位置で、助数詞またはより後ろまで伸びる漢字複合語がある場合は壊さない
      let firstKanjiOffset = -1;
      for (let k = 1; k < hit[0].length; k += 1) {
        if (KANJI.test(hit[0][k] ?? "")) {
          firstKanjiOffset = k;
          break;
        }
      }
      let blocked = false;
      if (firstKanjiOffset > 0) {
        const kanjiPos = i + firstKanjiOffset;
        if (matchCounterAt(text, kanjiPos, plainStart, index)) {
          blocked = true;
        } else {
          const kanjiHit = findEntryAt(text, kanjiPos, index);
          if (kanjiHit && kanjiPos + kanjiHit[0].length > hitEnd) {
            blocked = true;
          }
        }
      }
      if (!blocked) {
        flushPlain(i);
        segments.push({ text: hit[0], reading: hit[1] });
        i = hitEnd;
        plainStart = i;
        continue;
      }
    }

    i += 1;
  }
  flushPlain(text.length);
  return segments;
}

/**
 * **ルビの ついた ことばの 内側**の 位置を 集める。
 *
 * 本文の 辞書の 下線（`DictionaryText`）は、当たった ところで 文字列を 切って
 * 前後を 別々に `RubyText` へ わたす。この とき **ルビの ことばの 途中で 切ると、
 * 切れた 側が 読み辞書に 当たらなく なり 裸の 漢字に なる**——
 * 「お客様」の「様」だけが 辞書に あると、「お客」と「様」に 割れて
 * 「客」の ルビが 消えた（2026-08-31 に 実発生。`hourensou.spec` が 見つけた）。
 *
 * ここが 返す 位置では 切らせない。切ってよいのは ルビの 外か、ことばの 境目だけ。
 */
export function rubyInnerPositions(text: string, index: FuriganaIndex): Set<number> {
  const inner = new Set<number>();
  let at = 0;
  for (const segment of annotateWords(text, index)) {
    if (segment.reading) {
      for (let i = at + 1; i < at + segment.text.length; i += 1) inner.add(i);
    }
    at += segment.text.length;
  }
  return inner;
}

/**
 * 文を「かなだけ」に直す（絵に焼く文字を作るため）。
 * 覆えていない漢字が残るときは `null` を返す。
 */
export function kanaOf(text: string, index: FuriganaIndex): string | null {
  const segments = annotateRuby(text, index);
  const kana = segments.map((s) => s.reading ?? s.text).join("");
  return KANJI.test(kana) ? null : kana;
}

/**
 * 読み辞書で覆えていない漢字を、出てきた順に重複なしで返す。
 * 判定は必ず annotateRuby を通す。
 */
export function uncoveredKanji(text: string, index: FuriganaIndex): string[] {
  const uncovered: string[] = [];
  const seen = new Set<string>();
  for (const segment of annotateRuby(text, index)) {
    if (segment.reading) continue;
    for (const char of segment.text) {
      if (!KANJI.test(char) || seen.has(char)) continue;
      seen.add(char);
      uncovered.push(char);
    }
  }
  return uncovered;
}

/**
 * ステージ/問題データのローカル辞書と、全体で共有する辞書を重ねて索引にする。
 * 同じ表記があればローカル側（後勝ち）を優先する。
 */
export function mergeFuriganaEntries(
  ...sources: (readonly FuriganaEntry[] | undefined)[]
): FuriganaEntry[] {
  const map = new Map<string, string>();
  for (const source of sources) {
    for (const [surface, reading] of source ?? []) map.set(surface, reading);
  }
  return [...map.entries()];
}
