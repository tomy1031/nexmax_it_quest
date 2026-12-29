import { useEffect, useState, type CSSProperties } from "react";
import { useLocation, useSearch } from "wouter";
import { CreditsDialog } from "@/app/CreditsDialog";
import { useSetupComplete } from "@/app/use-setup";
import { signInWithGoogle, useAuth } from "@/lib/auth";
import { useExperienceAccess } from "@/lib/experience-access";
import { clearLoginDestination, getLoginDestination } from "@/lib/login-return";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { KANJI } from "@/lib/text/furigana";
import { useView } from "@/lib/viewport";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { LoadingStrip } from "@/ui/LoadingMeter";
import { IconBookOpen, IconGearSolid, IconPlay } from "@/ui/icons";

/**
 * タイトル。tomy さんの新しいタイトル画像（1672×941）を背景にし、添付されたどう森ふうボタンのイメージに合わせて
 * 帯（ふりがな付き）と 3つのボタンを同じ大きさで重ねる（tomy さん 2026-11-24）。
 *
 * 画像の 16:9 の箱を画面いっぱいに置き、位置は箱に対する %（縦）と --cq（1cqw = 箱の横幅の 1%）で書く。
 * 新しいタイトル画像（1672×941）の帯の位置: x=559〜1061（中心 x=810）・y=376〜430（中心 y=403）。
 * ボタンの大きさは前と同じ（スタート 350×66、ストーリー・設定 313×52）で、帯の中心 x=810 にそろえる。
 * Google ログインが 必要な ときは、スタートと 同じ 場所に 出す。
 *
 * スマホだけ、置き方を 変える（tomy さん 2026-12-28「解像度によって表示が異なるため、表示方法に工夫が必要です」）。
 * - 縦（tall）: 縦長の 絵（title-tate）に、ロゴ（logo）・帯・ボタンを 上から 順に 置く。まん中の あいた 所に ネクマックスが 入る。
 * - 横で 低い（low）: 同じ 絵の 上に、スタート 1段・ストーリーと 設定を 横に ならべた 1段。
 * 帯と ボタンの 形・色は 同じ。--cq に その 画面の 長さを 入れて、大きさだけ 変える。
 */
const px = (n: number) => `calc(${(n / 1672) * 100} * var(--cq))`;
const py = (n: number) => `${(n / 941) * 100}%`;
/** はばが width の とき、絵の 上の n 点が ちょうど width に なる --cq。 */
const cq = (width: string, n: number) =>
  ({ "--cq": `calc(${width} / ${(n / 1672) * 100})` }) as CSSProperties;

const BASE = import.meta.env.BASE_URL;
/** 帯の まん中（絵の 上の 横の 位置）。 */
const MID = 828.5;

