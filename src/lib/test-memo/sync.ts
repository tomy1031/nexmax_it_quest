import { create } from "zustand";
import { supabaseClient, useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/store";
import { shrink } from "@/lib/test-memo/export";
import {
  busyMemos,
  deleteMemo,
  memoShots,
  memoVoice,
  patchMemo,
  putMemo,
  revOf,
  stateOf,
  tidyTapes,
  unheard,
  useMemos,
  type Memo,
  type MemoState,
} from "@/lib/test-memo/memo";
import { hearVoice, TranscribeError } from "@/lib/test-memo/transcribe";

/**
 * メモを、ネットが ある ときに 自動で 文字に して、DB（itquest_test_memos）と 合わせる
 * （docs/design/35_オフラインの確認.md §5）。使う 人は 何も 押さない。つながらなければ、つぎの 回に 残りだけ やる。
 * 送るのは 文字と 画面の 絵だけ。声（音）は 端末の 中に 置いた まま。
 */
export type SyncStep =
  /** まだ 何も して いない・送る 物が 残って いる。 */
  | "idle"
  | "working"
  | "ok"
  /** つながらない。つぎの 回に もう一度。 */
  | "waiting"
  /** DB に 置き場が まだ 無い。端末だけに 残る。 */
  | "local";
export const useSync = create<{ step: SyncStep }>(() => ({ step: "idle" }));

const TABLE = "itquest_test_memos";
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);
const WAIT_MS = 20_000;
/** 「やらない」に した メモを、端末に 残して おく 長さ（もどせる）。 */
const KEEP_GONE_MS = 7 * 24 * 3600_000;
const SHOTS_MAX = 6;

export interface RemoteHead {
  id: string;
  rev: number;
  state: MemoState;
}

/** 端末と DB を 比べて、送る 物と もらう 物を 決める（新しい 方が 正）。 */
export function planSync(
  local: readonly Memo[],
  remote: readonly RemoteHead[],
): { push: Memo[]; pull: string[] } {
  const there = new Map(remote.map((r) => [r.id, r]));
  const here = new Map(local.map((m) => [m.id, m]));
  return {
    push: local.filter((m) => {
      const r = there.get(m.id);
      // 1件ずつに 分けた 録音の もとは、端末だけに 置く。分ける 前に 送って あれば、DB の 方を「やらない」に する
      if (m.split) return Boolean(r) && r!.state !== "gone";
      // 送った ことが 無い まま「やらない」に した 物は、送らない
      return r ? revOf(m) > r.rev : stateOf(m) !== "gone";
    }),
    pull: remote
      .filter((r) => {
        const m = here.get(r.id);
        return m ? r.rev > revOf(m) : r.state !== "gone";
      })
      .map((r) => r.id),
  };
}

const toBase64 = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const toBlob = (b64: string) =>
  new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/jpeg" });

/** DB に 置く 形。端末だけの しるしは 送らない。終わった・やらない 物は 絵を 置かない。 */
export async function rowOf(m: Memo, shots: readonly Blob[]) {
  const {
    sent: _sent,
    savedAt: _saved,
    state: _state,
    rev: _rev,
    spots: _spots,
    heardTo: _heardTo,
    said: _said,
    tape: _tape,
    reply,
    ...memo
  } = m;
  const state = m.split ? "gone" : stateOf(m);
  const todo = state === "todo";
  return {
    id: m.id,
    rev: revOf(m),
    state,
    memo: { ...memo, screen: memo.screen.slice(0, 8000) },
    reply: reply ?? "",
    shots: todo
      ? await Promise.all(shots.slice(0, SHOTS_MAX).map(async (b) => toBase64(await shrink(b))))
      : null,
  };
}

type Step = (n: number, total: number) => void;
const steps = new Set<Step>();
let writing: Promise<unknown> = Promise.resolve();

/**
 * 声を 順に 文字に する。とちゅうで 止まっても、つぎは 残りだけ。だめだった わけを 返す。
 * うしろで 進んで いる ときに「まとめる」を 押しても、同じ 声を 2回 送らない（先の 分を 待って、残りだけ やる）。
 */
export function writeVoices(
  alive: () => boolean,
  onStep?: Step,
): Promise<TranscribeError["reason"] | null> {
  if (onStep) steps.add(onStep);
  const mine = writing.then(() => writeRest(alive));
  writing = mine.catch(() => undefined);
  return mine.finally(() => onStep && steps.delete(onStep));
}

