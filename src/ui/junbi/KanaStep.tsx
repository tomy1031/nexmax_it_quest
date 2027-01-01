import { useMemo, useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { playSfx } from "@/lib/audio";
import { useJunbi } from "@/lib/junbi/store";
import { speakJa } from "@/lib/speak";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { Guide, PcFrame, spellOf } from "@/ui/junbi/parts";
import { TypeWordBox, type TypeTally } from "@/ui/junbi/TypeWord";

const ROWS = JUNBI.rows;

/** i 行目までに 出た キー（i 行目の 新しい キーも 入る）。 */
const keysUntil = (i: number): Set<string> =>
  new Set(ROWS.slice(0, i + 1).flatMap((r) => [...r.kana].flatMap((k) => [...spellOf(k)])));

/**
 * あかさたな（§4）。1行に 1つ、新しい キーが ふえる（か行 = k）。
 * ① 表の 1行を、光る キーの とおりに 打つ → ② その 行で できる 言葉を、光なしで 打つ。
 * 言葉は そこまでに 習った 字だけ（tests/junbi.test.ts）。
 */
export function KanaStep({ onDone }: { onDone: () => void }) {
  const saveRow = useJunbi((s) => s.setRow);
  const [row, setRow] = useState(() => Math.min(useJunbi.getState().row, ROWS.length - 1));
  /** まちがえずに 打てた 行が 続いた 数。2つ 続いたら、つづりが ふつうの 行は 1字ずつの 練習を とばす。 */
  const [clean, setClean] = useState(0);
  const [misses, setMisses] = useState(0);
  /** 0〜かなの 数-1 = 表の 1字ずつ、その あと = 言葉。 */
  const [at, setAt] = useState(0);
  const r = ROWS[row]!;
  const kana = [...r.kana];
  const inWords = at >= kana.length;
  const keys = useMemo(() => keysUntil(row), [row]);

  const next = ({ ng }: { ng: number }) => {
    if (ng) setMisses(misses + ng);
    if (at + 1 < kana.length + r.words.length) {
      setAt(at + 1);
      return;
    }
    playSfx("ok");
    if (row + 1 < ROWS.length) {
      const run = misses + ng === 0 ? clean + 1 : 0;
      const to = ROWS[row + 1]!;
      setClean(run);
      setMisses(0);
      setRow(row + 1);
      saveRow(row + 1);
      // 決まった つづりだけの 行（note が 無い 行）は、できる 人には 表を 見せて すぐ 言葉
      setAt(run >= 2 && !to.note ? [...to.kana].length : 0);
      return;
    }
    saveRow(0);
    onDone();
  };

  return (
    <PcFrame title="junbi.kanaTitle" testid="junbi-kana" step={row + 1} of={ROWS.length}>
      <div
        className="low:hidden flex max-w-full gap-1.5 overflow-x-auto"
        data-testid="junbi-table"
        data-row={r.id}
      >
        {ROWS.map((x, i) => (
          <span
            key={x.id}
            className={`flex flex-col items-center rounded-[0.8rem] px-2 pt-1 pb-0.5 ${i === row ? "bg-[#11767a] text-white" : i < row ? "bg-[#d9f3e4] text-[#14523a]" : "text-cocoa bg-[#f1ebdf]"}`}
          >
            <b className="text-lg leading-tight">{x.kana[0]}</b>
            <span className="text-xs font-bold">{i === 0 ? "a" : x.id}</span>
          </span>
        ))}
      </div>
      {inWords ? (
        r.ask && at === kana.length ? (
          <div className="rounded-[1rem] bg-[#23303a] px-6 pt-3 pb-2 text-center text-white">
            <p className="text-lg leading-[1.9] font-bold">
              <RubyText text={r.ask} />
            </p>
          </div>
        ) : (
          <Guide
            text={t(
              at === kana.length && clean >= 2 && !r.note ? "junbi.kanaJump" : "junbi.kanaWord",
              {
                key: r.id,
              },
            )}
          />
        )
      ) : (
        <Guide text={r.note ?? t(row === 0 ? "junbi.kanaFirst" : "junbi.kanaRow", { key: r.id })} />
      )}
      {inWords ? (
        <TypeWordBox
          key={`${r.id}w${at}`}
          word={r.words[at - kana.length]!}
          guide={false}
          keys={keys}
          onDone={next}
        />
      ) : (
        <KanaRow key={`${r.id}${at}`} kana={kana} at={at} keys={keys} onDone={next} />
      )}
    </PcFrame>
  );
}

/** 1字ずつ（行の 5字を 並べて、いまの 字を 光らせる）。 */
function KanaRow({
  kana,
  at,
  keys,
  onDone,
}: {
  kana: readonly string[];
  at: number;
  keys?: ReadonlySet<string>;
  onDone: (tally: TypeTally) => void;
}) {
  const word = useMemo(() => ({ text: kana[at]!, en: "" }), [kana, at]);
  return (
    <>
      <div className="flex gap-2" data-testid="junbi-row">
        {kana.map((k, i) => (
          <button
            key={k}
            type="button"
            tabIndex={-1}
            className={`low:h-11 low:w-11 low:text-xl flex h-16 w-14 flex-col items-center justify-center rounded-[1rem] text-3xl font-black shadow-[var(--lift-s)] sm:w-16 ${i === at ? "bg-[#ffd76a] text-[#4a3000]" : i < at ? "bg-[#d9f3e4] text-[#14523a]" : "text-cocoa bg-white"}`}
            onClick={() => speakJa(k, { localOnly: true })}
          >
            {k}
            <span className="low:hidden text-sm leading-tight font-bold">{spellOf(k)}</span>
          </button>
        ))}
      </div>
      <TypeWordBox word={word} guide keys={keys} onDone={onDone} compact />
    </>
  );
}

/** 例外（§5）。IT の「例外」と 同じ 言葉。決まりを 1つ 読んで → 見本を 打って → 仕事の 言葉を 打つ。 */
export function ReigaiStep({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [at, setAt] = useState(0);
  const x = JUNBI.reigai[step]!;
  const inWords = at >= x.demo.length;
  const next = () => {
    if (at + 1 < x.demo.length + x.words.length) {
      setAt(at + 1);
      return;
    }
    playSfx("ok");
    if (step + 1 < JUNBI.reigai.length) {
      setStep(step + 1);
      setAt(0);
      return;
    }
    onDone();
  };
  return (
    <PcFrame
      title="junbi.reigaiTitle"
      testid="junbi-reigai"
      step={step + 1}
      of={JUNBI.reigai.length}
    >
      <div className="w-full max-w-3xl rounded-[1.1rem] bg-[#eef6ff] px-5 pt-3 pb-2 text-center">
        <p className="text-xl font-black text-[#23485f]" data-testid="junbi-reigai-title">
          <RubyText text={x.title} />
        </p>
        <p className="text-base leading-[1.9] font-bold text-[#23485f]">
          <GlossText text={x.rule} />
        </p>
      </div>
      {inWords ? (
        <TypeWordBox
          key={`${x.id}w${at}`}
          word={x.words[at - x.demo.length]!}
          guide={false}
          onDone={next}
        />
      ) : (
        <KanaRow key={`${x.id}${at}`} kana={x.demo} at={at} onDone={next} />
      )}
    </PcFrame>
  );
}
