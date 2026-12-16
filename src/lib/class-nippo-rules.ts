/**
 * 授業の おわりの 日報（いつでも 開ける 3行。docs/design/05_先生の画面.md §12）の 決まり。
 * 画面も 保存も 使わない 計算だけ（tests/class-nippo.test.ts）。
 *
 * - 3行は「したこと・わかったこと・次に すること」。「したこと」だけ 書けば 出せる
 *   （授業の 資料「わかったことが 書けない 学生は『今日は ＿＿ まで しました。』の 1行だけでも よい」）。
 * - 文の 形（「今日は ＿＿ を しました。」）を 入れた まま「＿＿」が 残って いたら、まだ 出せない。
 * - 日本語の 文字が 1つも 無い 行は、まだ 出せない（書く 練習なので 英語や 記号だけでは 通さない）。
 */

export const NIPPO_ROWS = ["did", "learned", "next"] as const;
export type NippoRow = (typeof NIPPO_ROWS)[number];
export type NippoLines = Record<NippoRow, string>;

/** 文の 形の あき（ここに 自分の 言葉を 入れる）。 */
export const BLANK = "＿＿";

/** 1行の 判定。ok = 出せる ／ empty = 書いて いない ／ blank = ＿＿ が 残って いる ／ notJa = 日本語の 文字が 無い。 */
export type NippoLineStatus = "ok" | "empty" | "blank" | "notJa";

export const emptyLines = (): NippoLines => ({ did: "", learned: "", next: "" });

const JA = /[ぁ-んァ-ヶ一-龯々]/;
const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function lineStatus(text: string): NippoLineStatus {
  const s = clean(text);
  if (!s) return "empty";
  if (s.includes("＿") || s.includes("__")) return "blank";
  if (!JA.test(s)) return "notJa";
  return "ok";
}

export interface NippoCheck {
  /** 出せるか（したことが ok で、ほかの 行は 空か ok）。 */
  ok: boolean;
  status: Record<NippoRow, NippoLineStatus>;
  /** 書けた 行の 数（空でなく ok の 行）。 */
  written: number;
}

export function checkNippo(lines: NippoLines): NippoCheck {
  const status = {
    did: lineStatus(lines.did),
    learned: lineStatus(lines.learned),
    next: lineStatus(lines.next),
  };
  const ok = status.did === "ok" && NIPPO_ROWS.every((r) => ["ok", "empty"].includes(status[r]));
  const written = NIPPO_ROWS.filter((r) => status[r] === "ok").length;
  return { ok, status, written };
}

/** 文の 形の ＿＿ に 言葉を 入れる（＿＿ が 無ければ、うしろに 足す）。 */
export function fillBlank(text: string, word: string): string {
  const w = clean(word);
  if (!w) return text;
  if (text.includes(BLANK)) return text.replace(BLANK, w);
  const base = text.trimEnd();
  return base ? `${base} ${w}` : w;
}

/** 端末に 残す 1日分の 日報。 */
export interface NippoEntry {
  /** 日付（YYYY-MM-DD）。1日に 1つ（書き直すと 上書き）。 */
  date: string;
  /** 出した 時刻（ISO）。 */
  at: string;
  /** 書いた ときに いた ステージと 場面（次の 授業は ここから）。 */
  stageId: string;
  sectionId: string;
  lines: NippoLines;
}

/** 端末に 残す 日報の 数（古い ものから 消す）。 */
export const NIPPO_KEEP = 40;

/** 日報を 足す（同じ 日の ものは 置きかえる。新しい ものが 先頭）。 */
export function putEntry(list: NippoEntry[], e: NippoEntry): NippoEntry[] {
  return [e, ...list.filter((x) => x.date !== e.date)].slice(0, NIPPO_KEEP);
}

/**
 * 次に 開いた ときの「つづきから」。いちばん 新しい 日報の ステージが まだ 終わって いなければ、
 * その ステージの 保存された 場面（無ければ 日報を 書いた 場面）を 返す。
 */
export function resumeOf(
  list: NippoEntry[],
  saved: Record<string, { cleared?: boolean; section?: string } | undefined>,
): { stageId: string; sectionId: string; date: string } | null {
  const last = list[0];
  if (!last || !last.stageId) return null;
  const st = saved[last.stageId];
  if (st?.cleared && !st.section) return null;
  const sectionId = st?.section ?? last.sectionId;
  if (!sectionId) return null;
  return { stageId: last.stageId, sectionId, date: last.date };
}
