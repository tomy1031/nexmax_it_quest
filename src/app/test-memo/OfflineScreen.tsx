import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AdminLoading } from "@/app/admin/parts";
import { Ask } from "@/app/test-memo/Ask";
import { MemoCard } from "@/app/test-memo/MemoCard";
import { Preflight } from "@/app/test-memo/Preflight";
import { PrepareBar } from "@/app/test-memo/PrepareBar";
import { startPrepare } from "@/app/test-memo/start-prepare";
import { useMemoMode } from "@/app/test-memo/mode";
import { TitleLoginLink } from "@/app/TitleLoginLink";
import { useAuth } from "@/lib/auth";
import { linkManifest } from "@/lib/offline/manifest";
import { readPass } from "@/lib/offline/pass";
import {
  checkPrepared,
  removeOffline,
  stopPrepare,
  usePrepare,
  watchPrepare,
} from "@/lib/offline/prepare";
import { exportMemos, exportVoices } from "@/lib/test-memo/export";
import {
  loadMemos,
  patchMemo,
  stateOf,
  useMemos,
  type Memo,
  type MemoState,
} from "@/lib/test-memo/memo";
import { unsentOf, useSync, watchSync, writeVoices, type SyncStep } from "@/lib/test-memo/sync";
import type { TranscribeError } from "@/lib/test-memo/transcribe";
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
            <MemoList />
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

function Box({ children, testid }: { children: React.ReactNode; testid?: string }) {
  return (
    <section
      className="glass-rainbow text-ink flex flex-col gap-3 rounded-[26px] p-5"
      data-testid={testid}
    >
      {children}
    </section>
  );
}

