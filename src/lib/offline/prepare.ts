import { create } from "zustand";
import { BASE_URL } from "@/lib/env";
import { dbDelete, dbGet, dbPut } from "@/lib/offline/db";
import { dropPass } from "@/lib/offline/pass";

/**
 * オフラインの 準備（docs/design/35_オフラインの確認.md §2）。管理者が ボタンを 押した 端末だけで 動く。
 *
 * - ビルドの 時に 作った 一覧（offline-files.json）の 物を、1つずつ 端末（Cache Storage）に 入れる。
 * - とちゅうで 止まっても、つぎは 残りだけ 取りに 行く。新しい 版が 出た ときも、変わった 物だけ。
 * - 準備は 画面の 外で 動く。ほかの 画面へ 進んでも、遊んで いても 続く（遊んで いる 間は 同時に 取る 数を へらす）。
 * - ネットが 切れた・別の アプリから もどった・読み直した ときは、自分で 続きから 入れる。「止める」を 押した ときだけ 止まる。
 * - 中身の しるし（sha256）が 一覧と 合った 物だけ 入れる。index.html は いちばん 後（とちゅうの 版で 開かない ように）。
 */
export const CACHE_NAME = "nexmax-offline-v1";
const LIST_URL = `${BASE_URL}offline-files.json`;
const WORKER_URL = `${BASE_URL}offline-sw.js`;
/** 同時に 取る 数（準備の 画面を 見て いる 間・ほかの 画面を 使って いる 間）。 */
const PARALLEL = 8;
const PARALLEL_BEHIND = 3;
const TRIES = 4;
/** 1つに かける 時間（一番 大きい ビデオは 17MB）。 */
const FILE_MS = 300_000;
/** ネットを 待つ 間、自分で ためす まで。 */
const WAIT_MS = 15_000;
/** 「アプリが 新しく なった」が これより 続いたら、止めて 知らせる。 */
const CHANGED_MAX = 6;

export type OfflineFile = readonly [name: string, size: number, hash: string];
export interface OfflineList {
  version: string;
  files: OfflineFile[];
}
interface Saved {
  /** 全部 そろった 版（とちゅうなら null）。 */
  version: string | null;
  doneAt: number | null;
  /** 入れた 物 → 中身の しるし。 */
  have: Record<string, string>;
}

export type PrepareState =
  | { step: "loading" }
  /** lost: 前に 全部 入れたのに、無く なって いる（端末の 空きが 少ないと、ブラウザが 消す）。 */
  | { step: "none"; lost?: boolean }
  /** とちゅうまで 入って いる。 */
  | { step: "partial"; lost?: boolean }
  | { step: "ready"; doneAt: number; stale: boolean }
  | { step: "working"; done: number; total: number }
  /** ネットを 待って いる（つながると、自分で 続ける）。 */
  | { step: "waiting"; done: number; total: number }
  | { step: "error"; reason: "space" | "changed" | "unsupported" };

export const usePrepare = create<{ state: PrepareState }>(() => ({ state: { step: "loading" } }));
const set = (state: PrepareState) => usePrepare.setState({ state });

const KEY = "prepare";

// ── 続ける 印（ページを 読み直しても、続きから 始める） ──

const GO_KEY = "nexmax-it-quest:offline-go";
/** 準備を 始めて、まだ 終わって いない（「止める」を 押すと 消える）。 */
export function wantsPrepare(): boolean {
  try {
    return localStorage.getItem(GO_KEY) === "1";
  } catch {
    return false;
  }
}
function setGo(on: boolean): void {
  try {
    if (on) localStorage.setItem(GO_KEY, "1");
    else localStorage.removeItem(GO_KEY);
  } catch {
    /* 保存できない 端末では、読み直した ときに 自分で 続けない だけ */
  }
}

let parallel = PARALLEL_BEHIND;
/** 準備の 画面を 見て いる 間だけ、速く 入れる。 */
export function watchPrepare(on: boolean): void {
  parallel = on ? PARALLEL : PARALLEL_BEHIND;
}

