import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SettingsScreen } from "@/app/SettingsScreen";
import { MISERU, SAY_MAX_CHARS } from "@/lib/miseru";
import { t, type UiKey } from "@/lib/t";
import { hasSpeechTranscript } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import type { Voice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";

const UI = MISERU.ui;
/** 型の 空いて いる 所（〜）。 */
const BLANK = /〜/g;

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
  kata,
  insert,
  allowEmpty = false,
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
  /** 言い方の 型（「〜は、何人までですか。」）。押すと 欄に 入り、〜の 所に カーソルが 行く。 */
  kata?: readonly string[];
  /** 外から 入れる 言葉（空いて いる 所の「人数」など）。at が 変わる たびに 1回 入れる。 */
  insert?: { text: string; at: number } | null;
  /** 何も 書かないで 送れる（相手が「ゆっくりで、いいですよ。」と 言う 所）。 */
  allowEmpty?: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [lastHeard, setLastHeard] = useState(heard);
  if (heard !== lastHeard) {
    setLastHeard(heard);
    if (heard) setText([...heard].slice(0, SAY_MAX_CHARS).join(""));
  }
  const [settings, setSettings] = useState(false);
  const send = () => {
    if (busy || (!allowEmpty && !hasSpeechTranscript(text))) return;
    // 型の 残りの「〜」は 送らない
    onSend(text.replace(BLANK, "").replace(/ {2,}/g, " ").trim());
    setText("");
  };
  /** 字を 入れて、カーソルを 置く。 */
  const put = useCallback((next: string, at: number) => {
    setText(next);
    window.requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true });
      input.current?.setSelectionRange(at, at);
    });
  }, []);
  /** 型を 入れる。先に 書いた 短い 言葉（「人数」）が あれば、はじめの 〜 に 入れる。 */
  const putKata = (k: string) => {
    const now = text.trim();
    const word = now && !/[。？?〜]/.test(now) ? now : "";
    const at = Math.max(0, k.search(/〜/));
    put((k.slice(0, at) + word + k.slice(at + 1)).slice(0, SAY_MAX_CHARS), at + word.length);
  };
  useEffect(() => {
    if (!insert) return;
    const el = input.current;
    const now = el?.value ?? "";
    const at = el && document.activeElement === el ? (el.selectionStart ?? now.length) : now.length;
    put(now.slice(0, at) + insert.text + now.slice(at), at + insert.text.length);
    // at が 変わった ときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insert?.at]);
  const mic = voice?.mic;
  return (
    <div className="flex flex-col gap-2">
      {kata && kata.length > 0 && (
        <div
          // せまい 画面では 横に 1段（入力の 欄が 下へ 行かない ように）
          className="flex gap-2 overflow-x-auto px-0.5 pt-0.5 pb-2 sm:flex-wrap sm:overflow-visible"
          data-testid={`${testid}-kata`}
        >
          {kata.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => putKata(k)}
              className="pick-card min-h-11 shrink-0 items-center px-3 pt-2.5 pb-1 text-base leading-tight"
            >
              <RubyText text={k} />
            </button>
          ))}
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          ref={input}
          rows={1}
          lang="ja"
          value={text}
          maxLength={SAY_MAX_CHARS}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            onType?.(e.target.value);
          }}
          // Enter で 送る（日本語を 変換して いる 間は 送らない）
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
          className="input [field-sizing:content] max-h-32 min-h-14 min-w-0 flex-1 resize-none pt-3 text-lg leading-relaxed font-bold placeholder:text-base placeholder:text-[#7a6a58]"
          data-testid={`${testid}-input`}
        />
        <button
          type="submit"
          className="btn btn-primary min-h-14 shrink-0 px-6 text-xl"
          disabled={busy || (!allowEmpty && !hasSpeechTranscript(text))}
          data-testid={`${testid}-send`}
        >
          <BtnIcon name="send" /> <RubyText text={UI.send} />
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
              <BtnIcon name="mic" /> <RubyText text={UI.mic} />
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
              className={`btn min-h-14 gap-2 px-6 text-lg ${mic === "talking" ? "btn-coral animate-pulse" : "btn-primary"}`}
              disabled={mic === "judging" || busy}
              onClick={voice.toggle}
              data-testid={`${testid}-mic`}
              data-mic={mic}
            >
              <BtnIcon name={mic === "talking" ? "stop" : mic === "judging" ? "clock" : "mic"} />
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
                    <BtnIcon name="gear" />
                    <RubyText text={t("talk.openSettings")} />
                  </button>
                )}
                <button type="button" className="btn btn-sub" onClick={() => void voice.connect()}>
                  <BtnIcon name="again" />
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
