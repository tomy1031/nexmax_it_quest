import { QuestView } from "@/app/library/games/waterfall/QuestView";
import { WATERFALL_QUEST } from "@/app/library/games/waterfall/quest-data";

/** クエストの 中身（見張りを 通ってから 読みこむ。WaterfallQuest.tsx）。 */
export default function QuestBody() {
  return <QuestView quest={WATERFALL_QUEST} />;
}