async function writeRest(alive: () => boolean): Promise<TranscribeError["reason"] | null> {
  const waiting = useMemos.getState().list.filter((m) => unheard(m) && !busyMemos.has(m.id));
  let bad: TranscribeError["reason"] | null = null;
  let over = false;
  let next = 0;
  const work = async () => {
    while (!over && alive() && next < waiting.length) {
      const m = waiting[next]!;
      next += 1;
      for (const f of steps) f(next, waiting.length);
      try {
        const voice = await memoVoice(m);
        if (!voice) continue;
        await hearVoice(useSettings.getState().geminiKey, m, voice, alive);
      } catch (e) {
        bad = e instanceof TranscribeError ? e.reason : "network";
        // 1つだけの 失敗（読めない 録音）は とばす。キーや ネットなら、続けても だめなので 止める
        if (bad === "audio") await patchMemo(m.id, { unreadable: true });
        else over = true;
      }
    }
  };
  // 話す 速さで 送るので、2つずつ 進める
  await Promise.all([work(), work()]);
  return bad;
}

async function sync(): Promise<SyncStep> {
  const supabase = await supabaseClient();
  const table = () => supabase.from(TABLE);
  const limit = () => AbortSignal.timeout(WAIT_MS);
  const ids = useMemos.getState().list.filter((m) => !busyMemos.has(m.id));
  const head = await table().select("id,rev,state").abortSignal(limit());
  if (head.error) return MISSING_TABLE.has(head.error.code) ? "local" : "waiting";
  const { push, pull } = planSync(ids, head.data as RemoteHead[]);

  for (const id of pull) {
    if (busyMemos.has(id)) continue;
    const got = await table()
      .select("rev,state,memo,reply,shots")
      .eq("id", id)
      .abortSignal(limit())
      .maybeSingle();
    if (got.error) return "waiting";
    if (!got.data) continue;
    const r = got.data as Omit<RemoteHead, "id"> & {
      memo: Memo;
      reply: string;
      shots: string[] | null;
    };
    const mine = useMemos.getState().list.find((m) => m.id === id);
    await putMemo(
      {
        ...mine,
        ...r.memo,
        id,
        // 声は 取った 端末だけに ある
        audioType: mine?.audioType ?? "",
        savedAt: mine?.savedAt ?? null,
        state: r.state,
        reply: r.reply,
        rev: r.rev,
        sent: r.rev,
      },
      (r.shots ?? []).map(toBlob),
    );
  }

  let all = true;
  for (const m of push) {
    const row = await rowOf(m, await memoShots(m));
    const put = await table().upsert(row, { onConflict: "profile_id,id" }).abortSignal(limit());
    if (put.error) all = false;
    else await patchMemo(m.id, { sent: row.rev });
  }

  const old = Date.now() - KEEP_GONE_MS;
  for (const m of useMemos.getState().list)
    if (stateOf(m) === "gone" && revOf(m) < old) await deleteMemo(m.id);
  return all ? "ok" : "waiting";
}

let running = false;
let again = false;

/** いま できる 分だけ 進める。ネットの 無い 所では 何も しない。録音の 間は、送るだけ（前の 声は 聞かない）。 */
export async function syncMemos(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  const { session, isAdmin, offline } = useAuth.getState();
  if (!useMemos.getState().loaded || !session?.access_token || !isAdmin) return;
  if (offline || !navigator.onLine) {
    if (useSync.getState().step !== "local") useSync.setState({ step: "waiting" });
    return;
  }
  running = true;
  useSync.setState({ step: "working" });
  let step: SyncStep = "waiting";
  try {
    // 先に 送る（文字に するのが おくれても、絵と 書いた 文は とどく）。文字に なったら もう一度 送る
    step = await sync();
    const before = useMemos.getState().list;
    await writeVoices(() => !busyMemos.size && navigator.onLine);
    if (step !== "local" && useMemos.getState().list !== before) step = await sync();
    await tidyTapes();
  } catch {
    step = "waiting";
  } finally {
    running = false;
    useSync.setState({ step });
  }
  if (again) {
    again = false;
    void syncMemos();
  }
}

/** まだ 送って いない メモの 数。 */
export const unsentOf = (list: readonly Memo[]) =>
  list.filter((m) => !m.split && revOf(m) > (m.sent ?? 0) && (stateOf(m) !== "gone" || m.sent))
    .length;

const AFTER_MS = 2500;
const EVERY_MS = 60_000;

/** メモの 道具が 出て いる 間、変わる たび・つながる たび・1分ごとに 合わせる。 */
export function watchSync(): () => void {
  let timer = 0;
  const soon = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void syncMemos(), AFTER_MS);
  };
  const offMemos = useMemos.subscribe((now, was) => {
    if (now.list !== was.list && unsentOf(now.list)) soon();
    else if (now.loaded && !was.loaded) soon();
  });
  const offAuth = useAuth.subscribe((now, was) => {
    if (now.isAdmin !== was.isAdmin || now.offline !== was.offline) soon();
  });
  const every = window.setInterval(() => void syncMemos(), EVERY_MS);
  window.addEventListener("online", soon);
  soon();
  return () => {
    window.clearTimeout(timer);
    window.clearInterval(every);
    window.removeEventListener("online", soon);
    offMemos();
    offAuth();
  };
}
