import { lazy, useState } from "react";
import { QuestView } from "@/app/library/games/waterfall/QuestView";
import { WATERFALL_QUEST } from "@/app/library/games/waterfall/quest-data";
import { QuestButton } from "@/app/library/games/waterfall/quest-window";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const TakiQuest = lazy(() => import("@/ui/taki/TakiQuest"));

/**
 * クエストの 中身（見張りを 通ってから 読みこむ。WaterfallQuest.tsx）。
 * ふつうは 30の 場面の ゲーム。上の ボタンで、授業の 短い ゲーム（10の 場面。docs/design/24_レクチャーの時間.md）も 遊べる。
 * ボタンは 30の 場面を 遊んで いる 間は 出さない（quest-styles.ts の qx-short）。
 */
export default function QuestBody() {
  const [short, setShort] = useState(false);
  if (short) return <TakiQuest library onDone={() => setShort(false)} />;
  return (
    <div className="qx-short-wrap">
      <p className="qx-short">
        <QuestButton onClick={() => setShort(true)} data-testid="library-quest-short">
          <RubyText text={t("taki.libraryStart")} /> ▶
        </QuestButton>
      </p>
      <QuestView quest={WATERFALL_QUEST} />
    </div>
  );
}
