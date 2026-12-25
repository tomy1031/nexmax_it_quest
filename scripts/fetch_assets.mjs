#!/usr/bin/env node
/**
 * polyfork の 3D モデルを取り寄せる（npm run assets:fetch）。
 *
 * - assets.json の models を1つずつ（まとめて取らない。polyfork の利用の決まり）取り寄せ、
 *   public/models/<file>.glb に置く。params があるものは polyfork のバリエーション（-remix.glb）。
 * - clips は人の動き（CC0）。public/models/clips/<name>.json に置く。
 * - 置いた GLB のクレジット（CC BY 4.0）を CREDITS.md に書き出す。手で直さない。
 * - slim があるもの（骨と動きの入った動物など）は、使う動きだけを残し、数字を短くして小さくしてから置く。
 * - すでにあるファイルは取り直さない（--force で取り直す）。
 *
 * .mjs（形を変えられるプログラム版）は公開リポジトリに置けないので取らない（AGENTS.md 必ず守るルール9）。
 */
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { KHRMeshQuantization } from "@gltf-transform/extensions";
import { prune, quantize, resample, weld } from "@gltf-transform/functions";
import { extractJpSection } from "./jp_assets_lib.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const BASE = "https://polyfork.dev";
const UA = "nexmax-it-quest-asset-fetch (educational, low volume)";
const force = process.argv.includes("--force");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, as = "buffer") {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429) {
      const wait = Number(res.headers.get("retry-after") ?? "5") * 1000;
      console.warn(`429: ${wait}ms 待ってやり直す ${url}`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return as === "json" ? res.json() : Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`取れなかった: ${url}`);
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** 使う動き（clips）だけを残し、数字を短くして小さくする（形と色はそのまま）。 */
async function slim(buf, { clips }) {
  const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
  const doc = await io.readBinary(new Uint8Array(buf));
  for (const a of doc.getRoot().listAnimations()) if (!clips.includes(a.getName())) a.dispose();
  await doc.transform(resample(), weld(), quantize(), prune());
  return Buffer.from(await io.writeBinary(doc));
}

const manifest = JSON.parse(await readFile(join(ROOT, "assets.json"), "utf8"));
const credits = new Map();
const oldText = await readFile(join(ROOT, "CREDITS.md"), "utf8").catch(() => "");
// Free Game 3D Assets の節（scripts/fetch_assets_jp.mjs が書く）は、そのまま残す
const jpSection = extractJpSection(oldText);
const oldCredits = oldText.split("\n").filter((l) => l.startsWith("- "));

for (const model of manifest.models) {
  const out = join(ROOT, "public/models", `${model.file}.glb`);
  let meta;
  try {
    meta = await get(`${BASE}/api/assets/${model.id}`, "json");
  } catch (e) {
    // カタログから 消えた 部品: すでに 置いて ある ファイルは そのまま 使い、前の クレジットの 行を 残す
    const kept = oldCredits.find((l) => l.includes(`/asset/${model.id})`));
    if (!kept || !(await exists(out))) throw e;
    credits.set(model.id, { title: kept.slice(2), credit: kept.slice(2) });
    console.warn(`カタログに 無い（前の ファイルと クレジットを 使う） ${model.file}`);
    continue;
  }
  const asset = meta.asset ?? meta;
  credits.set(model.id, { title: asset.title, credit: asset.credit, page: asset.page });
  if (!force && (await exists(out))) {
    console.log(`あり  ${model.file}`);
    continue;
  }
  const url = model.params
    ? `${BASE}/cdn/${model.id}-remix.glb?p=${encodeURIComponent(JSON.stringify(model.params))}`
    : `${BASE}/cdn/${model.id}.glb`;
  const raw = await get(url);
  const buf = model.slim ? await slim(raw, model.slim) : raw;
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, buf);
  console.log(`取得  ${model.file} (${Math.round(buf.length / 1024)} KiB)`);
  await sleep(400);
}

for (const clip of manifest.clips ?? []) {
  const out = join(ROOT, "public/models/clips", `${clip}.json`);
  if (!force && (await exists(out))) {
    console.log(`あり  clips/${clip}`);
    continue;
  }
  const buf = await get(`${BASE}/cdn/anim-${clip}.json`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, buf);
  console.log(`取得  clips/${clip}`);
  await sleep(300);
}

const lines = [
  "# 3D モデルと音のクレジット",
  "",
  "`npm run assets:fetch` が `assets.json` から作る。手で直さない。",
  "",
  "## polyfork（https://polyfork.dev/）",
  "",
  "メッシュのファイル（GLB）は CC BY 4.0。下のクレジットを付けて置いている。",
  "人（自分・まわりの人）の体・服・髪型は、このリポジトリのプログラムの式で作る（下の「そのほか」）。",
  "",
  ...[...credits.values()]
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((c) => `- ${c.credit}`),
  "",
  "## そのほか",
  "",
  ...(manifest.others ?? []).map(
    (o) => `- ${o.title}（public/models/${o.file}）: ${o.source} — ${o.note}`,
  ),
  // モデルの ほか（絵・動画・書体・プログラムで 作る 形）
  ...(manifest.credits ?? []).map((line) => `- ${line}`),
  "",
  "## 音",
  "",
  ...(manifest.sounds ?? []).map(
    (s) =>
      `- ${s.title}（${s.files.map((f) => `public/sound/${f}.mp3`).join("・")}）: ${s.source} — ${s.note}`,
  ),
  "",
  ...(jpSection ? [jpSection, ""] : []),
];
await writeFile(join(ROOT, "CREDITS.md"), lines.join("\n"));
// タイトルの「クレジット」から見られるように、同じものを配るファイルにも置く
await writeFile(join(ROOT, "public/credits.txt"), lines.join("\n"));
console.log(`CREDITS.md に ${credits.size} 件`);
