import { defineConfig } from "@playwright/test";
import { fixtureStorageState } from "./scripts/playwright_auth_fixture.mjs";

/**
 * 最初から最後まで通すテスト（npm run e2e）。開発サーバーを立て、ソフトウェアの描画（SwiftShader）で 3D を動かす。
 * 画面の写真は e2e-screens/ に残る（PR に貼る）。
 */
/** テスト用の開発サーバーのポート。2つの作業を同時に動かすときは E2E_PORT で分ける。 */
const PORT = Number(process.env.E2E_PORT ?? 5174);

export default defineConfig({
  testDir: "e2e",
  // 1本の 持ち時間。遅い 機械（CPU 4つ）では ステージ1が 7分 こえる ので、長めに とる（ことばの 予告と チェックを 足して さらに のばした）
  timeout: 22 * 60 * 1000,
  // 物が 出るのを 待つ 時間。画面の 最初の 読みこみは、GitHub の 機械が 重いと 5秒（もとの 値）を こえる
  expect: { timeout: 20 * 1000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    storageState: fixtureStorageState(PORT),
    launchOptions: {
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ],
    },
  },
  webServer: {
    command: `node scripts/playwright_fixture_server.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120 * 1000,
  },
});
