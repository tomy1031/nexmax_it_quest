#!/usr/bin/env node
/* global window */
/**
 * 着がえの 画面の 部屋の 絵を 描く（仮の 絵。画像生成の 絵が できたら 同じ 名前で 置きかえる）。
 * 使い方: node tools/textures/art_editor.mjs [出力.png] [回数]  →  python3 tools/textures/art_editor.py で 仕上げる
 */
import { readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";

const ROOT = new URL("../..", import.meta.url).pathname;
const out = process.argv[2] ?? "/tmp/changing-room.png";
const samples = Number(process.argv[3] ?? 96);
const TYPE = { ".js": "text/javascript", ".webp": "image/webp" };
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">import { render } from "/tools/textures/art_editor_room.js"; window.draw = render;</script>`;

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.error(e.message));
page.on("console", (m) => m.type() === "error" && console.error(m.text()));
await page.route("http://room.test/**", async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === "/") return route.fulfill({ contentType: "text/html", body: PAGE });
  try {
    await route.fulfill({
      contentType: TYPE[extname(path)],
      body: await readFile(join(ROOT, path)),
    });
  } catch {
    await route.fulfill({ status: 404 });
  }
});
await page.goto("http://room.test/");
await page.waitForFunction(() => window.draw);
const url = await page.evaluate((n) => window.draw(n), samples);
await writeFile(out, Buffer.from(url.split(",")[1], "base64"));
await browser.close();