export const isPreparing = () => ["working", "waiting"].includes(usePrepare.getState().state.step);

const empty = (): Saved => ({ version: null, doneAt: null, have: {} });
export const offlineSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "caches" in window &&
  Boolean(crypto.subtle);

export const fileUrl = (name: string) =>
  `${BASE_URL}${name.split("/").map(encodeURIComponent).join("/")}`;

/** まだ 取って いない 物（index.html は いちばん 後）。 */
export function missingFiles(list: OfflineList, have: Record<string, string>): OfflineFile[] {
  const rest = list.files.filter(([name, , hash]) => have[name] !== hash);
  const page = (f: OfflineFile) => (f[0] === "index.html" ? 1 : 0);
  return rest.sort((a, b) => page(a) - page(b));
}

async function readList(signal?: AbortSignal): Promise<OfflineList> {
  const res = await fetch(LIST_URL, { cache: "no-store", signal });
  if (!res.ok) throw new Error("list");
  return (await res.json()) as OfflineList;
}

/** この 端末の 様子を 読む（画面を 開いた とき）。 */
export async function checkPrepared(): Promise<void> {
  if (isPreparing()) return;
  if (!offlineSupported()) {
    set({ step: "error", reason: "unsupported" });
    return;
  }
  const saved = await readSaved();
  const { all } = await countKept(false).catch(() => ({ all: false }));
  if (isPreparing()) return;
  if (saved.version && saved.doneAt && all) {
    const { doneAt, version } = saved;
    set({ step: "ready", doneAt, stale: false });
    const now = navigator.onLine ? await readList().catch(() => null) : null;
    if (now && now.version !== version && usePrepare.getState().state.step === "ready")
      set({ step: "ready", doneAt, stale: true });
    return;
  }
  // 進み具合の 記録も いっしょに 消えるので、別の 所に 置いた 印で 分かる
  const some = Object.keys(saved.have).length > 0;
  set({ step: some ? "partial" : "none", lost: hadAll() && !(some && !saved.version) });
}

const HAD_KEY = "nexmax-it-quest:offline-had";
const hadAll = () => {
  try {
    return localStorage.getItem(HAD_KEY) === "1";
  } catch {
    return false;
  }
};
const setHad = (on: boolean) => {
  try {
    if (on) localStorage.setItem(HAD_KEY, "1");
    else localStorage.removeItem(HAD_KEY);
  } catch {
    /* 覚えられない 端末では、消えた わけを 出さない だけ */
  }
};

/** 入れた 物が 本当に 全部 あるか（1つずつ 数える）。fresh は いまの 版か（分からなければ null）。 */
export async function countKept(online: boolean): Promise<{ all: boolean; fresh: boolean | null }> {
  const saved = await readSaved();
  const names = Object.keys(saved.have);
  const inside = offlineSupported()
    ? new Set((await (await caches.open(CACHE_NAME)).keys()).map((r) => new URL(r.url).pathname))
    : new Set<string>();
  const worker = await navigator.serviceWorker?.getRegistration(BASE_URL).catch(() => undefined);
  const all =
    Boolean(saved.version && worker) &&
    names.length > 0 &&
    names.every((n) => inside.has(new URL(fileUrl(n), window.location.href).pathname));
  // 返事の 来ない 所では、少し 待って「分からない」に する
  const now =
    online && navigator.onLine ? await readList(AbortSignal.timeout(6000)).catch(() => null) : null;
  return { all, fresh: now ? now.version === saved.version : null };
}

class Stop extends Error {
  constructor(readonly reason: "network" | "space" | "changed") {
    super(reason);
  }
}

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** いま 取って いる 物。別の アプリから もどった ときに、止まった 線を 切って 取り直す。 */
const flying = new Set<AbortController>();

