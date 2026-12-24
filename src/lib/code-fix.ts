import type { DiffLine, MyPull } from "@/content/schema";

/**
 * 自分で 打って 直した コード（レビューの「定数に して ください」。docs/design/09_チケットと朝礼.md §10-6）の 見かた。
 * **コードは 動かさない**（eval・Function は 使わない）。文字を 部品（トークン）に 分けて、もとの コードと くらべるだけ。
 * 空白・改行・引用符・セミコロンの ちがいは 見ない。
 */

export type CodeMiss =
  /** 全角の 文字・記号が ある。 */
  | "zenkaku"
  /** 数字が そのまま（定数が まだ 無い）。 */
  | "same"
  /** 使った 名前が どこにも 無い。 */
  | "undefined"
  /** const が 無い・let や var。 */
  | "keyword"
  /** 定数の 数字が ちがう。 */
  | "value"
  /** もう ある 名前・1文字だけ・数字の 名前。 */
  | "taken"
  | "name"
  /** 作った だけで、使って いない。 */
  | "unused"
  /** 使う 所より 下で 作って いる。 */
  | "order"
  /** ほかの 所が 変わった。 */
  | "other"
  /** 定数に 直した 所は あるが、同じ 数字が まだ 残って いる。 */
  | "rest";

export interface CodeVerdict {
  ok: boolean;
  miss?: CodeMiss;
  /** other の とき、はじめに ちがう 行（1から）。rest の とき、数字が 残って いる 行。 */
  line?: number;
  /** ok の とき、定数を 使った 行（1から）。 */
  useLine?: number;
}

interface Token {
  text: string;
  line: number;
}

const TOKEN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|\n|[ \t\r]+|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\d[\w.]*|[A-Za-z_$][\w$]*|===|!==|=>|==|!=|<=|>=|&&|\|\||\+\+|--|[\s\S]/g;

/** コードを 部品に 分ける（空白・コメント・セミコロンは 捨てる。引用符は 1つの 形に そろえる）。 */
export function codeTokens(source: string): Token[] {
  const out: Token[] = [];
  let line = 1;
  for (const [raw] of source.matchAll(TOKEN)) {
    const at = line;
    line += raw.split("\n").length - 1;
    if (/^\s/.test(raw) || raw.startsWith("//") || raw.startsWith("/*") || raw === ";") continue;
    const quoted = raw.length > 1 && /^["'`]/.test(raw);
    out.push({ text: quoted ? `"${raw.slice(1, -1)}"` : raw, line: at });
  }
  return out;
}

const isName = (s: string | undefined) => Boolean(s && /^[A-Za-z_$][\w$]*$/.test(s));
const RESERVED = new Set(
  "const let var function return if else for while do true false null undefined new class this typeof in of switch case break continue default import export delete void try catch throw static await yield enum super".split(
    " ",
  ),
);

/**
 * 同じ 意味の 書き方を 1つの 形に する:「if (…) { return false; }」と「if (…) return false;」、
 * 「500 < message.length」と「message.length > 500」。
 */
function canonical(tokens: readonly Token[], limit: string): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const text = (k: number) => tokens[i + k]?.text;
    if (text(0) === "{" && out.at(-1)?.text === ")" && text(1) === "return" && text(3) === "}") {
      out.push(tokens[i + 1]!, tokens[i + 2]!);
      i += 3;
      continue;
    }
    if (text(0) === limit && text(1) === "<" && text(3) === "." && isName(text(4))) {
      const at = tokens[i]!.line;
      out.push(tokens[i + 2]!, tokens[i + 3]!, tokens[i + 4]!);
      out.push({ text: ">", line: at }, { text: limit, line: at });
      i += 4;
      continue;
    }
    out.push(tokens[i]!);
  }
  return out;
}

/** return の あとで 改行すると、値が 返らない（自動で ; が 入る）。 */
const brokenReturn = (tokens: readonly Token[]) =>
  tokens.find((x, i) => x.text === "return" && tokens[i + 1] && tokens[i + 1]!.line !== x.line);

