import { useAuth, verifiedTeacherId } from "@/lib/auth";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { teacherDialogueAudioEnabled } from "@/lib/teacher-dialogue-audio";
import { RubyText } from "@/ui/RubyText";

export function TeacherDialogueAudioSetting() {
  const teacherId = useAuth(verifiedTeacherId);
  const choices = useSettings((s) => s.teacherDialogueAudio);
  if (!teacherId) return null;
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
        checked={teacherDialogueAudioEnabled(teacherId, choices)}
        data-testid="settings-teacher-dialogue-audio"
        onChange={(event) => {
          if (verifiedTeacherId(useAuth.getState()) !== teacherId) return;
          const { teacherDialogueAudio, setSettings } = useSettings.getState();
          setSettings({
            teacherDialogueAudio: { ...teacherDialogueAudio, [teacherId]: event.target.checked },
          });
        }}
      />
    </label>
  );
}
