import { lazy, Suspense } from "react";
import { useExitGame, useGameHost } from "@/app/library/game-host";
import { GameLoginGate } from "@/app/library/LoginGate";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";
import { QUEST_STYLES } from "@/app/library/games/waterfall/quest-styles";
import { QuestButton } from "@/app/library/games/waterfall/quest-window";

/** ゲームの 中身は 見張りを 通ってから 読みこむ（ログインして いない 人には 読みこまない）。 */
const QuestBody = lazy(() => import("@/app/library/games/waterfall/QuestBody"));

/**
 * ゲーム機の わくの 中（GameCabinet）での 大きさの 直し。わくの 中は 画面より 低いので、
 * 場面の 絵を もう少し 低く して、4択まで 1画面に 入れる（元の 決まり quest-styles.ts の 820px の 所と 同じ 考え方）。
 */
const CABINET_STYLES = `
.quest-shell.qx-in-cabinet .qx-play { padding-top: 6px; }
@container qx-cab (max-height: 640px) {
  .quest-shell.qx-in-cabinet .qx-play .qx-scene { height: 170px; }
  .quest-shell.qx-in-cabinet .qx-play .qx-cmd { min-height: 0; }
}
@container qx-cab (max-height: 540px) {
  .quest-shell.qx-in-cabinet .qx-play .qx-scene { height: 130px; }
}
`;

/**
 * ライブラリの ゲーム「ウォーターフォール クエスト」（/library/game/waterfall-quest）。
 * academy の ゲームを 2D の まま 移した もの（docs/design/11_ネクストメイクライブラリ.md § ゲーム: ウォーターフォール クエスト）。
 * ゲームだけの 画面では 上の 帯に「ライブラリに もどる」。その 下は 元の ゲームと 同じ 黒地・ドットの 字の 画面。
 * 3D の 図書館の ゲーム機の 中（GameCabinet）では 帯を 出さない（やめるのは ゲーム機の ボタン）。
 * ログインして いない 人には ゲームを 出さない（GameLoginGate。§9）。
 */
export default function WaterfallQuest() {
  return (
    <GameLoginGate>
      <QuestShell />
    </GameLoginGate>
  );
}

function QuestShell() {
  const exit = useExitGame();
  const inCabinet = Boolean(useGameHost());
  return (
    <div
      data-quest="shell"
      data-testid="library-quest"
      className={
        inCabinet ? "quest-shell quest-dot-font qx-in-cabinet" : "quest-shell quest-dot-font"
      }
      style={inCabinet ? { containerName: "qx-cab", containerType: "size" } : undefined}
    >
      {/* ドットの 字（DotGothic16）。この ゲームの 画面だけが 読みこむ（academy と 同じ。scripts/sync_quest.mjs が 写す） */}
      <link rel="stylesheet" href={`${BASE_URL}library/quest/fonts/dot.css`} precedence="default" />
      <style>{QUEST_STYLES}</style>
      {inCabinet && <style>{CABINET_STYLES}</style>}
      {!inCabinet && (
        <header className="qx-bar">
          <QuestButton data-testid="library-quest-back" onClick={exit}>
            <RubyText text={`◀ ${t("library.quest.back")}`} />
          </QuestButton>
          <h1>
            <RubyText text={t("library.quest.title")} />
          </h1>
        </header>
      )}
      <Suspense
        fallback={
          <div className="grid min-h-32 grow place-items-center px-4">
            <LoadingMeter />
          </div>
        }
      >
        <QuestBody />
      </Suspense>
    </div>
  );
}
