import { create } from "zustand";
import ticketJson from "@content/ticket.json";
import type { TicketFieldId, TicketFile, TicketResultId } from "@/content/schema";

/**
 * はじめての チケット（ステージ ticket。docs/design/20_はじめてのチケット.md）の 判定と 進み具合。
 * 画面に よらない 形（tests/ticket.test.ts）。判定は 決まりで 見る（Gemini の キーが 無くても 同じに 動く）。
 */

export const TICKET = ticketJson as TicketFile;

export function ticketField(id: TicketFieldId) {
  return TICKET.fields.find((f) => f.id === id)!;
}
export function ticketResult(id: TicketResultId) {
  return TICKET.results.find((r) => r.id === id)!;
}

/** 全角の 数字・読点を そろえ、空白を 取る（学生が 打った 文を 見る 前に）。 */
export function tidy(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，,、]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

// ── yomu: チケットから 3つを 書く ──

export interface FieldMiss {
  field: TicketFieldId;
  text: string;
}

/**
 * 3つの 欄（何を・どの 画面・いつまで）。欄ごとに、チケットの 言葉（keywords の どれか）が 入って いれば ○。
 * 空の 欄・ちがう 欄の 答えは ✕（次に 見る 所を 1つ）。
 */
export function judgeYomu(values: Partial<Record<TicketFieldId, string>>): {
  ok: boolean;
  misses: FieldMiss[];
} {
  const misses: FieldMiss[] = [];
  for (const f of TICKET.fields) {
    const s = tidy(values[f.id] ?? "");
    if (!f.keywords.some((k) => s.includes(k.toLowerCase())))
      misses.push({ field: f.id, text: f.miss });
  }
  return { ok: misses.length === 0, misses };
}

// ── genin: 画面と 正しい 結果を くらべる・電卓 ──

/** 画面の 数と 正しい 数が ちがう 行。 */
export function wrongRowIds(): string[] {
  return TICKET.shop.rows.filter((r) => r.shown !== r.right).map((r) => r.id);
}

/** 「1,000 × 1.1 × 1.1」の 形の 式を 計算する（＋ と × だけ。左から 順に）。円に 丸める。 */
export function calcExpr(expr: string): number {
  const tokens = expr.replace(/,/g, "").split(/\s+/).filter(Boolean);
  let acc = Number(tokens[0]);
  for (let i = 1; i + 1 < tokens.length; i += 2) {
    const n = Number(tokens[i + 1]);
    acc = tokens[i] === "×" ? acc * n : acc + n;
  }
  return Math.round(acc);
}

export function yen(n: number): string {
  return n.toLocaleString("en-US");
}

// ── wakeru: 見た ことと 考えた こと ──

export type Kind = "mita" | "kangaeta";

/** 札を 置いた 箱が 合って いるか。まちがいの 札には 理由を 1つ。 */
export function judgeWakeru(placed: Readonly<Record<string, Kind>>): {
  ok: boolean;
  misses: { id: string; text: string }[];
} {
  const misses = TICKET.wakeru.chips
    .filter((c) => placed[c.id] && placed[c.id] !== c.kind)
    .map((c) => ({
      id: c.id,
      text: c.kind === "mita" ? TICKET.wakeru.missMita : TICKET.wakeru.missKangaeta,
    }));
  const full = TICKET.wakeru.chips.every((c) => placed[c.id]);
  return { ok: full && misses.length === 0, misses };
}

// ── tsutaeru: 伝える 文を 書く ──

const GUESS = /(思|おも)(い|う|っ)|かも|たぶん|多分|でしょう|はず/;
const POLITE = /(です|ます|ました|ません|でした)[。.!！]*$/;

/** 画面の 数字と 正しい 数字を 反対に 書いて いるか（「1,100円に なります。正しくは 1,210円です。」）。 */
function saysReverse(m: string, shown: number, right: number): boolean {
  const after =
    /(?:正しくは|ただしくは|正しい(?:金額|合計|数字)?は|本当は|ほんとうは)\D*(\d+)/.exec(m);
  if (after) return after[1] !== String(right);
  return new RegExp(String(shown) + /円?(?:が|は)(?:正し|ただし)/.source).test(m);
}

