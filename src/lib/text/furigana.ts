/**
 * ルビ合成 — コンテンツはプレーンテキスト＋読み辞書で持ち、表示時にここが合成する
 * （AGENTS.md 規律2 / 設計03 §1.3-2）。
 *
 * 旧アプリはデータに `{漢字|ふりがな}` を手書きし、それを innerHTML に流していた。
 * そのため「表示用ルビつきテキスト」と「判定用プレーンテキスト」の二重管理が起き、
 * 読みの取り違えが頻発した。ここでは:
 *   - データは常にプレーン（スキーマの plainText が HTML を弾く）
 *   - 読みは辞書（[表記, よみ] の配列）に集約し、複合語を優先（最長一致）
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

/** 「か月」の数え方（か・ヶ・ヵ・カ・ケ の後の「月」）。 */
const MONTH = "\u6708";
const GETSU = "\u3052\u3064";
const COUNTER_KA = "\u304b\u30f6\u30f5\u30ab\u30b1";

/** \u300c\u301c\u5206\u300d\u306e\u300c\u5206\u300d\u3002\u6570\u5b57\u306e \u3042\u3068\u306f\u300c\u3075\u3093\u300d\uff081\u306e\u4f4d\u304c 2\u30fb5\u30fb7\u30fb9\uff09\u304b\u300c\u3077\u3093\u300d\uff08\u305d\u308c\u4ee5\u5916\u300210\u5206 \u306f \u3058\u3085\u3063\u3077\u3093\uff09\u3002 */
const MINUTE = "\u5206";
const DIGITS = "0123456789\uff10\uff11\uff12\uff13\uff14\uff15\uff16\uff17\uff18\uff19";
const FUN_DIGITS = [2, 5, 7, 9];
const WAVE = "\u301c";

/**
 * 「4日」の ような 日の 数え方。数字の あとの「日」が とく別な 読みの ときは、数字ごと ルビを つける（4日 → よっか）。
 * それ以外（1日・11日 など）は 辞書の「日（にち）」の まま（1日 は「ついたち」と「いちにち」が ある ので 決めない）。
 */
const DAY = "\u65e5";
const DAY_READINGS: Record<number, string> = {
  2: "\u3075\u3064\u304b",
  3: "\u307f\u3063\u304b",
  4: "\u3088\u3063\u304b",
  5: "\u3044\u3064\u304b",
  6: "\u3080\u3044\u304b",
  7: "\u306a\u306e\u304b",
  8: "\u3088\u3046\u304b",
  9: "\u3053\u3053\u306e\u304b",
  10: "\u3068\u304a\u304b",
  14: "\u3058\u3085\u3046\u3088\u3063\u304b",
  20: "\u306f\u3064\u304b",
  24: "\u306b\u3058\u3085\u3046\u3088\u3063\u304b",
};

/**
 * 日付の あとの（ ）の 中の 曜日 1字（「4月20日（火）」の「火」は「か」）。
 * 辞書は 漢字から 始まる 表記しか 持てず、「（火）」を 見出しに できないので、ここで 決める。
 */
const WEEKDAY_READING: Record<string, string> = {
  "\u6708": "\u3052\u3064",
  "\u706b": "\u304b",
  "\u6c34": "\u3059\u3044",
  "\u6728": "\u3082\u304f",
  "\u91d1": "\u304d\u3093",
  "\u571f": "\u3069",
  "\u65e5": "\u306b\u3061",
};
const PAREN_OPEN = "\uff08(";
const PAREN_CLOSE = "\uff09)";

/**
 * 読み辞書から索引を作る。
 * 複合語を単漢字より先に当てるため、表記の長い順に並べる
 *（「新人」を「新」「人」に割らないための最長一致）。
 */
export function buildFuriganaIndex(entries: readonly FuriganaEntry[] = []): FuriganaIndex {
  const cleaned = entries.filter(
    ([surface, reading]) => surface.length > 0 && reading.length > 0 && KANJI.test(surface),
  );
  const sorted = [...cleaned].sort((a, b) => b[0].length - a[0].length);
  const maxLength = sorted.reduce((max, [surface]) => Math.max(max, surface.length), 0);
  return { entries: sorted, maxLength };
}

/**
 * プレーンテキストを、辞書にある表記だけルビつきにしたセグメント列へ分解する。
 * 重なりは起きない（左から最長一致で消費していく）。
 */
export function annotateRuby(text: string, index: FuriganaIndex): RubySegment[] {
  return annotateWords(text, index).flatMap(splitOkurigana);
}

/** かな（ひらがな・カタカナ）1文字。 */
const KANA = /^[\u3041-\u309f\u30a0-\u30ff]$/;

