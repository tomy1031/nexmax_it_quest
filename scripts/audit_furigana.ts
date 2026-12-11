/**
 * アプリ全体のふりがなミスをまとめて調べる総合監査スクリプト（npm run audit:furigana）。
 *
 * 画面で実際に使われる annotateRuby() の結果を直接検査する（speakText を通さない）。
 *
 * 検査する 4 つの観点:
 *  1. 助数詞（数字＋漢字）に不自然な訓読みが付いていないかの構造検査
 *  2. 画面のふりがな vs content/speak.json（声の読み）の食い違い（最長一致で正確に照合）
 *  3. 画面のふりがな vs kuromoji（形態素解析）の文脈読みの食い違い
 *     （kuromoji 側の誤読など確認済みの読みは content/furigana-audit-ok.json で管理）
 *  4. 漢字連続（熟語）の中で単漢字フォールバックが起きていないかの検査（新規パターン監視）
 *
 * オプション:
 *  --all        確認済み（furigana-audit-ok.json）も含めて全件表示
 *  --counters   アプリ全体に出現する「数字＋漢字」の実際のふりがな一覧を表示
 *  --query=語   指定した語を含む全文の実際のふりがな表示を一覧出力（例: --query=2人）
 *  --json       機械処理向けに JSON で出力
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import kuromoji from "kuromoji";
import {
  annotateRuby,
  buildFuriganaIndex,
  KANJI,
  mergeFuriganaEntries,
  type FuriganaEntry,
  type FuriganaIndex,
  type RubySegment,
} from "../src/lib/text/furigana";
import { collectAllTexts, type CollectedText } from "./lib/collect_texts";

const ROOT = join(import.meta.dirname, "..");

const args = new Set(process.argv.slice(2));
const showAll = args.has("--all");
const showCounters = args.has("--counters");
const asJson = args.has("--json");
const queryArg = process.argv
  .slice(2)
  .find((a) => a.startsWith("--query="))
  ?.slice(8);

export interface AuditOkFile {
  $comment?: string;
  /**
   * 確認済みの kuromoji 差分（kuromoji 側の誤読や意図的な読み分け）。
   * surface が文に含まれ、actual（画面の読み）と kuromoji の差分が一致すれば確認済みとみなす。
   */
  okDiffs?: {
    actual: string;
    kuromoji: string;
    surface?: string;
    reason: string;
  }[];
  /**
   * 特定の箇所（where の完全一致または前方一致）の確認済み例外。
   */
  okLocations?: {
    where: string;
    reason: string;
  }[];
  /**
   * speak.json と画面のふりがなが意図的に異なる項目（例: 〇〇→まるまる 等）。
   */
  okSpeakDiffs?: {
    surface: string;
    reason: string;
  }[];
  /**
   * 漢字連続の中で単漢字に割れても読みが正しいことを確認済みのパターン（例: "番号[ばんごう]+札[ふだ]"）。
   */
  okCompoundSplits?: string[];
}

const furiganaJson = JSON.parse(readFileSync(join(ROOT, "content/furigana.json"), "utf8")) as {
  entries: FuriganaEntry[];
};
const uiJson = (
  JSON.parse(readFileSync(join(ROOT, "content/ui.json"), "utf8")) as {
    text: Record<string, string>;
  }
).text;
const speakJson = JSON.parse(readFileSync(join(ROOT, "content/speak.json"), "utf8")) as {
  readings: [string, string][];
};

const okPath = join(ROOT, "content/furigana-audit-ok.json");
const auditOk: AuditOkFile = existsSync(okPath)
  ? (JSON.parse(readFileSync(okPath, "utf8")) as AuditOkFile)
  : {};

const teacherName = uiJson["default.teacherName"] ?? "冨永";
const teacherReading = uiJson["default.teacherReading"] ?? "とみなが";

const baseEntries: FuriganaEntry[] = [...furiganaJson.entries, [teacherName, teacherReading]];
const baseIndex = buildFuriganaIndex(baseEntries);

const ownCache = new WeakMap<readonly FuriganaEntry[], FuriganaIndex>();
function indexFor(item: CollectedText): FuriganaIndex {
  if (!item.ownFurigana?.length) return baseIndex;
  const cached = ownCache.get(item.ownFurigana);
  if (cached) return cached;
  const idx =
    item.kind === "quest"
      ? buildFuriganaIndex([...item.ownFurigana, ...baseEntries])
      : buildFuriganaIndex(mergeFuriganaEntries(baseEntries, item.ownFurigana));
  ownCache.set(item.ownFurigana, idx);
  return idx;
}

