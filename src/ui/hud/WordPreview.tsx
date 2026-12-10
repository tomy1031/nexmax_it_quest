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
  const cardStyles = [
    {
      shell:
        "border-[#b5dffc] bg-[linear-gradient(180deg,#ffffff_0%,#eef8ff_100%)] shadow-[0_5px_0_#a5d2f2,0_10px_20px_rgba(48,136,204,0.14)]",
      band: "bg-[linear-gradient(90deg,#7ad0ff,#58b6f7)]",
      frame: "border-[#cde8fc]",
    },
    {
      shell:
        "border-[#f6d98c] bg-[linear-gradient(180deg,#ffffff_0%,#fff9e6_100%)] shadow-[0_5px_0_#e5c16c,0_10px_20px_rgba(206,154,32,0.14)]",
      band: "bg-[linear-gradient(90deg,#ffe06e,#f5be3e)]",
      frame: "border-[#f6e3ae]",
    },
    {
      shell:
        "border-[#f8c2d6] bg-[linear-gradient(180deg,#ffffff_0%,#fff2f7_100%)] shadow-[0_5px_0_#e8a8c0,0_10px_20px_rgba(214,96,136,0.14)]",
      band: "bg-[linear-gradient(90deg,#ffacc7,#f47fa6)]",
      frame: "border-[#f9d4e2]",
    },
    {
      shell:
        "border-[#ade8c9] bg-[linear-gradient(180deg,#ffffff_0%,#eefcf4_100%)] shadow-[0_5px_0_#92d6b3,0_10px_20px_rgba(44,168,108,0.14)]",
      band: "bg-[linear-gradient(90deg,#79e6ae,#48c98a)]",
      frame: "border-[#c3eed7]",
    },
    {
      shell:
        "border-[#d8c0fa] bg-[linear-gradient(180deg,#ffffff_0%,#f7f1ff_100%)] shadow-[0_5px_0_#bfa4e8,0_10px_20px_rgba(132,88,204,0.14)]",
      band: "bg-[linear-gradient(90deg,#cfaeff,#a782f2)]",
      frame: "border-[#e3d3fb]",
    },
  ];

  return (
    <div
      className="pointer-events-auto absolute inset-0 grid place-items-center p-4"
      style={{
        backgroundColor: "rgba(230, 246, 255, 0.78)",
        backgroundImage: "radial-gradient(rgba(255,255,255,0.65) 2px, transparent 2px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div
        className="pop text-ink relative mt-10 flex max-h-[86vh] w-full max-w-3xl flex-col gap-4 overflow-visible rounded-[34px] border-[5px] border-transparent px-6 pt-13 pb-6 shadow-[0_18px_42px_rgba(74,98,132,0.18)] sm:px-8"
        style={{
          background:
            "linear-gradient(180deg,#fffef9 0%,#fff9ee 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
        }}
        data-testid="word-preview"
      >
        {/* 上部中央：ゆったり幅広の虹と左右の雲。雲のあいだのクリーム余白にタイトルを落ち着かせて配置 */}
        <div className="pointer-events-none absolute -top-[70px] left-1/2 flex w-[340px] -translate-x-1/2 flex-col items-center sm:w-[400px]">
          <img
            src={`${BASE}img/ui/menu-rainbow-arch.webp`}
            alt=""
            className="h-auto w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.1)]"
          />
          <h3 className="text-ink relative z-10 -mt-[34px] text-xl font-black tracking-wide whitespace-nowrap sm:-mt-[42px] sm:text-2xl">
            <RubyText text={t("preview.title")} />
          </h3>
        </div>

        <div className="pretty-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pt-2 pb-4">
          {/* 公式ネクマックスの 案内吹き出し */}
          <div className="mx-auto flex items-center gap-3 rounded-full border-2 border-[#cce8fa] bg-[linear-gradient(90deg,#f0faff,#fffcf2)] px-4 py-2 shadow-2xs">
            <img
              src={`${BASE}img/nexmax/guide.webp`}
              alt=""
              className="bob h-13 w-13 shrink-0 drop-shadow-[0_4px_8px_rgba(32,110,170,0.2)]"
            />
            <p className="text-ink pr-2 text-base leading-relaxed font-extrabold sm:text-lg">
              <RubyText text={t("preview.lead")} />
            </p>
          </div>

          {/* ぷっくり絵本風 ことばカード（3〜5枚） */}
          <div className="flex flex-wrap justify-center gap-4 px-1 py-2">
            {words.map((w, idx) => {
              const st = cardStyles[idx % cardStyles.length]!;
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`group relative flex w-44 flex-col items-center gap-2.5 overflow-hidden rounded-[26px] border-[2.5px] px-3.5 pt-4 pb-3.5 transition duration-150 hover:-translate-y-1 active:translate-y-0.5 ${st.shell}`}
                  onClick={() => playActions.openWord(w.id)}
                  data-testid={`word-preview-card-${w.id}`}
                >
                  <span aria-hidden className={`absolute inset-x-0 top-0 h-2.5 ${st.band}`} />
                  <div
                    className={`mt-1 grid h-32 w-32 place-items-center overflow-hidden rounded-[20px] border-2 bg-white shadow-inner transition group-hover:scale-[1.03] ${st.frame}`}
                  >
                    <WordPicture word={w} size="md" />
                  </div>
                  <span className="text-ink text-center text-2xl leading-[1.7] font-black">
                    <RubyText text={w.word} />
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-cocoa text-center text-sm font-extrabold sm:text-base">
            <RubyText text={t("preview.tap")} />
          </p>

          <div className="flex justify-center pt-1 pb-2">
            <button
              type="button"
              className="btn btn-primary min-w-52 rounded-full py-2.5 text-xl"
              onClick={() => playActions.closeWords()}
              data-testid="word-preview-go"
            >
              <RubyText text={t("preview.go")} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
