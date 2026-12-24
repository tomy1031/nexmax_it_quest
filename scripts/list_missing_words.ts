/**
 * ことばの 助け（content/words.json）に まだ 無い 言葉を、教材に 出てくる 回数の 多い 順に 出す
 *（npm run words:missing。docs/design/04_ことばと読む補助.md §16）。
 *
 * - 学生が 読む 文は lint:content と 同じ 集め方で 集める（lint_content.ts に --texts を 付けて 動かす）。
 *   ライブラリ（content/library/）の 記事・まんが・クエストは、ここで 足す。
 * - 画面と 同じ さがし方（src/lib/gloss.ts の findGloss）で もう 押せる 所は 数えない。
 * - 名詞・動詞・形容詞・副詞だけを 出す。となり合う 名詞は 1つに つなげる（「要件」＋「定義」→「要件定義」）。
 * - **そのまま 足さない。** 切り方を まちがえる ことが あるので、使われて いる 文を 見て 1つずつ 決める。
 *
 * 使い方:
 *   npm run words:missing                     # 3回 以上 出る 言葉
 *   npm run words:missing -- --min 1 --top 500
 *   npm run words:missing -- --only stages/    # 名前に この 字が ある ファイルだけ
 *   npm run words:missing -- --json > missing.json
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import kuromoji from "kuromoji";
import { findGloss } from "../src/lib/gloss";

const ROOT = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const MIN = Number(option("--min", "3"));
const TOP = Number(option("--top", "300"));
const ONLY = option("--only", "");

// ── 学生が 読む 文 ──
const dir = mkdtempSync(join(tmpdir(), "missing-words-"));
const out = join(dir, "texts.json");
let texts: { where: string; text: string }[];
try {
  execFileSync(
    process.execPath,
    ["--import", "tsx", join(ROOT, "scripts/lint_content.ts"), "--texts", out],
    { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] },
  );
  texts = JSON.parse(readFileSync(out, "utf8")) as { where: string; text: string }[];
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// ライブラリの 記事・まんが・クエストは、読み方を 自分で 持つので 上の 集め方に 入らない。ここで 足す
const NOT_TEXT = new Set(["furigana", "id", "kind", "art", "src", "img", "image", "alt", "aria"]);
const collect = (value: unknown, where: string): void => {
  if (typeof value === "string") {
    if (/[ぁ-ゖァ-ヺ㐀-鿿]/.test(value))
      texts.push({ where, text: value.replace(/<[^>]*>/g, " ") });
  } else if (Array.isArray(value)) value.forEach((v) => collect(v, where));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) if (!NOT_TEXT.has(k)) collect(v, where);
};
for (const kind of ["articles", "manga", "quests"]) {
  const base = join("content/library", kind);
  for (const f of readdirSync(join(ROOT, base)).filter((n) => /^[a-z].*\.json$/.test(n)))
    collect(JSON.parse(readFileSync(join(ROOT, base, f), "utf8")), `${base}/${f}`);
}

const tokenizer = await new Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>>(
  (resolve, reject) =>
    kuromoji
      .builder({ dicPath: join(ROOT, "node_modules/kuromoji/dict") })
      .build((err: Error | null, t: kuromoji.Tokenizer<kuromoji.IpadicFeatures>) =>
        err ? reject(err) : resolve(t),
      ),
);

const JP = /[ぁ-ゖァ-ヺ㐀-鿿々]/;
const NOUN = new Set(["一般", "サ変接続", "形容動詞語幹", "副詞可能", "ナイ形容詞語幹"]);
/** どの 文にも 出て、意味を 引く ことが ない 言葉。 */
const TOO_BASIC = new Set(
  "する ある いる なる できる いう 言う もう まだ とても また ここ これ それ この その 人".split(
    " ",
  ),
);

type Token = kuromoji.IpadicFeatures;
const isNoun = (t: Token) => t.pos === "名詞" && NOUN.has(t.pos_detail_1);
const isTail = (t: Token) => t.pos === "名詞" && t.pos_detail_1 === "接尾";
const isWord = (t: Token) =>
  isNoun(t) ||
  ((t.pos === "動詞" || t.pos === "形容詞") && t.pos_detail_1 === "自立") ||
  t.pos === "副詞";

interface Found {
  word: string;
  count: number;
  /** 文に 出て いる 形（words.json の forms に 使う）。 */
  forms: Record<string, number>;
  example: string;
  where: string;
}
const found = new Map<string, Found>();

for (const { where, text } of texts) {
  // 言葉の データ 自身の 説明文と、読む 文で ない もの
  if (/^content\/(words|dict)\.json/.test(where) || !JP.test(text)) continue;
  if (ONLY && !where.includes(ONLY)) continue;
  const covered = findGloss(text);
  const isCovered = (from: number, to: number) => covered.some((h) => h.start < to && h.end > from);
  const tokens = tokenizer.tokenize(text);
  let at = 0;
  const spans = tokens.map((t) => {
    const start = at;
    at += t.surface_form.length;
    return { t, start, end: at };
  });
  for (let i = 0; i < spans.length; i += 1) {
    const first = spans[i]!;
    if (!isWord(first.t)) continue;
    let end = first.end;
    let surface = first.t.surface_form;
    if (isNoun(first.t)) {
      while (spans[i + 1] && (isNoun(spans[i + 1]!.t) || isTail(spans[i + 1]!.t))) {
        i += 1;
        surface += spans[i]!.t.surface_form;
        end = spans[i]!.end;
      }
    }
    const basic = first.t.basic_form;
    const word = isNoun(first.t) || !basic || basic === "*" ? surface : basic;
    if (!JP.test(word) || /^[ぁ-ゖァ-ヺー]$/.test(word)) continue;
    if (TOO_BASIC.has(word) || isCovered(first.start, end)) continue;
    const hit = found.get(word);
    if (hit) {
      hit.count += 1;
      hit.forms[surface] = (hit.forms[surface] ?? 0) + 1;
    } else found.set(word, { word, count: 1, forms: { [surface]: 1 }, example: text, where });
  }
}

const often = [...found.values()]
  .filter((f) => f.count >= MIN)
  .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "ja"));
const list = often.slice(0, TOP);

if (args.includes("--json")) console.log(JSON.stringify(list, null, 2));
else
  for (const f of list) {
    const forms = Object.keys(f.forms)
      .filter((x) => x !== f.word)
      .join("・");
    const file = f.where.replace(/^content\//, "").replace(/\.json.*$/, "");
    console.log(
      `${String(f.count).padStart(4)}  ${f.word}${forms ? `（${forms}）` : ""}  — ${f.example.slice(0, 40)}  [${file}]`,
    );
  }
console.error(
  `\n無い 言葉 ${found.size} 種類。${MIN}回 以上は ${often.length} 種類で、上から ${list.length} 種類を 出しました。`,
);
