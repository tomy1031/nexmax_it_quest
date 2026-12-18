#!/usr/bin/env node
/**
 * 画面共有レビューツール用の小さなローカルサーバー（外部パッケージ不要）。
 * - 127.0.0.1 のみで待ち受け、tools/live-review/index.html を配信する。
 * - POST /api/save で修正箇所リスト（review.md）とスクリーンショット（shot-01.jpg ...）を
 *   リポジトリ直下の review-notes/YYYYMMDD-HHMMSS/ に書き出す。
 */
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const HTML_PATH = path.join(__dirname, "index.html");
const NOTES_ROOT = path.join(REPO_ROOT, "review-notes");
const MAX_BODY_BYTES = 60 * 1024 * 1024; // 60 MB（スクショ複数枚を余裕で保存できる上限）

function parsePort() {
  const idx = process.argv.indexOf("--port");
  if (idx !== -1 && process.argv[idx + 1]) {
    const n = Number(process.argv[idx + 1]);
    if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
  }
  const envPort = Number(process.env.REVIEW_TOOL_PORT || 4175);
  return Number.isInteger(envPort) && envPort >= 1024 && envPort <= 65535 ? envPort : 4175;
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("payload_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

function formatStamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

function sanitizeImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  return { ext, buf: Buffer.from(m[2], "base64") };
}

function buildMarkdown(items, savedShots, sessionLabel) {
  const lines = [
    `# 画面共有レビュー 修正箇所リスト（${sessionLabel}）`,
    "",
    `記録件数: ${items.length} 件`,
    "",
  ];
  items.forEach((item, index) => {
    const num = index + 1;
    const priority = item.priority || "中";
    const screen = item.screen || "画面名なし";
    const summary = item.summary || "修正内容";
    const detail = item.detail || "";
    const time = item.time || "";
    const shotFile = savedShots[index];
    lines.push(`## ${num}. [${priority}] ${screen} — ${summary}`);
    if (time) lines.push(`- 記録時刻: ${time}`);
    if (detail) lines.push(`- 詳細・要望: ${detail}`);
    if (shotFile) lines.push(`- スクリーンショット: \`${shotFile}\``);
    lines.push("");
  });
  return lines.join("\n");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://127.0.0.1");

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      const html = await fs.readFile(HTML_PATH, "utf8");
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(html);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true, localSave: true });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/save") {
      if (!isAllowedOrigin(req.headers.origin)) {
        sendJson(res, 403, { ok: false, error: "forbidden_origin" });
        return;
      }
      const body = await readJsonBody(req);
      const items = Array.isArray(body?.items) ? body.items : [];
      if (items.length === 0) {
        sendJson(res, 400, { ok: false, error: "empty_items" });
        return;
      }
      const stamp = formatStamp();
      const outDir = path.join(NOTES_ROOT, stamp);
      await fs.mkdir(outDir, { recursive: true });

      const savedShots = [];
      for (let i = 0; i < items.length; i += 1) {
        const parsed = sanitizeImageDataUrl(items[i]?.screenshot);
        if (parsed) {
          const filename = `shot-${String(i + 1).padStart(2, "0")}.${parsed.ext}`;
          await fs.writeFile(path.join(outDir, filename), parsed.buf);
          savedShots.push(filename);
        } else {
          savedShots.push(null);
        }
      }

      const md = buildMarkdown(items, savedShots, stamp);
      const mdPath = path.join(outDir, "review.md");
      await fs.writeFile(mdPath, md, "utf8");

      const relDir = path.relative(REPO_ROOT, outDir).split(path.sep).join("/");
      sendJson(res, 200, {
        ok: true,
        dir: relDir,
        markdownPath: `${relDir}/review.md`,
        shotCount: savedShots.filter(Boolean).length,
      });
      return;
    }

    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  } catch (err) {
    const code = err?.message === "payload_too_large" ? 413 : 500;
    sendJson(res, code, { ok: false, error: err?.message || "server_error" });
  }
});

function listenOnAvailablePort(startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    let tries = 0;
    const onError = (err) => {
      if (err?.code === "EADDRINUSE" && tries < maxTries) {
        tries += 1;
        port += 1;
        server.listen(port, "127.0.0.1");
        return;
      }
      reject(err);
    };
    server.on("error", onError);
    server.once("listening", () => {
      server.off("error", onError);
      resolve(port);
    });
    server.listen(port, "127.0.0.1");
  });
}

const initialPort = parsePort();
listenOnAvailablePort(initialPort)
  .then((port) => {
    console.log(`画面共有レビューツールを起動しました: http://localhost:${port}`);
    console.log("終了するときは Ctrl+C を押してください。");
  })
  .catch((err) => {
    console.error("サーバーの起動に失敗しました:", err);
    process.exit(1);
  });

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
  });
}