/**
 * 漢字の塊と かなの塊が 交互に 並ぶ 表記（例: 「間に合」＋「まにあ」）を、
 * 読みと 一意に 対応する ときだけ 分割する。あいまいな 場合は 分割しない。
 */
function splitMedialOkurigana(core: string, coreReading: string): RubySegment[] | null {
  const parts: { text: string; isKana: boolean }[] = [];
  for (const ch of core) {
    const isKana = KANA.test(ch);
    const last = parts[parts.length - 1];
    if (last && last.isKana === isKana) last.text += ch;
    else parts.push({ text: ch, isKana });
  }
  if (parts.length < 3 || !parts.some((p) => p.isKana)) return null;

  let found: RubySegment[] | null = null;
  let count = 0;

  const search = (idx: number, pos: number, acc: RubySegment[]): void => {
    if (count > 1) return;
    if (idx === parts.length) {
      if (pos === coreReading.length) {
        count += 1;
        found = [...acc];
      }
      return;
    }
    const part = parts[idx]!;
    if (part.isKana) {
      if (!coreReading.startsWith(part.text, pos)) return;
      acc.push({ text: part.text });
      search(idx + 1, pos + part.text.length, acc);
      acc.pop();
      return;
    }
    // 次の かな 塊が あれば その 位置まで、最後の 塊なら 読みの 終わりまで
    const next = parts[idx + 1];
    if (!next) {
      const r = coreReading.slice(pos);
      if (r.length > 0) {
        acc.push({ text: part.text, reading: r });
        search(idx + 1, coreReading.length, acc);
        acc.pop();
      }
      return;
    }
    let at = coreReading.indexOf(next.text, pos + 1);
    while (at !== -1 && count <= 1) {
      const r = coreReading.slice(pos, at);
      if (r.length > 0) {
        acc.push({ text: part.text, reading: r });
        search(idx + 1, at, acc);
        acc.pop();
      }
      at = coreReading.indexOf(next.text, at + 1);
    }
  };

  search(0, 0, []);
  return count === 1 ? found : null;
}

/**
 * 送りがな（と 前の「お」や 間の「に」など）を ルビの 外に 出す。
 * 「何を（なにを）」→「何（なに）」＋「を」、「間に合（まにあ）」→「間（ま）」＋「に」＋「合（あ）」。
 * ルビが かなの 上に のらない ように する。表記と 読みが 合う ときだけ 切る。
 */
export function splitOkurigana(segment: RubySegment): RubySegment[] {
  const { text, reading } = segment;
  if (!reading) return [segment];
  let head = 0;
  while (head < text.length - 1 && KANA.test(text[head] ?? "") && text[head] === reading[head])
    head += 1;
  let tail = 0;
  while (
    tail < text.length - head - 1 &&
    KANA.test(text[text.length - 1 - tail] ?? "") &&
    text[text.length - 1 - tail] === reading[reading.length - 1 - tail]
  )
    tail += 1;
  const core = text.slice(head, text.length - tail);
  const coreReading = reading.slice(head, reading.length - tail);
  if (!core || !coreReading || !KANJI.test(core)) return [segment];
  const medial = splitMedialOkurigana(core, coreReading);
  if (head === 0 && tail === 0 && !medial) return [segment];
  const out: RubySegment[] = [];
  if (head > 0) out.push({ text: text.slice(0, head) });
  if (medial) out.push(...medial);
  else out.push({ text: core, reading: coreReading });
  if (tail > 0) out.push({ text: text.slice(text.length - tail) });
  return out;
}

