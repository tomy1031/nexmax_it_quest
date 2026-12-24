import { useEffect, useRef, useState } from "react";
import { voiceProfileFor } from "@/lib/speaker-voices";
import type { HanasuAnswer } from "@/lib/hanasu";
import { NEON } from "@/lib/neon";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { requestsReplay } from "@/lib/talk-feedback";
import { usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { StuckModel } from "@/ui/hud/StuckModel";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { KirokuTable } from "@/ui/neon/KirokuTable";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const UI = NEON.ui;

/** 前の 答えで 声を 使った 人は、次の 答えでも すぐ 話せる ように つなぐ（毎回「声で 話す」を 押さなくて よい）。 */
const lastTime = { voice: false };

/**
 * 学生が 自分の ことばで 答える 欄（台本の hanasu。docs/design/29_ネオンモールの仕事.md §2）。
 * - 上に、相手が さいごに 言った 文を もう 一度 出す（聞く ボタンも ある）。
 * - 書いても、声でも よい。声は 字に なって 欄に 入る。自分で 見て、直してから 送る。
 * - 型は ボタンを 押した 時だけ。3回 伝わらなかったら、見本と「つぎへ 進む」が 出る。
 * ○✕は 出さない。返事は 3D の 中の 相手が する（台本に もどる）。
 */
export function Hanasu({ onDone }: { onDone: (answer?: HanasuAnswer) => void }) {
  const h = usePlay((s) => s.hanasu);
  const playVars = usePlay((s) => s.vars);
  const profile = useGame((s) => s.profile);
  const [frames, setFrames] = useState(false);
  const [replay, setReplay] = useState(false);
  /** 欄の 文は、声が 字に なった 物か。 */
  const [spoken, setSpoken] = useState(false);
  const voice = useVoice({
    // 声は 字に する ためだけに 使う（返事の 文は 台本が 決める）
    system: () => NEON.persona.hanasu,
    voice: voiceProfileFor(h?.ask?.who).geminiVoice,
    onTurn: (heard) => {
      if (!heard) return;
      lastTime.voice = true;
      setSpoken(true);
    },
  });
  const connect = useRef(voice.connect);
  useEffect(() => {
    if (lastTime.voice) void connect.current();
  }, []);
  if (!h) return null;
  const vars = { ...playVars, name: profile.name, nickname: profile.nickname };
  const ask = h.ask ? fill(h.ask.text, vars) : "";
  const shown = h.frames.map((f) => fill(f, vars));

  const send = (text: string) => {
    // 「もう 一度 お願いします」は 答えでは ない。同じ 文を もう 一度 見て 聞く
    if (requestsReplay(text)) {
      setReplay(true);
      return;
    }
    onDone({ text, voice: spoken });
  };

  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-2 sm:p-5"
      data-testid="hanasu"
      data-id={h.id}
    >
      <div className="glass-rainbow pop text-ink flex max-h-[min(78dvh,var(--panel-h))] w-full max-w-4xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-[26px] p-3.5 sm:p-5 [&>*]:shrink-0">
        {h.show === "kiroku" && <KirokuTable />}
        {h.ask && (
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
                <span className="inline-flex items-center rounded-full bg-[#5c463a] px-3.5 pt-1 pb-0.5 text-white">
                  <RubyText text={t(`speaker.${h.ask.who}` as UiKey)} />
                </span>
              </p>
              <p
                className="text-xl leading-[2.2] font-extrabold sm:text-2xl"
                data-testid="hanasu-ask"
              >
                <GlossText text={ask} />
              </p>
            </div>
            <SpeakButton text={ask} who={h.ask.who} variant="icon" testid="hanasu-speak" />
          </div>
        )}
        <div className="cream-box flex flex-col gap-2.5 rounded-2xl p-3">
          <TalkInput
            voice={voice}
            heard={voice.heard}
            placeholder={UI.place}
            onSend={send}
            testid="hanasu"
          />
          {spoken && (
            <p className="text-cocoa text-base font-bold" data-testid="hanasu-heard">
              <RubyText text={UI.heard} />
            </p>
          )}
          {replay && (
            <p role="status" className="text-cocoa text-base font-bold" data-testid="hanasu-replay">
              <RubyText text={t("talk.feedback.repeat")} />
            </p>
          )}
          {(shown.length > 0 || h.ladder) && (
            <div className="flex flex-wrap items-start gap-2">
              {shown.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost min-h-11 px-3 py-1 text-base"
                  onClick={() => setFrames((x) => !x)}
                  aria-expanded={frames}
                  data-testid="hanasu-frames"
                >
                  <RubyText text={UI.frames} />
                </button>
              )}
              {h.ladder && (
                <HintLadder ladder={h.ladder} className={`min-w-0 flex-1 ${HINT_ROW}`} />
              )}
            </div>
          )}
          {frames && (
            <div className="flex flex-wrap gap-2" data-testid="hanasu-frame-list">
              {shown.map((f) => (
                <span
                  key={f}
                  className="rounded-xl border-2 border-dashed border-[#c9a36a] bg-[#fff9e8] px-3 pt-2.5 pb-1 text-lg font-bold"
                >
                  <RubyText text={f} />
                </span>
              ))}
              <GlossChips texts={shown} className="basis-full" />
            </div>
          )}
        </div>
        {h.stuck && (
          <StuckModel lines={[fill(h.model, vars)]} onSkip={() => onDone()} testid="hanasu" />
        )}
      </div>
    </div>
  );
}
