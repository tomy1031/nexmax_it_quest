import { useAuth, verifiedTeacherId } from "@/lib/auth";
import { useSettings } from "@/lib/store";

/** アカウントのIDと重ならない、この端末でログインしていない人の設定。 */
const GUEST = "";

export function dialogueAudioEnabled(
  accountId: string | null,
  isTeacher: boolean,
  choices: Readonly<Record<string, boolean>>,
): boolean {
  const choice = choices?.[accountId ?? GUEST];
  return typeof choice === "boolean" ? choice : Boolean(accountId && isTeacher);
}

/** 画面上のボタンと設定画面は、同じ端末・同じアカウントの値を読む。 */
export function useDialogueAudio() {
  const accountId = useAuth((s) => s.session?.user.id ?? null);
  const teacherId = useAuth(verifiedTeacherId);
  const enabled = useSettings((s) =>
    dialogueAudioEnabled(accountId, Boolean(teacherId), s.teacherDialogueAudio),
  );
  const sound = useSettings((s) => s.sound);
  const setEnabled = (value: boolean) => {
    if ((useAuth.getState().session?.user.id ?? null) !== accountId) return;
    const { teacherDialogueAudio, setSettings } = useSettings.getState();
    setSettings({ teacherDialogueAudio: { ...teacherDialogueAudio, [accountId ?? GUEST]: value } });
  };
  return { accountId, enabled, sound, setEnabled };
}

/** 会話のスペースキーは、読み上げボタンにフォーカスしているときは取らない。 */
export function targetsDialogueAudioControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-dialogue-audio-control]") !== null;
}
