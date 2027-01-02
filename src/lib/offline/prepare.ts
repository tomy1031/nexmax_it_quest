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
 * - 続きは「端末に 本当に 入って いる 物」から 決める。進み具合の 記録は、早く 分かる ための 覚え書き
 *   （iPad は 別の アプリから もどると 記録が 読めない ことが あり、始めから 取り直して いた。2027-01-02）。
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
/** これより 大きい 物は 分けて 取る（切れても、入った 分は 残る）。 */
const PART_SIZE = 2_000_000;
const PARTS_NAME = "nexmax-offline-parts";
/** 中身の しるしを 入れた 物に 書いて おく。記録が 無くても、何が 入って いるか 分かる。 */
const HASH_HEADER = "X-Nexmax-Hash";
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
  /** 書いた 時刻（2か所に 残すので、新しい 方を 使う）。 */
  at?: number;
}

export type PrepareState =
  | { step: "loading" }
  /** lost: 前に 全部 入れたのに、無く なって いる（端末の 空きが 少ないと、ブラウザが 消す）。 */
  | { step: "none"; lost?: boolean }
  /** とちゅうまで 入って いる。 */
  | { step: "partial"; lost?: boolean; done: number; total: number; left?: number }
  /** left: 新しい 版との ちがい（stale の とき。入れ直すのは この 分だけ）。 */
  | { step: "ready"; doneAt: number; stale: boolean; left?: number }
  | { step: "working"; done: number; total: number }
  /** ネットを 待って いる（つながると、自分で 続ける）。 */
  | { step: "waiting"; done: number; total: number }
  | { step: "error"; reason: "space" | "changed" | "unsupported" };

/** erased: 前に 入れた 分を ブラウザが 消して いて、始めから 入れて いる。 */
export const usePrepare = create<{ state: PrepareState; erased: boolean }>(() => ({
  state: { step: "loading" },
  erased: false,
}));
const set = (state: PrepareState) => usePrepare.setState({ state });

const KEY = "prepare";
/** 進み具合の 覚え書きは、ファイルと 同じ 所（Cache Storage）にも 置く。IndexedDB だけが 書けない iPad が ある。 */
const NOTE_NAME = "nexmax-offline-progress";
const NOTE_URL = `${BASE_URL}__prepare-progress`;

/** 前に どこまで 入ったか（画面を 読み直した すぐ あとにも、0 に 見せない）。 */
const GOT_KEY = "nexmax-it-quest:offline-got";
export function lastGot(): { done: number; total: number } {
  try {
    const [done, total] = (localStorage.getItem(GOT_KEY) ?? "").split("/").map(Number);
    if (done && total) return { done, total };
  } catch {
    /* 覚えられない 端末では 0 から 見せる */
  }
  return { done: 0, total: 0 };
}
function setGot(got: { done: number; total: number } | null): void {
  try {
    if (got) localStorage.setItem(GOT_KEY, `${got.done}/${got.total}`);
    else localStorage.removeItem(GOT_KEY);
  } catch {
    /* 同じ */
  }
}
/** 前に 入って いたのに、いまは ほとんど 無い（ブラウザが 消した）。 */
const erased = (inside: number) => inside < 20 && lastGot().done > 5_000_000;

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
      set({ step: "ready", doneAt, stale: true, left: sizeOf(missingFiles(now, saved.have)) });
    return;
  }
  // 進み具合の 記録も いっしょに 消えるので、別の 所に 置いた 印で 分かる
  const inside = (await insideNames().catch(() => new Set<string>())).size;
  if (isPreparing()) return;
  const some = inside > 0;
  const lost = erased(inside) || (hadAll() && !(some && !saved.version));
  set(some ? { step: "partial", lost, ...lastGot() } : { step: "none", lost });
  if (some && navigator.onLine) await measure(lost).catch(() => undefined);
}

const sizeOf = (files: readonly OfflineFile[]) => files.reduce((n, f) => n + f[1], 0);

