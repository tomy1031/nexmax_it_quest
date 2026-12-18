import { useEffect, useRef } from "react";
import { speakJa, speakKeyOf, stopSpeak, useCanSpeak, useSpeakState } from "@/lib/speak";
import type { Figure } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * セリフ・案内を 声で 聞く スピーカーボタン（tomy さん 2026-12-10）。
 * 濃い 地の 色に 白文字・白ふりがな（AGENTS.md ルール2）。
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
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2c23] text-sm font-extrabold text-white shadow-xs transition active:translate-y-0.5 ${
          isMe ? "bg-[#8a5a0c] ring-2 ring-[#e0a020]" : "bg-[#4a382c] hover:bg-[#5e4738]"
        } ${loading ? "animate-pulse" : ""} ${className}`}
      >
        <span aria-hidden>{loading ? "…" : playing ? "⏹" : "🔊"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={isMe}
      onClick={onClick}
      data-testid={testid}
      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border-2 border-[#3b2c23] px-3.5 pt-2.5 pb-1.5 text-base leading-snug font-extrabold text-white shadow-[0_3px_0_#3b2c23] transition active:translate-y-0.5 ${
        isMe ? "bg-[#8a5a0c] ring-2 ring-[#e0a020]" : "bg-[#4a382c] hover:bg-[#5e4738]"
      } ${loading ? "animate-pulse" : ""} ${className}`}
    >
      <span aria-hidden>{loading ? "⏳" : playing ? "⏹" : "🔊"}</span>
      <RubyText
        text={
          loading ? t("hud.speakLoading") : playing ? t("hud.speakStop") : (label ?? t("hud.speak"))
        }
      />
    </button>
  );
}
