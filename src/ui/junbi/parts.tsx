import type { ReactNode } from "react";
import { useState } from "react";
import { ROMAJI_SPELLINGS } from "@/lib/text/romaji";
import { JUNBI } from "@/lib/junbi/data";
import { typingKana, typingView } from "@/lib/junbi/typing";
import { t, type UiKey } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { PanelHead } from "@/ui/hud/panel-parts";

/** 会社の ノートパソコンの 画面（パソコンの 準備の 作業は 全部 この 中で する）。 */
export function PcFrame({
  title,
  step,
  of,
  children,
  testid,
  memo = true,
}: {
  title: UiKey;
  /** いまの 段（1から）と 全部の 数。 */
  step?: number;
  of?: number;
  children: ReactNode;
  testid: string;
  /** ローマ字の 表の ふせんを 出す。 */
  memo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="laptop pop text-ink relative flex max-h-[var(--panel-h)] w-full max-w-5xl flex-col overflow-hidden"
      data-testid={testid}
    >
      <PanelHead icon="⌨️" title={t(title)}>
        {step !== undefined && of !== undefined && (
          <span
            className="phone:hidden flex items-center gap-1.5"
            data-testid="junbi-step"
            data-step={step}
          >
            {Array.from({ length: of }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className={`h-2.5 rounded-full ${i < step ? "w-5 bg-[#ffd76a]" : "w-2.5 bg-white/45"}`}
              />
            ))}
          </span>
        )}
        {memo && (
          <button
            type="button"
            className="btn btn-sub phone:min-h-10 min-h-11 px-3 text-sm"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            data-testid="junbi-memo-open"
          >
            <RubyText text={t("junbi.memo")} />
          </button>
        )}
      </PanelHead>
      <div className="pretty-scroll phone:gap-2.5 phone:px-3 low:gap-1.5 low:py-1.5 flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pt-4 pb-4">
        {children}
      </div>
      {open && <RomajiMemo onClose={() => setOpen(false)} />}
    </div>
  );
}

/** ネクマックスの 短い 案内。 */
export function Guide({ text, tone = "plain" }: { text: string; tone?: "plain" | "ok" }) {
  return (
    <p
      className={`phone:px-3 phone:text-base phone:leading-[1.8] low:py-0.5 rounded-[1.1rem] px-5 pt-2.5 pb-1.5 text-center text-lg leading-[1.9] font-bold ${tone === "ok" ? "bg-[#d9f3e4] text-[#14523a]" : "bg-[#eef6ff] text-[#23485f]"}`}
      data-testid="junbi-guide"
    >
      <GlossText text={text} />
    </p>
  );
}

/** 習う 形の 打ち方（し = shi）。 */
export const spellOf = (text: string) => {
  const kana = typingKana(text);
  return ROMAJI_SPELLINGS.has(kana) || kana.length > 1 || /ん/.test(kana)
    ? typingView(kana, "").guide
    : "";
};

/** ローマ字の 表の ふせん（いつでも 見て よい）。 */
export function RomajiMemo({ onClose }: { onClose: () => void }) {
  const cell = "flex flex-col items-center rounded-lg bg-white/80 px-1 py-0.5 leading-tight";
  return (
    <div
      className="absolute inset-0 z-30 grid place-items-center bg-[rgb(40_40_80/0.35)] p-3"
      onClick={onClose}
      data-testid="junbi-memo"
    >
      <div
        className="pretty-scroll text-ink flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-[0.5rem] bg-[#fff3a8] p-4 shadow-[var(--lift)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-5 gap-1 sm:[grid-auto-flow:column] sm:grid-cols-[repeat(15,minmax(0,1fr))] sm:grid-rows-5">
          {JUNBI.table.flatMap((row) =>
            [...row].map((k, i) =>
              k === "_" ? (
                <span key={`${row}${i}`} />
              ) : (
                <span key={`${row}${i}`} className={cell}>
                  <b className="text-lg">{k}</b>
                  <span className="text-xs font-bold">{spellOf(k)}</span>
                </span>
              ),
            ),
          )}
        </div>
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-7">
          {JUNBI.small.map((k) => (
            <span key={k} className={cell}>
              <b className="text-lg">{k}</b>
              <span className="text-xs font-bold">{spellOf(k)}</span>
            </span>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-coral self-center px-8"
          onClick={onClose}
          data-testid="junbi-memo-close"
        >
          <RubyText text={t("hud.close")} />
        </button>
      </div>
    </div>
  );
}
