import type { DressCode } from "@/content/schema";
import { toHiragana } from "@/lib/text/normalize";

/**
 * 服装の きまりの 謎解きの 計算（画面に よらない。docs/design/12_1日目の流れ.md §1-2）。
 */

/** 4月10日の理由。「お客さま」の単語だけ、または8日の来客と混同した文では進めない。 */
export function dressReasonOk(text: string, keys: readonly string[]): boolean {
  const en = text.normalize("NFKC").toLowerCase();
  const s = toHiragana(en).replace(/\s/g, "");
  if (!keys.some((k) => s.includes(k.toLowerCase()))) return false;
  if (
    /(?:行|い)か(?:ない|ず)|(?:行|い)きません|(?:会|あ)わない|(?:会|あ)いません|訪問し(?:ない|ません)/.test(
      s,
    )
  )
    return false;
  const visit = /行く|行きま|いく|いきま|伺う|うかがう|伺いま|うかがいま|訪問|ほうもん|出かけ/.test(
    s,
  );
  if (visit) return true;
  if (/来る|くる|来ます|(?:が|に|へ)きます|来社|いらっしゃ/.test(s)) return false;
  // 「お客さまの 会社だから」は、行く 所が お客さまの 会社だと 分かって いる
  if (
    /(?:客さま|客様|客さん|客)の(?:会社|かいしゃ)/.test(s) ||
    /きゃくさ[まん]の(?:会社|かいしゃ)/.test(s)
  )
    return true;
  return (
    /会う|会いま|あう|あいま|打ち合わせ|打ち合せ/.test(s) ||
    /\b(?:visit(?:ing)?|meet(?:ing)?|go(?:ing)? to)\b/.test(en)
  );
}

/** カレンダーの 日ごとの 判定（置いた カードが その日に 合うか）。置いて いない 日は false。 */
export function judgeDays(
  days: DressCode["days"],
  placed: Readonly<Record<string, string | null | undefined>>,
): Record<string, boolean> {
  const r: Record<string, boolean> = {};
  for (const d of days) r[d.id] = d.ok.includes(placed[d.id] ?? "");
  return r;
}
