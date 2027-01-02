import { ADMIN_STAGES } from "@/app/admin/stages";
import { BASE_URL } from "@/lib/env";
import { questEvents } from "@/stages/events";
import { playActions, usePlay, waits, type PlayState } from "@/stages/play-store";

/**
 * 管理者だけの「合格に して 進む」（docs/design/35_オフラインの確認.md §6）。
 * AIとの 会話・AIの 判定が ネットの 無い 所で できない とき、その 画面を 終えた ことに して 台本を 先へ 進める。
 */
export type SkipTarget = "panel" | "choice" | "wait" | "words" | "tip" | "next" | null;

export function skipTarget(
  s: Pick<
    PlayState,
    "panel" | "choice" | "waitingFor" | "wordPreview" | "wordCheck" | "tip" | "ended"
  >,
): SkipTarget {
  // 台本が 終わった あとの 画面（修了証・食べ物ずかん）を とばすと、何も 押せない 場面に 残って しまう
  if (s.ended) return null;
  if (s.panel) return "panel";
  if (s.wordPreview || s.wordCheck) return "words";
  if (s.tip) return "tip";
  if (s.choice) return "choice";
  // セリフ・日付の 札・思いうかべる 場面は、どれも「つぎへ」を 待って いる
  if (waits.next) return "next";
  if (s.waitingFor) return "wait";
  return null;
}

export function skipNow(): void {
  const s = usePlay.getState();
  switch (skipTarget(s)) {
    case "panel":
      // 自分の ことばで 答える 所は、台本の「つぎへ 進む」と 同じ 道を 通る（答えを わたさない）
      if (s.panel?.id === "avatar") questEvents.emit("avatar:done");
      playActions.closePanel();
      // 台本を 通さずに 開いた 画面
      if (!waits.panel && usePlay.getState().panel === s.panel) usePlay.setState({ panel: null });
      return;
    case "choice":
      playActions.choose(Math.max(0, s.choice?.right ?? 0));
      return;
    case "words":
      playActions.closeWords();
      return;
    case "tip":
      playActions.closeTip();
      return;
    case "next":
      playActions.advance();
      return;
    case "wait":
      questEvents.emit(s.waitingFor!);
      return;
    default:
  }
}

/** 次の 場面（無ければ null）。 */
export function nextSection(
  stageId: string,
  sectionId: string,
): { id: string; title: string } | null {
  const list = ADMIN_STAGES.find((x) => x.id === stageId)?.sections ?? [];
  const i = list.findIndex((x) => x.id === sectionId);
  return i < 0 ? null : (list[i + 1] ?? null);
}

/** 場面を 始めから 開く 住所。 */
export const sectionUrl = (stageId: string, sectionId: string) =>
  `${BASE_URL}stage/${stageId}?from=${sectionId}`;
/** 場面を 始めから 開く。 */
export function openSection(stageId: string, sectionId: string): void {
  window.location.assign(sectionUrl(stageId, sectionId));
}
