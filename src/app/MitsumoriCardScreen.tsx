import { playSfx } from "@/lib/audio";
import { MARINE } from "@/lib/marine";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 第19週の 金曜の 授業で 使う 紙（docs/design/19_案件の構成.md §20-8）。A4 1枚に、日数の カード 7枚と、
 * 日数を 考える 画面 3つ（教室の アプリ）を 印刷する。先生が 開いて 印刷する（/mitsumori-card）。
 */
export default function MitsumoriCardScreen() {
  const p = MARINE.poker;
  return (
    <main className="min-h-dvh bg-[#eef3f8] p-4 print:bg-white print:p-0" data-testid="mg-print">
      <div className="mx-auto flex max-w-[800px] flex-col gap-3 rounded-2xl bg-white p-5 text-[#33271f] print:rounded-none print:p-0">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl leading-[2] font-black">
            🃏 <RubyText text={t("marine.printTitle")} />
          </h1>
          <button
            type="button"
            className="btn btn-primary ml-auto print:hidden"
            onClick={() => {
              playSfx("click");
              window.print();
            }}
            data-testid="mg-print-btn"
          >
            <span aria-hidden>🖨️</span> <RubyText text={t("wset.print")} />
          </button>
        </div>
        <ol className="grid grid-cols-2 gap-x-4 text-base leading-[2] font-bold">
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
              className="flex items-center gap-4 rounded-2xl border-2 border-[#1d3a5f] px-4 py-1"
              data-testid="mg-print-gamen"
            >
              <span className="text-4xl" aria-hidden>
                {x.icon}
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
          ✂️ <RubyText text={t("marine.printCut")} />
        </p>
        <div className="grid grid-cols-4 gap-2">
          {p.cards.map((n) => (
            <div
              key={n}
              className="grid h-44 place-items-center rounded-2xl border-4 border-dashed border-[#1d3a5f] text-7xl font-black text-[#1d3a5f]"
              data-testid="mg-print-card"
            >
              {n}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
