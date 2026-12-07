import { t } from "@/lib/t";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * 場面の 始めの「この 場面の ことば」（docs/design/04_ことばと読む補助.md §5）。
 * 絵と ことばだけを 見せる。英語・やさしい 日本語は、カードを 押すと 出る ことばの 助け（WordCard）で 見る。
 */
export function WordPreview() {
  const ids = usePlay((s) => s.wordPreview);
  if (!ids) return null;
  const words = ids.map((id) => wordById(id)).filter((w) => w !== undefined);
  return (
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#3b2c23]/45 p-4">
      <div
        className="glass pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-5 overflow-y-auto rounded-[28px] p-6"
        data-testid="word-preview"
      >
        <div className="flex items-center gap-3">
          <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-20 w-20 shrink-0" />
          <div className="flex flex-col gap-1">
            <h3 className="text-2xl font-extrabold">
              <RubyText text={t("preview.title")} />
            </h3>
            <p className="text-lg leading-loose font-bold">
              <RubyText text={t("preview.lead")} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {words.map((w) => (
            <button
              key={w.id}
              type="button"
              className="cream-box flex w-40 flex-col items-center gap-2 rounded-3xl px-3 py-4 transition hover:-translate-y-0.5 hover:shadow-md"
              onClick={() => playActions.openWord(w.id)}
              data-testid={`word-preview-card-${w.id}`}
            >
              <span className="text-6xl" aria-hidden>
                {w.icon}
              </span>
              <span className="text-center text-3xl leading-loose font-extrabold">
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
            className="btn btn-primary min-w-48 py-3 text-xl"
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
