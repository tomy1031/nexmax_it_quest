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
  const cardTones = [
    "border-[#d9c3f5] bg-[#f8f3ff]",
    "border-[#f3d696] bg-[#fff9e8]",
    "border-[#f6c4d4] bg-[#fff3f7]",
    "border-[#b5e6cb] bg-[#eefbf3]",
    "border-[#b8ddfa] bg-[#eef7ff]",
  ];
  return (
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#3b2c23]/45 p-4">
      <div
        className="glass-rainbow pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-5 overflow-hidden overflow-y-auto rounded-[32px] p-6"
        data-testid="word-preview"
      >
        <div
          className="relative flex items-center gap-3 overflow-hidden rounded-3xl border-2 border-[#a8dbf8] px-5 py-4 shadow-xs"
          style={{
            backgroundImage: `url(${BASE}img/ui/word-preview-header.webp)`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <img
            src={`${BASE}img/nexmax/guide.webp`}
            alt=""
            className="bob h-20 w-20 shrink-0 drop-shadow-[0_6px_10px_rgba(32,96,156,0.22)]"
          />
          <div className="flex flex-col gap-1 rounded-2xl bg-white/75 px-4 py-2 backdrop-blur-[2px]">
            <h3 className="text-2xl font-extrabold">
              <RubyText text={t("preview.title")} />
            </h3>
            <p className="text-lg leading-loose font-bold">
              <RubyText text={t("preview.lead")} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {words.map((w, idx) => (
            <button
              key={w.id}
              type="button"
              className={`flex w-40 flex-col items-center gap-2 rounded-3xl border-[3px] px-3 py-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${cardTones[idx % cardTones.length]}`}
              onClick={() => playActions.openWord(w.id)}
              data-testid={`word-preview-card-${w.id}`}
            >
              <WordPicture word={w} size="md" />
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