async function take(cache: Cache, [name, , hash]: OfflineFile, signal: AbortSignal): Promise<void> {
  const url = fileUrl(name);
  for (let n = 0; ; n += 1) {
    signal.throwIfAborted();
    const one = new AbortController();
    const end = () => one.abort();
    signal.addEventListener("abort", end);
    const timer = window.setTimeout(end, FILE_MS);
    flying.add(one);
    try {
      // 場面の 絵や 声が 先に 来る ように、うしろに 回して もらう
      const res = await fetch(url, { cache: "no-store", signal: one.signal, priority: "low" });
      if (res.status === 404) throw new Stop("changed");
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.arrayBuffer();
      if (hex(await crypto.subtle.digest("SHA-256", body)).slice(0, 16) !== hash)
        throw new Stop("changed");
      const type = res.headers.get("content-type") ?? "application/octet-stream";
      await cache.put(
        new URL(url, window.location.href).href,
        new Response(body, {
          headers: { "Content-Type": type, "Content-Length": String(body.byteLength) },
        }),
      );
      return;
    } catch (e) {
      if (signal.aborted) throw e;
      if ((e as { name?: string }).name === "QuotaExceededError") throw new Stop("space");
      // 配った すぐ あとは、古い 物が 返る ことが ある。少し 待って もう 一度
      if (n >= TRIES - 1) throw e instanceof Stop ? e : new Stop("network");
      await new Promise((r) => window.setTimeout(r, 700 * 2 ** n));
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", end);
      flying.delete(one);
    }
  }
}

let stopper: AbortController | null = null;
export function stopPrepare(): void {
  setGo(false);
  stopper?.abort();
}

/** 準備の 間は 画面を 消さない（iPad が 画面を 消すと 止まる）。別の アプリから もどったら かけ直す。 */
function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const ask = async () => {
    if (document.visibilityState !== "visible") return;
    const got = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
    if (over) void got?.release().catch(() => undefined);
    else lock = got;
  };
  const back = () => {
    if (document.visibilityState !== "visible") return;
    void ask();
    for (const one of flying) one.abort();
  };
  void ask();
  document.addEventListener("visibilitychange", back);
  return () => {
    over = true;
    document.removeEventListener("visibilitychange", back);
    void lock?.release().catch(() => undefined);
  };
}

/** ネットが もどる・画面に もどる・少し たつ、の どれかまで 待つ。 */
const waitNet = (signal: AbortSignal) =>
  new Promise<void>((ok) => {
    const go = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", go);
      document.removeEventListener("visibilitychange", seen);
      signal.removeEventListener("abort", go);
      ok();
    };
    const seen = () => document.visibilityState === "visible" && go();
    const timer = window.setTimeout(go, WAIT_MS);
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", seen);
    signal.addEventListener("abort", go);
  });

/** 2つの タブで 開いて いても、入れるのは 1つずつ。 */
const oneTab = <T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> =>
  navigator.locks
    ? (navigator.locks.request("nexmax-offline", { signal }, run) as Promise<T>)
    : run();

/**
 * 準備を する（続きから・新しい 版に する のも 同じ）。できたら true。
 * onDone は、「準備できました」を 出す 前に 1回だけ 呼ぶ（管理者の 印を 出す 所）。
 */
export async function prepareOffline(onDone: () => void = () => undefined): Promise<boolean> {
  if (isPreparing()) return false;
  if (!offlineSupported()) {
    set({ step: "error", reason: "unsupported" });
    return false;
  }
  set({ step: "working", done: 0, total: 0 });
  setGo(true);
  const abort = (stopper = new AbortController());
  const sleep = keepAwake();
  let changed = 0;
  try {
    for (;;) {
      const end = await oneTab(abort.signal, () => once(abort.signal, onDone)).catch(() => null);
      if (end === "done") return true;
      if (abort.signal.aborted || end === null) {
        const some = Object.keys((await readSaved()).have).length;
        set({ step: some ? "partial" : "none" });
        return false;
      }
      if (end === "changed") changed += 1;
      if (end === "space" || changed >= CHANGED_MAX) {
        set({ step: "error", reason: end === "space" ? "space" : "changed" });
        return false;
      }
      const now = usePrepare.getState().state;
      const { done, total } = now.step === "working" ? now : { done: 0, total: 0 };
      set({ step: "waiting", done, total });
      await waitNet(abort.signal);
      set({ step: "working", done, total });
    }
  } finally {
    setGo(false);
    stopper = null;
    sleep();
  }
}

