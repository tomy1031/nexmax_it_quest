import { useJunbi } from "@/lib/junbi/store";
import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { isKatakanaName, useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { Guide, PcFrame } from "@/ui/junbi/parts";
import { RomajiInput } from "@/ui/junbi/RomajiInput";

/** ひらがなは カタカナに（名札は カタカナ）。 */
const toKatakana = (s: string) =>
  s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** 名札の 名前（カタカナ）→ チャットの 名前（§5）。もう 名前が ある 人は、その まま 次へ 進める。 */
export function NameStep({ onDone }: { onDone: () => void }) {
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  const ime = useJunbi((s) => s.ime);
  const [step, setStep] = useState<0 | 1>(0);
  const [name, setName] = useState(profile.name);
  const [nick, setNick] = useState(profile.nickname);
  /** 打ちかけの 字（Enterで 決める 前に ボタンを 押しても、名前に 入れる）。 */
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);
  const typed = step === 0 ? toKatakana(name + draft) : nick + draft;

  const go = () => {
    if (step === 0) {
      const full = typed.replace(/\u3000/g, " ").trim();
      if (!isKatakanaName(full)) {
        setBad(true);
        return;
      }
      setProfile({ name: full });
      setName(full);
      // チャットの 名前の はじめの 案は、名前の はじめの 1つ
      if (!nick.trim()) setNick(full.split(/\s+/)[0] ?? full);
      setBad(false);
      setDraft("");
      setStep(1);
      playSfx("ok");
      return;
    }
    if (!typed.trim()) {
      setBad(true);
      return;
    }
    setProfile({ nickname: typed.trim() });
    playSfx("ok");
    onDone();
  };

  return (
    <PcFrame title="junbi.nameTitle" testid="junbi-name" step={step + 1} of={2}>
      <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-4">
        {/* 会社の 名札 */}
        <div className="text-ink flex w-64 flex-col overflow-hidden rounded-[1rem] bg-white shadow-[var(--lift)]">
          <p className="low:text-xs low:pt-1.5 low:pb-0.5 bg-[#1e80cf] px-4 pt-2 pb-1 text-center text-sm font-extrabold text-white">
            <RubyText text={t("cert.company")} />
          </p>
          <p
            className="min-h-10 px-3 pt-2 pb-0.5 text-center text-2xl font-black"
            data-testid="junbi-tag"
          >
            {(step === 0 ? typed : toKatakana(name)) || "　"}
          </p>
          <p className="text-cocoa low:min-h-0 low:pb-0.5 min-h-6 pb-1.5 text-center text-sm font-bold">
            {step === 1 && typed ? `@${typed}` : ""}
          </p>
        </div>
        <div className="min-w-60 flex-1">
          <Guide
            text={t(
              bad
                ? step === 0
                  ? "junbi.nameBad"
                  : "junbi.nickBad"
                : step === 0
                  ? ime
                    ? "junbi.nameHow"
                    : "junbi.nameHowApp"
                  : "junbi.nickHow",
            )}
          />
        </div>
      </div>
      <RomajiInput
        key={step}
        value={step === 0 ? name : nick}
        onChange={(v) => {
          setBad(false);
          if (step === 0) setName(v);
          else setNick(v);
        }}
        onDraft={(v) => {
          setBad(false);
          setDraft(v);
        }}
        convert={(kana) => [toKatakana(kana), kana]}
        onEnter={go}
        action={
          <button
            type="button"
            className="btn btn-primary px-8"
            disabled={!typed.trim()}
            onClick={go}
            data-testid="junbi-name-next"
          >
            <RubyText text={t(step === 0 ? "junbi.nameOk" : "junbi.nickOk")} />
          </button>
        }
        testid={step === 0 ? "junbi-name-input" : "junbi-nick-input"}
      />
    </PcFrame>
  );
}
