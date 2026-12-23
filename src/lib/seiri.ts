/**
 * 整理と 見積もり（ステージ aoba-seiri。docs/design/19_案件の構成.md §15）の 計算と、画面と 3D が 分け合う 様子。
 *
 * - 分ける: 「必ず」の カードだけ 判定する。「できれば」と「あとで」は どちらでも よい（1つだけの 正解を 作らない）。
 *   まちがいは 上から 1つだけ 直す ことを 出す。
 * - 聞いた 人: stage3 の ミーティングの 保存（opened の by・undecided）から 出す。だれも 聞いて いない カードは
 *   「まだ 聞いて いません」（だれかが 代わりに 聞いた ことに しない。docs/design/26_ページを見せる.md §6）。
 * - 色・笑顔の 話を「必ず」に した 学生は、不正解に しない。次の ステージで 山本社長に 見せて 確かめる。
 * - 見積もり: 大きさごとの 日数 → 合計の 日数 → 1日の 値段を かけて 金額。金額は 桁区切り（「万」は 使わない）。
 * 画面に よらない 計算は tests/seiri.test.ts。
 */
import { create } from "zustand";
import seiriJson from "@content/seiri.json";
import type { SeiriCard, SeiriColumn, SeiriData, SeiriPage, SeiriSize } from "@/content/schema";
import type { TeamMeetingState } from "@/lib/meeting/types";

export const SEIRI = seiriJson as unknown as SeiriData;
export const SEIRI_CARDS: readonly SeiriCard[] = SEIRI.board.cards;
export const SEIRI_PAGES: readonly SeiriPage[] = SEIRI.estimate.pages;

// ── 分ける ──────────────────────────────────────────

export type Placed = Partial<Record<string, SeiriColumn>>;
export type Mark = "ok" | "ng";

export interface BoardJudge {
  /** 全部 置いて あって、まちがいが 無い。 */
  ok: boolean;
  /** まだ 置いて いない カードが ある。 */
  missing: boolean;
  /** カードごとの ○✕（判定する カードだけ）。 */
  marks: Record<string, Mark>;
  /** 上から 見て 最初の ✕の カード（無ければ null）。 */
  first: SeiriCard | null;
  /** 「必ず」に した、山本社長に 見せて 確かめる カード。 */
  kakunin: SeiriCard[];
}

/** 1枚の カードの 判定。「必ず」の カードは「必ず」の 列だけ ○。ほかの カードは「必ず」以外なら ○。 */
export function markOf(card: SeiriCard, col: SeiriColumn | undefined): Mark | undefined {
  if (!col) return undefined;
  if (card.must) return col === "must" ? "ok" : "ng";
  return col === "must" && !card.kakunin ? "ng" : "ok";
}

export function judgeBoard(placed: Placed, cards: readonly SeiriCard[] = SEIRI_CARDS): BoardJudge {
  const marks: Record<string, Mark> = {};
  let first: SeiriCard | null = null;
  let missing = false;
  for (const c of cards) {
    const m = markOf(c, placed[c.id]);
    if (!m) {
      missing = true;
      continue;
    }
    marks[c.id] = m;
    if (m === "ng" && !first) first = c;
  }
  const kakunin = cards.filter((c) => c.kakunin && placed[c.id] === "must");
  return { ok: !missing && first === null, missing, marks, first, kakunin };
}

/** 答えの 記録に 残す 分け方の 文（「必ず: 応募フォーム, 給料 / できれば: … / あとで: …」。先生が 読む）。 */
export function boardSummary(
  placed: Placed,
  cards: readonly SeiriCard[] = SEIRI_CARDS,
  columns = SEIRI.board.columns,
): string {
  return columns
    .map(
      (col) =>
        `${col.label}: ${
          cards
            .filter((c) => placed[c.id] === col.id)
            .map((c) => c.label)
            .join(", ") || "-"
        }`,
    )
    .join(" / ");
}

/**
 * 理由の 1文（決まりで 見る。6字 以上で、理由の 言葉が 入って いる）。
 * cardId が あると、選んだ カードの 理由の ことば（reason.words）が 1つ 入って いないと ✕、
 * 反対の 意味（reason.not。「なくても いい」など）が 入って いても ✕。
 */
export function judgeReason(text: string, cardId?: string | null): boolean {
  const s = text.replace(/\s/g, "");
  if ([...s].length < 6) return false;
  // 「8月から 働きます」の「から」は、理由では ない
  const why = !cardId ? s : s.replace(/[0-9０-９一二三四五六七八九十]+(?:月|日|時)から/g, "");
  if (!/から|ので|ため|ないと/.test(why)) return false;
  const { words, not } = SEIRI.board.reason;
  if (cardId && not?.some((w) => s.includes(w))) return false;
  const mine = cardId ? words?.[cardId] : undefined;
  return !mine || mine.some((w) => s.includes(w));
}

// ── 聞いた 人 ─────────────────────────────────────────