export function TitleScreen() {
  const [, navigate] = useLocation();
  const ready = useSetupComplete();
  const access = useExperienceAccess();
  const needsLogin = access !== "open";
  const checking = access === "checking";
  const unavailable = access === "unavailable";
  const unconfigured = access === "unconfigured";
  const search = useSearch();
  const message = new URLSearchParams(search).get("login");
  const adminStatus = useAuth((s) => s.adminStatus);
  const isAdmin = useAuth((s) => s.isAdmin);
  const pendingTeacher = message === "teacher-retry" ? getLoginDestination() : null;
  const retryTeacher = !needsLogin && pendingTeacher?.kind === "teacher";
  const [loginState, setLoginState] = useState<"idle" | "opening" | "error">("idle");
  const opening = loginState === "opening";
  const [artReady, setArtReady] = useState(false);
  const [credits, setCredits] = useState(false);
  const loginFailed = loginState === "error" || (loginState === "idle" && message === "retry");
  const cancelled = loginState === "idle" && message === "cancelled";
  const notice = unconfigured
    ? t("title.loginUnconfigured")
    : unavailable
      ? t("title.loginUnavailable")
      : needsLogin
        ? checking || opening
          ? null
          : cancelled
            ? t("title.loginCancelled")
            : loginFailed
              ? t("title.loginRetry")
              : null
        : retryTeacher
          ? t("title.loginTeacherRetry")
          : message === "teacher-denied"
            ? t("title.loginTeacherDenied")
            : !ready
              ? t("title.setupGuide")
              : null;
  const start = async () => {
    if (unavailable) {
      window.location.reload();
      return;
    }
    if (!needsLogin) {
      if (retryTeacher) {
        if (adminStatus === "unavailable") window.location.reload();
        if (adminStatus !== "ready") return;
        clearLoginDestination();
        navigate(isAdmin ? pendingTeacher.path : "/?login=teacher-denied", { replace: true });
        return;
      }
      navigate(ready ? "/dive" : "/settings?setup=1");
      return;
    }
    if (checking || opening || unconfigured) return;
    setLoginState("opening");
    try {
      await signInWithGoogle();
    } catch {
      setLoginState("error");
    }
  };
  const furigana = useSettings((s) => s.furigana);
  useEffect(() => {
    const returned = (event: PageTransitionEvent) => {
      if (event.persisted) setLoginState("idle");
    };
    window.addEventListener("pageshow", returned);
    return () => window.removeEventListener("pageshow", returned);
  }, []);

  const { shape } = useView();
  const loading = !artReady || checking || opening || (retryTeacher && adminStatus === "checking");
  const drawn = () => setArtReady(true);

  /* 帯（漢字に 白い ふりがなを 付ける） */
  const ribbon = (at: CSSProperties) => (
    <p
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold whitespace-nowrap text-white"
      style={{
        width: px(544),
        height: px(64),
        fontSize: px(25),
        lineHeight: 1.15,
        paddingTop: furigana ? px(3) : 0,
        paddingBottom: furigana ? px(2) : 0,
        background: "linear-gradient(180deg, #27a3e8 0%, #1688d6 100%)",
        border: `${px(2.4)} solid rgba(255, 255, 255, 0.94)`,
        boxShadow:
          "0 calc(0.25 * var(--cq)) calc(0.8 * var(--cq)) rgba(16, 108, 186, 0.3), inset 0 calc(0.12 * var(--cq)) calc(0.25 * var(--cq)) rgba(255, 255, 255, 0.45)",
        ...at,
      }}
      data-testid="title-sub"
    >
      <RubyText text={t("title.sub")} />
    </p>
  );

  /* スタート（ダイブする）— どう森ふうの クリーム＋みどり文字ピル */
  const startButton = (at: CSSProperties) => (
    <button
      type="button"
      className="title-btn title-btn-start relative flex shrink-0 items-center justify-center font-extrabold text-[#2d7a4c]"
      style={{ width: px(350), height: px(66), gap: px(8), ...at }}
      disabled={
        needsLogin
          ? checking || opening || unconfigured
          : retryTeacher && adminStatus === "checking"
      }
      onClick={() => void start()}
      data-testid={
        access === "login" || checking
          ? "title-login"
          : unavailable
            ? "title-login-refresh"
            : retryTeacher
              ? "title-teacher-retry"
              : !needsLogin && !ready
                ? "title-profile"
                : "title-start"
      }
      aria-describedby={notice ? "title-next-note" : undefined}
      aria-busy={needsLogin && (checking || opening)}
    >
      <IconPlay
        className="shrink-0 text-[#338a55]"
        style={{
          width: px(30),
          height: px(30),
          marginRight: px(4),
        }}
      />
      <span style={{ fontSize: px(27), letterSpacing: "0.02em" }}>
        <RubyText
          text={
            needsLogin
              ? t(
                  checking
                    ? "title.loginChecking"
                    : unconfigured
                      ? "title.start"
                      : unavailable
                        ? "title.loginReload"
                        : opening
                          ? "title.loginOpening"
                          : "settings.login",
                )
              : retryTeacher
                ? t(adminStatus === "unavailable" ? "title.loginReload" : "title.resumeOriginal")
                : t(ready ? "title.start" : "title.setupAction")
          }
        />
      </span>
      {!needsLogin && ready && !retryTeacher && (
        <span style={{ fontSize: px(16), marginLeft: px(-6) }}>
          <RubyText text={t("title.startNote")} />
        </span>
      )}
      {/* 右上の きらっ（イメージの 3本線アクセント） */}
      <svg
        viewBox="0 0 36 32"
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          right: px(-24),
          top: px(-22),
          width: px(36),
          height: px(32),
          filter: "drop-shadow(0 1px 2px rgba(40, 120, 180, 0.35))",
        }}
      >
        <path
          d="M7 22 L12 7 M16 25 L26 14 M22 29 L33 25"
          stroke="#ffec82"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );

  const storyButton = (at: CSSProperties, narrow = false) => (
    <TitleButton
      at={at}
      narrow={narrow}
      icon={<IconBookOpen style={{ width: px(32), height: px(32) }} />}
      label={t("title.story")}
      onClick={() => navigate("/story")}
      testId="title-story"
    />
  );
  /* 設定（右下に小さな葉っぱ） */
  const settingsButton = (at: CSSProperties, narrow = false) => (
    <TitleButton
      at={at}
      narrow={narrow}
      icon={<IconGearSolid style={{ width: px(32), height: px(32) }} />}
      label={t("title.settings")}
      onClick={() => navigate("/settings")}
      highlight={!ready && !needsLogin}
      leafAccent
      testId="title-settings"
    />
  );
  const noteLine = (at: CSSProperties) =>
    notice && (
      <p
        id="title-next-note"
        role="status"
        className="rounded-[24px] text-center font-extrabold text-white"
        style={{
          width: "max-content",
          maxWidth: "calc(100vw - 28px)",
          fontSize: px(20),
          lineHeight: 1.4,
          padding: `${furigana ? px(16) : px(7)} ${px(22)} ${px(6)}`,
          background: "rgba(74, 53, 40, 0.9)",
          border: `${px(2)} solid rgba(255, 248, 228, 0.9)`,
          boxShadow: "0 calc(0.25 * var(--cq)) calc(0.8 * var(--cq)) rgba(60, 40, 28, 0.28)",
          ...at,
        }}
        data-testid={needsLogin ? "title-login-notice" : "title-locked"}
      >
        <RubyText text={notice} />
      </p>
    );

  /** 絵の 上の 決まった 所（PC の 置き方）。x は 左はし、y は 上はし。 */
  const spot = (x: number, y: number): CSSProperties => ({
    position: "absolute",
    left: px(x),
    top: py(y),
  });
  const middle: CSSProperties = {
    position: "absolute",
    left: `${(MID / 1672) * 100}%`,
    translate: "-50% 0",
  };

  return (
    <main className="bg-deep relative h-full w-full overflow-hidden" data-testid="title">
      {loading && <LoadingStrip />}
      {shape === "tall" ? (
        <>
          <img
            src={`${BASE}img/title/title-tate.webp`}
            alt=""
            onLoad={drawn}
            onError={drawn}
            className="absolute inset-0 h-full w-full object-cover select-none"
            // 短い 画面では 少し 下げて、ネクマックスの 頭を 帯の 下に 出す（上に すき間は 出さない）
            style={{ objectPosition: "50% min(0px, calc(50% + 1.5rem))" }}
            draggable={false}
          />
          <div
            className="absolute inset-0 flex flex-col items-center"
            style={{
              paddingTop: "calc(var(--safe-t) + 3.75rem)",
              paddingBottom: "calc(var(--safe-b) + 2.75rem)",
              fontFamily: "var(--font-sans)",
            }}
          >
            <img
              src={`${BASE}img/title/logo.webp`}
              alt="NEXMAX IT QUEST"
              className="aspect-[844/330] shrink-0 select-none"
              style={{ width: "min(94vw, 52dvh, 36rem)" }}
              draggable={false}
              data-testid="title-logo"
            />
            {ribbon({ ...cq("min(88vw, 48dvh, 30rem)", 544), marginTop: "0.25rem" })}
            <div className="min-h-2 flex-1" />
            <div
              className="flex shrink-0 flex-col items-center gap-2.5"
              style={cq("min(80vw, 46dvh, 26rem)", 350)}
            >
              {startButton({ minHeight: 48 })}
              {storyButton({ minHeight: 44 })}
              {settingsButton({ minHeight: 44 })}
              {noteLine({ fontSize: "0.875rem" })}
            </div>
          </div>
        </>
      ) : (
        <div
          className="absolute left-1/2 aspect-[16/9] -translate-x-1/2"
          style={
            {
              containerType: "inline-size",
              fontFamily: "var(--font-sans)",
              ...(shape === "low"
                ? {
                    width: "max(100vw, calc(100dvh * 16 / 9))",
                    // ロゴの 上の 空を 少し 切って、下に ボタンの 場所を 作る（下に すき間は 出さない）
                    top: "max(-2.6vw, calc(100dvh - max(56.25vw, 100dvh)))",
                  }
                : {
                    width: "max(100vw, calc(100vh * 16 / 9))",
                    top: "50%",
                    translate: "-50% -50%",
                  }),
            } as CSSProperties
          }
        >
          <img
            src={`${BASE}img/title/title.webp`}
            alt="NEXMAX IT QUEST"
            onLoad={drawn}
            onError={drawn}
            className="absolute inset-0 h-full w-full select-none"
            draggable={false}
          />
          {shape === "low" ? (
            <div
              className="flex flex-col items-center gap-2"
              style={{
                ...LOW,
                ...middle,
                top: `calc(${py(402.5)} - ${px(32)})`,
                // とても 小さい スマホでは 左へ よせて、ネクマックスの 顔を 出す
                translate: "calc(-50% - max(0px, (700px - 100vw) * 0.2))",
              }}
            >
              {ribbon({ marginBottom: "0.125rem" })}
              <div className="contents" style={LOW_BUTTONS}>
                {startButton({ width: `min(${px(350)}, 35cqw)`, minHeight: 44 })}
                <div className="flex gap-2.5">
                  {storyButton({ width: px(232), height: 44 }, true)}
                  {settingsButton({ width: px(232), height: 44 }, true)}
                </div>
                {noteLine({ fontSize: "0.8125rem" })}
              </div>
            </div>
          ) : (
            <div className="contents" style={{ "--cq": "1cqw" } as CSSProperties}>
              {/* 帯は 画像の 中の 帯（x=561〜1096, y=370〜435, 中心 x=828.5）と 同じ 位置に 重ねる。左右の葉っぱは画像のまま見える */}
              {ribbon({ ...spot(MID, 402.5), translate: "-50% -50%" })}
              {startButton(spot(653.5, 492))}
              {/* 大きさは前と同じ 313×52・帯の中心 x=828.5 にそろえる */}
              {storyButton(spot(672, 582))}
              {settingsButton(spot(672, 652))}
              {noteLine({ ...middle, top: py(724) })}
            </div>
          )}
        </div>
      )}

      {/* ネクストメイクライブラリ。ログイン前の 人には、ある ことを 見せない（tomy さん 2026-12-24） */}
      {!needsLogin && (
        <button
          type="button"
          className="btn btn-sky absolute top-[max(0.75rem,var(--safe-t))] right-[max(0.75rem,var(--safe-r))] z-10 px-4 pt-2.5 pb-1.5 text-sm leading-snug"
          onClick={() => navigate("/library?from=/")}
          data-testid="title-library"
        >
          <EmojiPic ch="📚" className="text-lg" />
          <RubyText text={t("library.entry")} />
        </button>
      )}

      {/* クレジット（音と 3D モデルの 出どころ。目立たない 小さい 文字。tomy さん 2026-12-22） */}
      <button
        type="button"
        // 見た目は 小さい まま、指で 押せる 広さ（上下左右に すけた ふち）を 足す
        className="absolute right-[max(0.75rem,var(--safe-r))] bottom-[calc(0.5rem+var(--safe-b))] z-10 cursor-pointer rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-[#5a4234] after:absolute after:-inset-x-2 after:-inset-y-2.5 hover:bg-white"
        onClick={() => setCredits(true)}
        data-testid="title-credits"
      >
        <RubyText text={t("title.credits")} />
      </button>
      {credits && <CreditsDialog onClose={() => setCredits(false)} />}
    </main>
  );
}

