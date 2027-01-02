/*
 * ネットの 無い 所で アプリを 開く ための 係（Service Worker）。
 * 管理者が「オフラインの 準備」を 押した 端末にだけ 入る。学生の 端末には 入らない
 * （docs/design/35_オフラインの確認.md §2）。
 *
 * - ネットが ある とき: いつもの とおり ネットから 読む（新しい 版が すぐ 出る）。
 * - ネットが 無い とき: 準備で 入れて おいた 物を 出す。
 * - 音と ビデオは「何バイト目から」と 聞かれる（iPad の Safari）。その 形でも 答える。
 */
const CACHE = "nexmax-offline-v1";
const SCOPE = new URL(self.registration.scope);
/** ページを ネットから 読むのを あきらめる まで。 */
const PAGE_WAIT_MS = 5000;
const FILE_WAIT_MS = 8000;
/**
 * 一度「つながらない」と 分かったら、入れて おいた 物を すぐ 出す。つながったかは、うしろで ときどき ためす。
 * 機内の Wi-Fi の ように「つながった ふりを して 何も 返さない」所で、遊びを 待たせない ため。
 */
const RETRY_MS = 60000;
/** 覚えて おく 長さ。この 係は 使わないと すぐ 止まって 忘れるので、端末にも 書く。 */
const KEEP_MS = 30 * 60000;
const STATE = "nexmax-offline-state";
const STATE_URL = SCOPE.href + "__offline-since";
let offlineSince = 0;
let triedAt = 0;
let remembered = null;

const remember = () =>
  (remembered ??= (async () => {
    try {
      const kept = await (await caches.open(STATE)).match(STATE_URL);
      const at = kept ? Number(await kept.text()) : 0;
      if (at > 0 && at <= Date.now() && Date.now() - at < KEEP_MS) offlineSince ||= at;
    } catch {
      /* 覚えて いなければ、ネットから ためす */
    }
  })());

function setOffline(at) {
  const was = offlineSince;
  offlineSince = at;
  triedAt = Date.now();
  if (Boolean(was) === Boolean(at)) return;
  void caches
    .open(STATE)
    .then((c) => (at ? c.put(STATE_URL, new Response(String(at))) : c.delete(STATE_URL)))
    .catch(() => undefined);
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => {
  if (e.data === "online" && offlineSince) void tryNet();
});

/** うしろで 1回だけ つながるかを ためす（つながれば、次から ネットの 物を 出す）。 */
async function tryNet() {
  triedAt = Date.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FILE_WAIT_MS);
  try {
    const res = await fetch(SCOPE.href + "offline-sw.js", { cache: "no-store", signal: abort.signal });
    // 機内の 案内の ページなど、ほかの 物が 返って きた ときは つながって いない
    if (res.ok && (await res.text()).includes(CACHE)) setOffline(0);
  } catch {
    /* まだ つながらない */
  } finally {
    clearTimeout(timer);
  }
}

function isOffline() {
  if (navigator.onLine === false) return true;
  if (!offlineSince) return false;
  if (Date.now() - triedAt > RETRY_MS) void tryNet();
  return true;
}

/** 入れて おいた 物を さがす（? より 後ろは 見ない）。 */
async function saved(pathname) {
  const cache = await caches.open(CACHE);
  return cache.match(SCOPE.origin + pathname, { ignoreVary: true });
}

async function fromNet(request, ms) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    const res = await fetch(request, { signal: abort.signal });
    setOffline(0);
    return res;
  } catch (err) {
    setOffline(Date.now());
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Range: bytes=a-b の 聞き方に 206 で 答える。 */
async function ranged(request, res) {
  const head = request.headers.get("range");
  const m = head && /^bytes=(\d*)-(\d*)$/.exec(head.trim());
  if (!m || (!m[1] && !m[2])) return res;
  const blob = await res.blob();
  const size = blob.size;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end)
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const type = res.headers.get("content-type") || "application/octet-stream";
  return new Response(blob.slice(start, end + 1, type), {
    status: 206,
    headers: {
      "Content-Type": type,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

async function page(request, pathname) {
  await remember();
  const kept = async () =>
    (await saved(pathname)) ||
    (await saved(pathname.replace(/\/?$/, "/") + "index.html")) ||
    (await saved(SCOPE.pathname + "index.html"));
  if (isOffline()) {
    const hit = await kept();
    if (hit) return hit;
  }
  try {
    const res = await fromNet(request, PAGE_WAIT_MS);
    if (res.status >= 500) return (await kept()) || res;
    return res;
  } catch (err) {
    const hit = await kept();
    if (hit) return hit;
    throw err;
  }
}

async function file(request, pathname) {
  await remember();
  // 名前に 中身の しるしが 付いた 物（assets/）は 変わらないので、入れて おいた 物を 先に 使う
  const fixed = pathname.startsWith(SCOPE.pathname + "assets/");
  const hit = fixed || isOffline() ? await saved(pathname) : null;
  if (hit) return ranged(request, hit);
  try {
    const res = await fromNet(request, FILE_WAIT_MS);
    if (res.ok || res.type === "opaqueredirect") return res;
    const kept = await saved(pathname);
    return kept ? ranged(request, kept) : res;
  } catch (err) {
    const kept = await saved(pathname);
    if (kept) return ranged(request, kept);
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== SCOPE.origin) return;
  if (!url.pathname.startsWith(SCOPE.pathname)) return;
  // 準備の 画面が 新しい 物を 取りに 行く とき
  if (request.cache === "no-store") return;
  e.respondWith(request.mode === "navigate" ? page(request, url.pathname) : file(request, url.pathname));
});