/** とちゅうの とき、あと どれだけ 足りないかを、入って いる 物から 量る（ファイルは 取りに 行かない）。 */
async function measure(lost: boolean): Promise<void> {
  const list = await readList(AbortSignal.timeout(15_000));
  const saved = await readSaved();
  await settle(list, saved, new AbortController().signal);
  if (isPreparing()) return;
  await writeSaved(saved);
  known = saved;
  const total = sizeOf(list.files);
  const left = sizeOf(missingFiles(list, saved.have));
  setGot({ done: total - left, total });
  set({ step: "partial", lost, done: total - left, total, left });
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

const pathOf = (name: string) => new URL(fileUrl(name), window.location.href).pathname;
/** 端末に 入って いる 物（道）。 */
const insideNames = async () =>
  new Set((await (await caches.open(CACHE_NAME)).keys()).map((r) => new URL(r.url).pathname));

/**
 * 記録に 無いのに 端末に 入って いる 物を 見つけて、記録に もどす。
 * しるしが 書いて なければ（前の 版で 入れた 物）、中身から 計算する。
 */
async function recover(
  cache: Cache,
  files: readonly OfflineFile[],
  signal: AbortSignal,
  found: (f: OfflineFile) => void,
): Promise<void> {
  const queue = [...files];
  const work = async () => {
    for (let f = queue.shift(); f && !signal.aborted; f = queue.shift()) {
      const res = await cache.match(new URL(fileUrl(f[0]), window.location.href).href);
      if (!res) continue;
      const hash = res.headers.get(HASH_HEADER) ?? (await hashOf(await res.arrayBuffer()));
      if (hash === f[2]) found(f);
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
}

/** 記録を、端末に 本当に 入って いる 物に 合わせる。 */
async function settle(
  list: OfflineList,
  saved: Saved,
  signal: AbortSignal,
  found: (f: OfflineFile) => void = () => undefined,
): Promise<void> {
  const inside = await insideNames();
  for (const name of Object.keys(saved.have))
    if (!inside.has(pathOf(name))) delete saved.have[name];
  const unsure = missingFiles(list, saved.have).filter(
    (f) => inside.has(pathOf(f[0])) && !saved.have[f[0]],
  );
  await recover(await caches.open(CACHE_NAME), unsure, signal, (f) => {
    saved.have[f[0]] = f[2];
    found(f);
  });
}

/** 入れた 物が 本当に 全部 あるか（1つずつ 数える）。fresh は いまの 版か（分からなければ null）。 */
export async function countKept(online: boolean): Promise<{ all: boolean; fresh: boolean | null }> {
  const saved = await readSaved();
  const names = Object.keys(saved.have);
  const inside = offlineSupported() ? await insideNames() : new Set<string>();
  const worker = await navigator.serviceWorker?.getRegistration(BASE_URL).catch(() => undefined);
  const all =
    Boolean(saved.version && worker) &&
    names.length > 0 &&
    names.every((n) => inside.has(pathOf(n)));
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
const hashOf = async (body: ArrayBuffer) =>
  hex(await crypto.subtle.digest("SHA-256", body)).slice(0, 16);

/** 大きい 物を 分けて 取る。入った 分は 端末に 残し、つぎは 残りだけ 取る。 */
async function inParts(
  url: string,
  size: number,
  hash: string,
  signal: AbortSignal,
): Promise<{ body: ArrayBuffer; type: string | null }> {
  const parts = await caches.open(PARTS_NAME);
  const base = new URL(url, window.location.href).href;
  const all: ArrayBuffer[] = [];
  let type: string | null = null;
  for (let at = 0; at < size; at += PART_SIZE) {
    const key = `${base}?part=${hash}-${at}`;
    const kept = await parts.match(key);
    if (kept) {
      type = kept.headers.get("content-type");
      all.push(await kept.arrayBuffer());
      continue;
    }
    const last = Math.min(at + PART_SIZE, size) - 1;
    const res = await fetch(url, {
      cache: "no-store",
      signal,
      priority: "low",
      headers: { Range: `bytes=${at}-${last}` },
    });
    if (res.status === 404) throw new Stop("changed");
    if (!res.ok) throw new Error(String(res.status));
    type = res.headers.get("content-type");
    const body = await res.arrayBuffer();
    // 分けて 出せない サーバーは、全部を 返す
    if (res.status === 200) return { body, type };
    if (body.byteLength !== last - at + 1) throw new Error("part");
    await parts.put(key, new Response(body, type ? { headers: { "Content-Type": type } } : {}));
    all.push(body);
  }
  return { body: await new Blob(all).arrayBuffer(), type };
}
const dropParts = async (url: string) => {
  const parts = await caches.open(PARTS_NAME);
  const base = new URL(url, window.location.href).pathname;
  for (const r of await parts.keys()) if (new URL(r.url).pathname === base) await parts.delete(r);
};

async function whole(url: string, signal: AbortSignal) {
  // 場面の 絵や 声が 先に 来る ように、うしろに 回して もらう
  const res = await fetch(url, { cache: "no-store", signal, priority: "low" });
  if (res.status === 404) throw new Stop("changed");
  if (!res.ok) throw new Error(String(res.status));
  return { body: await res.arrayBuffer(), type: res.headers.get("content-type") };
}

/** いま 取って いる 物。別の アプリから もどった ときに、止まった 線を 切って 取り直す。 */
const flying = new Set<AbortController>();

async function take(
  cache: Cache,
  [name, size, hash]: OfflineFile,
  signal: AbortSignal,
): Promise<void> {
  const url = fileUrl(name);
  for (let n = 0; ; n += 1) {
    signal.throwIfAborted();
    const one = new AbortController();
    const end = () => one.abort();
    signal.addEventListener("abort", end);
    const timer = window.setTimeout(end, FILE_MS);
    flying.add(one);
    try {
      const big = size > PART_SIZE;
      const got = big ? await inParts(url, size, hash, one.signal) : await whole(url, one.signal);
      if ((await hashOf(got.body)) !== hash) {
        if (big) await dropParts(url);
        throw new Stop("changed");
      }
      await cache.put(
        new URL(url, window.location.href).href,
        new Response(got.body, {
          headers: {
            "Content-Type": got.type ?? "application/octet-stream",
            "Content-Length": String(got.body.byteLength),
            [HASH_HEADER]: hash,
          },
        }),
      );
      if (big) await dropParts(url);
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
  set({ step: "working", ...lastGot() });
  setGo(true);
  const abort = (stopper = new AbortController());
  const sleep = keepAwake();
  let changed = 0;
  try {
    for (;;) {
      const end = await oneTab(abort.signal, () => once(abort.signal, onDone)).catch(() => null);
      if (end === "done") return true;
      if (abort.signal.aborted || end === null) {
        const some = (await insideNames().catch(() => new Set<string>())).size;
        set(some ? { step: "partial", ...lastGot() } : { step: "none" });
        return false;
      }
      if (end === "changed") changed += 1;
      if (end === "space" || changed >= CHANGED_MAX) {
        set({ step: "error", reason: end === "space" ? "space" : "changed" });
        return false;
      }
      const now = usePrepare.getState().state;
      const { done, total } = now.step === "working" ? now : lastGot();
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

/** この ページで 分かって いる 進み具合（端末の 記録が 読めない ときに 使う）。 */
let known: Saved | null = null;
async function readNote(): Promise<Saved | undefined> {
  const kept = await (await caches.open(NOTE_NAME)).match(NOTE_URL);
  return kept && ((await kept.json()) as Saved);
}
async function readSaved(): Promise<Saved> {
  const all = await Promise.all([
    dbGet<Saved>("state", KEY).catch(() => undefined),
    readNote().catch(() => undefined),
  ]);
  const best = [...all, known].reduce<Saved | null>(
    (a, b) => (b && (!a || (b.at ?? 0) > (a.at ?? 0)) ? b : a),
    null,
  );
  return best ? { ...best, have: { ...best.have } } : empty();
}
async function writeSaved(saved: Saved): Promise<void> {
  saved.at = Date.now();
  const text = JSON.stringify(saved);
  await Promise.all([
    dbPut("state", KEY, JSON.parse(text)).catch(() => undefined),
    caches
      .open(NOTE_NAME)
      .then((c) => c.put(NOTE_URL, new Response(text)))
      .catch(() => undefined),
  ]);
}

/** 残りを 取りに 行く（1回分）。止まった わけを 返す。 */
async function once(
  signal: AbortSignal,
  onDone: () => void,
): Promise<"done" | "network" | "space" | "changed"> {
  const saved = (known = await readSaved());
  let got = lastGot();
  const keep = () => {
    setGot(got);
    return writeSaved(saved);
  };
  // 画面を 閉じる・別の アプリへ 行く すぐ 前にも 書く
  const leave = () => document.visibilityState === "hidden" && void keep();
  document.addEventListener("visibilitychange", leave);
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
    // 端末が 中身を 消した ことも、記録だけが 古い ことも ある。入って いる 物を 見てから、足りない 分だけ 取る
    const had = (await insideNames()).size;
    const total = sizeOf(list.files);
    const left = () => missingFiles(list, saved.have);
    let done = total - sizeOf(left());
    await settle(list, saved, all.signal, (f) => {
      done += f[1];
      if (done > got.done) set({ step: "working", done, total });
    });
    done = total - sizeOf(left());
    const rest = left();
    if (erased(had)) usePrepare.setState({ erased: true });
    got = { done, total };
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
        got = { done, total };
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
    await caches.delete(PARTS_NAME);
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
    document.removeEventListener("visibilitychange", leave);
  }
}

/** 端末から 準備した 物を 消す（メモは 消さない）。 */
export async function removeOffline(): Promise<void> {
  const worker = await navigator.serviceWorker.getRegistration(BASE_URL).catch(() => undefined);
  await worker?.unregister();
  await caches.delete(CACHE_NAME);
  await caches.delete(PARTS_NAME);
  await caches.delete(NOTE_NAME);
  // つながらなかった ときの 覚え書き（public/offline-sw.js）
  await caches.delete("nexmax-offline-state");
  await dbDelete("state", KEY);
  dropPass();
  known = null;
  setGot(null);
  setHad(false);
  set({ step: "none" });
}
