import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ScreenHead } from "@/app/screen-parts";
import { useSetupComplete } from "@/app/use-setup";
import { checkGeminiKey } from "@/lib/ai/key-check";
import { signOut, useAuth } from "@/lib/auth";
import { useExperienceAccess } from "@/lib/experience-access";
import { deletePhoto, savePhoto, shrinkToSquare } from "@/lib/photo";
import { deleteTeacherPhoto, photoUploaderId, uploadTeacherPhoto } from "@/lib/photo-sync";
import { isKatakanaName, useGame, useSettings } from "@/lib/store";
import { avatarVoiceGender } from "@/lib/speaker-voices";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { t, type UiKey } from "@/lib/t";
import { usePhotoUrl } from "@/ui/use-photo";
import { GlossOff } from "@/ui/GlossOff";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { DialogueAudioSetting } from "@/ui/DialogueAudioControls";
import { IconCamera, IconCheck } from "@/ui/icons";

/**
 * 設定。名前（カタカナ）・ニックネーム・顔写真・ログイン中の アカウント・Gemini のキー・画面の設定。
 * 入れたものはその場で保存する（「保存」を押し忘れて消えないように）。
 * onClose を渡すと、ステージの上に重ねて開く形になり、「もどる」で同じ場面にもどる
 * （メニューから開いたとき。タイトルへ移ると、ステージがやり直しになるため。tomy さん 2026-11-22）。
 */
export function SettingsScreen(props: SettingsProps = {}) {
  // 設定の 文では、ことばを 押せなく する（会話の パネルなどから 重ねて 開いた ときも）
  return (
    <GlossOff>
      <SettingsBody {...props} />
    </GlossOff>
  );
}

type SettingsProps = { onClose?: () => void; finishSetup?: () => void };

