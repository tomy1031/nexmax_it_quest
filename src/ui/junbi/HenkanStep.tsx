import { useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { useJunbi } from "@/lib/junbi/store";
import { playSfx } from "@/lib/audio";
import { typingView } from "@/lib/junbi/typing";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { Guide, PcFrame } from "@/ui/junbi/parts";
import { RomajiInput } from "@/ui/junbi/RomajiInput";

/** 漢字・カタカナに 変える（§5）: 読みを 打つ → スペース → エンター。 */
export function HenkanStep({ onDone }: { onDone: () => void }) {
  const [at, setAt] = useState(0);
  const [value, setValue] = useState("");
  const [miss, setMiss] = useState(false);
  const ime = useJunbi((s) => s.ime);
  const x = JUNBI.henkan[at]!;
  const ok = value === x.to;

  const change = (v: string) => {
    // アプリの 入力では、決めた 字だけが 来る。ちがう 字なら すぐ 知らせて 消す
    if (!ime && v && v !== x.to) {
      setMiss(true);
      setValue("");
      return;
    }
    setValue(v);
    setMiss(false);
    if (v === x.to) playSfx("ok");
  };
  const go = () => {
    if (!ok) {
      // ひらがなの まま 決めた・ちがう 字に なった → 消して もう一度
      if (!value) return;
      setMiss(true);
      setValue("");
      return;
    }
    if (at + 1 < JUNBI.henkan.length) {
      setAt(at + 1);
      setValue("");
      return;
    }
    onDone();
  };

  return (
    <PcFrame title="junbi.henkanTitle" testid="junbi-henkan" step={at + 1} of={JUNBI.henkan.length}>
      <div
        className="flex flex-wrap items-center justify-center gap-3"
        data-testid="junbi-henkan-item"
      >
        <span className="rounded-[1rem] bg-[#f1ebdf] px-4 pt-2 pb-1 text-2xl font-black">
          {x.kana}
        </span>
        <span aria-hidden className="text-cocoa text-2xl font-black">
          →
        </span>
        <span className="text-ink low:text-2xl rounded-[1rem] bg-[#ffeab0] px-4 pt-2 pb-1 text-3xl leading-[1.7] font-black">
          <RubyText text={x.to} />
        </span>
        <span lang="en" className="text-cocoa font-bold">
          {x.en}
        </span>
      </div>
      <p className="phone:text-base phone:text-center low:hidden text-lg leading-[1.9] font-bold">
        <GlossText text={t("junbi.henkanHow")} />
      </p>
      {miss && <Guide text={t("junbi.henkanAgain")} />}
      <RomajiInput
        key={`${at}${ime}`}
        value={value}
        onChange={change}
        convert={(kana) => (kana === x.kana ? [x.to, ...x.others] : [kana])}
        onEnter={go}
        next={(raw, converting) => {
          if (ok || converting) return "enter";
          const v = typingView(x.kana, raw);
          return v.done ? "space" : v.next;
        }}
        action={
          <button
            type="button"
            className="btn btn-primary px-8"
            disabled={!ok}
            onClick={go}
            data-testid="junbi-henkan-next"
          >
            <RubyText text={t("junbi.next")} />
          </button>
        }
        testid="junbi-henkan-input"
      />
    </PcFrame>
  );
}