/**
 * 見た こと: 画面の 合計と 正しい 合計の 数字が 2つ 入って いて、「思います」などの 考えが 入って いない、ていねいな 文。
 * 考えた こと: 消費税・2回 が 入って いて、「〜と 思います。」（かも しれません も よい）で 終わる。
 * ✕ の ときは、直す ことを 1つだけ 返す。
 */
export function judgeTsutaeru(
  mita: string,
  kangaeta: string,
): { ok: boolean; mita: string | null; kangaeta: string | null } {
  const T = TICKET.tsutaeru;
  const total = TICKET.shop.rows.find((r) => r.shown !== r.right)!;
  const m = tidy(mita);
  let mitaMiss: string | null = null;
  if (!m.includes(String(total.shown)) || !m.includes(String(total.right)))
    mitaMiss = T.mita.missNumber;
  else if (saysReverse(m, total.shown, total.right)) mitaMiss = T.mita.missReverse;
  else if (GUESS.test(m)) mitaMiss = T.mita.missOmoi;
  else if (!POLITE.test(m)) mitaMiss = T.mita.missPolite;

  const k = tidy(kangaeta);
  let kangaetaMiss: string | null = null;
  const cause = /税|ぜい/.test(k) && /2回|二回|2かい|にかい|2度|二度|2つ|二つ|ふたつ/.test(k);
  if (!cause) kangaetaMiss = T.kangaeta.missCause;
  else if (!/((思|おも)います|かもしれません)[。.]*$/.test(k)) kangaetaMiss = T.kangaeta.missOmoi;

  return { ok: !mitaMiss && !kangaetaMiss, mita: mitaMiss, kangaeta: kangaetaMiss };
}

// ── 進み具合（3D の モニターと パネルで 同じ 物を 見る） ──

export interface TicketState {
  /** チケットから 書いた 3つ（合格した 文）。 */
  notes: Partial<Record<TicketFieldId, string>>;
  /** 原因が 分かった（電卓で 1,210円に なった）。 */
  genin: boolean;
  /** 別の バグ（ボタンの 字）を 見つけた。 */
  betsu: boolean;
  /** 伝える 文（合格した 2文）。 */
  told: { mita: string; kangaeta: string } | null;
  /** いらない 行を 消した（合計が 正しく なった）。 */
  fixed: boolean;
}
export const INITIAL_TICKET: TicketState = {
  notes: {},
  genin: false,
  betsu: false,
  told: null,
  fixed: false,
};
export const useTicket = create<TicketState>(() => ({ ...INITIAL_TICKET }));

export const TICKET_SECTIONS = [
  "t01-chorei",
  "t02-yomu",
  "t03-tashikameru",
  "t04-genin",
  "t05-betsu",
  "t06-tsutaeru",
  "t07-review",
] as const;

/** 途中の 場面から 始めた ときの 進み具合（その 場面の 前までを 終わった ことに する）。 */
export function ticketBaseOf(sectionId: string | null | undefined): {
  read: boolean;
  genin: boolean;
  betsu: boolean;
  told: boolean;
} {
  const i = Math.max(0, TICKET_SECTIONS.indexOf(sectionId as (typeof TICKET_SECTIONS)[number]));
  return { read: i >= 2, genin: i >= 4, betsu: i >= 5, told: i >= 6 };
}

/**
 * カンバンの 自分の 付せん（#31）の 列。0 = To Do・1 = Doing・2 = Done。null = まだ 無い（朝礼の 間）。
 * closed は 閉じた 画面（"tickets:ticket" の 形）。場面から 始めた ときも、その 場面の 前までを 終わった ことに する。
 */
export function ticketColumn(sectionId: string, closed: readonly string[]): 0 | 1 | 2 | null {
  const i = TICKET_SECTIONS.indexOf(sectionId as (typeof TICKET_SECTIONS)[number]);
  if (i <= 0) return null;
  if (closed.includes("talk:ticket-rei")) return 2;
  if (i >= 3 || closed.includes("tickets:ticket")) return 1;
  return 0;
}

/** 別の バグの 付せん（#32）が できたか（ヘンディさんに 言った あと）。 */
export function hasBetsuCard(sectionId: string, closed: readonly string[]): boolean {
  const i = TICKET_SECTIONS.indexOf(sectionId as (typeof TICKET_SECTIONS)[number]);
  return i >= 5 || closed.includes("talk:ticket-betsu");
}
