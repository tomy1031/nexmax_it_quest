import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** まだ 空の 部品（docs/design/11_ネクストメイクライブラリ.md §4 の 担当が 作りかえる）。 */
export default function WaterfallQuest() {
  return (
    <div className="grid h-full place-items-center text-white" data-testid="library-game-soon">
      <p className="text-lg font-bold">
        <RubyText text={t("library.soon")} />
      </p>
    </div>
  );
}
