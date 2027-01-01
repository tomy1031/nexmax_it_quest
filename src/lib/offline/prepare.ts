import { create } from "zustand";
import { BASE_URL } from "@/lib/env";
import { dbDelete, dbGet, dbPut } from "@/lib/offline/db";
import { dropPass } from "@/lib/offline/pass";

/**
 * オフラインの 準備（docs/design/35_オフラインの確認.md §2）。管理者が ボタンを 押した 端末だけで 動く。
 *
 * - ビルドの 時に 作った 一覧（offline-files.json）の 物を、1つずつ 端末（Cache Storage）に 入れる。
 * - とちゅうで 止まっても、つぎは 残りだけ 取りに 行く。新しい 版が 出た ときも、変わった 物だけ。
 * - 中身の しるし（sha256）が 一覧と 合った 物だけ 入れる。index.html は いちばん 後（とちゅうの 版で 開かない ように）。
 */
export const CACHE_NAME = "nexmax-offline-v1";
const LIST_URL = `${BASE_URL}offline-files.json`;
const WORKER_URL = `${BASE_URL}offline-sw.js`;
const PARALLEL = 8;
const TRIES = 4;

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
  | { step: "none" }
  /** とちゅうまで 入って いる。 */
  | { step: "partial" }
  | { step: "ready"; doneAt: number; stale: boolean }
  | { step: "working"; done: number; total: number }
  | { step: "error"; reason: "network" | "space" | "changed" | "unsupported" };

export const usePrepare = create<{ state: PrepareState }>(() => ({ state: { step: "loading" } }));
const set = (state: PrepareState) => usePrepare.setState({ state });

const KEY = "prepare";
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

async function readList(): Promise<OfflineList> {
  const res = await fetch(LIST_URL, { cache: "no-store" });
  if (!res.ok) throw new Error("list");
  return (await res.json()) as OfflineList;
}

/** この 端末の 様子を 読む（画面を 開いた とき）。 */
export async function checkPrepared(): Promise<void> {
  if (usePrepare.getState().state.step === "working") return;
  if (!offlineSupported()) {
    set({ step: "error", reason: "unsupported" });
    return;
  }
  const saved = (await dbGet<Saved>("state", KEY).catch(() => undefined)) ?? empty();
  const worker = await navigator.serviceWorker.getRegistration(BASE_URL).catch(() => undefined);
  if (saved.version && saved.doneAt && worker && (await caches.has(CACHE_NAME))) {
    const { doneAt, version } = saved;
    set({ step: "ready", doneAt, stale: false });
    const now = navigator.onLine ? await readList().catch(() => null) : null;
    if (now && now.version !== version && usePrepare.getState().state.step === "ready")
      set({ step: "ready", doneAt, stale: true });
    return;
  }
  set({ step: Object.keys(saved.have).length ? "partial" : "none" });
}

class Stop extends Error {
  constructor(readonly reason: "network" | "space" | "changed") {
    super(reason);
  }
}

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function take(cache: Cache, [name, , hash]: OfflineFile, signal: AbortSignal): Promise<void> {
  const url = fileUrl(name);
  for (let n = 0; ; n += 1) {
    signal.throwIfAborted();
    try {
      const res = await fetch(url, { cache: "no-store", signal });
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
    }
  }
}

let stopper: AbortController | null = null;
export function stopPrepare(): void {
  stopper?.abort();
}

/**
 * 準備を する（続きから・新しい 版に する のも 同じ）。できたら true。
 * onDone は、「準備できました」を 出す 前に 1回だけ 呼ぶ（管理者の 印を 出す 所）。
 */
export async function prepareOffline(onDone: () => void = () => undefined): Promise<boolean> {
  if (usePrepare.getState().state.step === "working") return false;
  if (!offlineSupported()) {
    set({ step: "error", reason: "unsupported" });
    return false;
  }
  set({ step: "working", done: 0, total: 0 });
  const abort = (stopper = new AbortController());
  // iPad が 画面を 消すと 止まるので、準備の 間は 消さない
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  const saved = (await dbGet<Saved>("state", KEY).catch(() => undefined)) ?? empty();
  const keep = () => dbPut("state", KEY, saved).catch(() => undefined);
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
    const work = async (files: OfflineFile[]) => {
      for (let f = files.shift(); f; f = files.shift()) {
        try {
          await take(cache, f, abort.signal);
        } catch (e) {
          // 1つ 取れなければ、ほかの 分も そこで 止める（続きは つぎに 押した とき）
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
    const all = await Promise.allSettled(Array.from({ length: PARALLEL }, () => work(queue)));
    const bad = all.find((r) => r.status === "rejected");
    if (bad) throw bad.reason;
    await work(page);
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
    onDone();
    set({ step: "ready", doneAt: saved.doneAt, stale: false });
    return true;
  } catch (e) {
    abort.abort();
    // 前の 版が そろって いても、とちゅうで 変えたら「続きから」に する
    await keep();
    if (e instanceof Stop) set({ step: "error", reason: e.reason });
    else if (Object.keys(saved.have).length) set({ step: "partial" });
    else set({ step: "none" });
    return false;
  } finally {
    stopper = null;
    await lock?.release().catch(() => undefined);
  }
}

/** 端末から 準備した 物を 消す（メモは 消さない）。 */
export async function removeOffline(): Promise<void> {
  const worker = await navigator.serviceWorker.getRegistration(BASE_URL).catch(() => undefined);
  await worker?.unregister();
  await caches.delete(CACHE_NAME);
  await dbDelete("state", KEY);
  dropPass();
  set({ step: "none" });
}
