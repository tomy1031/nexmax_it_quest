import { useLocation } from "wouter";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { QUEST_STYLES } from "@/app/library/games/waterfall/quest-styles";
import { QuestButton } from "@/app/library/games/waterfall/quest-window";
import { QuestView } from "@/app/library/games/waterfall/QuestView";
import { WATERFALL_QUEST } from "@/app/library/games/waterfall/quest-data";

/**
 * ライブラリの ゲーム「ウォーターフォール クエスト」（/library/game/waterfall-quest）。
 * academy の ゲームを 2D の まま 移した もの（docs/design/11_ネクストメイクライブラリ.md § ゲーム: ウォーターフォール クエスト）。
 * 上の 帯に「ライブラリに もどる」。その 下は 元の ゲームと 同じ 黒地・ドットの 字の 画面。
 */
export default function WaterfallQuest() {
  const [, navigate] = useLocation();
  return (
    <div data-quest="shell" data-testid="library-quest" className="quest-shell quest-dot-font">
      {/* ドットの 字（DotGothic16）。この ゲームの 画面だけが 読みこむ（academy と 同じ。scripts/sync_quest.mjs が 写す） */}
      <link rel="stylesheet" href={`${BASE_URL}library/quest/fonts/dot.css`} precedence="default" />
      <style>{QUEST_STYLES}</style>
      <header className="qx-bar">
        <QuestButton data-testid="library-quest-back" onClick={() => navigate("/library")}>
          <RubyText text={`◀ ${t("library.quest.back")}`} />
        </QuestButton>
        <h1>
          <RubyText text={t("library.quest.title")} />
        </h1>
      </header>
      <QuestView quest={WATERFALL_QUEST} />
    </div>
  );
}
