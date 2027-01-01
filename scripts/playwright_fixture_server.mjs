/** テストにだけ Supabase の応答を返すローカルサーバー。アプリ本番のビルドには入らない。 */
import { createServer as createHttpServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { fixtureAuthPath } from "./playwright_auth_fixture.mjs";
import { answerFixtureApi } from "./playwright_fixture_api.mjs";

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
  if (!answerFixtureApi(req, res, { origin, prefix: fixtureAuthPath })) vite.middlewares(req, res);
});
http.listen(port, "localhost");
