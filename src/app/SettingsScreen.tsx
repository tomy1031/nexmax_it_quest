import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useLoginRequired, useSetupComplete } from "@/app/use-setup";
import { checkGeminiKey } from "@/lib/ai/key-check";
import { signInWithGoogle, signOut, useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { deletePhoto, savePhoto, shrinkToSquare } from "@/lib/photo";
import { faceModeOf, isKatakanaName, useGame, useSettings, type FaceMode } from "@/lib/store";
import { avatarVoiceGender } from "@/lib/speaker-voices";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { t, type UiKey } from "@/lib/t";
import { useAvatarPortrait, usePhotoUrl } from "@/ui/use-photo";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { IconCamera, IconCheck } from "@/ui/icons";

/**
 * 設定。名前（カタカナ）・ニックネーム・顔写真・Google ログイン・Gemini のキー・画面の設定。
 * 入れたものはその場で保存する（「保存」を押し忘れて消えないように）。
 * onClose を渡すと、ステージの上に重ねて開く形になり、「もどる」で同じ場面にもどる
 * （メニューから開いたとき。タイトルへ移ると、ステージがやり直しになるため。tomy さん 2026-11-22）。
 */
export function SettingsScreen({ onClose }: { onClose?: () => void } = {}) {
  const [, navigate] = useLocation();
  const ready = useSetupComplete();
  const loginRequired = useLoginRequired();
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  const nameOk = profile.name.length === 0 || isKatakanaName(profile.name);

  const BASE = import.meta.env.BASE_URL;

  return (
    <main
      className="bg-pastel-page h-full overflow-y-auto px-4 py-6"
      style={{
        backgroundImage: `url(${BASE}img/ui/bg-settings-sky.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <div className="mx-auto flex max-w-[620px] flex-col gap-4">
        <div className="flex items-center justify-start">
          <button
            type="button"
            className="btn btn-sub rounded-full px-4 py-1.5 text-sm"
            onClick={() => (onClose ? onClose() : navigate("/"))}
            data-testid="settings-back"
          >
            <RubyText text={onClose ? t("settings.back") : t("settings.toTitle")} />
          </button>
        </div>

        {/* メインカード：見本準拠の 5px パステル虹枠＋鮮やかな青いリボンに直接白文字＋右肩に公式ネクマックス */}
        <section
          className="text-ink relative mt-3 rounded-[30px] border-[5px] border-transparent px-6 pt-12 pb-6 shadow-[0_16px_38px_rgba(68,116,164,0.18)] sm:px-7"
          style={{
            background:
              "linear-gradient(180deg,#fffef9 0%,#fff8ec 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
          }}
        >
          <div className="pointer-events-none absolute -top-11 left-1/2 flex -translate-x-1/2 items-center justify-center">
            <img
              src={`${BASE}img/ui/ribbon-blue.webp`}
              alt=""
              className="h-22 w-auto max-w-[360px] drop-shadow-[0_6px_12px_rgba(32,118,200,0.28)]"
            />
            <h1 className="absolute top-[14px] flex items-center gap-1.5 text-[20px] leading-tight font-black tracking-wide text-white [text-shadow:0_2px_4px_rgba(16,74,136,0.55)]">
              <span aria-hidden className="mt-1 text-lg">
                ⚙
              </span>
              <RubyText text={t("settings.title")} />
            </h1>
          </div>
          <img
            src={`${BASE}img/nexmax/guide.webp`}
            alt=""
            className="bob pointer-events-none absolute -top-12 right-4 h-19 w-19 drop-shadow-[0_6px_10px_rgba(44,104,158,0.22)]"
          />
          <h2 className="mb-2.5 flex items-center gap-2 text-lg font-extrabold text-[#5c463a]">
            <span aria-hidden>👤</span>
            <RubyText text={t("settings.profile")} />
          </h2>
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
            <SchoolField />
            <PhotoField />
            <FaceField />
          </div>
        </section>

        <LoginSection />
        <GeminiSection />
        <ViewSection />

        <div
          className={`rounded-[24px] border-2 p-4 text-center text-lg font-extrabold shadow-md ${
            ready
              ? "border-[#23a86b] bg-[#e9fbf1] text-[#146e48]"
              : "border-[#e2b238] bg-[#fff7dc] text-[#7a4f0a]"
          }`}
          data-testid="settings-status"
        >
          <RubyText
            text={
              ready
                ? t("settings.ready")
                : loginRequired
                  ? t("settings.notReadyLogin")
                  : t("settings.notReady")
            }
          />
          {ready && (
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
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="glass-rainbow text-ink rounded-[28px] p-5">
      <h2 className="mb-3 flex items-center gap-2 text-xl font-extrabold">
        <span className="inline-block h-3 w-3 rounded-full bg-[#24a878]" aria-hidden />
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
          <span
            className={`inline-block rounded-full px-2.5 pt-2 pb-0.5 text-xs leading-snug font-extrabold text-white ${badge === "required" ? "bg-[#d94f61]" : "bg-[#6e5648]"}`}
          >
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

function PhotoField() {
  const setProfile = useGame((s) => s.setProfile);
  const url = usePhotoUrl();
  const [camera, setCamera] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const store = async (blob: Blob) => {
    await savePhoto(blob);
    setProfile({ hasPhoto: true });
    window.dispatchEvent(new Event("nexmax-photo"));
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
        <span className="inline-block rounded-full bg-[#6e5648] px-2.5 pt-2 pb-0.5 text-xs leading-snug font-extrabold text-white">
          <RubyText text={t("settings.optional")} />
        </span>
      </span>
      <span className="text-cocoa text-sm font-bold">
        <RubyText text={t("settings.photoHelp")} />
      </span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="cream-box grid h-28 w-28 place-items-center overflow-hidden rounded-2xl">
          {url ? (
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <IconCamera className="text-cocoa/50 h-10 w-10" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sub rounded-full px-4 py-2 text-sm"
            onClick={() => setCamera(true)}
          >
            <IconCamera className="h-4 w-4" />
            <RubyText text={t("settings.photoTake")} />
          </button>
          <button
            type="button"
            className="btn btn-sub rounded-full px-4 py-2 text-sm"
            onClick={() => fileRef.current?.click()}
          >
            <RubyText text={t("settings.photoUpload")} />
          </button>
          {url && (
            <button
              type="button"
              className="btn btn-sub rounded-full px-4 py-2 text-sm"
              data-testid="settings-photo-delete"
              onClick={async () => {
                await deletePhoto();
                // 写真を 消したら アバターの 顔に もどす
                setProfile({ hasPhoto: false, faceMode: "avatar" });
                window.dispatchEvent(new Event("nexmax-photo"));
              }}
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
      <p className="text-cocoa text-xs font-bold">
        <RubyText text={t("settings.photoNote")} />
      </p>
      {camera && <CameraModal onClose={() => setCamera(false)} onShot={store} />}
    </div>
  );
}

/**
 * 自分の 顔（3D の 自分・チャット・修了証）。はじめは アバターの 顔、写真が あれば 写真の 顔も 選べる。
 * tomy さん 2026-12-10「自分のキャラクターの顔はデフォルトはアバターの顔、設定で写真の顔にもできます。」
 */
function FaceField() {
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  const mode = faceModeOf(profile);
  const photo = usePhotoUrl();
  // 見本は どちらも 3D の 自分（写真の 顔は、3D で どう 見えるかを 見せる）
  const portrait = useAvatarPortrait();
  const photoPortrait = useAvatarPortrait(photo);
  const choices: { id: FaceMode; label: string; img: string | null; ok: boolean }[] = [
    { id: "avatar", label: t("settings.faceAvatar"), img: portrait, ok: true },
    {
      id: "photo",
      label: t("settings.facePhoto"),
      img: photo ? photoPortrait : null,
      ok: Boolean(profile.hasPhoto),
    },
  ];
  return (
    <div className="flex flex-col gap-2" data-testid="settings-face">
      <span className="font-extrabold">
        <RubyText text={t("settings.face")} />
      </span>
      <span className="text-cocoa text-sm font-bold">
        <RubyText text={t("settings.faceHelp")} />
      </span>
      <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={t("settings.face")}>
        {choices.map((c) => {
          const on = mode === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!c.ok}
              data-testid={`settings-face-${c.id}`}
              onClick={() => setProfile({ faceMode: c.id })}
              className={`relative flex w-44 flex-col items-center gap-2 rounded-[22px] border-[3px] px-3 pt-3 pb-2.5 font-extrabold transition ${
                on
                  ? "border-[#1f9b6c] bg-[#e9fbf1] shadow-md"
                  : c.ok
                    ? "border-[#e6d4b3] bg-[#fffaf0] hover:border-[#9fd9bd]"
                    : "cursor-not-allowed border-dashed border-[#e6d4b3] bg-[#fffaf0]/70"
              }`}
            >
              {on && (
                <span className="absolute top-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-[#1f9b6c] text-white shadow-sm">
                  <IconCheck className="h-4 w-4" />
                </span>
              )}
              <span
                className={`grid h-24 w-24 place-items-center overflow-hidden rounded-full border-4 border-white shadow-[0_4px_10px_rgba(110,86,72,0.18)] ${
                  c.ok
                    ? "bg-[radial-gradient(circle_at_35%_30%,#ffffff_0%,#ffe4ef_60%,#e4f4ff_100%)]"
                    : "bg-[#f4ece0]"
                }`}
              >
                {c.img ? (
                  <img src={c.img} alt="" className="h-full w-full scale-110 object-contain pt-1" />
                ) : (
                  <IconCamera className="text-cocoa/40 h-9 w-9" />
                )}
              </span>
              <span className={c.ok ? "text-ink" : "text-cocoa/70"}>
                <RubyText text={c.label} />
              </span>
            </button>
          );
        })}
      </div>
      {!profile.hasPhoto && (
        <p className="text-cocoa text-xs font-bold" data-testid="settings-face-hint">
          <RubyText text={t("settings.faceNeedPhoto")} />
        </p>
      )}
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#3b2c23]/55 p-4">
      <div className="glass-rainbow pop flex w-full max-w-md flex-col items-center gap-4 rounded-[30px] p-5">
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
        <span aria-hidden>🏫</span>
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
              className={`btn rounded-full px-5 py-1.5 text-sm ${profile.university === u ? "btn-primary" : "btn-sub"}`}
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
              className={`btn rounded-full px-4 py-1.5 text-sm ${profile.cohort === c ? "btn-primary" : "btn-sub"}`}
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

function LoginSection() {
  const [, navigate] = useLocation();
  const session = useAuth((s) => s.session);
  const email = useAuth((s) => s.email);
  const isAdmin = useAuth((s) => s.isAdmin);
  const problem = useAuth((s) => s.problem);
  return (
    <Section title={t("settings.loginTitle")}>
      {!isSupabaseConfigured ? (
        <p className="text-cocoa font-bold">
          <RubyText text={t("settings.loginDemo")} />
        </p>
      ) : problem && !session ? (
        <p className="font-extrabold text-[#b45a0c]" data-testid="login-down">
          <RubyText text={t("settings.loginDown")} />
        </p>
      ) : session ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 font-extrabold text-[#157a4e]">
            <IconCheck className="h-5 w-5" />
            <RubyText text={t("settings.loggedIn")} />
          </span>
          <span className="text-cocoa text-sm font-bold">{email}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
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
      ) : (
        <button
          type="button"
          className="btn btn-primary self-start"
          onClick={() => void signInWithGoogle()}
        >
          <RubyText text={t("settings.login")} />
        </button>
      )}
      {isSupabaseConfigured && (
        <p className="text-cocoa text-sm font-bold" data-testid="settings-send-notice">
          <RubyText text={t("settings.sendNotice")} />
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
          className="btn btn-ghost"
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-extrabold">
          <RubyText text={t("settings.voiceGender")} />
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="cream-box flex gap-1.5 rounded-2xl p-1"
            data-testid="settings-voice-gender"
          >
            {(
              [
                ["m", t("settings.voiceMale")],
                ["f", t("settings.voiceFemale")],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                className={`rounded-xl px-3.5 pt-2.5 pb-1.5 leading-snug font-extrabold text-white transition ${
                  v === voiceGender ? "bg-[#1f9b6c] shadow-sm" : "bg-[#6e5648] hover:bg-[#7d6253]"
                }`}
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
      <div className="cream-box flex gap-1.5 rounded-2xl p-1">
        {options.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            className={`rounded-xl px-3.5 pt-2.5 pb-1.5 leading-snug font-extrabold text-white transition ${
              v === value ? "bg-[#1f9b6c] shadow-sm" : "bg-[#6e5648] hover:bg-[#7d6253]"
            }`}
            onClick={() => onChange(v)}
          >
            <RubyText text={l} />
          </button>
        ))}
      </div>
    </div>
  );
}