function SettingsBody({ onClose, finishSetup }: SettingsProps) {
  const [, navigate] = useLocation();
  const ready = useSetupComplete();
  const needsLogin = useExperienceAccess() !== "open";
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  const nameOk = profile.name.length === 0 || isKatakanaName(profile.name);

  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto px-4 pt-3 pb-8 md:px-6">
      <div
        className={`mx-auto grid grid-cols-1 items-start gap-4 ${finishSetup ? "max-w-[620px]" : "max-w-[1180px] lg:grid-cols-2"}`}
      >
        <div className="lg:col-span-full">
          <ScreenHead
            onBack={() => (onClose ? onClose() : navigate("/"))}
            back={onClose ? "settings.back" : "settings.toTitle"}
            testid="settings-back"
            icon="⚙"
            title={t(finishSetup ? "settings.firstProfile" : "settings.title")}
          />
        </div>

        <section className="glass-rainbow text-ink relative rounded-[var(--r-card)] px-6 pt-5 pb-6">
          <img
            src={`${import.meta.env.BASE_URL}img/nexmax/guide.webp`}
            alt=""
            className="bob pointer-events-none absolute -top-6 right-5 h-24 w-24 drop-shadow-[0_6px_10px_rgba(84,66,130,0.2)] max-[374px]:right-2 max-[374px]:h-16 max-[374px]:w-16"
          />
          <h2 className="mb-2.5 flex items-center gap-2 text-2xl leading-relaxed font-black">
            <EmojiPic ch="👤" className="text-2xl" />
            <RubyText text={t("settings.profile")} />
          </h2>
          {finishSetup && (
            <p className="mb-3 text-sm font-bold" data-testid="settings-first-profile">
              <RubyText text={t("settings.firstProfileHelp")} />
            </p>
          )}
          <div className="flex flex-col gap-3.5">
            <Field label={t("settings.name")} badge="required">
              <input
                className="input"
                value={profile.name}
                placeholder={t("settings.namePlaceholder")}
                onChange={(e) => setProfile({ name: e.target.value })}
                data-testid="settings-name"
                autoComplete="off"
              />
              {!nameOk && (
                <p className="mt-1 text-sm font-extrabold text-[#c43a4b]">
                  <RubyText text={t("settings.nameError")} />
                </p>
              )}
            </Field>
            <Field
              label={t("settings.nickname")}
              badge="required"
              help={t("settings.nicknameHelp")}
            >
              <input
                className="input"
                value={profile.nickname}
                placeholder={t("settings.nicknamePlaceholder")}
                onChange={(e) => setProfile({ nickname: e.target.value })}
                data-testid="settings-nickname"
                autoComplete="off"
              />
            </Field>
            {!finishSetup && (
              <>
                <SchoolField />
                <PhotoField />
              </>
            )}
          </div>
        </section>

        {finishSetup ? (
          <button
            type="button"
            className="btn btn-primary self-center"
            disabled={!ready}
            onClick={finishSetup}
            data-testid="settings-profile-done"
          >
            <RubyText text={t("title.resumeOriginal")} />
          </button>
        ) : (
          <div className="flex flex-col gap-4">
            <AccountSection />
            <GeminiSection />
            <ViewSection />

            <div
              className={`rounded-[var(--r-card)] border-4 border-white p-5 text-center text-lg font-extrabold shadow-[var(--lift-s)] ${
                ready ? "bg-[#d9f3e4] text-[#14523a]" : "bg-[#fff0bd] text-[#6b450a]"
              }`}
              data-testid="settings-status"
            >
              <RubyText
                text={
                  ready
                    ? t("settings.ready")
                    : needsLogin
                      ? t("settings.notReadyLogin")
                      : t("settings.notReady")
                }
              />
              {(ready || needsLogin) && (
                <div className="mt-3">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => (onClose ? onClose() : navigate("/"))}
                  >
                    <RubyText text={onClose ? t("settings.back") : t("settings.toTitle")} />
                  </button>
                </div>
              )}
            </div>
            <a
              href={`${import.meta.env.BASE_URL}credits.txt`}
              className="text-cocoa self-center text-sm font-bold underline"
            >
              <RubyText text={t("title.credits")} />
            </a>
          </div>
        )}
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="glass-rainbow text-ink rounded-[var(--r-card)] px-6 pt-5 pb-6">
      <h2 className="mb-3 flex items-center gap-2 text-2xl leading-relaxed font-black">
        <RubyText text={title} />
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  badge,
  help,
  children,
}: {
  label: string;
  badge?: "required" | "optional";
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 font-extrabold">
        <RubyText text={label} />
        {badge && (
          <span className={`tag text-xs ${badge === "required" ? "tag-coral" : ""}`}>
            <RubyText text={t(badge === "required" ? "settings.required" : "settings.optional")} />
          </span>
        )}
      </span>
      {help && (
        <span className="text-cocoa text-sm font-bold">
          <RubyText text={help} />
        </span>
      )}
      {children}
    </label>
  );
}

/** 先生に 送った 様子（送って いる・送れた・送れなかった・消した）。 */
type TeacherSend = "sending" | "sent" | "failed" | "deleted" | "deleteFailed" | null;

const SEND_TEXT: Record<Exclude<TeacherSend, null | "sending">, UiKey> = {
  sent: "settings.photoSent",
  failed: "settings.photoSendErr",
  deleted: "settings.photoDeleted",
  deleteFailed: "settings.photoDeleteErr",
};

