import { useRef, useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { logAnswer } from "@/lib/answers";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { Guide, PcFrame } from "@/ui/junbi/parts";
import { TypeWordBox, type TypeTally } from "@/ui/junbi/TypeWord";

/** 腕だめしの 合格（ここまで 打てれば、あかさたなの 練習は 要らない）。 */
export const passesCheck = (x: TypeTally) =>
  x.ok / Math.max(1, x.ok + x.ng) >= 0.88 && (x.kana * 60_000) / Math.max(1, x.ms) >= 60;

/** はじめの 腕だめし（§4）。3つの 文を 打つ。「はじめから 練習」も すぐ えらべる。 */
export function CheckStep({ onDone }: { onDone: (fast: boolean) => void }) {
  const [at, setAt] = useState(-1);
  const [fast, setFast] = useState<boolean | null>(null);
  const sum = useRef<TypeTally>({ ok: 0, ng: 0, ms: 0, kana: 0 });

  const add = (x: TypeTally) => {
    const s = sum.current;
    sum.current = { ok: s.ok + x.ok, ng: s.ng + x.ng, ms: s.ms + x.ms, kana: s.kana + x.kana };
    if (at + 1 < JUNBI.check.length) {
      setAt(at + 1);
      return;
    }
    const ok = passesCheck(sum.current);
    logAnswer({
      kind: "task",
      itemId: "free:junbi:check",
      label: t("junbi.checkTitle"),
      answer: t("junbi.checkLog", {
        acc: Math.round((sum.current.ok / (sum.current.ok + sum.current.ng)) * 100),
        speed: Math.round((sum.current.kana * 60_000) / sum.current.ms),
      }),
      result: ok ? "ok" : "part",
    });
    setFast(ok);
  };

  return (
    <PcFrame
      title="junbi.checkTitle"
      testid="junbi-check"
      step={at < 0 ? undefined : at + 1}
      of={JUNBI.check.length}
    >
      {fast !== null ? (
        <>
          <Guide text={t(fast ? "junbi.checkFast" : "junbi.checkSlow")} tone="ok" />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-primary px-8"
              onClick={() => onDone(fast)}
              data-testid="junbi-check-go"
            >
              <RubyText text={t(fast ? "junbi.goName" : "junbi.goKana")} />
            </button>
            {fast && (
              <button
                type="button"
                className="btn btn-sub px-6"
                onClick={() => onDone(false)}
                data-testid="junbi-check-practice"
              >
                <RubyText text={t("junbi.goKana")} />
              </button>
            )}
          </div>
        </>
      ) : at < 0 ? (
        <>
          <Guide text={t("junbi.checkAsk")} />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-primary px-8"
              onClick={() => onDone(false)}
              data-testid="junbi-check-no"
            >
              <RubyText text={t("junbi.checkNo")} />
            </button>
            <button
              type="button"
              className="btn btn-sub px-6"
              onClick={() => setAt(0)}
              data-testid="junbi-check-yes"
            >
              <RubyText text={t("junbi.checkTry")} />
            </button>
          </div>
        </>
      ) : (
        <TypeWordBox key={at} word={JUNBI.check[at]!} guide={false} onDone={add} compact />
      )}
    </PcFrame>
  );
}
