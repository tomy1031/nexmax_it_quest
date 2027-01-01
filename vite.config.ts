import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { offlineFiles } from "./scripts/offline_files_plugin";

export default defineConfig({
  // 配る先（Cloudflare / GitHub Pages のサブパス）が決まったら VITE_BASE で変える
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), tailwindcss(), offlineFiles()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@content": fileURLToPath(new URL("./content", import.meta.url)),
    },
  },
  server: {
    // 並行の 作業用の 写し（.claude/worktrees/）は 見張らない。
    // 写しが 増える・写しの tsconfig.json が 変わると、開いて いる ページが 全部 読み直されて e2e が 落ちる
    watch: { ignored: ["**/.claude/**"] },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1600,
  },
});