/** 「初めての方」と「右の方」、「仕事の時」と「9時」などを区別する。 */
function contextReading(text: string, i: number): string | null {
  const next = text[i + 1] ?? "";
  if (KANJI.test(next)) return null;
  switch (text[i]) {
    case "方":
      if (/(?:初めての|つなぎ) ?$/.test(text.slice(Math.max(0, i - 5), i))) return "かた";
      break;
    case "時":
      if (/(?:の|った|ない) ?$/.test(text.slice(Math.max(0, i - 3), i))) return "とき";
      break;
    case "日":
      if (/[たと] ?$/.test(text.slice(Math.max(0, i - 2), i))) return "ひ";
      if ((i === 0 || text[i - 1] === "、") && /[がを]/.test(next)) return "ひ";
      break;
    case "月":
      if (/(?:の|もらえる) ?$/.test(text.slice(Math.max(0, i - 5), i))) return "つき";
      if (/^月 ?[0-9０-９]+万/.test(text.slice(i, i + 9))) return "つき";
      break;
    case "下":
      if (next === "が" && /上と ?$/.test(text.slice(Math.max(0, i - 3), i))) return "した";
      break;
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
    // 漢字を含まない位置は辞書に当たらないので走査を省く
    if (!KANJI.test(text[i] ?? "")) {
      i += 1;
      continue;
    }
    // 「3か月」「1ヶ月」の「月」は「げつ」（辞書は漢字から始まる表記しか持てないので、ここで決める）
    if (text[i] === MONTH && i > 0 && COUNTER_KA.includes(text[i - 1] ?? "")) {
      flushPlain(i);
      segments.push({ text: MONTH, reading: GETSU });
      i += 1;
      plainStart = i;
      continue;
    }
    // 「（火）」のように（ ）の 中に 1字だけ ある 曜日
    const weekday = WEEKDAY_READING[text[i] ?? ""];
    if (
      weekday &&
      i > 0 &&
      PAREN_OPEN.includes(text[i - 1] ?? "") &&
      PAREN_CLOSE.includes(text[i + 1] ?? "\u0000")
    ) {
      flushPlain(i);
      segments.push({ text: text[i]!, reading: weekday });
      i += 1;
      plainStart = i;
      continue;
    }
    // 「15分」「30分」の「分」は「ふん・ぷん」（辞書の「分」は「ぶん」なので、数字の あとだけ ここで 決める）
    if (text[i] === MINUTE && i > 0) {
      const prev = text[i - 1] ?? "";
      // 「〜分」（数が 決まって いない 形）は「ふん」と 読む
      const digit = prev === WAVE ? 5 : DIGITS.indexOf(prev) % 10;
      if (digit >= 0) {
        flushPlain(i);
        segments.push({ text: MINUTE, reading: FUN_DIGITS.includes(digit) ? "ふん" : "ぷん" });
        i += 1;
        plainStart = i;
        continue;
      }
    }
    if (text[i] === DAY && i > 0 && DIGITS.includes(text[i - 1] ?? "")) {
      let start = i;
      while (start > 0 && DIGITS.includes(text[start - 1] ?? "")) start -= 1;
      const num = Number([...text.slice(start, i)].map((c) => DIGITS.indexOf(c) % 10).join(""));
      const reading = DAY_READINGS[num];
      if (reading && start >= plainStart && text[start - 1] !== ".") {
        flushPlain(start);
        segments.push({ text: text.slice(start, i + 1), reading });
        i += 1;
        plainStart = i;
        continue;
      }
    }
    // 数を 入れる 欄の すぐ あとの「人まで」（数字は 欄の 中に ある）
    if (i === 0 && text.startsWith("人まで")) {
      segments.push({ text: "人", reading: "にん" });
      i = 1;
      plainStart = 1;
      continue;
    }
    // 人数は下1桁だけで決めない。11人・12人は「にん」、1人・2人・4人だけが特別な読み（ひとり・ふたり・よにん）。
    // 数字も <ruby> の親文字に含め、数字と「ひとり」を二重に読ませない。
    if (text[i] === "人" && i > 0 && DIGITS.includes(text[i - 1] ?? "")) {
      const prev = i - 1;
      const oneOrTwo = DIGITS.indexOf(text[prev]!) % 10;
      const solitary =
        prev >= plainStart &&
        !/[0-9０-９.,．，]/.test(text[prev - 1] ?? "") &&
        (oneOrTwo === 1 || oneOrTwo === 2 || oneOrTwo === 4);
      const start = solitary ? prev : i;
      flushPlain(start);
      segments.push({
        text: text.slice(start, i + 1),
        reading: solitary
          ? oneOrTwo === 1
            ? "ひとり"
            : oneOrTwo === 2
              ? "ふたり"
              : "よにん"
          : "にん",
      });
      i += 1;
      plainStart = i;
      continue;
    }
    // 「7月に」「12月に」の「月」は「がつ」（辞書の「月に」＝つきに は「卵が 月に 見えます」用なので、数字の直後だけここで 決める）
    if (
      text[i] === MONTH &&
      i > 0 &&
      /[0-9０-９〇]/.test(text[i - 1] ?? "") &&
      text[i + 1] === "に"
    ) {
      flushPlain(i);
      segments.push({ text: MONTH, reading: "がつ" });
      i += 1;
      plainStart = i;
      continue;
    }
    // 初級教材で頻出する文脈だけを扱う。時刻・時間、日付、月末等の複合語は辞書に任せる。
    const inContext = contextReading(text, i);
    if (inContext) {
      flushPlain(i);
      segments.push({ text: text[i]!, reading: inContext });
      i += 1;
      plainStart = i;
      continue;
    }
    // 前の かな・数字で 読みが 変わる 連濁・助数詞（辞書は 漢字から 始まる 形しか 持てないため、ここで 決める）
    const prefixReading =
      text[i] === "箱" && (text.endsWith("げた", i) || text.endsWith("ごみ", i))
        ? "ばこ"
        : text[i] === "方" && text.endsWith("やり", i)
          ? "かた"
          : text[i] === "中" && text.endsWith("じゅんび", i)
            ? "ちゅう"
            : text[i] === "袋" && (text.endsWith("レジ", i) || text.endsWith("ごみ", i))
              ? "ぶくろ"
              : text[i] === "口" && (text.endsWith("のりかえ", i) || text.endsWith("ねこ", i))
                ? "ぐち"
                : text[i] === "時" && (text.endsWith("いい ", i) || text.endsWith("いい", i))
                  ? "とき"
                  : text[i] === "日" &&
                      (text.endsWith("な ", i) ||
                        text.endsWith("な", i) ||
                        text.endsWith("の ", i) ||
                        text.endsWith("の", i) ||
                        text.endsWith("い ", i) ||
                        text.endsWith("い", i) ||
                        // 「会う 日」「来る 日」「行く 日」（動詞の あとの 日は ひ）
                        /[うるくすつむぶぐ] ?$/.test(text.slice(Math.max(0, i - 2), i)) ||
                        // 欄の 名前の「日」・「名前・日・人数」（曜日の ならび「土・日」は にち）
                        (/(^|[^月火水木金土][・、]|「|[^月火水木金土]、 ?)$/.test(
                          text.slice(0, i),
                        ) &&
                          !/^[・、〜～]?[月火水木金土]/.test(text.slice(i + 1)))) &&
                      !KANJI.test(text[i + 1] ?? "")
                    ? "ひ"
                    : text[i] === "人" &&
                        i > 0 &&
                        // 3〜9人・10人・100人・11人（1人・2人は ひとり・ふたり）
                        (/[03-9０３-９]/.test(text[i - 1] ?? "") ||
                          (/[12１２]/.test(text[i - 1] ?? "") &&
                            /[0-9０-９]/.test(text[i - 2] ?? "")))
                      ? "にん"
                      : null;
    if (prefixReading) {
      flushPlain(i);
      segments.push({ text: text[i]!, reading: prefixReading });
      i += 1;
      plainStart = i;
      continue;
    }
    const hit = index.entries.find(
      ([surface]) =>
        surface.length <= index.maxLength && text.startsWith(surface, i) && surface.length > 0,
    );
    if (!hit) {
      i += 1;
      continue;
    }
    flushPlain(i);
    segments.push({ text: hit[0], reading: hit[1] });
    i += hit[0].length;
    plainStart = i;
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
 *
 * ## なぜ機械変換なのか
 * まんがのセリフを**絵の中に描かせる**モードでは、描く文字列を誰かが決める必要がある。
 * AIに書かせると、絵に焼いた文字とデータのセリフがずれる余地が生まれ、
 * ずれると「セリフを直したのに古い字の絵が公開され続ける」ことになる。
 * 読み辞書からの機械変換にすれば、**セリフが正・絵は写し**という一方向になる。
 *
 * ## なぜ漢字を残さないのか
 * 絵に焼いた漢字にはふりがなを振れない（画像生成でルビは崩れる。実例ゼロ）。
 * 読めない漢字が1つあると学習者はそこで止まる（規律2）。
 * だから焼く文字からは漢字を消す——**かなにすれば全員が読める**。
 *
 * 覆えていない漢字が残るときは `null` を返す。空文字や漢字混じりを返すと、
 * そのまま絵に焼かれてしまう。呼ぶ側に「まだ焼けない」と伝えるほうが安全。
 */
export function kanaOf(text: string, index: FuriganaIndex): string | null {
  const segments = annotateRuby(text, index);
  const kana = segments.map((s) => s.reading ?? s.text).join("");
  return KANJI.test(kana) ? null : kana;
}

/**
 * 読み辞書で覆えていない漢字を、出てきた順に重複なしで返す。
 *
 * 判定は必ず annotateRuby を通す。走査規則をここで書き直すと、「検査は通るのに
 * 画面ではルビが付かない」というズレが生まれ、学習者だけが裸の漢字に出くわす。
 * 最長一致・重なりの扱い・打ち切り条件はすべて annotateRuby が正で、
 * ここは「ルビの付かなかった断片に漢字が残っているか」だけを見る。
 */
export function uncoveredKanji(text: string, index: FuriganaIndex): string[] {
  const uncovered: string[] = [];
  const seen = new Set<string>();
  for (const segment of annotateRuby(text, index)) {
    // reading があればその断片は辞書に当たっている＝画面でルビが付く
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
