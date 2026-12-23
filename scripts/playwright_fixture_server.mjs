/** テストにだけ Supabase の応答を返すローカルサーバー。アプリ本番のビルドには入らない。 */
import { createServer as createHttpServer } from "node:http";
import { createServer as createViteServer } from "vite";
import {
  fixtureAuthPath,
  fixtureSession,
  fixtureToken,
  fixtureUser,
} from "./playwright_auth_fixture.mjs";

const port = Number(process.argv[2] ?? "5174");
const origin = `http://localhost:${port}`;
process.env.VITE_SUPABASE_URL = origin + fixtureAuthPath;
process.env.VITE_SUPABASE_ANON_KEY = "playwright-fixture";
const vite = await createViteServer({
  // node_modules を ほかの 作業と いっしょに 使う とき、まとめた 部品の 置き場所を こわし合わない（E2E_PORT ごとに 分ける）
  cacheDir: process.env.E2E_PORT ? `node_modules/.vite-e2e-${port}` : undefined,
  server: {
    middlewareMode: true,
    // E2E_PORT で 2つ以上 同時に 動かすと、Vite の 接続口（いつも 24678）が 重なって エラーに なるので 分ける
    hmr: false,
    ws: process.env.E2E_PORT ? { port: port + 20000 } : undefined,
    watch: null,
    // あとから 読みこむ 画面（図書館・聞く 練習など）の プログラムを 先に 用意して おく。
    // CI では、はじめて 開いた ときの「よみこんで います」が 5秒を こえて、テストが 落ちた（2026-12-23）
    warmup: { clientFiles: ["./src/main.tsx", "./src/app/**/*.tsx"] },
  },
});

const http = createHttpServer((req, res) => {
  const url = new URL(req.url, origin);
  if (!url.pathname.startsWith(fixtureAuthPath + "/")) {
    vite.middlewares(req, res);
    return;
  }
  const path = url.pathname.slice(fixtureAuthPath.length);
  const json = (value, code = 200) => {
    res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  };
  if (path === "/auth/v1/settings") {
    if (req.headers.cookie?.includes("fixture-auth-offline=1")) json({}, 503);
    else json({});
    return;
  }
  if (path === "/auth/v1/authorize") {
    const to = new URL(url.searchParams.get("redirect_to"), origin);
    if (to.origin !== origin || to.pathname !== "/settings") {
      json({}, 400);
      return;
    }
    to.searchParams.set("code", "playwright-fixture");
    res.writeHead(302, { Location: to.href });
    res.end();
    return;
  }
  if (path === "/auth/v1/token") {
    json(fixtureSession);
    return;
  }
  if (req.headers.authorization !== `Bearer ${fixtureToken}`) {
    json({ code: "bad_jwt", msg: "Invalid test session" }, 401);
    return;
  }
  if (path === "/auth/v1/user") {
    if (req.headers.cookie?.includes("fixture-auth-offline=1")) json({}, 503);
    else json(fixtureUser);
    return;
  }
  if (path === "/auth/v1/logout") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (path === "/rest/v1/profiles" && url.searchParams.get("select") === "is_admin") {
    json([{ is_admin: req.headers.cookie?.includes("fixture-instructor=1") ?? false }]);
    return;
  }
  json([]);
});
http.listen(port, "localhost");