/** 横で 低い 画面の 長さ。帯は 絵の 中の 帯を かくす 大きさ、ボタンは 44px より 低く しない。 */
const LOW = { "--cq": "max(1.18cqw, 7.7px)" } as CSSProperties;
const LOW_BUTTONS = { "--cq": "max(1.22cqw, 11.6px)" } as CSSProperties;

function TitleButton({
  at,
  narrow,
  icon,
  label,
  onClick,
  disabled,
  highlight,
  leafAccent,
  testId,
}: {
  /** 置き場所と 大きさ。 */
  at: CSSProperties;
  /** 横に 2つ ならべる 細い 形（絵と 字を 近づける）。 */
  narrow: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  highlight?: boolean;
  leafAccent?: boolean;
  testId?: string;
}) {
  // ふりがなが付く文字は rt が上に出る分を考慮し、アイコン中心と上下余白の両方がそろう位置に置く
  const furigana = useSettings((s) => s.furigana);
  const hasKanji = furigana && [...label].some((c) => KANJI.test(c));
  return (
    <button
      type="button"
      className={`title-btn title-btn-sub relative shrink-0 font-extrabold text-[#5a4234] ${highlight ? "title-btn-highlight" : ""}`}
      style={{ width: px(313), height: px(52), ...at }}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      <span
        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#6b4e3c]"
        style={{ left: px(narrow ? 46 : 74) }}
      >
        {icon}
      </span>
      <span
        className="absolute top-1/2 whitespace-nowrap"
        style={{
          left: px(narrow ? 138 : 182),
          fontSize: hasKanji ? px(21) : px(22),
          letterSpacing: "0.06em",
          transform: hasKanji ? "translate(-50%, calc(-50% - 0.06em))" : "translate(-50%, -50%)",
          lineHeight: 1.1,
        }}
      >
        <RubyText text={label} />
      </span>
      {leafAccent && (
        <svg
          viewBox="0 0 36 28"
          aria-hidden
          className="pointer-events-none absolute"
          style={{ right: px(12), bottom: px(4), width: px(32), height: px(24) }}
        >
          <path
            d="M15 24 C10 18 4 14 2 10 C8 9 14 11 17 17 Z"
            fill="#88cf59"
            stroke="#5a9e38"
            strokeWidth="1.2"
          />
          <path
            d="M17 23 C18 14 24 6 33 4 C32 13 27 20 18 24 Z"
            fill="#6fc048"
            stroke="#4c8c30"
            strokeWidth="1.2"
          />
        </svg>
      )}
    </button>
  );
}
