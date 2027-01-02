/**
 * できあがった アプリ（ビルド）を、本番（GitHub Pages）と 同じ 形で 出す テスト用の サーバー。
 * オフラインの テスト（e2e/offline.spec.ts）が、とちゅうで 本当に 止めて「ネットが 無い」を 作る。
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fixtureAuthPath } from "./playwright_auth_fixture.mjs";
import { answerFixtureApi } from "./playwright_fixture_api.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
};

/** dir を base（/nexmax_it_quest/）に 出す。stop() で 止める（つながって いる 線も 切る）。 */
export async function startOfflineServer({ dir, port, base }) {
  const origin = `http://localhost:${port}`;
  const asked = [];
  /** 「何バイト目から」と 聞かれた 物（道と 範囲）。 */
  const ranges = [];
  /** アプリの ファイルを 返す までの 待ち（おそい ネットの まね。ミリ秒）。 */
  const slow = { ms: 0 };
  const server = createServer(async (req, res) => {
    const prefix = base.replace(/\/$/, "") + fixtureAuthPath;
    if (answerFixtureApi(req, res, { origin, prefix, home: base })) return;
    const path = decodeURIComponent(new URL(req.url, origin).pathname);
    asked.push(path);
    if (slow.ms) await new Promise((ok) => setTimeout(ok, slow.ms));
    const name = path.startsWith(base) ? normalize(path.slice(base.length)) : "..";
    let file = name.startsWith("..") ? null : join(dir, name);
    if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!file || !existsSync(file)) {
      // GitHub Pages と 同じ: 無い 所は 404 の 印で 入口の ページを 返す
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      res.end(readFileSync(join(dir, "index.html")));
      return;
    }
    const size = statSync(file).size;
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      ranges.push(`${path} ${range[0]}`);
      const start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, {
        "Content-Type": type,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": end - start + 1,
      });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": size });
    createReadStream(file).pipe(res);
  });
  await new Promise((ok, ng) => {
    server.once("error", ng);
    server.listen(port, "localhost", ok);
  });
  return {
    asked,
    ranges,
    slow,
    stop: () =>
      new Promise((ok) => {
        server.close(ok);
        server.closeAllConnections();
      }),
  };
}