const readSaved = async () => (await dbGet<Saved>("state", KEY).catch(() => undefined)) ?? empty();

/** 残りを 取りに 行く（1回分）。止まった わけを 返す。 */
async function once(
  signal: AbortSignal,
  onDone: () => void,
): Promise<"done" | "network" | "space" | "changed"> {
  const saved = await readSaved();
  const keep = () => dbPut("state", KEY, saved).catch(() => undefined);
  // 1つ だめなら、ほかの 分も 止める
  const all = new AbortController();
  const end = () => all.abort();
  signal.addEventListener("abort", end);
  try {
    await navigator.storage?.persist?.().catch(() => false);
    const list = await readList().catch(() => {
      throw new Stop("network");
    });
    const cache = await caches.open(CACHE_NAME);
    // 端末が 中身を 消した ことが あるので、あるかを 見てから 続ける
    const inside = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
    for (const name of Object.keys(saved.have))
      if (!inside.has(new URL(fileUrl(name), window.location.href).pathname))
        delete saved.have[name];
    const total = list.files.reduce((n, f) => n + f[1], 0);
    const rest = missingFiles(list, saved.have);
    let done = total - rest.reduce((n, f) => n + f[1], 0);
    let shown = 0;
    let kept = Date.now();
    set({ step: "working", done, total });
    const page = rest.filter((f) => f[0] === "index.html");
    const queue = rest.filter((f) => f[0] !== "index.html");
    const work = async (files: OfflineFile[], no: number) => {
      for (;;) {
        // 遊んで いる 間は、うしろの 番号の 分を 休ませる
        while (no >= parallel && files.length && !all.signal.aborted)
          await new Promise((r) => window.setTimeout(r, 400));
        const f = files.shift();
        if (!f) return;
        try {
          await take(cache, f, all.signal);
        } catch (e) {
          // 1つ 取れなければ、ほかの 分も そこで 止める（入った 分は 残り、続きから 取る）
          files.length = 0;
          throw e;
        }
        saved.have[f[0]] = f[2];
        done += f[1];
        const now = Date.now();
        if (now - shown > 250) {
          shown = now;
          set({ step: "working", done, total });
        }
        if (now - kept > 3000) {
          kept = now;
          void keep();
        }
      }
    };
    const ends = await Promise.allSettled(
      Array.from({ length: PARALLEL }, (_, no) => work(queue, no)),
    );
    const bad = ends.find((r) => r.status === "rejected");
    if (bad) throw bad.reason;
    await work(page, 0);
    // 前の 版の 物を 片づける
    const names = new Set(list.files.map((f) => f[0]));
    for (const name of Object.keys(saved.have)) {
      if (names.has(name)) continue;
      await cache.delete(new URL(fileUrl(name), window.location.href).href);
      delete saved.have[name];
    }
    await navigator.serviceWorker.register(WORKER_URL, { scope: BASE_URL });
    await navigator.serviceWorker.ready;
    saved.version = list.version;
    saved.doneAt = Date.now();
    await keep();
    setHad(true);
    onDone();
    set({ step: "ready", doneAt: saved.doneAt, stale: false });
    return "done";
  } catch (e) {
    all.abort();
    // 前の 版が そろって いても、とちゅうで 変えたら「続きから」に する
    await keep();
    return e instanceof Stop ? e.reason : "network";
  } finally {
    signal.removeEventListener("abort", end);
  }
}

/** 端末から 準備した 物を 消す（メモは 消さない）。 */
export async function removeOffline(): Promise<void> {
  const worker = await navigator.serviceWorker.getRegistration(BASE_URL).catch(() => undefined);
  await worker?.unregister();
  await caches.delete(CACHE_NAME);
  // つながらなかった ときの 覚え書き（public/offline-sw.js）
  await caches.delete("nexmax-offline-state");
  await dbDelete("state", KEY);
  dropPass();
  setHad(false);
  set({ step: "none" });
}
