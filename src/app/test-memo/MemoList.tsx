import { useEffect, useRef, useState } from "react";
import { AdminLoading } from "@/app/admin/parts";
import { Ask } from "@/app/test-memo/Ask";
import { MemoCard } from "@/app/test-memo/MemoCard";
import { Alert, P } from "@/app/test-memo/parts";
import { useAuth } from "@/lib/auth";
import { exportMemos, exportVoices, memosText } from "@/lib/test-memo/export";
import {
  loadMemos,
  patchMemo,
  stateOf,
  useMemos,
  visible,
  type Memo,
  type MemoState,
} from "@/lib/test-memo/memo";
import { unsentOf, useSync, watchSync, writeVoices, type SyncStep } from "@/lib/test-memo/sync";
import type { TranscribeError } from "@/lib/test-memo/transcribe";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const TR_ERR: Record<TranscribeError["reason"], UiKey> = {
  noKey: "offline.trNoKey",
  key: "offline.trKey",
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

/** 取った メモの 一覧。準備の 画面と、遊んで いる 画面の 上の 窓で 同じ 物を 出す（窓では、ファイルに まとめる 所を 出さない）。 */
export function MemoList({ brief = false }: { brief?: boolean }) {
  const { list: every, loaded, failed } = useMemos();
  const all = visible(every);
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
  const [copied, setCopied] = useState(false);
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
      const now = visible(useMemos.getState().list).filter((m) => stateOf(m) === "todo");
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
    <>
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
          {!brief && (
            <>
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
                    {made.length > 1 && ` ${i + 1}/${made.length}`} (
                    {(m.file.size / 1e6).toFixed(1)}MB)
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
              {asking && (
                <Ask
                  text={t("offline.exportedAsk", { n: saved.length })}
                  yes={t("offline.exportedYes")}
                  onYes={() => {
                    setAsking(false);
                    for (const m of saved) void patchMemo(m.id, { state: "gone" });
                  }}
                  onNo={() => setAsking(false)}
                  testid="offline-clear-ask"
                />
              )}
            </>
          )}
          {message && <Alert k={message} testid="offline-message" />}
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
          {tab === "todo" && list.length > 0 && (
            <button
              type="button"
              className="btn btn-sub min-h-11 self-start text-sm"
              onClick={() =>
                void navigator.clipboard.writeText(memosText(list)).then(
                  () => setCopied(true),
                  () => setMessage("offline.copyFail"),
                )
              }
              data-testid="memo-copy"
            >
              <RubyText text={t(copied ? "offline.copied" : "offline.copy")} />
            </button>
          )}
          {shown.length === 0 && <P k="offline.tabNone" />}
          <ul className="flex flex-col gap-3">
            {[...shown].reverse().map((m) => (
              <MemoCard key={m.id} memo={m} />
            ))}
          </ul>
          {dropped && (
            <p
              className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl bg-[#14284b] px-3 py-2 font-bold text-white"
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
        </>
      )}
    </>
  );
}
