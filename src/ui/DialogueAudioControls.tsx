import { useDialogueAudio } from "@/lib/dialogue-audio";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const SPEAK_SPEEDS = [0.75, 1, 1.25] as const;
type SpeakSpeed = (typeof SPEAK_SPEEDS)[number];

function nextSpeakSpeed(cur: SpeakSpeed): SpeakSpeed {
  const i = SPEAK_SPEEDS.indexOf(cur);
  return SPEAK_SPEEDS[(i + 1) % SPEAK_SPEEDS.length] ?? 0.75;
}

function formatSpeed(speed: SpeakSpeed): string {
  return speed === 1 ? "1.0x" : `${speed}x`;
}

export function DialogueAudioSetting() {
  const { enabled, setEnabled } = useDialogueAudio();
  const speakSpeed = useSettings((s) => s.speakSpeed ?? 0.75);
  const setSettings = useSettings((s) => s.setSettings);
  return (
    <div className="flex flex-col gap-3">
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
      <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
        <span className="text-sm">
          <RubyText text={t("hud.speakSpeed")} />
        </span>
        <div className="flex items-center gap-1.5" role="group" aria-label={t("hud.speakSpeed")}>
          {SPEAK_SPEEDS.map((sp) => {
            const active = speakSpeed === sp;
            return (
              <button
                key={sp}
                type="button"
                aria-pressed={active}
                data-testid={`settings-speak-speed-${sp}`}
                onClick={() => setSettings({ speakSpeed: sp })}
                className={`min-h-9 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                  active
                    ? "bg-[#137052] text-white shadow-sm"
                    : "bg-[#6c594b] text-white/90 hover:brightness-110"
                }`}
              >
                {formatSpeed(sp)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DialogueAudioButton() {
  const { enabled, sound, setEnabled } = useDialogueAudio();
  const speakSpeed = useSettings((s) => s.speakSpeed ?? 0.75);
  const setSettings = useSettings((s) => s.setSettings);
  return (
    <div className="pointer-events-auto inline-flex shrink-0 items-center gap-1">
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
        className={`inline-flex h-11 shrink-0 items-center gap-1 rounded-full border px-2 py-0 font-extrabold whitespace-nowrap shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5f9b] max-[359px]:px-1.5 sm:gap-1.5 sm:px-2.5 ${enabled ? "border-[#abe0c6] bg-[#e5f8ee] text-[#075338]" : "border-[#ded0bb] bg-[#fffbef] text-[#523b2f]"}`}
      >
        <svg
          aria-hidden="true"
          // ふりがなの 分だけ 漢字が 下に 寄るので、印も 漢字の 高さに そろえる。いちばん せまい スマホ（320）では 印を 省いて 1段に おさめる
          className="relative top-[0.15em] max-[359px]:hidden"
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
        {/* 1段に おさめる（2段に すると 右上の 帯が 太く なる）。スマホの 幅で 音なしの ときは、ON・OFF の 札を 省く */}
        <span className="text-sm leading-none">
          <RubyText text={t("hud.dialogueAudio")} />
        </span>
        <span
          aria-hidden="true"
          className={`relative top-[0.2em] rounded-full px-1.5 py-0.5 text-[10px] leading-none tracking-wider text-white ${enabled ? "bg-[#137052]" : "bg-[#6c594b]"} ${sound ? "" : "hidden sm:inline"}`}
        >
          {enabled ? "ON" : "OFF"}
        </span>
        {!sound && (
          <span className="text-[11px] leading-none">
            <RubyText text={t("hud.dialogueAudioMuted")} />
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={`${t("hud.speakSpeed")} ${formatSpeed(speakSpeed)}`}
        title={t("hud.speakSpeed")}
        data-testid="hud-speak-speed"
        data-speed={speakSpeed}
        onClick={() => setSettings({ speakSpeed: nextSpeakSpeed(speakSpeed) })}
        className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-[#235d6e] bg-[#235d6e] px-2 py-1 text-xs font-black whitespace-nowrap text-white shadow-md hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5f9b] max-[359px]:px-1.5 sm:px-2.5"
      >
        {formatSpeed(speakSpeed)}
      </button>
    </div>
  );
}