const toHira = (s: string) =>
  s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const toAsciiDigits = (s: string) =>
  s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const stripPunct = (s: string) =>
  toHira(toAsciiDigits(s)).replace(
    /[、。！？「」『』（）()・…\s,.!?ー〜\-―−:：/／①②③④⑤⑥⑦⑧⑨⑩★☆※■□●○◯〇▲△▼▽◆◇▶▷◀◁→←↑↓↔⇒＋+＝=％%#＆&@＠_＿"'`~|｜\\]/g,
    "",
  );

const normPhonetic = (s: string) =>
  s
    .replace(/は/g, "わ")
    .replace(/へ/g, "え")
    .replace(/を/g, "お")
    .replace(/づ/g, "ず")
    .replace(/ぢ/g, "じ")
    .replace(/にっぽん/g, "にほん");

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function formatSegments(segs: readonly RubySegment[]): string {
  return segs.map((s) => (s.reading ? `${s.text}[${s.reading}]` : s.text)).join("");
}

function segmentsToKana(segs: readonly RubySegment[]): string {
  return segs.map((s) => s.reading ?? s.text).join("");
}

/** テキスト範囲 [pos, end) に対応する画面ふりがなの読みを正確に切り出す。 */
function sliceSegmentsKana(
  segs: readonly RubySegment[],
  pos: number,
  end: number,
): { kana: string; rendered: string } {
  let cur = 0;
  const kanaParts: string[] = [];
  const renderParts: string[] = [];
  for (const s of segs) {
    const sEnd = cur + s.text.length;
    if (sEnd > pos && cur < end) {
      if (!s.reading) {
        const sub = s.text.slice(Math.max(0, pos - cur), Math.min(s.text.length, end - cur));
        kanaParts.push(sub);
        renderParts.push(sub);
      } else {
        kanaParts.push(s.reading);
        renderParts.push(`${s.text}[${s.reading}]`);
      }
    }
    cur = sEnd;
  }
  return { kana: kanaParts.join(""), rendered: renderParts.join("") };
}

/** 数字を含む画面の読み（例: "30ぷん"）とひらがな展開された読み（例: "さんじゅっぷん"）を比較する。 */
function matchesWithDigits(screenKana: string, targetKana: string): boolean {
  const a = normPhonetic(stripPunct(screenKana));
  const b = normPhonetic(stripPunct(targetKana));
  if (a === b) return true;
  if (!/[0-9]/.test(a)) return false;
  // 数字の並びを日本語の数字読み（ひらがな1文字以上）または同じ数字にマッチするパターンへ変換
  const digitWord: Record<string, string> = {
    "0": "(ぜろ|れい|まる|0)",
    "1": "(いち|いっ|ひと|1)",
    "2": "(に|ふた|2)",
    "3": "(さん|み|3)",
    "4": "(よん|し|よ|4)",
    "5": "(ご|いつ|5)",
    "6": "(ろく|ろっ|6)",
    "7": "(なな|しち|7)",
    "8": "(わち|わっ|8)",
    "9": "(きゅう|く|9)",
    "10": "(じゅう|じゅっ|10)",
    "12": "(じゅうに|12)",
    "15": "(じゅうご|15)",
    "20": "(にじゅう|にじゅっ|20)",
    "30": "(さんじゅう|さんじゅっ|30)",
    "100": "(わゃく|ひゃく|100)",
    "300": "(さんびゃく|300)",
  };
  const pattern = a.replace(/[0-9]+/g, (num) => digitWord[num] ?? `[ぁ-ゖ0-9]+`);
  return new RegExp(`^${pattern}$`).test(b);
}

/** テンプレート変数を画面と同じ形に埋める。 */
function fillPlaceholders(text: string): string {
  return text
    .replaceAll("%nickname%", "ソク")
    .replaceAll("%name%", "ソク")
    .replaceAll("%teacher%", teacherName)
    .replaceAll("%date%", "4月1日")
    .replaceAll("%food%", "からあげ定食")
    .replaceAll("%item%", "おにぎり")
    .replaceAll("%price%", "150")
    .replaceAll("%senpai%", "ヘンディ")
    .replaceAll("%hours%", "1")
    .replaceAll("%heard%", "おはようございます")
    .replaceAll("%who%", "ヘンディさん")
    .replaceAll("%what%", "打ち合わせ")
    .replaceAll("%n%", "3")
    .replaceAll("%count%", "3")
    .replaceAll("%total%", "5")
    .replaceAll("%done%", "2")
    .replaceAll("%stage%", "ステージ1")
    .replaceAll("%station%", "阿波座")
    .replaceAll("%line%", "中央線")
    .replaceAll("%word%", "確認")
    .replaceAll("%month%", "4")
    .replaceAll("%day%", "1")
    .replaceAll("%year%", "2027")
    .replaceAll("%num%", "2")
    .replace(/%[a-zA-Z0-9_]+%/g, "3");
}

/** 分かち書きの空白だけ詰める（kuromoji・speak.json が単語を分断しないように）。 */
function collapseSpacesForJp(text: string): string {
  return text.replace(/\s+/g, (m, offset: number, whole: string) => {
    const before = whole[offset - 1] ?? "";
    const after = whole[offset + m.length] ?? "";
    return /[A-Za-z0-9]/.test(before) && /[A-Za-z0-9]/.test(after) ? " " : "";
  });
}

/** 2つの文字列の異なる中央部分（最小の差分）を切り出す。 */
function diffCore(a: string, b: string): { aDiff: string; bDiff: string } {
  let start = 0;
  const minLen = Math.min(a.length, b.length);
  while (start < minLen && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  return { aDiff: a.slice(start, endA), bDiff: b.slice(start, endB) };
}

const { texts, unhandledFiles } = collectAllTexts(ROOT);

// ── --query モード ──
if (queryArg) {
  const hits: { where: string; rendered: string }[] = [];
  for (const item of texts) {
    if (!item.text.includes(queryArg)) continue;
    const segs = annotateRuby(fillPlaceholders(item.text), indexFor(item));
    hits.push({ where: item.where, rendered: formatSegments(segs) });
  }
  console.log(`"${queryArg}" を含む文: ${hits.length} 件`);
  for (const h of hits) console.log(`  [${h.where}] ${h.rendered}`);
  process.exit(0);
}

// ── --counters モード ──
if (showCounters) {
  const map = new Map<string, { rendered: string; count: number; sample: string }>();
  const re = /[0-9０-９]+[㐀-鿿々]+/g;
  for (const item of texts) {
    const filled = fillPlaceholders(item.text);
    const idx = indexFor(item);
    const segs = annotateRuby(filled, idx);
    let m: RegExpExecArray | null;
    while ((m = re.exec(filled)) !== null) {
      const token = m[0];
      const { rendered } = sliceSegmentsKana(segs, m.index, m.index + token.length);
      const key = `${token} => ${rendered}`;
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { rendered, count: 1, sample: `${item.where}: ${filled}` });
    }
  }
  const sorted = [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  console.log(`数字＋漢字のパターン: ${sorted.length} 種`);
  for (const [k, v] of sorted) {
    console.log(`  (${String(v.count).padStart(3)}回) ${k}   例: ${v.sample.slice(0, 70)}`);
  }
  process.exit(0);
}

// ── kuromoji 初期化 ──
const tokenizer = await new Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>>((res, rej) =>
  kuromoji
    .builder({ dicPath: join(ROOT, "node_modules/kuromoji/dict") })
    .build((e, tok) => (e ? rej(e) : res(tok))),
);

// ── speak.json の最長一致正規表現（speakText と同じ優先順） ──
const okSpeakSet = new Set((auditOk.okSpeakDiffs ?? []).map((x) => x.surface));
const speakMap = new Map<string, string>();
for (const [surface, reading] of speakJson.readings) {
  const cleanS = surface.replace(/\s+/g, "");
  if (cleanS && reading) speakMap.set(cleanS, reading);
}
const speakKeys = [...speakMap.keys()].sort((a, b) => b.length - a.length);
const speakRegex = speakKeys.length > 0 ? new RegExp(speakKeys.map(escapeRe).join("|"), "g") : null;

interface SpeakMismatch {
  where: string;
  surface: string;
  speakReading: string;
  screenRendered: string;
  text: string;
}
const speakMismatches: SpeakMismatch[] = [];

interface KuroMismatch {
  where: string;
  kind: CollectedText["kind"];
  text: string;
  rendered: string;
  actualDiff: string;
  kuroDiff: string;
  ok: boolean;
}
const kuroMismatches: KuroMismatch[] = [];

interface CounterIssue {
  where: string;
  token: string;
  rendered: string;
  reason: string;
  text: string;
}
const counterIssues: CounterIssue[] = [];

interface CompoundSplitIssue {
  where: string;
  span: string;
  text: string;
}
const compoundSplitIssues: CompoundSplitIssue[] = [];
const okCompoundSplits = new Set(auditOk.okCompoundSplits ?? []);

const SUSPICIOUS_COUNTER_READINGS: Record<string, Set<string>> = {
  人: new Set(["ひと"]),
  分: new Set(["ぶん", "わ", "わか"]),
  日: new Set(["ひ"]),
  月: new Set(["つき"]),
  時: new Set(["とき"]),
  年: new Set(["とし"]),
  回: new Set(["まわ"]),
  階: new Set(["きざはし"]),
  枚: new Set(["ひら"]),
  杯: new Set(["さかずき"]),
};

function isAllConfirmed(
  where: string,
  compactText: string,
  actualKana: string,
  kuroKana: string,
): boolean {
  for (const loc of auditOk.okLocations ?? []) {
    if (where === loc.where || where.startsWith(loc.where)) return true;
  }
  const a = normPhonetic(actualKana);
  const b = normPhonetic(kuroKana);
  if (a === b) return true;

  // この文に出現する確認済みルールだけを集める（空白詰めテキストで照合）
  const activeRules: { ra: string; rb: string }[] = [];
  for (const rule of auditOk.okDiffs ?? []) {
    if (rule.surface && !compactText.includes(rule.surface.replace(/\s+/g, ""))) continue;
    const ra = normPhonetic(stripPunct(rule.actual));
    const rb = normPhonetic(stripPunct(rule.kuromoji));
    if (ra || rb) activeRules.push({ ra, rb });
  }
  if (activeRules.length === 0) return false;

  // 左から 1文字ずつ一致を進めるか、確認済みルール (ra, rb) を消費して最後まで到達できるか判定
  const memo = new Map<string, boolean>();
  const dfs = (ia: number, ib: number): boolean => {
    if (ia === a.length && ib === b.length) return true;
    const key = `${ia}:${ib}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    // 確認済みルールを先に試す（共通接頭辞を持つルール: 例 なん→なに、かぜぐすり→かぜやく 等に対応）
    for (const { ra, rb } of activeRules) {
      if (a.startsWith(ra, ia) && b.startsWith(rb, ib)) {
        if (dfs(ia + ra.length, ib + rb.length)) {
          memo.set(key, true);
          return true;
        }
      }
    }
    if (ia < a.length && ib < b.length && a[ia] === b[ib]) {
      const ok = dfs(ia + 1, ib + 1);
      memo.set(key, ok);
      return ok;
    }
    memo.set(key, false);
    return false;
  };
  return dfs(0, 0);
}

// ── 全文スキャン ──
for (const item of texts) {
  if (!KANJI.test(item.text)) continue;
  const filled = fillPlaceholders(item.text);
  const idx = indexFor(item);
  const segs = annotateRuby(filled, idx);
  const rendered = formatSegments(segs);
  const actualKana = stripPunct(segmentsToKana(segs));

  // (1) 助数詞の不自然な訓読みチェック
  for (let si = 0; si < segs.length; si += 1) {
    const seg = segs[si]!;
    const prev = segs[si - 1];
    if (!seg.reading) continue;
    if (prev && !prev.reading && /[0-9０-９]$/.test(prev.text)) {
      const firstChar = seg.text[0] ?? "";
      const badSet = SUSPICIOUS_COUNTER_READINGS[firstChar];
      if (badSet && seg.text.length === 1 && badSet.has(seg.reading)) {
        const numMatch = prev.text.match(/[0-9０-９]+$/);
        const token = `${numMatch?.[0] ?? ""}${seg.text}`;
        counterIssues.push({
          where: item.where,
          token,
          rendered: `${numMatch?.[0] ?? ""}${seg.text}[${seg.reading}]`,
          reason: `数字の直後の「${seg.text}」に訓読み「${seg.reading}」が付いている`,
          text: filled,
        });
      }
    }
  }

  // (2) speak.json との最長一致照合
  const compact = collapseSpacesForJp(filled);
  if (speakRegex) {
    const segsCompact = annotateRuby(compact, idx);
    speakRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = speakRegex.exec(compact)) !== null) {
      const surface = m[0];
      if (!KANJI.test(surface) || okSpeakSet.has(surface)) continue;
      const speakReading = speakMap.get(surface)!;
      const { kana: screenPiece, rendered: screenRendered } = sliceSegmentsKana(
        segsCompact,
        m.index,
        m.index + surface.length,
      );
      if (!matchesWithDigits(screenPiece, speakReading)) {
        // 画面側がより長い複合語（例: お客様[おきゃくさま] の中の「様」、茶道体験[さどうたいけん] の中の「茶道」）の場合、
        // 同じ位置で読みが一致していれば問題なし。仕様[しよう] の「様」のように読みが違う場合は確実にエラーにする。
        const normScreen = normPhonetic(stripPunct(screenPiece));
        const normSpeak = normPhonetic(stripPunct(speakReading));
        const insideLongerSeg = segsCompact.some((seg, idxSeg) => {
          let segStart = 0;
          for (let k = 0; k < idxSeg; k += 1) segStart += segsCompact[k]!.text.length;
          const segEnd = segStart + seg.text.length;
          if (!(seg.reading && segStart <= m!.index && segEnd >= m!.index + surface.length))
            return false;
          if (seg.text.length <= surface.length) return false;
          const normSeg = normPhonetic(stripPunct(seg.reading));
          if (segStart === m!.index && normSeg.startsWith(normSpeak)) return true;
          if (segEnd === m!.index + surface.length && normSeg.endsWith(normSpeak)) return true;
          return false;
        });
        if (!insideLongerSeg && normScreen !== normSpeak) {
          speakMismatches.push({
            where: item.where,
            surface,
            speakReading,
            screenRendered,
            text: filled,
          });
        }
      }
    }
  }

  // (3) kuromoji との文脈読み照合（記号だけのトークンは kuromoji が「たす」「れい」等と読むため surface_form のまま）
  const toks = tokenizer.tokenize(compact);
  const kuroRaw = toks
    .map((t) =>
      t.reading && t.reading !== "*" && /[㐀-鿿々ぁ-ゖァ-ヶA-Za-z0-9]/.test(t.surface_form)
        ? t.reading
        : t.surface_form,
    )
    .join("");
  const kuroKana = stripPunct(kuroRaw);

  if (normPhonetic(actualKana) !== normPhonetic(kuroKana)) {
    const confirmed = isAllConfirmed(item.where, compact, actualKana, kuroKana);
    if (!confirmed || showAll) {
      const { aDiff, bDiff } = diffCore(normPhonetic(actualKana), normPhonetic(kuroKana));
      kuroMismatches.push({
        where: item.where,
        kind: item.kind,
        text: filled,
        rendered,
        actualDiff: aDiff,
        kuroDiff: bDiff,
        ok: confirmed,
      });
    }
  }

  // (4) 漢字連続内での単漢字フォールバック監視（okCompoundSplits が設定されているとき未確認を検出）
  if (auditOk.okCompoundSplits) {
    for (let si = 0; si < segs.length; si += 1) {
      const cur = segs[si]!;
      if (!cur.reading || cur.text.length !== 1 || !KANJI.test(cur.text)) continue;
      const prev = segs[si - 1];
      const next = segs[si + 1];
      const prevIsKanji = prev && KANJI.test(prev.text.slice(-1));
      const nextIsKanji = next && KANJI.test(next.text[0] ?? "");
      if (prevIsKanji || nextIsKanji) {
        let l = si;
        while (l > 0 && KANJI.test(segs[l - 1]!.text.slice(-1))) l -= 1;
        let r = si;
        while (r + 1 < segs.length && KANJI.test(segs[r + 1]!.text[0] ?? "")) r += 1;
        const span = segs
          .slice(l, r + 1)
          .map((s) => `${s.text}[${s.reading ?? ""}]`)
          .join("+");
        if (!okCompoundSplits.has(span)) {
          compoundSplitIssues.push({ where: item.where, span, text: filled });
        }
        si = r;
      }
    }
  }
}

const unconfirmedKuro = kuroMismatches.filter((m) => !m.ok);
const hasProblems =
  unhandledFiles.length > 0 ||
  counterIssues.length > 0 ||
  speakMismatches.length > 0 ||
  unconfirmedKuro.length > 0 ||
  compoundSplitIssues.length > 0;

if (asJson) {
  console.log(
    JSON.stringify(
      {
        totalTexts: texts.length,
        unhandledFiles,
        counterIssues,
        speakMismatches,
        compoundSplitIssues,
        kuroMismatches: showAll ? kuroMismatches : unconfirmedKuro,
      },
      null,
      2,
    ),
  );
  if (hasProblems) process.exitCode = 1;
  process.exit();
}

// ── グルーピング表示 ──
console.log(`=== ふりがな総合監査 ===`);
console.log(`検査した文: ${texts.length} 件`);
if (unhandledFiles.length > 0) {
  console.log(`\n[未登録ファイル] ${unhandledFiles.length} 件:`);
  for (const f of unhandledFiles) console.log(`  - ${f}`);
}

console.log(`\n[1] 助数詞（数字＋漢字）の不自然な読み: ${counterIssues.length} 件`);
{
  const grouped = new Map<string, CounterIssue[]>();
  for (const c of counterIssues) {
    const k = `${c.rendered} (${c.reason})`;
    const arr = grouped.get(k) ?? [];
    arr.push(c);
    grouped.set(k, arr);
  }
  for (const [k, arr] of grouped) {
    console.log(`  • ${k} × ${arr.length}件`);
    for (const sample of arr.slice(0, 3)) console.log(`      [${sample.where}] ${sample.text}`);
  }
}

console.log(`\n[2] 画面ふりがな vs speak.json（声の読み）のズレ: ${speakMismatches.length} 件`);
{
  const grouped = new Map<string, SpeakMismatch[]>();
  for (const m of speakMismatches) {
    const k = `「${m.surface}」 画面=${m.screenRendered} vs 声=${m.speakReading}`;
    const arr = grouped.get(k) ?? [];
    arr.push(m);
    grouped.set(k, arr);
  }
  for (const [k, arr] of grouped) {
    console.log(`  • ${k} × ${arr.length}件`);
    for (const sample of arr.slice(0, 2)) console.log(`      [${sample.where}] ${sample.text}`);
  }
}

console.log(`\n[3] 熟語内の未確認な単漢字割れ: ${compoundSplitIssues.length} 件`);
{
  const grouped = new Map<string, CompoundSplitIssue[]>();
  for (const c of compoundSplitIssues) {
    const arr = grouped.get(c.span) ?? [];
    arr.push(c);
    grouped.set(c.span, arr);
  }
  for (const [span, arr] of grouped) {
    console.log(
      `  • (${String(arr.length).padStart(3)}件) ${span}   例: [${arr[0]!.where}] ${arr[0]!.text.slice(0, 60)}`,
    );
  }
}

const listToPrint = showAll ? kuroMismatches : unconfirmedKuro;
console.log(
  `\n[4] 画面ふりがな vs kuromoji（文脈読み）の未確認ズレ: ${unconfirmedKuro.length} 件` +
    (showAll ? `（全 ${kuroMismatches.length} 件を表示）` : ""),
);
{
  const grouped = new Map<string, KuroMismatch[]>();
  for (const m of listToPrint) {
    const k = `画面「${m.actualDiff}」 vs kuromoji「${m.kuroDiff}」`;
    const arr = grouped.get(k) ?? [];
    arr.push(m);
    grouped.set(k, arr);
  }
  const sorted = [...grouped.entries()].sort((a, b) => b[1].length - a[1].length);
  if (sorted.length > 0) console.log(`  （ユニークな差分パターン: ${sorted.length} 種）`);
  for (const [k, arr] of sorted) {
    const sample = arr[0]!;
    console.log(`  • (${String(arr.length).padStart(3)}件) ${k}`);
    console.log(`      例 [${sample.where}] ${sample.rendered}`);
  }
}

if (hasProblems) process.exitCode = 1;
