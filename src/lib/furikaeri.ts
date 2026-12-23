import { create } from "zustand";
import furikaeriJson from "@content/furikaeri.json";
import type { FurikaeriSort } from "@/content/schema";

/**
 * ふりかえり（docs/design/19_案件の構成.md §14）。自分の 体験の カードを 2つの 箱に 分ける（正解を 決めない）→
 * 1枚 選んで 理由を 1文で 書く。画面に よらない 計算だけ（tests/furikaeri.test.ts）。画面は src/ui/hud/FurikaeriPanel.tsx。
 */

export const FURIKAERI = (furikaeriJson as unknown as { sorts: FurikaeriSort[] }).sorts;

export function furikaeriOf(id: string): FurikaeriSort | undefined {
  return FURIKAERI.find((s) => s.id === id);
}

/** カードの id → 入れた 箱の id（まだ 入れて いない カードは 無い）。 */
export type Placement = Readonly<Record<string, string>>;

/** カードを 箱に 入れる（同じ 箱を もう一度 押すと 出す。知らない カード・箱は そのまま）。 */
export function place(
  sort: FurikaeriSort,
  now: Placement,
  cardId: string,
  boxId: string,
): Record<string, string> {
  if (!sort.cards.some((c) => c.id === cardId)) return { ...now };
  if (!sort.boxes.some((b) => b.id === boxId)) return { ...now };
  const out = { ...now };
  if (out[cardId] === boxId) delete out[cardId];
  else out[cardId] = boxId;
  return out;
}

/** カードを 箱から 出す。 */
export function unplace(now: Placement, cardId: string): Record<string, string> {
  const out = { ...now };
  delete out[cardId];
  return out;
}

/** 全部の カードを 入れたか。 */
export function allPlaced(sort: FurikaeriSort, now: Placement): boolean {
  return sort.cards.every((c) => now[c.id] !== undefined);
}

/** 箱ごとの カード（データの 順）。 */
export function cardsIn(sort: FurikaeriSort, now: Placement, boxId: string) {
  return sort.cards.filter((c) => now[c.id] === boxId);
}

/** 先生の 画面に 出す 文（「良かった こと: 30階の 景色、社員食堂 / 気を つける こと: 資料が 多い」）。 */
export function placementText(sort: FurikaeriSort, now: Placement): string {
  return sort.boxes
    .map(
      (b) =>
        `${b.label}: ${
          cardsIn(sort, now, b.id)
            .map((c) => c.text)
            .join("、") || "—"
        }`,
    )
    .join(" / ");
}

const strip = (s: string) => s.replace(/[\s\u3000]+/g, "");
/** 字の 数（空白・句読点は 数えない）。 */
const count = (s: string) => [...strip(s).replace(/[。、！？!?,.「」『』]/g, "")].length;

/**
 * 理由の 1文（決まり）: 型の ことば（から・ので など）が 入り、longer の 字より 長い。
 * 中身の 正しさは 見ない（どの 箱に 入れた カードでも、どんな 理由でも よい）。
 */
export function judgeReason(text: string, reason: FurikaeriSort["reason"]): boolean {
  const s = strip(text);
  if (count(s) <= reason.longer) return false;
  return reason.keywords.some((k) => s.includes(k));
}

/** 3D の ホワイトボードに 映す 今の 分け方（画面と 3D の 間で 使う。台本の 進みとは 別）。 */
interface BoardStore {
  sortId: string | null;
  placement: Placement;
  set: (sortId: string, placement: Placement) => void;
}

export const useFurikaeriBoard = create<BoardStore>()((set) => ({
  sortId: null,
  placement: {},
  set: (sortId, placement) => set({ sortId, placement }),
}));
