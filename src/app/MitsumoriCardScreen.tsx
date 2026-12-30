import { playSfx } from "@/lib/audio";
import { MARINE } from "@/lib/marine";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { seigaiha } from "@/ui/wagara";
import { RubyText } from "@/ui/RubyText";

/**
 * 第19週の 金曜の 授業で 使う 紙（docs/design/19_案件の構成.md §20-8）。A4 1枚に、日数の カード 7枚と、
 * 日数を 考える 画面 3つ（教室の アプリ）を 印刷する。先生が 開いて 印刷する（/mitsumori-card）。
 */
export default function MitsumoriCardScreen() {
  const p = MARINE.poker;
  return (
    <main
      className="bg-pastel-page min-h-dvh p-4 print:bg-white print:[background-image:none] print:p-0"
      data-testid="mg-print"
    >
      <div className="tall:p-4 mx-auto flex max-w-[800px] flex-col gap-3 rounded-[var(--r-card)] bg-[#fffefa] p-6 text-[#33271f] shadow-[var(--lift)] print:rounded-none print:bg-white print:p-0 print:shadow-none">
        <div className="tall:flex-wrap flex items-center gap-3">
          <h1 className="tall:text-2xl text-3xl leading-[1.8] font-black">
            <EmojiPic ch="🃏" /> <RubyText text={t("marine.printTitle")} />
          </h1>
          <button
            type="button"
            className="btn btn-primary ml-auto px-6 pt-2.5 pb-1.5 text-lg leading-snug print:hidden"
            onClick={() => {
              playSfx("click");
              window.print();
            }}
            data-testid="mg-print-btn"
          >
            <BtnIcon name="print" />
            <RubyText text={t("wset.print")} />
          </button>
        </div>
        <ol className="grid grid-cols-2 gap-x-4 rounded-[var(--r-box)] bg-[#fbf3e0] px-5 pt-2 pb-1 text-base leading-[2] font-bold print:bg-transparent print:px-0">
          {p.rule.map((r, i) => (
            <li key={r}>
              {i + 1}. <RubyText text={r} />
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          {(p.print ?? []).map((x, i) => (
            <div
              key={x.label}
              className="tall:gap-2 tall:px-3 flex items-center gap-4 rounded-[1.2rem] border-[3px] border-[#1f8593] px-4 py-1.5"
              data-testid="mg-print-gamen"
            >
              <span className="text-4xl" aria-hidden>
                <EmojiText text={x.icon} />
              </span>
              <span className="flex-1">
                <span className="block text-lg leading-[2] font-black">
                  {i + 1}. <RubyText text={x.label} />
                </span>
                <span className="block text-base leading-[2] font-bold">
                  <RubyText text={x.text} />
                </span>
              </span>
              <span className="text-lg leading-[2] font-extrabold whitespace-nowrap">
                <RubyText text={i === 0 ? t("marine.printKijun") : t("marine.printBlank")} />
              </span>
            </div>
          ))}
        </div>
        <p className="text-base leading-[2] font-bold">
          <EmojiPic ch="✂️" className="text-xl" /> <RubyText text={t("marine.printCut")} />
        </p>
        <div className="grid grid-cols-4 gap-2">
          {p.cards.map((n) => (
            <div
              key={n}
              className="grid h-44 place-items-center border-2 border-dashed border-[#a08c72] p-2 text-7xl font-black text-[#1a6b76]"
              data-testid="mg-print-card"
            >
              {/* 切って 使う カード: ふちに 青海波、まん中に 大きい 数字 */}
              <span
                className="grid h-full w-full place-items-center rounded-[1.1rem] border-[3px] border-[#1f8593]"
                style={{ background: `${seigaiha("rgba(31,133,147,.35)", 1.6)} 0 0 / 28px 14px` }}
              >
                <span className="grid h-[72%] w-[74%] place-items-center rounded-[1.4rem] bg-white">
                  {n}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
