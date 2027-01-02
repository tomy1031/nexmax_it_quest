import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { AdminLoading } from "@/app/admin/parts";
import { Ask } from "@/app/test-memo/Ask";
import { MemoList } from "@/app/test-memo/MemoList";
import { Alert, Box, H, P } from "@/app/test-memo/parts";
import { Preflight } from "@/app/test-memo/Preflight";
import { PrepareBar } from "@/app/test-memo/PrepareBar";
import { startPrepare } from "@/app/test-memo/start-prepare";
import { useMemoMode } from "@/app/test-memo/mode";
import { TitleLoginLink } from "@/app/TitleLoginLink";
import { useAuth } from "@/lib/auth";
import { linkManifest } from "@/lib/offline/manifest";
import { readPass } from "@/lib/offline/pass";
import { isPrivateTab } from "@/lib/offline/private";
import {
  checkPrepared,
  removeOffline,
  stopPrepare,
  usePrepare,
  watchPrepare,
} from "@/lib/offline/prepare";
import { stateOf, useMemos } from "@/lib/test-memo/memo";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const day = (at: number) => new Date(at).toLocaleDateString("ja-JP");

/**
 * オフラインの 準備と、遊びながら 取った メモ（管理者だけ。docs/design/35_オフラインの確認.md）。
 * ネットの 無い 所でも 開ける。
 */
export function OfflineScreen() {
  const [, navigate] = useLocation();
  const isAdmin = useAuth((s) => s.isAdmin);
  const ready = useAuth((s) => s.ready && s.adminStatus !== "checking");
  return (
    <main
      className="bg-pastel-page h-full overflow-y-auto px-4 py-6"
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
      data-testid="offline-screen"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-ink text-2xl font-extrabold">
            <RubyText text={t("offline.title")} />
          </h1>
          <button
            type="button"
            className="btn btn-sub min-h-11"
            onClick={() => navigate("/admin")}
            data-testid="offline-back"
          >
            <RubyText text={t("offline.back")} />
          </button>
        </header>
        {!ready ? (
          <Box>
            <AdminLoading />
          </Box>
        ) : isAdmin ? (
          <>
            <Prepare />
            <MemoSwitch />
            <Memos />
          </>
        ) : (
          <Box testid="admin-denied">
            <p className="text-lg font-bold">
              <RubyText text={t("admin.notAdmin")} />
            </p>
            <TitleLoginLink />
          </Box>
        )}
      </div>
    </main>
  );
}

// ── 1. 準備 ──

const ERR: Record<"space" | "changed" | "unsupported", UiKey> = {
  space: "offline.errSpace",
  changed: "offline.errChanged",
  unsupported: "offline.errUnsupported",
};

