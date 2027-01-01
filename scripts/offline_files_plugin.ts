import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Plugin } from "vite";

/**
 * ビルドの 終わりに、アプリの 全部の ファイルの 一覧（offline-files.json）を 作る。
 * 管理者が「オフラインの 準備」を 押した 端末だけが 読む（docs/design/35_オフラインの確認.md §2）。
 */
export const OFFLINE_LIST = "offline-files.json";
const SKIP = new Set([OFFLINE_LIST, "offline-sw.js", "404.html"]);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex").slice(0, 16);

export function writeOfflineList(outDir: string): void {
  const files = walk(outDir)
    .map((p) => ({ p, name: relative(outDir, p).split(sep).join("/") }))
    .filter(({ name }) => !SKIP.has(name) && !name.endsWith(".map"))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map(({ p, name }) => {
      const data = readFileSync(p);
      return [name, data.length, sha(data)] as const;
    });
  const version = sha(JSON.stringify(files));
  writeFileSync(join(outDir, OFFLINE_LIST), JSON.stringify({ version, files }));
}

export function offlineFiles(): Plugin {
  let outDir = "";
  return {
    name: "offline-files",
    apply: "build",
    configResolved(c) {
      outDir = join(c.root, c.build.outDir);
      if (c.build.outDir.startsWith("/")) outDir = c.build.outDir;
    },
    closeBundle() {
      writeOfflineList(outDir);
    },
  };
}