/** 数字（value）に 名前を 付けた 定数に 直したか。original は 直す 前の ファイル。 */
export function judgeConstFix(source: string, original: string, value: string): CodeVerdict {
  const no = (miss: CodeMiss, line?: number): CodeVerdict => ({ ok: false, miss, line });
  const bare = source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
  if (/[^\x20-\x7e\s]|\u3000/.test(bare)) return no("zenkaku");
  const tokens = codeTokens(source);
  const base = codeTokens(original);
  const words = tokens.map((x) => x.text);
  const firstDiff = (a: readonly Token[], b: readonly Token[]) =>
    (a.find((x, i) => x.text !== b[i]?.text) ?? a.at(-1))?.line;
  if (words.join(" ") === base.map((x) => x.text).join(" ")) return no("same");

  // もとの コードに 無い「名前 = 数字」を さがす
  const known = new Set(base.map((x) => x.text));
  const at = words.findIndex(
    (w, i) =>
      isName(w) &&
      words[i + 1] === "=" &&
      /^\d/.test(words[i + 2] ?? "") &&
      !(known.has(w) && !["const", "let", "var"].includes(words[i - 1] ?? "")),
  );
  if (at < 0) {
    const unknown = tokens.find(
      (x) => isName(x.text) && !known.has(x.text) && !RESERVED.has(x.text),
    );
    // 数字の 所が 知らない 名前に なって いる（8が 2つ ある ときは、1つだけ 名前に した 場合も）
    const count = (list: readonly string[]) => list.filter((w) => w === value).length;
    if (unknown && count(words) < count(base.map((x) => x.text)))
      return no("undefined", unknown.line);
    return unknown ? no("other", unknown.line) : no("same");
  }
  const name = words[at]!;
  const hasWord = ["const", "let", "var"].includes(words[at - 1] ?? "");
  if (known.has(name)) return no("taken", tokens[at]!.line);
  if (words[at - 1] !== "const") return no("keyword", tokens[at]!.line);
  if (words[at + 2] !== value) return no("value", tokens[at]!.line);
  if (RESERVED.has(name) || name.length < 3 || /\d{2,}|five|hundred|eight/i.test(name))
    return no("name", tokens[at]!.line);

  const rest = tokens.filter((_, i) => i < at - (hasWord ? 1 : 0) || i > at + 2);
  const use = rest.find((x) => x.text === name);
  if (!use) return no("unused", tokens[at]!.line);
  // 使う 所より 上に 作る。下で 作って 動くのは、使う 所が 関数の 中に あって、いちばん 外で 作る ときだけ
  const depth = words.slice(0, at).reduce((n, w) => n + (w === "{" ? 1 : w === "}" ? -1 : 0), 0);
  const inFunction = words.includes("function") || words.includes("=>");
  if ((depth > 0 || !inFunction) && tokens.indexOf(use) < at) return no("order", tokens[at]!.line);
  const broken = brokenReturn(rest);
  if (broken) return no("other", broken.line);
  const mine = canonical(
    rest.map((x) => (x.text === name ? { ...x, text: value } : x)),
    value,
  );
  const want = canonical(base, value);
  if (mine.length !== want.length || mine.some((x, i) => x.text !== want[i]!.text))
    return no("other", firstDiff(mine, want));
  const left = rest.find((x) => x.text === value);
  if (left) return no("rest", left.line);
  return { ok: true, useLine: use.line };
}

/** 直す 前の ファイル（プルリクエストの 今の コード。消した 行は 入れない）。 */
export const fileOf = (lines: readonly DiffLine[]): string =>
  lines
    .filter((l) => l.sign !== "-")
    .map((l) => l.code)
    .join("\n");

/** もとの 行と 新しい 行から、足した・消した 行の 並びを 作る（いちばん 長く 同じ 並びを 残す）。 */
export function diffOf(before: readonly string[], after: readonly string[]): DiffLine[] {
  const same = (i: number, j: number) => before[i]!.trimEnd() === after[j]!.trimEnd();
  const len = Array.from({ length: before.length + 1 }, () =>
    Array<number>(after.length + 1).fill(0),
  );
  for (let i = before.length - 1; i >= 0; i -= 1)
    for (let j = after.length - 1; j >= 0; j -= 1)
      len[i]![j] = same(i, j)
        ? len[i + 1]![j + 1]! + 1
        : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const out: DiffLine[] = [];
  const push = (sign: DiffLine["sign"], code: string) =>
    out.push({ no: out.length + 1, sign, code });
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && same(i, j)) {
      push(" ", after[j]!);
      i += 1;
      j += 1;
    } else if (i < before.length && (j >= after.length || len[i + 1]![j]! >= len[i]![j + 1]!)) {
      push("-", before[i]!);
      i += 1;
    } else {
      push("+", after[j]!);
      j += 1;
    }
  }
  return out;
}

export interface FixedPull {
  diff: DiffLine[];
  /** コメントの id → 直した あとの 行。 */
  lines: Record<string, number>;
}

/** 学生が 打った コードで、直した あとの「変わった 所」と コメントの 行を 作る。作れない ときは データの 形。 */
export function fixedPull(pull: MyPull, source: string | null): FixedPull {
  const data: FixedPull = {
    diff: pull.after,
    lines: Object.fromEntries(pull.comments.map((c) => [c.id, c.afterLine])),
  };
  if (source === null) return data;
  const verdict = judgeConstFix(source, fileOf(pull.before), pull.fix.value);
  if (!verdict.ok) return data;
  const rows = source.replace(/\s+$/, "").split("\n");
  const old = pull.before.filter((l) => l.sign !== "+").map((l) => l.code);
  const diff = diffOf(old, rows);
  /** ファイルの 行の 番号 → 変わった 所の 並びの 番号。 */
  const rowNo = diff.filter((l) => l.sign !== "-").map((l) => l.no);
  const squeeze = (s: string) =>
    codeTokens(s)
      .map((x) => x.text)
      .join(" ");
  const lines: Record<string, number> = {};
  for (const c of pull.comments) {
    const target = squeeze(pull.before.find((l) => l.no === c.line)!.code);
    const row =
      c.kind === "change" ? verdict.useLine! - 1 : rows.findIndex((r) => squeeze(r) === target);
    if (row < 0) return data;
    lines[c.id] = rowNo[row]!;
  }
  return { diff, lines };
}
