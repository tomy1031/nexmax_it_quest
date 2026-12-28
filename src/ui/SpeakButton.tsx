import { useEffect, useRef } from "react";
import { speakJa, speakKeyOf, stopSpeak, useCanSpeak, useSpeakState } from "@/lib/speak";
import type { Figure } from "@/lib/store";
import { t } from "@/lib/t";
import { IconSpeaker, IconStop } from "@/ui/icons";
import { RubyText } from "@/ui/RubyText";

/**
 * セリフ・案内を 声で 聞く スピーカーボタン（tomy さん 2026-12-10）。
 * 形と 色は どの 画面でも 同じ（茶の 丸い ボタン。鳴って いる 間だけ 黄色）。濃い 地に 白文字・白ふりがな。
 * 鳴って いる ときに もう 一度 押すと 止まる。
 */
export function SpeakButton({
  text,
  who = "nexmax",
  voiceGender,
  variant = "pill",
  label,
  stopPropagation = false,
  className = "",
  testid,
  localOnly = false,
}: {
  text: string;
  who?: string;
  voiceGender?: Figure;
  /** pill =「🔊 聞く」の 横長ボタン / icon = 小さい 丸い 🔊 ボタン */
  variant?: "pill" | "icon";
  /** pill の ラベルを 変えたい とき（例:「ためし聞き」）。 */
  label?: string;
  stopPropagation?: boolean;
  className?: string;
  testid?: string;
  /** 練習の見本など、事前音声・端末の音声だけを使う。閉じたら、この再生を止める。 */
  localOnly?: boolean;
}) {
  const canSpeak = useCanSpeak(localOnly, text, who, voiceGender);
  const stopLocal = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stopLocal.current?.(), [text, who]);
  const activeKey = useSpeakState((s) => s.activeKey);
  const status = useSpeakState((s) => s.status);
  if (!canSpeak || !text.trim()) return null;

  const myKey = speakKeyOf(text, who);
  const isMe = activeKey === myKey && status !== "idle";
  const loading = isMe && status === "loading";
  const playing = isMe && status === "playing";

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) e.stopPropagation();
    if (isMe) {
      stopSpeak();
      return;
    }
    const stop = speakJa(text, { who, voiceGender, key: myKey, localOnly });
    if (localOnly) stopLocal.current = stop;
  };

  if (variant === "icon") {
    return (
      <button
        type="button"
        aria-label={t(isMe ? "hud.speakStop" : "hud.speak")}
        aria-pressed={isMe}
        title={t(isMe ? "hud.speakStop" : "hud.speak")}
        onClick={onClick}
        data-testid={testid}
        className={`btn ${isMe ? "btn-gold ring-2 ring-[#ffcf4a]" : "btn-sub"} phone:h-11 phone:w-11 h-9 w-9 shrink-0 p-0 text-base ${
          loading ? "animate-pulse" : ""
        } ${className}`}
      >
        {playing ? <IconStop className="h-4 w-4" /> : <IconSpeaker className="h-5 w-5" />}
      </button>
    );
  }

  const word = loading
    ? t("hud.speakLoading")
    : playing
      ? t("hud.speakStop")
      : (label ?? t("hud.speak"));
  return (
    <button
      type="button"
      aria-label={word}
      aria-pressed={isMe}
      onClick={onClick}
      data-testid={testid}
      className={`btn ${isMe ? "btn-gold ring-2 ring-[#ffcf4a]" : "btn-sub"} min-h-11 shrink-0 gap-1.5 px-3.5 pt-2.5 pb-1.5 text-base leading-snug ${
        loading ? "animate-pulse" : ""
      } ${className}`}
    >
      {playing ? (
        <IconStop className="h-4 w-4 shrink-0" />
      ) : (
        <IconSpeaker className="h-5 w-5 shrink-0" />
      )}
      <RubyText text={word} />
    </button>
  );
}
