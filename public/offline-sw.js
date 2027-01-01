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
/** ネットが 無いと 分かった あと、もう 一度 ためす まで。 */
const RETRY_MS = 60000;
let offlineSince = 0;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => {
  if (e.data === "online") offlineSince = 0;
});

const isOffline = () =>
  navigator.onLine === false || (offlineSince > 0 && Date.now() - offlineSince < RETRY_MS);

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
    offlineSince = 0;
    return res;
  } catch (err) {
    offlineSince = Date.now();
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