const H = ({ text }: { text: string }) => (
  <h2 className="text-xl font-extrabold">
    <RubyText text={text} />
  </h2>
);
const P = ({ k, vars }: { k: UiKey; vars?: Record<string, string | number> }) => (
  <p className="font-bold">
    <RubyText text={t(k, vars)} />
  </p>
);
const Alert = ({ k, testid }: { k: UiKey; testid: string }) => (
  <p
    className="rounded-xl bg-[#8a4b00] px-3 py-2 font-bold text-white"
    role="status"
    data-testid={testid}
  >
    <RubyText text={t(k)} />
  </p>
);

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

  useEffect(() => void checkPrepared(), []);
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
      {state.step !== "ready" && <P k="offline.prepHelp" />}
      {(state.step === "none" || state.step === "partial") && (
        <P k="offline.size" vars={{ mb: 360 }} />
      )}
      {(state.step === "none" || state.step === "partial") && state.lost && (
        <Alert k="offline.lost" testid="offline-lost" />
      )}
      {state.step === "partial" &&
        (state.done ? (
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

const TR_ERR: Record<TranscribeError["reason"], UiKey> = {
  noKey: "offline.trNoKey",
  key: "offline.trKey",
  busy: "offline.trBusy",
  network: "offline.trNetwork",
  audio: "offline.trAudio",
};

const SYNC_TEXT: Record<SyncStep, UiKey> = {
  idle: "offline.syncWaiting",
  working: "offline.syncWorking",
  ok: "offline.syncOk",
  waiting: "offline.syncWaiting",
  local: "offline.syncLocal",
};
const TABS: readonly (readonly [MemoState, UiKey])[] = [
  ["todo", "offline.tabTodo"],
  ["done", "offline.tabDone"],
  ["gone", "offline.tabGone"],
];

interface Made {
  kind: "review" | "voice";
  file: File;
  url: string;
  ids: string[];
}

function markSaved(ids: readonly string[]): void {
  const savedAt = Date.now();
  for (const id of ids) void patchMemo(id, { savedAt });
}

function MemoList() {
  const { list: all, loaded, failed } = useMemos();
  const [tab, setTab] = useState<MemoState>("todo");
  const [dropped, setDropped] = useState<Memo | null>(null);
  const sync = useSync((s) => s.step);
  const list = all.filter((m) => stateOf(m) === "todo");
  const shown = all.filter((m) => stateOf(m) === tab);
  const offline = useAuth((s) => s.offline);
  const [step, setStep] = useState<string | null>(null);
  const [message, setMessage] = useState<UiKey | null>(null);
  const [made, setMade] = useState<Made[]>([]);
  const [asking, setAsking] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void loadMemos();
    const unwatch = watchSync();
    // 「終わった」「やらない」を 押した すぐ あとは、もどす ボタンを 出す
    const off = useMemos.subscribe((now, was) => {
      const moved = now.list.find((m) => {
        const old = was.list.find((x) => x.id === m.id);
        return old && stateOf(old) === "todo" && stateOf(m) !== "todo" && m.sent !== m.rev;
      });
      if (moved) setDropped(moved);
    });
    return () => {
      unwatch();
      off();
      alive.current = false;
    };
  }, []);
  useEffect(() => () => made.forEach((m) => URL.revokeObjectURL(m.url)), [made]);

  const saved = list.filter((m) => m.savedAt);
  const unsaved = list.filter((m) => !m.savedAt && !m.sent).length;
  useEffect(() => {
    if (!dropped) return;
    const timer = window.setTimeout(() => setDropped(null), 8000);
    return () => window.clearTimeout(timer);
  }, [dropped]);

  const bundle = async (kind: Made["kind"]) => {
    setMessage(null);
    setMade([]);
    setStep(t("offline.exporting"));
    try {
      if (kind === "review" && !offline) {
        const bad = await writeVoices(
          () => alive.current,
          (n, total) => setStep(t("offline.transcribing", { n, total })),
        );
        if (bad) setMessage(TR_ERR[bad]);
        setStep(t("offline.exporting"));
      }
      const now = useMemos.getState().list.filter((m) => stateOf(m) === "todo");
      const parts = kind === "review" ? await exportMemos(now) : await exportVoices(now);
      const stamp = new Date().toISOString().slice(0, 16).replaceAll(/[-:]/g, "").replace("T", "-");
      setMade(
        parts.map((p, i) => {
          const no = parts.length > 1 ? `-${i + 1}of${parts.length}` : "";
          const file = new File([p.zip], `itquest-${kind}-${stamp}${no}.zip`, {
            type: "application/zip",
          });
          return { kind, file, url: URL.createObjectURL(file), ids: p.ids };
        }),
      );
    } catch {
      setMessage("offline.errSpace");
    } finally {
      setStep(null);
    }
  };

  const save = async (m: Made) => {
    // ホーム画面の アプリ（iPad）では ダウンロードが 出ないので、共有の 画面から「ファイルに 保存」する
    const standalone = (navigator as { standalone?: boolean }).standalone === true;
    if (standalone && navigator.canShare?.({ files: [m.file] })) {
      try {
        await navigator.share({ files: [m.file] });
      } catch {
        return; // 保存しないで 閉じた
      }
    } else {
      const a = document.createElement("a");
      a.href = m.url;
      a.download = m.file.name;
      a.click();
    }
    if (m.kind === "review") markSaved(m.ids);
  };

  return (
    <Box testid="offline-memos">
      <H text={t("offline.listTitle", { n: list.length })} />
      {!loaded ? (
        <AdminLoading />
      ) : failed ? (
        <Alert k="offline.listFail" testid="offline-list-fail" />
      ) : all.length === 0 ? (
        <P k="offline.listNone" />
      ) : (
        <>
          <p className="font-bold" role="status" data-testid="memo-sync" data-step={sync}>
            <RubyText text={t(SYNC_TEXT[sync], { n: unsentOf(all) })} />
          </p>
          <P k="offline.transcribeHelp" />
          <P k="offline.exportHelp" />
          {unsaved > 0 && <P k="offline.unsaved" vars={{ n: unsaved }} />}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-12 text-lg"
              disabled={step !== null}
              onClick={() => void bundle("review")}
              data-testid="offline-export"
            >
              <RubyText text={step ?? t("offline.export")} />
            </button>
            {made.map((m, i) => (
              <button
                key={m.url}
                type="button"
                className="btn btn-live min-h-12"
                onClick={() => void save(m)}
                data-testid="offline-export-save"
              >
                <RubyText text={t("offline.exportSave")} />
                {made.length > 1 && ` ${i + 1}/${made.length}`} ({(m.file.size / 1e6).toFixed(1)}MB)
              </button>
            ))}
            {list.some((m) => m.audioType) && (
              <button
                type="button"
                className="btn btn-sub min-h-11 text-sm"
                disabled={step !== null}
                onClick={() => void bundle("voice")}
                data-testid="offline-export-voice"
              >
                <RubyText text={t("offline.voiceExport")} />
              </button>
            )}
            {saved.length > 0 && (
              <button
                type="button"
                className="btn btn-sub min-h-11 text-sm"
                onClick={() => setAsking(true)}
                data-testid="offline-clear"
              >
                <RubyText text={t("offline.exported")} />
              </button>
            )}
          </div>
          {message && <Alert k={message} testid="offline-message" />}
          {asking && (
            <Ask
              text={t("offline.exportedAsk", { n: saved.length })}
              yes={t("offline.removeYes")}
              onYes={() => {
                setAsking(false);
                for (const m of saved) void patchMemo(m.id, { state: "gone" });
              }}
              onNo={() => setAsking(false)}
              testid="offline-clear-ask"
            />
          )}
          <div className="seg self-start" role="group" aria-label={t("offline.tabs")}>
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                className="min-h-11 px-3"
                onClick={() => setTab(id)}
                data-testid={`memo-tab-${id}`}
              >
                <RubyText text={t(label)} /> {all.filter((m) => stateOf(m) === id).length}
              </button>
            ))}
          </div>
          {dropped && (
            <p
              className="sticky top-2 z-10 flex items-center justify-between gap-3 rounded-xl bg-[#14284b] px-3 py-2 font-bold text-white"
              role="status"
              data-testid="memo-moved"
            >
              <RubyText
                text={t(stateOf(dropped) === "done" ? "offline.movedDone" : "offline.movedGone", {
                  n: dropped.no,
                })}
              />
              <button
                type="button"
                className="min-h-11 rounded-lg bg-white/20 px-3 underline"
                onClick={() => {
                  void patchMemo(dropped.id, { state: "todo" });
                  setDropped(null);
                }}
                data-testid="memo-moved-back"
              >
                <RubyText text={t("offline.back1")} />
              </button>
            </p>
          )}
          {shown.length === 0 && <P k="offline.tabNone" />}
          <ul className="flex flex-col gap-3">
            {[...shown].reverse().map((m) => (
              <MemoCard key={m.id} memo={m} />
            ))}
          </ul>
        </>
      )}
    </Box>
  );
}
