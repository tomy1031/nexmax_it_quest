import { create } from "zustand";
import { hasBetsuCard, ticketColumn } from "@/lib/ticket";
import { TICKET_BOARDS } from "@/lib/tickets";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";

/**
 * オフィスの かべの カンバン（To Do・Doing・Done）に はる 付せん（docs/design/00_全体設計.md「オフィスの インテリア」）。
 * 学生の チケットの 付せんは、台本の 進み具合で 動く。台本は 待たせない（見た目だけ）。
 *
 * チケットの 画面（tickets.json）には「いまの 状態」を 保存して いないので、
 * 閉じた 画面（panel の id と mode）を 覚えて おき、そこから 決める:
 *   ステージ2: テストの 画面を 閉じる（イシューが できる）→ To Do、プルリクエストを 見る → Doing、イシューを 閉じる → Done
 *   ステージ3: はじめは To Do、チケットを 受ける（aoba-take）→ Doing、下調べの 報告（aoba-done）→ Done
 *   本番で エラー: イシューを 書く → To Do、プルリクエストを 見る → Doing、イシューを 閉じる → Done。
 *     プルリクエストを 見るまでは、本番の エラーが 出て いる（CI の 画面が 赤い。docs/design/09 §8）
 *   はじめての チケット: 朝礼の 間は 無い → チケットを 受ける = To Do → 確かめて チケットに 書く = Doing → レビューの 返事 = Done。
 *     別の バグを すぐ 言うと、新しい 付せん（#32）が To Do に 足される（docs/design/20_はじめてのチケット.md §5）
 *   夕方の 日報（と 会社の 電話・日程の メール。同じ 付せんを 使う）: 動かない。今日 した 付せん（Done）と 明日 する 付せん（To Do）が、はじめから はって ある（docs/design/09 §9）
 */

export type Column = 0 | 1 | 2;
export const COLUMNS = ["To Do", "Doing", "Done"] as const;

export interface KanbanCard {
  no: number;
  title: string;
  label: string;
  col: Column;
}

interface SeenState {
  stageId: string;
  /** 閉じた 画面（"tickets:aoba-take" の 形）。 */
  closed: string[];
}

export const useKanbanSeen = create<SeenState>(() => ({ stageId: "", closed: [] }));

// 画面が 閉じた ときに 覚える（場面が かわっても 残る ように、場面の 外で 1回だけ 見はる）
usePlay.subscribe((s, prev) => {
  const seen = useKanbanSeen.getState();
  if (s.stageId !== seen.stageId) useKanbanSeen.setState({ stageId: s.stageId, closed: [] });
  if (prev.panel && prev.panel !== s.panel) {
    const k = `${prev.panel.id}:${prev.panel.mode ?? ""}`;
    const now = useKanbanSeen.getState().closed;
    if (!now.includes(k)) useKanbanSeen.setState({ closed: [...now, k] });
  }
});

/** その ステージの カンバンの もとに なる チケットの 組（tickets.json）。 */
function boardOf(stageId: string) {
  const id =
    stageId === "stage2"
      ? "stage2-bug"
      : stageId === "stage3"
        ? "aoba-take"
        : stageId === "shogai" || stageId === "nippo" || stageId === "ticket"
          ? stageId
          : stageId === "denwa" || stageId === "denwa-adv" || stageId === "mail"
            ? "nippo"
            : null;
  return TICKET_BOARDS.find((b) => b.id === id) ?? null;
}

/** ステージ3で、下調べが まだ 終わって いない 場面（配属・ゲームの 世界・滝の 地図と 下調べ）。 */
const BEFORE_DONE = new Set(["s01-haizoku", "s01-taki", "s01-chizu", "s01-shirabe"]);

export interface KanbanView {
  repo: string;
  /** ほかの 人の チケット（動かない）。 */
  others: KanbanCard[];
  /** 学生の チケット（動く）。まだ 無い ときは null。 */
  mine: KanbanCard | null;
  /** 本番で エラーが 出て いる（直した プルリクエストを まだ 見て いない）。 */
  alert?: boolean;
  /** 学生の ほかの 付せん（動かない。夕方の 日報で、今日 した ことと 明日 する ことを 見せる）。 */
  more?: KanbanCard[];
}

/** いまの カンバン。closed は 閉じた 画面、sectionId は いまの 場面。 */
export function kanbanView(
  stageId: string,
  sectionId: string,
  closed: string[],
): KanbanView | null {
  const board = boardOf(stageId);
  if (!board) return null;
  const has = (k: string) => closed.includes(k);
  const others: KanbanCard[] = board.issues
    .filter((i) => !i.mine)
    .map((i) => ({
      no: i.no,
      title: i.title,
      label: i.label,
      col: i.state === "closed" ? 2 : 1,
    }));
  const own = board.issues.find((i) => i.mine);
  let mine: KanbanCard | null = null;
  if (stageId === "nippo" || stageId === "denwa" || stageId === "denwa-adv" || stageId === "mail") {
    // 夕方の 日報: 自分の 付せんは 全部 はじめから 決まった 列（閉じた = Done、開いて いる = To Do）
    const cols = board.issues
      .filter((i) => i.mine)
      .map((i) => ({
        no: i.no,
        title: i.title,
        label: i.label,
        col: (i.state === "closed" ? 2 : 0) as Column,
      }));
    return { repo: board.repo, others, mine: cols[0] ?? null, more: cols.slice(1) };
  }
  if (own && stageId === "ticket") {
    const col = ticketColumn(sectionId, closed);
    const mine = col === null ? null : { no: own.no, title: own.title, label: own.label, col };
    const more: KanbanCard[] = hasBetsuCard(sectionId, closed)
      ? [{ no: own.no + 1, title: t("tkt.newCard"), label: "bug", col: 0 }]
      : [];
    return { repo: board.repo, others, mine, more };
  }
  if (own) {
    let col: Column | null;
    if (stageId === "shogai") {
      col = has("tickets:shogai")
        ? 2
        : has("pullreq:shogai-fix")
          ? 1
          : has("incident:aoba-reserve:issue") ||
              sectionId === "s04-fix" ||
              sectionId === "s05-owabi"
            ? 0
            : null;
    } else if (stageId === "stage2") {
      col = has("tickets:stage2-bug") ? 2 : has("fix-check:") ? 1 : has("tester:") ? 0 : null;
    } else {
      col =
        has("tickets:aoba-done") || !BEFORE_DONE.has(sectionId)
          ? 2
          : has("tickets:aoba-take")
            ? 1
            : 0;
    }
    if (col !== null) mine = { no: own.no, title: own.title, label: own.label, col };
  }
  const alert =
    stageId === "shogai" &&
    !has("pullreq:shogai-fix") &&
    sectionId !== "s05-owabi" &&
    !(sectionId === "s04-fix" && has("incident:aoba-reserve:verify"));
  return { repo: board.repo, others, mine, alert };
}

export function useKanban(): KanbanView | null {
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const closed = useKanbanSeen((s) => s.closed);
  return kanbanView(stageId, sectionId, closed);
}
