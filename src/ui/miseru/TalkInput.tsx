import { useState, type ReactNode } from "react";
import { SettingsScreen } from "@/app/SettingsScreen";
import { MISERU, SAY_MAX_CHARS } from "@/lib/miseru";
import { t, type UiKey } from "@/lib/t";
import { hasSpeechTranscript } from "@/lib/talk-feedback";
import type { Voice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";

const UI = MISERU.ui;

/** 書いて 送る 欄と、声で 話す ボタン（どちらでも よい。キーが 無くても 書いて 進める）。 */
export function TalkInput({
  voice,
  placeholder,
  busy = false,
  onSend,
  onType,
  heard,
  extra,
  testid,
}: {
  voice?: Voice;
  placeholder: string;
  busy?: boolean;
  onSend: (text: string) => void;
  /** 打って いる 間の 文（まんがの 吹き出しに そのまま 出す）。 */
  onType?: (text: string) => void;
  /** 声で 聞きとった 文。欄に 入れて、自分で 見て 直してから 送る。 */
  heard?: string;
  /** 「声で 話す」の 横に ならべる ボタン。 */
  extra?: ReactNode;
  testid: string;
}) {
  const [text, setText] = useState("");
  const [lastHeard, setLastHeard] = useState(heard);
  if (heard !== lastHeard) {
    setLastHeard(heard);
    if (heard) setText([...heard].slice(0, SAY_MAX_CHARS).join(""));
  }
  const [settings, setSettings] = useState(false);
  const send = () => {
    if (busy || !hasSpeechTranscript(text)) return;
    onSend(text.trim());
    setText("");
  };
  const mic = voice?.mic;
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex items-stretch gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          type="text"
          lang="ja"
          value={text}
          maxLength={SAY_MAX_CHARS}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            onType?.(e.target.value);
          }}
          className="text-ink min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-[#8a7357] bg-white px-3 text-lg font-bold outline-none placeholder:text-base placeholder:text-[#7a6a58] focus:border-[#2f7d5b]"
          data-testid={`${testid}-input`}
        />
        <button
          type="submit"
          className="btn btn-primary shrink-0"
          disabled={busy || !hasSpeechTranscript(text)}
          data-testid={`${testid}-send`}
        >
          <RubyText text={UI.send} />
        </button>
      </form>
      {voice && (
        <div className="flex flex-wrap items-center gap-2">
          {voice.status === "off" && (
            <button
              type="button"
              className="btn btn-sub"
              onClick={() => void voice.connect()}
              data-testid={`${testid}-voice`}
            >
              🎤 <RubyText text={UI.mic} />
            </button>
          )}
          {voice.status === "connecting" && (
            <p className="text-cocoa animate-pulse font-extrabold">
              <RubyText text={t("talk.connecting")} />
            </p>
          )}
          {voice.status === "live" && (
            <button
              type="button"
              className={`flex min-h-12 items-center gap-2 rounded-full border-2 px-5 text-lg font-extrabold text-white ${mic === "talking" ? "animate-pulse border-[#8f2838] bg-[#c23a4e]" : mic === "judging" ? "border-[#48362c] bg-[#6e5648]" : "border-[#136848] bg-[#177a53]"}`}
              disabled={mic === "judging" || busy}
              onClick={voice.toggle}
              data-testid={`${testid}-mic`}
              data-mic={mic}
            >
              🎤
              <RubyText
                text={t(
                  mic === "talking"
                    ? "talk.talking"
                    : mic === "judging"
                      ? "talk.judging"
                      : "talk.mic",
                )}
              />
            </button>
          )}
          {voice.status === "error" && voice.error && (
            <div className="flex w-full flex-col gap-1.5" data-testid={`${testid}-voice-error`}>
              <p className="text-base font-bold">
                <RubyText text={t(`talk.err.${voice.error}` as UiKey)} />
              </p>
              <div className="flex flex-wrap gap-2">
                {(voice.error === "noKey" || voice.error === "key") && (
                  <button type="button" className="btn btn-sub" onClick={() => setSettings(true)}>
                    <RubyText text={t("talk.openSettings")} />
                  </button>
                )}
                <button type="button" className="btn btn-sub" onClick={() => void voice.connect()}>
                  <RubyText text={t("talk.retry")} />
                </button>
              </div>
            </div>
          )}
          {extra}
        </div>
      )}
      {settings && (
        <div className="pointer-events-auto fixed inset-0 z-40">
          <SettingsScreen
            onClose={() => {
              setSettings(false);
              void voice?.connect();
            }}
          />
        </div>
      )}
    </div>
  );
}