function Prepare() {
  const state = usePrepare((s) => s.state);
  const offline = useAuth((s) => s.offline);
  const [asking, setAsking] = useState(false);
  const working = state.step === "working" || state.step === "waiting";

  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    void checkPrepared();
    void isPrivateTab().then(setHidden);
  }, []);
  // 足りない 物が 1つも 無ければ、押さなくても「準備できました」に する
  const whole = state.step === "partial" && state.left === 0;
  useEffect(() => {
    if (whole && !offline) void startPrepare();
  }, [whole, offline]);
  useEffect(linkManifest, []);
  // この 画面を 見て いる 間は 速く、ほかの 画面では 遊びの じゃまに ならない 速さで 入れる
  useEffect(() => {
    watchPrepare(true);
    return () => watchPrepare(false);
  }, []);
  const pass = state.step === "ready" ? readPass() : null;
  const label: UiKey =
    state.step === "ready"
      ? "offline.update"
      : state.step === "partial" || state.step === "error"
        ? "offline.resume"
        : "offline.start";
  const canStart =
    !offline &&
    (state.step === "none" ||
      state.step === "partial" ||
      (state.step === "ready" && (state.stale || !pass)) ||
      (state.step === "error" && state.reason !== "unsupported"));

  return (
    <Box testid="offline-prepare">
      <H text={t("offline.prepTitle")} />
      {offline && <P k="offline.now" />}
      {hidden && <Alert k="offline.private" testid="offline-private" />}
      {state.step !== "ready" && <P k="offline.prepHelp" />}
      {(state.step === "none" || state.step === "partial") && (
        <P k="offline.size" vars={{ mb: 360 }} />
      )}
      {(state.step === "none" || state.step === "partial") && state.lost && !hidden && (
        <Alert k="offline.lost" testid="offline-lost" />
      )}
      {state.step === "partial" &&
        (state.left ? (
          <P k="offline.partialLeft" vars={{ left: Math.max(1, Math.round(state.left / 1e6)) }} />
        ) : state.done ? (
          <P
            k="offline.partialMb"
            vars={{ done: Math.round(state.done / 1e6), total: Math.round(state.total / 1e6) }}
          />
        ) : (
          <P k="offline.partial" />
        ))}
      {state.step === "error" && <Alert k={ERR[state.reason]} testid="offline-error" />}
      {state.step === "ready" && (
        <div className="flex flex-col gap-2" data-testid="offline-ready" data-stale={state.stale}>
          <p className="self-start rounded-xl bg-[#0b6b3a] px-4 py-2 text-xl font-extrabold text-white">
            <RubyText text={t("offline.ready")} />
          </p>
          <P k="offline.readyAt" vars={{ date: day(state.doneAt) }} />
          <P k="offline.readyHelp" />
          {pass && <P k="offline.until" vars={{ date: day(pass.until) }} />}
          {state.stale && <Alert k="offline.stale" testid="offline-stale" />}
          {state.stale && state.left !== undefined && (
            <P k="offline.staleLeft" vars={{ left: Math.max(1, Math.round(state.left / 1e6)) }} />
          )}
        </div>
      )}
      <PrepareBar />
      <div className="flex flex-wrap items-center gap-3">
        {canStart && (
          <button
            type="button"
            className="btn btn-primary min-h-12 text-lg"
            onClick={() => void startPrepare()}
            data-testid="offline-start"
          >
            <RubyText text={t(label)} />
          </button>
        )}
        {working && (
          <button
            type="button"
            className="btn btn-sub min-h-11"
            onClick={stopPrepare}
            data-testid="offline-stop"
          >
            <RubyText text={t("offline.stop")} />
          </button>
        )}
        {!offline && (state.step === "ready" || state.step === "partial") && (
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={() => setAsking(true)}
            data-testid="offline-remove"
          >
            <RubyText text={t("offline.remove")} />
          </button>
        )}
      </div>
      {asking && (
        <Ask
          text={t("offline.removeAsk")}
          yes={t("offline.removeYes")}
          onYes={() => {
            setAsking(false);
            void removeOffline();
          }}
          onNo={() => setAsking(false)}
          testid="offline-remove-ask"
        />
      )}
      {state.step === "ready" && <Preflight />}
    </Box>
  );
}

// ── 2. メモの ボタン ──

function MemoSwitch() {
  const { on, set } = useMemoMode();
  const [, navigate] = useLocation();
  return (
    <Box testid="offline-memo">
      <H text={t("offline.memoTitle")} />
      <P k="offline.memoHelp" />
      <P k="offline.dictate" />
      <P k="offline.memoDots" />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={`btn min-h-12 ${on ? "btn-sub" : "btn-primary"}`}
          aria-pressed={on}
          onClick={() => set({ on: !on })}
          data-testid="offline-memo-switch"
        >
          <RubyText text={t(on ? "offline.memoOff" : "offline.memoOn")} />
        </button>
        <button
          type="button"
          className="btn btn-sub min-h-12"
          onClick={() => navigate("/stages")}
          data-testid="offline-play"
        >
          <RubyText text={t("offline.goPlay")} />
        </button>
      </div>
    </Box>
  );
}

// ── 3. 取った メモ ──

function Memos() {
  const n = useMemos((s) => s.list.filter((m) => stateOf(m) === "todo").length);
  return (
    <Box testid="offline-memos">
      <H text={t("offline.listTitle", { n })} />
      <MemoList />
    </Box>
  );
}
