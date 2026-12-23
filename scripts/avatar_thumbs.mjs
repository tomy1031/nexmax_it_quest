#!/usr/bin/env node
/**
 * 着がえの 画面の カードの 絵を 撮る（npm run shots:avatar）。
 * 本物の 3D の 部品を /factory?shot=avatar-check で 並べて 描き、1つずつ 切って
 * public/img/avatar/<種類>-<id>.webp（160x160・背景は 透明）に 保存する。
 *
 * 使い方: 開発サーバー（npm run dev）を 立ててから `npm run shots:avatar`。別の URL なら `npm run shots:avatar -- http://localhost:5174`。
 * 一部だけ なら 種類を カンマで つなげて 足す: `npm run shots:avatar -- http://localhost:5173 hat,bag`
 * 髪・ぼうし・服などを 足したり 直したり したら、下の 表に id を 書いて もう一度 実行する
 * （絵の 付け忘れは tests/avatar-thumbs.test.ts が 止める）。
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = "public/img/avatar";
const base = process.argv[2] ?? "http://localhost:5173";
const only = process.argv[3]?.split(",");
const SIZE = 160;
const DEPTH = 24;

/** 種類ごとの 切りとる 所（cell: はば・高さ・まん中の 高さ m）と 体の 向き。 */
const HEAD = [0.92, 0.92, 0.93];
const BODY = [1.28, 1.28, 0.62];
const plain = { eyes: "round", bagStyle: "none", bag: false };
const KINDS = {
  hair: {
    cell: [0.96, 0.96, 0.84],
    yaw: -0.4,
    ids: "model spiky side wavy curly buzz center bob long ponytail twin bun halfup braid twinbun shichisan allback twoblock mohawk afro sidetail lowpony hime longwave osage swirl messy topknot mash wolf tucked pixie lob budtail crown perm lowpuff clipbob headband",
    look: (id) => ({ hairStyle: id, hair: "#7a5236" }),
  },
  hat: {
    cell: HEAD,
    yaw: -0.4,
    ids: "none cap beanie beret bucket headphones catears crown flowerCrown",
    look: (id) => ({ hat: id }),
  },
  glasses: {
    cell: [0.66, 0.66, 0.87],
    yaw: -0.3,
    ids: "none round square sunglasses star visor",
    look: (id) => ({ glassesStyle: id, glasses: id !== "none" }),
  },
  neck: {
    cell: [0.62, 0.62, 0.6],
    yaw: -0.25,
    ids: "none krama scarf bowtie lanyard",
    look: (id) => ({ neckwear: id }),
  },
  acc: {
    cell: [0.8, 0.8, 0.97],
    yaw: 0.45,
    ids: "none flower ribbon starClip earrings sprout",
    look: (id) => ({ accessory: id, hairStyle: "model" }),
  },
  bag: {
    cell: [0.8, 0.8, 0.5],
    yaw: Math.PI - 0.5,
    ids: "none backpack bearBag wings laptopBag",
    look: (id) => ({ bagStyle: id, bag: id !== "none", coat: "#cfe3c4" }),
  },
  shoe: {
    cell: [0.36, 0.36, 0.13],
    yaw: -0.6,
    ids: "leather sneaker sandal",
    look: (id) => ({ shoeType: id, shoes: id === "sneaker" ? "#d94b4b" : "#5b3a26" }),
  },
  outfit: {
    cell: BODY,
    yaw: -0.3,
    ids: "suit casual kigurumi pajama aloha santa yukata",
    look: (id) => ({
      outfit: id,
      ...(id === "aloha" ? { coat: "#2f6fb5", shoeType: "sandal", shoes: "#5b4a3f" } : {}),
      ...(id === "santa" ? { shoeType: "leather", shoes: "#24201f" } : {}),
      ...(id === "suit" ? { shoeType: "leather", shoes: "#24201f" } : {}),
    }),
  },
  casual: {
    cell: [0.84, 0.84, 0.46],
    yaw: -0.3,
    ids: "hoodie cardigan tshirt jacket",
    look: (id) => ({ casualStyle: id, coat: "#3b6ea5" }),
  },
  kig: {
    cell: BODY,
    yaw: -0.3,
    ids: "bear cat rabbit panda frog shiba",
    look: (id) => ({ outfit: "kigurumi", kigurumi: id }),
  },
};

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
await mkdir(join(ROOT, OUT), { recursive: true });
for (const [kind, k] of Object.entries(KINDS)) {
  if (only && !only.includes(kind)) continue;
  const all = k.ids.split(" ");
  // 1回に 横 1列だけ 描く（上の 列の 足が 入らない ように）
  for (let at = 0; at < all.length; at += 8) {
    const ids = all.slice(at, at + 8);
    // 画面は 半分の 大きさで 開き、2倍の 細かさ（dpr 2）で 描く
    const page = await browser.newPage({
      viewport: { width: (ids.length * SIZE) / 2, height: SIZE / 2 },
      deviceScaleFactor: 2,
    });
    const q = new URLSearchParams({
      shot: "avatar-check",
      bg: "none",
      cols: String(ids.length),
      cell: k.cell.join(","),
      fov: String((2 * Math.atan(k.cell[1] / 2 / DEPTH) * 180) / Math.PI),
      items: JSON.stringify(ids.map((id) => ({ p: { ...plain, ...k.look(id) }, yaw: k.yaw }))),
    });
    await page.goto(`${base}/factory?${q}`);
    await page.waitForFunction(() => window.__avatarReady === true, null, { timeout: 120000 });
    const urls = await page.evaluate(
      ({ n, size }) => {
        const src = document.querySelector("canvas");
        const w = src.width / n;
        return Array.from({ length: n }, (_, i) => {
          const c = document.createElement("canvas");
          c.width = size;
          c.height = size;
          c.getContext("2d").drawImage(src, i * w, 0, w, src.height, 0, 0, size, size);
          return c.toDataURL("image/webp", 0.86);
        });
      },
      { n: ids.length, size: SIZE },
    );
    for (const [i, id] of ids.entries())
      await writeFile(
        join(ROOT, OUT, `${kind}-${id}.webp`),
        Buffer.from(urls[i].split(",")[1], "base64"),
      );
    await page.close();
  }
  console.log(`撮影  ${kind} ${all.length}枚`);
}
await browser.close();
