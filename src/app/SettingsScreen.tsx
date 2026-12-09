import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useLoginRequired, useSetupComplete } from "@/app/use-setup";
import { checkGeminiKey } from "@/lib/ai/key-check";
import { signInWithGoogle, signOut, useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { deletePhoto, savePhoto, shrinkToSquare } from "@/lib/photo";
import { isKatakanaName, useGame, useSettings } from "@/lib/store";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { t, type UiKey } from "@/lib/t";
import { usePhotoUrl } from "@/ui/use-photo";
import { RubyText } from "@/ui/RubyText";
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

  return (
    <main className="bg-pastel-page relative flex h-full flex-col overflow-hidden">
      <SpringBlobs />
      <div className="soft-scroll relative min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5">
          <header className="flex items-center justify-between gap-3">
            <h1 className="text-ink text-[28px] leading-[1.7] font-extrabold drop-shadow-[0_2px_0_rgba(255,255,255,0.9)]">
              <RubyText text={t("settings.title")} />
            </h1>
            <button
              type="button"
              className="btn btn-ghost min-h-12 px-6 text-lg"
              onClick={() => (onClose ? onClose() : navigate("/"))}
              data-testid="settings-back"
            >
              <RubyText text={onClose ? t("settings.back") : t("settings.toTitle")} />
            </button>
          </header>

          {/* 広い画面では カードの中を 2列にする（左: 名前・ニックネーム・学校・期生と 画面／右: 顔写真・ログイン・Gemini）。
              1280×720 で、必ず 入れる 物と 顔写真が、動かさなくても 見える */}
          <section className="glass text-ink rounded-[28px] px-5 py-4 sm:px-7 sm:py-5">
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <Heading title={t("settings.profile")} />
                <Field label={t("settings.name")} badge="required">
                  <input
                    className="input h-13 text-lg"
                    value={profile.name}
                    placeholder={t("settings.namePlaceholder")}
                    onChange={(e) => setProfile({ name: e.target.value })}
                    data-testid="settings-name"
                    autoComplete="off"
                  />
                  {!nameOk && (
                    <p className="bg-coral-soft text-coral-deep mt-1 rounded-xl px-3 py-0.5 leading-[1.9] font-extrabold">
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
                    className="input h-13 text-lg"
                    value={profile.nickname}
                    placeholder={t("settings.nicknamePlaceholder")}
                    onChange={(e) => setProfile({ nickname: e.target.value })}
                    data-testid="settings-nickname"
                    autoComplete="off"
                  />
                </Field>
                <SchoolField />
                <Divider />
                <ViewSection />
              </div>

              <div className="lg:border-line flex min-w-0 flex-col gap-4 lg:border-l-2 lg:border-dashed lg:pl-10">
                <PhotoField />
                <Divider />
                <LoginSection />
                <Divider />
                <GeminiSection />
                {/* 右の列の 下の あき（広い画面だけ）に、道具を持った ネクマックス（今ある絵） */}
                <div
                  className="mt-auto hidden items-end justify-end gap-3 pt-2 lg:flex"
                  aria-hidden
                >
                  <img
                    src={`${import.meta.env.BASE_URL}img/nexmax/build.webp`}
                    alt=""
                    className="bob h-40 w-40 drop-shadow-[0_8px_10px_rgb(92_62_38/0.16)]"
                    draggable={false}
                  />
                </div>
              </div>
            </div>
          </section>

          <a
            href={`${import.meta.env.BASE_URL}credits.txt`}
            className="text-cocoa self-center text-sm font-bold underline"
          >
            <RubyText text={t("title.credits")} />
          </a>
        </div>
      </div>

      {/* いまの様子と 次の行動は、いつも 画面の下に 出す（下に切れて 見落とさない） */}
      <div className="relative shrink-0 px-4 pt-1.5 pb-3 sm:px-6">
        <div
          className={`mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-[24px] border-2 px-5 py-1.5 text-lg leading-[1.9] font-extrabold shadow-[var(--card-shadow)] ${
            ready
              ? "border-leaf-btn bg-leaf-soft text-leaf-deep"
              : "border-amber-btn bg-amber-soft text-amber-deep"
          }`}
          data-testid="settings-status"
        >
          <span
            aria-hidden
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg leading-none font-black text-white ${ready ? "bg-leaf-btn" : "bg-amber-btn"}`}
          >
            {ready ? <IconCheck className="h-5 w-5" /> : "!"}
          </span>
          <span className="min-w-0">
            <RubyText
              text={
                ready
                  ? t("settings.ready")
                  : loginRequired
                    ? t("settings.notReadyLogin")
                    : t("settings.notReady")
              }
            />
          </span>
          {ready && (
            <button
              type="button"
              className="btn btn-primary min-h-11 px-7 text-lg"
              onClick={() => (onClose ? onClose() : navigate("/"))}
            >
              <RubyText text={onClose ? t("settings.back") : t("settings.toTitle")} />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

/** カードの外の 春の飾り。絵（桜・葉っぱ）が届くまでは、CSS の 丸い ぼかし（桜色・若葉色）だけにする。 */
function SpringBlobs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="bg-sakura/45 absolute -top-20 -left-24 h-80 w-80 rounded-full blur-3xl" />
      <span className="bg-leaf/20 absolute top-1/4 -right-28 h-96 w-96 rounded-full blur-3xl" />
      <span className="bg-sakura/30 absolute right-1/4 -bottom-24 h-64 w-64 rounded-full blur-3xl" />
      <span className="bg-leaf/15 absolute -bottom-28 -left-16 h-80 w-80 rounded-full blur-3xl" />
    </div>
  );
}

/** カードの中の 小見出し（若葉色の まる＋題＋「必ず 入れる」などの札）。 */
function Heading({ title, badge }: { title: string; badge?: "required" | "optional" }) {
  return (
    <h2 className="flex flex-wrap items-center gap-2.5 text-xl leading-[1.9] font-extrabold">
      <span
        className="bg-leaf-btn inline-block h-3.5 w-3.5 shrink-0 rounded-full ring-4 ring-[rgb(28_147_100/0.16)]"
        aria-hidden
      />
      <RubyText text={title} />
      {badge && <Badge kind={badge} />}
    </h2>
  );
}

/** カードの中の 区切り（ミルクティー色の 点線）。 */
function Divider() {
  return <hr className="border-line my-1 border-t-2 border-dashed" />;
}

function Section({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: "required" | "optional";
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <Heading title={title} badge={badge} />
      {children}
    </section>
  );
}

/** 「必ず 入れる」（コーラル）・「あとでも よい」（ココア）の札。色だけでなく 文字でも 分かる。 */
function Badge({ kind }: { kind: "required" | "optional" }) {
  return (
    <span
      className={`pill text-sm leading-[1.75] ${kind === "required" ? "pill-coral" : "pill-cocoa"}`}
    >
      <RubyText text={t(kind === "required" ? "settings.required" : "settings.optional")} />
    </span>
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
    <label className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2 text-lg leading-[1.9] font-extrabold">
        <RubyText text={label} />
        {badge && <Badge kind={badge} />}
      </span>
      {help && (
        <span className="text-cocoa leading-[1.9] font-bold">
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
    <div className="flex flex-col gap-1.5">
      <Heading title={t("settings.photo")} badge="optional" />
      <span className="text-cocoa leading-[1.9] font-bold">
        <RubyText text={t("settings.photoHelp")} />
      </span>
      <div className="mt-1 flex items-center gap-4">
        <div className="cream-box border-line-2 grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-3xl border-2 border-dashed">
          {url ? (
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <IconCamera className="text-cocoa/45 h-11 w-11" />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-ghost min-h-12 px-4"
              onClick={() => setCamera(true)}
            >
              <IconCamera className="h-5 w-5" />
              <RubyText text={t("settings.photoTake")} />
            </button>
            <button
              type="button"
              className="btn btn-ghost min-h-12 px-4"
              onClick={() => fileRef.current?.click()}
            >
              <RubyText text={t("settings.photoUpload")} />
            </button>
            {url && (
              <button
                type="button"
                className="btn btn-coral min-h-12 px-4"
                onClick={async () => {
                  await deletePhoto();
                  setProfile({ hasPhoto: false });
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
          <p className="text-cocoa text-sm leading-[1.9] font-bold">
            <RubyText text={t("settings.photoNote")} />
          </p>
        </div>
      </div>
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
    <div className="scrim fade-in fixed inset-0 z-50 grid place-items-center p-4">
      <div className="glass pop flex w-full max-w-md flex-col items-center gap-4 rounded-[28px] p-5">
        {error ? (
          <p className="text-coral-deep text-lg leading-[1.9] font-extrabold">
            <RubyText text={t("settings.cameraError")} />
          </p>
        ) : (
          <div className="bg-cocoa-deep border-line aspect-square w-full overflow-hidden rounded-3xl border-2">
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
              className="btn btn-primary min-h-12 px-6 text-lg"
              onClick={() => void shoot()}
            >
              <IconCamera className="h-5 w-5" />
              <RubyText text={t("settings.photoShoot")} />
            </button>
          )}
          <button type="button" className="btn btn-ghost min-h-12 px-5 text-lg" onClick={onClose}>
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
    <div className="flex flex-col gap-1">
      <span className="text-lg leading-[1.9] font-extrabold">
        <RubyText text={t("settings.school")} />
      </span>
      <span className="text-cocoa leading-[1.8] font-bold">
        <RubyText text={t("settings.schoolHelp")} />
      </span>
      {/* 選んだ物は みどり＋白い ✓、ほかは ココア（色だけでなく しるしでも 分かる） */}
      <div className="mt-1 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("settings.school")}>
          {UNIVERSITIES.map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={profile.university === u}
              className={`btn min-h-12 gap-1.5 px-3 text-lg ${profile.university === u ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setProfile({ university: u })}
              data-testid={`settings-school-${u}`}
            >
              {profile.university === u && <IconCheck className="h-5 w-5 shrink-0" />}
              {u}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label={t("settings.cohort")}>
          {COHORTS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={profile.cohort === c}
              className={`btn min-h-12 gap-1 px-1 whitespace-nowrap ${profile.cohort === c ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setProfile({ cohort: c })}
              data-testid={`settings-cohort-${c}`}
            >
              {profile.cohort === c && <IconCheck className="h-4 w-4 shrink-0" />}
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
        <p className="text-cocoa leading-[1.9] font-bold">
          <RubyText text={t("settings.loginDemo")} />
        </p>
      ) : problem && !session ? (
        <p
          className="bg-amber-soft text-amber-deep rounded-2xl px-3.5 py-1.5 leading-[1.9] font-extrabold"
          data-testid="login-down"
        >
          <RubyText text={t("settings.loginDown")} />
        </p>
      ) : session ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="pill pill-leaf px-3.5 py-1 leading-[1.75]">
            <IconCheck className="h-5 w-5" />
            <RubyText text={t("settings.loggedIn")} />
          </span>
          <span className="text-cocoa text-sm font-bold">{email}</span>
          <button type="button" className="btn btn-ghost min-h-11" onClick={() => void signOut()}>
            <RubyText text={t("settings.logout")} />
          </button>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-teal min-h-11"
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
          className="btn btn-sky min-h-12 self-start px-6 text-lg"
          onClick={() => void signInWithGoogle()}
        >
          <RubyText text={t("settings.login")} />
        </button>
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
    <Section title={t("settings.gemini")} badge="optional">
      <span className="text-cocoa leading-[1.9] font-bold">
        <RubyText text={t("settings.geminiHelp")} />
      </span>
      <input
        className="input h-13 font-mono"
        type="password"
        value={geminiKey}
        placeholder={t("settings.geminiPlaceholder")}
        onChange={(e) => setSettings({ geminiKey: e.target.value.trim(), geminiOk: false })}
        autoComplete="off"
        aria-label={t("settings.gemini")}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-ghost min-h-11"
          disabled={!geminiKey || state === "checking"}
          onClick={() => void check()}
        >
          <RubyText
            text={t(state === "checking" ? "settings.geminiChecking" : "settings.geminiCheck")}
          />
        </button>
        {(geminiOk || (state !== "idle" && state !== "checking")) && (
          <span
            className={`leading-[1.9] font-extrabold ${geminiOk ? "text-leaf-deep" : "text-coral-deep"}`}
          >
            <RubyText text={t(geminiOk ? "settings.geminiOk" : (state as UiKey))} />
          </span>
        )}
        <a
          className="text-leaf-deep leading-[1.9] font-extrabold underline"
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
        >
          <RubyText text={t("settings.geminiHowto")} />
        </a>
      </div>
      <p className="text-cocoa text-sm leading-[1.9] font-bold">
        <RubyText text={t("settings.geminiNote")} />
      </p>
    </Section>
  );
}

function ViewSection() {
  const s = useSettings();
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
        onChange={(v) => s.setSettings({ quality: v })}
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
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-lg leading-[1.9] font-extrabold">
        <RubyText text={label} />
      </span>
      <div className="cream-box flex gap-1.5 rounded-[18px] p-1" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={v === value}
            className={`flex min-h-11 items-center gap-1 rounded-[14px] px-3.5 font-extrabold text-white transition ${
              v === value
                ? "bg-leaf-btn shadow-[inset_0_2px_0_rgb(255_255_255/0.25),0_2px_0_var(--color-leaf-deep)]"
                : "bg-cocoa-btn hover:brightness-110"
            }`}
            onClick={() => onChange(v)}
          >
            {v === value && <IconCheck className="h-4 w-4 shrink-0" />}
            <RubyText text={l} />
          </button>
        ))}
      </div>
    </div>
  );
}
