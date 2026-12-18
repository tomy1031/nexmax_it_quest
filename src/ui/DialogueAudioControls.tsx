import { useDialogueAudio } from "@/lib/dialogue-audio";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

export function DialogueAudioSetting() {
  const { enabled, setEnabled } = useDialogueAudio();
  return (
    <label className="flex flex-wrap items-center justify-between gap-3 font-extrabold">
      <span className="flex flex-col gap-1">
        <span>
          <RubyText text={t("settings.teacherDialogueAudio")} />
        </span>
        <span className="text-cocoa text-sm">
          <RubyText text={t("settings.teacherDialogueAudioHelp")} />
        </span>
      </span>
      <input
        type="checkbox"
        className="size-6 accent-[#1f9b6c]"
        aria-label={t("settings.teacherDialogueAudio")}
        checked={enabled}
        data-testid="settings-dialogue-audio"
        onChange={(event) => setEnabled(event.target.checked)}
      />
    </label>
  );
}

export function DialogueAudioButton() {
  const { enabled, sound, setEnabled } = useDialogueAudio();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={t("settings.teacherDialogueAudio")}
      aria-description={sound ? undefined : t("settings.teacherDialogueAudioHelp")}
      title={t(sound ? "settings.teacherDialogueAudio" : "settings.teacherDialogueAudioHelp")}
      data-dialogue-audio-control=""
      data-testid="hud-dialogue-audio"
      onClick={() => setEnabled(!enabled)}
      className={`pointer-events-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-extrabold whitespace-nowrap shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5f9b] ${enabled ? "border-[#abe0c6] bg-[#e5f8ee] text-[#075338]" : "border-[#ded0bb] bg-[#fffbef] text-[#523b2f]"}`}
    >
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9v6h4l5 4V5L7 9z" />
        {enabled && sound ? (
          <path d="M16 9a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10" />
        ) : (
          <path d="m16 10 4 4m0-4-4 4" />
        )}
      </svg>
      <span className="flex flex-col items-start gap-1 text-sm leading-none">
        <RubyText text={t("hud.dialogueAudio")} />
        {!sound && (
          <span className="text-[10px]">
            <RubyText text={t("hud.dialogueAudioMuted")} />
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none tracking-wider text-white ${enabled ? "bg-[#137052]" : "bg-[#6c594b]"}`}
      >
        {enabled ? "ON" : "OFF"}
      </span>
    </button>
  );
}