export interface HeardBy {
  /** 名前（チームの 人は「〇〇さん」。自分は 画面が「自分」と 出すので、mine を 見る）。 */
  name: string;
  mine: boolean;
}

export interface SeiriMember {
  id: string;
  name: string;
}

/**
 * カードごとに、だれが 聞いたか。
 * - known（はじめから 分かって いる）: ヘンディさんが 聞いた。
 * - card・bonus: stage3 の opened に あれば その 人（チームの ほかの 人が 本当に 聞いた 物は その 人の 名前）。
 * - undecided: stage3 で「相談中」と 言われて いれば 自分（だれが 聞いたかは 残って いない）。
 * - practice: はじめの「聞く 練習」で 全員が 聞いた 話なので 自分。
 * - どれでも なければ null（まだ 聞いて いません）。
 */
export function heardByOf(
  saved: Pick<TeamMeetingState, "opened" | "undecided"> | null,
  members: readonly SeiriMember[],
  meId: string,
  hendyName: string,
  /** 名前の あとに 付ける 呼び方（「さん」）。 */
  san: string,
  cards: readonly SeiriCard[] = SEIRI_CARDS,
): Record<string, HeardBy | null> {
  const nameOf = (id: string): HeardBy => {
    if (id === meId) return { name: members.find((m) => m.id === meId)?.name ?? "", mine: true };
    const m = members.find((x) => x.id === id);
    return m ? { name: `${m.name}${san}`, mine: false } : { name: hendyName, mine: false };
  };
  const out: Record<string, HeardBy | null> = {};
  for (const c of cards) {
    if (c.from.kind === "known") {
      out[c.id] = { name: hendyName, mine: false };
      continue;
    }
    if (c.from.kind === "undecided") {
      out[c.id] =
        c.from.practice || c.from.ids.some((id) => saved?.undecided.includes(id))
          ? nameOf(meId)
          : null;
      continue;
    }
    const hit = c.from.ids.map((id) => saved?.opened[id]).find(Boolean);
    out[c.id] = hit ? nameOf(hit.by) : c.from.practice ? nameOf(meId) : null;
  }
  return out;
}

// ── 見積もり ─────────────────────────────────────────

export const SIZE_ORDER: readonly SeiriSize[] = ["big", "same", "small"];

export function daysOf(size: SeiriSize, sizes = SEIRI.estimate.sizes): number {
  return sizes[size];
}

export function totalDays(pages: readonly SeiriPage[] = SEIRI_PAGES): number {
  return pages.reduce((n, p) => n + daysOf(p.size), 0);
}

export function amountOf(days: number, perDay = SEIRI.estimate.perDay): number {
  return days * perDay;
}

/** 桁区切り（400000 → "400,000"）。「万」は 使わない。 */
export function formatYen(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * 学生が 書いた 数を 読む。全角・桁区切り・「円」「日」「枚」は 取る。
 * 「万」が 入って いれば "man"（数字で 書く ように 言う）。読めなければ null。
 */
export function parseNumber(text: string): number | "man" | null {
  const s = text
    .normalize("NFKC")
    .replace(/[\s,、円日枚]/g, "")
    .trim();
  if (!s) return null;
  // U+4E07（ten thousand。数字で 書く ように 言う）
  if (s.includes(String.fromCharCode(0x4e07))) return "man";
  if (!/^\d+$/.test(s)) return null;
  return Number(s);
}

// ── 画面と 3D が 分け合う 様子（保存しない） ──────────────────────

export interface SeiriState {
  /** カードを 置いた 列。 */
  placed: Placed;
  /** いま 選んで いる カード。 */
  selected: string | null;
  /** 「決める」を 押した あとの ○✕（置き直すと 消える）。 */
  marks: Record<string, Mark> | null;
  /** 分け終わった（「必ず」の 判定が 通った）。 */
  sorted: boolean;
  /** カードを 押して 動かせる（画面の 分ける 間）。 */
  active: boolean;
  /** 聞いた 人。 */
  heard: Record<string, HeardBy | null>;
  /** 見積もり: 数えた ページ（id）と、選んだ 大きさ（○の もの）。 */
  counted: string[];
  sizes: Partial<Record<string, SeiriSize>>;
}

export const initialSeiri: SeiriState = {
  placed: {},
  selected: null,
  marks: null,
  sorted: false,
  active: false,
  heard: {},
  counted: [],
  sizes: {},
};

export const useSeiri = create<SeiriState>(() => initialSeiri);

/** カードを 押す（もう一度 押すと 選ぶのを やめる）。 */
export function pickSeiriCard(id: string): void {
  const s = useSeiri.getState();
  if (!s.active) return;
  useSeiri.setState({ selected: s.selected === id ? null : id });
}

/** 列を 押す（選んで いる カードを その 列に 置く）。 */
export function dropSeiriCard(col: SeiriColumn): void {
  const s = useSeiri.getState();
  if (!s.active || !s.selected) return;
  useSeiri.setState({
    placed: { ...s.placed, [s.selected]: col },
    selected: null,
    marks: null,
  });
}