function PhotoField() {
  const setProfile = useGame((s) => s.setProfile);
  const url = usePhotoUrl();
  const [camera, setCamera] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // ログインして いる 間だけ 先生に 送る（docs/design/05_先生の画面.md §13）
  const loggedIn = useAuth((s) => Boolean(s.session)) || photoUploaderId() !== null;
  const [send, setSend] = useState<TeacherSend>(null);
  const failed = send === "failed" || send === "deleteFailed";

  const store = async (blob: Blob) => {
    await savePhoto(blob);
    setProfile({ hasPhoto: true });
    window.dispatchEvent(new Event("nexmax-photo"));
    if (!photoUploaderId()) return;
    setSend("sending");
    setSend((await uploadTeacherPhoto(blob)) ? "sent" : "failed");
  };

  const remove = async () => {
    await deletePhoto();
    setProfile({ hasPhoto: false });
    window.dispatchEvent(new Event("nexmax-photo"));
    if (!photoUploaderId()) return setSend(null);
    setSend((await deleteTeacherPhoto()) ? "deleted" : "deleteFailed");
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const img = await createImageBitmap(file);
    await store(await shrinkToSquare(img, img.width, img.height));
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 font-extrabold">
        <RubyText text={t("settings.photo")} />
        <span className="tag text-xs">
          <RubyText text={t("settings.optional")} />
        </span>
        <span className="tag tag-teal text-xs" data-testid="settings-photo-teacher">
          <EmojiPic ch="👀" />
          <RubyText text={t("settings.photoTeacher")} />
        </span>
      </span>
      <span className="text-cocoa text-sm font-bold">
        <RubyText text={t("settings.photoHelp")} />
      </span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="slot-empty h-28 w-28 overflow-hidden rounded-[var(--r-box)]">
          {url ? (
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <IconCamera className="text-cocoa/50 h-10 w-10" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sub px-4 pt-2.5 pb-1.5 text-sm leading-snug"
            onClick={() => setCamera(true)}
          >
            <IconCamera className="h-4 w-4" />
            <RubyText text={t("settings.photoTake")} />
          </button>
          <button
            type="button"
            className="btn btn-sub px-4 pt-2.5 pb-1.5 text-sm leading-snug"
            onClick={() => fileRef.current?.click()}
          >
            <RubyText text={t("settings.photoUpload")} />
          </button>
          {(url || send === "deleteFailed") && (
            <button
              type="button"
              className="btn btn-sub px-4 pt-2.5 pb-1.5 text-sm leading-snug"
              data-testid="settings-photo-delete"
              onClick={() => void remove()}
            >
              <RubyText text={t("settings.photoDelete")} />
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </div>
      </div>
      <p className="text-cocoa text-xs font-bold" data-testid="settings-photo-note">
        <RubyText text={t(loggedIn ? "settings.photoNote" : "settings.photoNoteLocal")} />
      </p>
      {send && send !== "sending" && (
        <p
          className={`text-xs font-extrabold ${failed ? "text-[#c43a4b]" : "text-[#157a4e]"}`}
          role="status"
          data-testid="settings-photo-send"
          data-state={send}
        >
          {!failed && <IconCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />}
          <RubyText text={t(SEND_TEXT[send])} />
        </p>
      )}
      {camera && <CameraModal onClose={() => setCamera(false)} onShot={store} />}
    </div>
  );
}

function CameraModal({
  onClose,
  onShot,
}: {
  onClose: () => void;
  onShot: (b: Blob) => Promise<void>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(() => !navigator.mediaDevices);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: 960, height: 720 } })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
      })
      .catch(() => setError(true));
    return () => stream?.getTracks().forEach((tr) => tr.stop());
  }, []);

  const shoot = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    await onShot(await shrinkToSquare(v, v.videoWidth, v.videoHeight));
    onClose();
  };

  return (
    <div className="veil fixed inset-0 z-50 grid place-items-center p-4">
      <div className="glass-rainbow pop flex w-full max-w-md flex-col items-center gap-4 rounded-[var(--r-card)] p-5">
        {error ? (
          <p className="font-extrabold text-[#c43a4b]">
            <RubyText text={t("settings.cameraError")} />
          </p>
        ) : (
          <div className="aspect-square w-full overflow-hidden rounded-2xl bg-black">
            <video
              ref={videoRef}
              className="h-full w-full scale-x-[-1] object-cover"
              playsInline
              muted
            />
          </div>
        )}
        <div className="flex gap-3">
          {!error && (
            <button
              type="button"
              className="btn btn-primary rounded-full"
              onClick={() => void shoot()}
            >
              <IconCamera className="h-5 w-5" />
              <RubyText text={t("settings.photoShoot")} />
            </button>
          )}
          <button type="button" className="btn btn-sub rounded-full" onClick={onClose}>
            <RubyText text={t("settings.cancel")} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** 学校（AUPP・CADT）と 期生（1〜5）。academy と 同じ ユーザーの 表に 書く（ログインしているとき）。 */
function SchoolField() {
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  return (
    // ボタンを ならべるので label で つつまない（文字を おすと 1つめの ボタンが 押されてしまう）
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5 font-extrabold">
        <EmojiPic ch="🏫" className="text-xl" />
        <RubyText text={t("settings.school")} />
      </span>
      <span className="text-cocoa text-sm font-bold">
        <RubyText text={t("settings.schoolHelp")} />
      </span>
      <div className="flex flex-col gap-2.5 pt-0.5">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("settings.school")}>
          {UNIVERSITIES.map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={profile.university === u}
              className="pick-card min-w-24 justify-center rounded-full px-5 pt-2 pb-1.5 text-base font-extrabold"
              onClick={() => setProfile({ university: u })}
              data-testid={`settings-school-${u}`}
            >
              {u}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("settings.cohort")}>
          {COHORTS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={profile.cohort === c}
              className="pick-card justify-center rounded-full px-4 pt-2.5 pb-1 text-base leading-snug font-extrabold"
              onClick={() => setProfile({ cohort: c })}
              data-testid={`settings-cohort-${c}`}
            >
              <RubyText text={t("settings.cohortN", { n: c })} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function AccountSection() {
  const [, navigate] = useLocation();
  const session = useAuth((s) => s.session);
  const email = useAuth((s) => s.email);
  const isAdmin = useAuth((s) => s.isAdmin);
  const [logout, setLogout] = useState<"idle" | "pending" | "error">("idle");
  if (!session) return null;
  const doLogout = async () => {
    setLogout("pending");
    try {
      await signOut();
      setLogout("idle");
    } catch {
      setLogout("error");
    }
  };
  return (
    <Section title={t("settings.account")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 font-extrabold text-[#157a4e]">
          <IconCheck className="h-5 w-5" />
          <RubyText text={t("settings.loggedIn")} />
        </span>
        <span className="text-cocoa text-sm font-bold">{email}</span>
        <button
          type="button"
          className="btn btn-sub"
          onClick={() => void doLogout()}
          disabled={logout === "pending"}
          data-testid="settings-logout"
        >
          <RubyText text={t("settings.logout")} />
        </button>
        {isAdmin && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate("/admin")}
            data-testid="settings-admin"
          >
            <RubyText text={t("settings.admin")} />
          </button>
        )}
      </div>
      {logout === "error" && (
        <p className="text-sm font-extrabold text-[#a42b3d]" role="status">
          <RubyText text={t("settings.logoutError")} />
        </p>
      )}
    </Section>
  );
}

function GeminiSection() {
  const geminiKey = useSettings((s) => s.geminiKey);
  const geminiOk = useSettings((s) => s.geminiOk);
  const setSettings = useSettings((s) => s.setSettings);
  const [state, setState] = useState<"idle" | "checking" | UiKey>("idle");

  const check = async () => {
    setState("checking");
    const r = await checkGeminiKey(geminiKey);
    setSettings({ geminiOk: r.ok });
    if (r.ok) setState("settings.geminiOk");
    else
      setState(
        r.reason === "network"
          ? "settings.geminiNetwork"
          : r.reason === "rateLimited"
            ? "settings.geminiRate"
            : "settings.geminiRejected",
      );
  };

  return (
    <Section title={t("settings.gemini")}>
      <Field label={t("settings.gemini")} badge="optional" help={t("settings.geminiHelp")}>
        <input
          className="input font-mono"
          type="password"
          value={geminiKey}
          placeholder={t("settings.geminiPlaceholder")}
          onChange={(e) => setSettings({ geminiKey: e.target.value.trim(), geminiOk: false })}
          autoComplete="off"
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-sub"
          disabled={!geminiKey || state === "checking"}
          onClick={() => void check()}
        >
          <RubyText
            text={t(state === "checking" ? "settings.geminiChecking" : "settings.geminiCheck")}
          />
        </button>
        {(geminiOk || (state !== "idle" && state !== "checking")) && (
          <span className={`font-extrabold ${geminiOk ? "text-[#157a4e]" : "text-[#c43a4b]"}`}>
            <RubyText text={t(geminiOk ? "settings.geminiOk" : (state as UiKey))} />
          </span>
        )}
        <a
          className="text-sm font-extrabold text-[#157a4e] underline"
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
        >
          <RubyText text={t("settings.geminiHowto")} />
        </a>
      </div>
      <p className="text-cocoa text-xs font-bold">
        <RubyText text={t("settings.geminiNote")} />
      </p>
    </Section>
  );
}

function ViewSection() {
  const s = useSettings();
  const avatar = useGame((g) => g.avatar);
  const setAvatar = useGame((g) => g.setAvatar);
  const voiceGender = avatarVoiceGender(avatar);
  return (
    <Section title={t("settings.view")}>
      <Toggle
        label={t("settings.furigana")}
        options={[
          [true, t("settings.on")],
          [false, t("settings.off")],
        ]}
        value={s.furigana}
        onChange={(v) => s.setSettings({ furigana: v })}
      />
      <Toggle
        label={t("settings.quality")}
        options={[
          ["normal", t("settings.qualityNormal")],
          ["low", t("settings.qualityLow")],
        ]}
        value={s.quality}
        onChange={(v) => s.setSettings({ quality: v, qualityChosen: true })}
      />
      <Toggle
        label={t("settings.textSize")}
        options={[
          [1, "A"],
          [1.15, "A+"],
          [1.3, "A++"],
        ]}
        value={s.textScale}
        onChange={(v) => s.setSettings({ textScale: v })}
      />
      <Toggle
        label={t("settings.sound")}
        options={[
          [true, t("settings.on")],
          [false, t("settings.off")],
        ]}
        value={s.sound}
        onChange={(v) => s.setSettings({ sound: v })}
      />
      <DialogueAudioSetting />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-extrabold">
          <RubyText text={t("settings.voiceGender")} />
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-2" data-testid="settings-voice-gender">
            {(
              [
                ["m", t("settings.voiceMale")],
                ["f", t("settings.voiceFemale")],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === voiceGender}
                className={CHOICE}
                onClick={() => setAvatar({ voiceGender: v })}
                data-testid={`settings-voice-${v}`}
              >
                <RubyText text={l} />
              </button>
            ))}
          </div>
          <SpeakButton
            text={t("settings.voiceSample")}
            who="me"
            voiceGender={voiceGender}
            label={t("settings.voiceTest")}
            testid="settings-voice-test"
          />
        </div>
      </div>
    </Section>
  );
}

/** 1つを 選ぶ 札（白い 札。選んだ 物は 黄色）。 */
const CHOICE =
  "pick-card min-w-16 justify-center rounded-full px-4 pt-2.5 pb-1.5 text-base leading-snug font-extrabold";

function Toggle<V extends string | number | boolean>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [V, string][];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="font-extrabold">
        <RubyText text={label} />
      </span>
      <div className="flex gap-2">
        {options.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={v === value}
            className={CHOICE}
            onClick={() => onChange(v)}
          >
            <RubyText text={l} />
          </button>
        ))}
      </div>
    </div>
  );
}
