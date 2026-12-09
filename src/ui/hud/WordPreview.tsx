import { t } from "@/lib/t";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { WordPicture } from "@/ui/hud/WordCard";

const BASE = import.meta.env.BASE_URL;

/**
 * 場面の 始めの「この 場面の ことば」（docs/design/04_ことばと読む補助.md §5）。
 * 絵と ことばだけを 見せる（3〜5こ）。意味は、カードを 押すと 出る ことばの カード（WordCard）で 見る。
 */
export function WordPreview() {
  const ids = usePlay((s) => s.wordPreview);
  if (!ids) return null;
  const words = ids.map((id) => wordById(id)).filter((w) => w !== undefined);
  return (
    <div className="scrim fade-in pointer-events-auto absolute inset-0 grid place-items-center p-4">
      <div
        className="glass-light pop text-ink soft-scroll flex max-h-full w-full max-w-[860px] flex-col gap-5 overflow-y-auto rounded-[32px] px-7 py-6"
        data-testid="word-preview"
      >
        <div className="flex items-center gap-4">
          <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-20 w-20 shrink-0" />
          <div className="flex flex-col">
            <h3 className="text-[28px] leading-[1.8] font-extrabold">
              <RubyText text={t("preview.title")} />
            </h3>
            <p className="text-cocoa text-lg leading-[1.9] font-bold">
              <RubyText text={t("preview.lead")} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-4">
          {words.map((w) => (
            <button
              key={w.id}
              type="button"
              className="border-line bg-paper group flex min-w-44 flex-col items-center gap-2 rounded-[26px] border-2 px-4 pt-4 pb-2 shadow-[inset_0_0_0_2px_rgb(255_255_255/0.8),0_4px_0_rgb(214_190_150/0.9)] transition duration-150 hover:-translate-y-1 hover:shadow-[inset_0_0_0_2px_rgb(255_255_255/0.8),0_7px_0_rgb(214_190_150/0.9),0_14px_22px_rgb(92_62_38/0.16)] active:translate-y-0.5"
              onClick={() => playActions.openWord(w.id)}
              data-testid={`word-preview-card-${w.id}`}
            >
              <WordPicture word={w} size="md" />
              <span className="text-center text-[28px] leading-[2] font-extrabold whitespace-nowrap">
                <RubyText text={w.word} />
              </span>
            </button>
          ))}
        </div>
        <p className="text-cocoa text-center text-base font-bold">
          <RubyText text={t("preview.tap")} />
        </p>
        <div className="flex justify-center">
          <button
            type="button"
            className="btn btn-primary min-h-14 min-w-56 text-xl"
            onClick={() => playActions.closeWords()}
            data-testid="word-preview-go"
          >
            <RubyText text={t("preview.go")} />
          </button>
        </div>
      </div>
    </div>
  );
}
