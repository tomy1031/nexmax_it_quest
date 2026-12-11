/**
 * 3段の ヒント（ladder）の 検査（npm run lint:content が 使う。docs/design/12_1日目の流れ.md §3-2）。
 * 純関数のみ（node:fs も React も 無い）。単体テストで 確かめる。
 *
 * 1. words の id が content/words.json に ある（1段目で ことばカードが 開く）。
 * 2. near（3段目）が 答えそのもの（正解の 選択肢の 文・書く 文の 見本・計算の 答え）と 同じで ない（答えを 与えすぎない）。
 * 3. 1日目の ステージの 謎解き（目当て）に ladder が ある（まだ 無い ステージで 落ちない ように「注意」だけ）。
 */
import type { HintLadder } from "@/content/schema";

/** 答えと くらべる ための 形（全角・半角を そろえ、空白と 句読点・かっこを 消す）。 */
export function normalizeAnswer(s: string): string {
  return s.normalize("NFKC").replace(/[\s、。，,.．！？!?「」『』（）()・…]/g, "");
}

/**
 * near が 答えと 同じか、答えを まるごと ふくむ か。
 * 短い 答え（3字 まで。「はい」など）は、ふくむ だけ では 弾かない（ふつうの 文にも 出る）。
 */
export function nearGivesAnswer(near: string, answer: string): boolean {
  const n = normalizeAnswer(near);
  const a = normalizeAnswer(answer);
  if (!a) return false;
  if (n === a) return true;
  return [...a].length >= 4 && n.includes(a);
}

/** 1つの ladder の まちがい（エラー）の 一覧。 */
export function checkLadder(
  ladder: HintLadder,
  where: string,
  ctx: { wordIds: Set<string>; answers: string[] },
): string[] {
  const out: string[] = [];
  for (const id of ladder.words)
    if (!ctx.wordIds.has(id))
      out.push(`${where}: ヒントの ことば「${id}」が content/words.json に 無い`);
  if (new Set(ladder.words).size !== ladder.words.length)
    out.push(`${where}: ヒントの ことば（words）が 重なって いる`);
  for (const a of ctx.answers)
    if (nearGivesAnswer(ladder.near, a))
      out.push(
        `${where}: 3段目の ヒント（near）が 答え「${a}」を そのまま 出して いる（考え方の 1文に する）`,
      );
  return out;
}

/** 1日目（下見の 3月31日を ふくむ）の ステージか（stage の day。MM-DD）。 */
export function isDayOne(day: string | undefined): boolean {
  return day === "03-31" || day === "04-01";
}

/** 答えに なる 値の キー（書く 文の 見本・お手本 など）。 */
const ANSWER_KEYS = new Set(["answer", "sample", "model", "mihon", "example"]);

/**
 * ladder の 近くに ある 答え（同じ 物の 中の、正解の 選択肢の 文と 見本）を 集める。
 * bug-tasks.json などの パネルの データに ladder を 足した とき にも、そのまま 使える ように 形を 決めない。
 */
export function answersIn(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => answersIn(v, out));
  else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (o.correct === true)
      for (const k of ["text", "label", "value"])
        if (typeof o[k] === "string") out.push(o[k] as string);
    for (const [k, v] of Object.entries(o)) {
      if (k === "ladder") continue;
      if (ANSWER_KEYS.has(k) && typeof v === "string") out.push(v);
      else answersIn(v, out);
    }
  }
  return out;
}

/** JSON の 中の ladder を 全部 さがす（where は 見つけた 場所。parent は ladder を 持つ 物）。 */
export function findLadders(
  value: unknown,
  where: string,
  out: { ladder: HintLadder; where: string; parent: Record<string, unknown> }[] = [],
) {
  if (Array.isArray(value)) value.forEach((v, i) => findLadders(v, `${where}[${i}]`, out));
  else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    for (const [k, v] of Object.entries(o)) {
      if (k === "ladder" && v && typeof v === "object")
        out.push({ ladder: v as HintLadder, where: `${where}.ladder`, parent: o });
      else findLadders(v, `${where}.${k}`, out);
    }
  }
  return out;
}
