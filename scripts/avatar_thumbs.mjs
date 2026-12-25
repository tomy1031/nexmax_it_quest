#!/usr/bin/env node
/**
 * 着がえの 画面の カードの 絵を 撮る（npm run shots:avatar）。
 * 本物の 3D の 部品を /factory?shot=avatar-thumb（src/app/avatar-shots.tsx）で 1つずつ 大きく 描いて、
 * public/img/avatar/<種類>-<id>.webp（240x240・背景は 透明。おすすめの preset- だけ 240x320）に 保存する。
 * 学生の 色に そまる 物（髪・上着・スーツ など）は、色の 変わる 所だけの 白い 絵（-tint）も 作る。
 *
 * 使い方: 開発サーバー（npm run dev）を 立ててから `npm run shots:avatar`。別の URL なら `npm run shots:avatar -- http://localhost:5174`。
 * 一部だけ なら 種類を カンマで つなげて 足す: `npm run shots:avatar -- http://localhost:5173 hat,bag`
 * もっと 一部だけ なら id も 書く: `… hat:cap+beret`。何分割かの 1つ だけ なら `… hair 1/3`。
 * 部品の id と はじめの 色は src/three/avatar/catalog.ts から 読む（足したら、もう一度 実行する。要らなく なった 絵は 消す）
 * （絵の 付け忘れは tests/avatar-thumbs.test.ts が 止める）。
 */
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { PARTS, idsOf, lookOf } from "../src/three/avatar/catalog.ts";
import { JOINT } from "../src/three/avatar/form.ts";
import { FREE_PRESETS, SUIT_PRESETS } from "../src/three/preset-looks.ts";
import { PICTURE } from "../src/ui/avatar/pictures.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "public/img/avatar");
const base = process.argv[2] ?? "http://localhost:5173";
const only = process.argv[3] && new Map(process.argv[3].split(",").map((s) => s.split(":")));
const [part, parts] = (process.argv[4] ?? "1/1").split("/").map(Number);
const SIZE = 240;

/**
 * 頭の まん中の 高さ。写す 所 view は [高さ m, まん中の 高さ, 横の ずれ]。
 * 部品の 形が 変わっても 切れない ように、部品の ある 所を 先に 1回 小さく 撮って 調べる（fit）:
 * "in" = view に 入らない 分だけ 広げる。[いちばん 近く, 部品の 何倍] = 部品の まん中に 寄る（view より 広くは しない）。
 */
const HEAD = JOINT.head[1];
const PRESETS = [...SUIT_PRESETS, ...FREE_PRESETS];
/** 部品が 主役に なる ように、ほかは うすい 色の シンプルな 物に する。人形 = 店の 服を 着せる 台の 色。 */
const DOLL = "#f0dfc6";
const PLAIN = { eyes: "round", bagStyle: "none", bag: false, casualStyle: "tshirt" };
const PALE = { coat: "#f3ead9", coat2: "#e6d8bf" };
/** 白い 物の うしろに 着せる 色。 */
const DEEP = { coat: "#7fb7a8", coat2: "#6fa697" };
const TORSO = { hide: ["head"], yaw: -0.34 };
const FEET = { hide: ["head", "arms", "body"], yaw: -0.62, pitch: 0.34 };
const FULL = [1.18, 0.585];

/**
 * 種類（pictures.ts の 頭の 名前）ごとの 見せ方。kind = catalog.ts の 種類（ids は その 全部）。
 * at = id ごとの ちがい・tint = 学生の 色を かける 所の 色の 名前。
 */
const KINDS = {
  hair: {
    kind: "hairStyle",
    fit: "in",
    view: [0.8, HEAD + 0.005],
    yaw: -0.42,
    hide: ["body", "arms", "legs"],
    look: { hair: "#7a5236" },
    tint: "hair",
  },
  tip: {
    kind: "hairTip",
    fit: "in",
    without: {},
    view: [0.8, HEAD - 0.01],
    yaw: -0.5,
    hide: ["body", "arms", "legs"],
    look: { hairStyle: "wavy", hair: "#7a5236", hair2: "#f28aa6" },
    tint: "hair",
  },
  hat: {
    kind: "hat",
    view: [0.68, HEAD + 0.095],
    fit: "in",
    yaw: -0.42,
    hide: ["body", "arms", "legs"],
    look: { hair: "#8a6a50" },
  },
  glasses: {
    kind: "glassesStyle",
    fit: "in",
    view: [0.46, HEAD - 0.025],
    yaw: -0.24,
    hide: ["body", "arms", "legs"],
    look: { hair: "#8a6a50", blush: false, cheek: "none" },
  },
  acc: {
    kind: "accessory",
    view: [0.66, HEAD + 0.04],
    fit: [0.4, 2.6],
    yaw: -0.62,
    hide: ["body", "arms", "legs"],
    look: { hairStyle: "model", hair: "#8a6a50" },
    at: {
      sprout: { yaw: -0.2, fit: "in" },
      halo: { yaw: -0.2, fit: "in" },
      earrings: { yaw: -0.95 },
      hoops: { yaw: -0.95 },
      earbuds: { yaw: -0.95 },
      pencil: { yaw: -0.95 },
    },
  },
  neck: {
    kind: "neckwear",
    fit: [0.31, 1.7],
    view: [0.42, 0.52],
    ...TORSO,
    yaw: -0.2,
    look: { ...PALE, skin: DOLL },
  },
  bag: {
    kind: "bagStyle",
    fit: "in",
    view: [0.56, 0.47],
    ...TORSO,
    yaw: Math.PI - 0.5,
    look: { ...PALE, skin: DOLL, pants: "#d9c8ab" },
    at: {
      // 前に 来る 物
      pochette: { yaw: 0.5 },
      waist: { yaw: -0.4 },
      // 白い 羽は、こい 色の 服の 上に
      wings: { look: DEEP },
    },
  },
  shoe: {
    kind: "shoeType",
    view: [0.29, 0.058],
    ...FEET,
    look: { skin: DOLL, bottomStyle: "shorts", pants: "#d9c8ab" },
  },
  sk: {
    kind: "socks",
    view: [0.3, 0.1],
    ...FEET,
    pitch: 0.12,
    look: {
      skin: DOLL,
      bottomStyle: "shorts",
      pants: "#d9c8ab",
      shoeType: "loafer",
      shoes: "#8a5a36",
      socksColor: "#5f9ecb",
    },
  },
  bs: {
    kind: "bottomStyle",
    view: [0.39, 0.165],
    hide: ["head", "arms"],
    yaw: -0.4,
    look: { ...PALE, skin: DOLL, shoes: "#f4efe4" },
    at: { long: { view: [0.45, 0.19] }, flare: { view: [0.41, 0.17] } },
  },
  casual: {
    kind: "casualStyle",
    view: [0.6, 0.44],
    ...TORSO,
    look: { skin: DOLL, pants: "#d9c8ab", shoes: "#f4efe4" },
    tint: "coat",
  },
  mk: {
    kind: "topMark",
    view: [0.135, 0.47],
    ...TORSO,
    yaw: 0,
    look: { casualStyle: "tshirt", coat: "#a9cbe8", coat2: "#a9cbe8", skin: DOLL },
    tint: "coat",
    // 「なし」は、むねに 何も 無い 服と 分かる 大きさ
    at: { none: { view: [0.4, 0.46], look: { casualStyle: "sweatshirt" } } },
  },
  ss: {
    kind: "suitStyle",
    view: [0.52, 0.47],
    ...TORSO,
    look: { skin: DOLL, suit: "#33456e", tie: "#b5454a" },
    tint: "suit",
  },
  sn: {
    kind: "suitNeck",
    view: [0.27, 0.56],
    ...TORSO,
    yaw: -0.12,
    look: { skin: DOLL, suit: "#33456e", tie: "#b5454a" },
    tint: "suit",
  },
  kig: { kind: "kigurumi", view: [0.84, 0.77], yaw: -0.42 },
  // 顔の 形・体の 形・服の 種類・おすすめ（catalog.ts の 部品では ない 物）
  figure: {
    ids: ["m", "f", "fp"],
    view: FULL,
    yaw: -0.3,
    look: (id) => ({
      outfit: "suit",
      suit: "#33456e",
      tie: "#b5454a",
      shoeType: "leather",
      shoes: "#24201f",
      figure: id === "m" ? "m" : "f",
      bottom: id === "f" ? "skirt" : "pants",
      hairStyle: id === "m" ? "model" : id === "f" ? "bob" : "ponytail",
    }),
  },
  outfit: {
    ids: ["casual", "suit", "kigurumi", "pajama", "aloha", "santa", "yukata"],
    view: FULL,
    yaw: -0.3,
    look: (id) => ({
      outfit: id,
      ...(id === "casual" && { ...lookOf("casualStyle", "hoodie"), shoeType: "sneaker" }),
      ...(id === "aloha" && { coat: "#2f6fb5", shoeType: "sandal", shoes: "#5b4a3f" }),
      ...((id === "santa" || id === "suit") && { shoeType: "leather", shoes: "#24201f" }),
    }),
    tint: { suit: "suit", pajama: "pajama" },
  },
  // おすすめ: 全身を たて長（240x320）に 撮る。はだ・髪を 決めない 物は、はじめの 自分の 色
  preset: {
    ids: PRESETS.map((p) => p.id),
    view: [1.42, 0.655],
    yaw: -0.3,
    size: [240, 320],
    fit: "in",
    look: (id) => PRESETS.find((p) => p.id === id).patch,
  },
};

const missing = Object.values(PICTURE).filter((name) => !(name in KINDS));
if (missing.length) throw new Error(`見せ方が まだ ない 種類: ${missing.join(" ")}`);

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
await mkdir(OUT, { recursive: true });

/** 撮る。開発サーバーが 画面を 読み直した ときは、もう一度。 */
async function again(page, job) {
  for (let left = 4; ; left -= 1)
    try {
      return await job();
    } catch (e) {
      if (left === 0) throw e;
      await page.waitForFunction(() => window.__thumb, null, { timeout: 60000 });
    }
}

/** 部品の ある 所を 調べる ときの 写す 所と 絵の 大きさ。 */
const WIDE = [1.6, 0.66, 0];
const DOTS = 320;
/** WIDE で 撮った 絵の、部品の ある 四角（m）。without が あれば、それと ちがう 所。 */
const boxOf = (page, item, without) =>
  again(page, () =>
    page.evaluate(
      async ({ item, without, WIDE, n }) => {
        const read = async (it) => {
          const img = new Image();
          img.src = await window.__thumb({ ...it, view: WIDE }, n, n);
          await img.decode();
          const g = new OffscreenCanvas(n, n).getContext("2d");
          g.drawImage(img, 0, 0);
          return g.getImageData(0, 0, n, n).data;
        };
        const a = await read(item);
        const b = without ? await read({ ...item, p: { ...item.p, ...without } }) : null;
        const box = [n, n, 0, 0];
        for (let i = 0; i < a.length; i += 4) {
          const far = b
            ? Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
            : 0;
          if (b ? far + Math.abs(a[i + 3] - b[i + 3]) < 60 : a[i + 3] < 60) continue;
          const [x, y] = [(i / 4) % n, Math.floor(i / 4 / n)];
          box[0] = Math.min(box[0], x);
          box[1] = Math.min(box[1], y);
          box[2] = Math.max(box[2], x + 1);
          box[3] = Math.max(box[3], y + 1);
        }
        if (box[2] === 0) return null;
        const m = WIDE[0] / n;
        const [l, t, r, d] = box;
        return [
          (l - n / 2) * m,
          WIDE[1] + (n / 2 - d) * m,
          (r - n / 2) * m,
          WIDE[1] + (n / 2 - t) * m,
        ];
      },
      { item, without, WIDE, n: DOTS },
    ),
  );
/** 部品が 切れない・小さすぎない 写す 所。wide = 絵の 横 ÷ たて。 */
function framed([size, y, x = 0], box, fit, wide) {
  if (!box || !fit) return [size, y, x];
  const [l, b, r, t] = box;
  if (fit === "in") {
    const pad = size * 0.045;
    const [bottom, top] = [Math.min(y - size / 2, b - pad), Math.max(y + size / 2, t + pad)];
    const half = (size * wide) / 2;
    const side = [Math.min(x - half, l - pad), Math.max(x + half, r + pad)];
    const s = Math.max(top - bottom, (side[1] - side[0]) / wide);
    // 広げた 分は、部品の ある 方へ
    const cy = top - y > y - bottom ? top - s / 2 : bottom + s / 2;
    return [s, s === size ? y : cy, (side[0] + side[1]) / 2];
  }
  const s = Math.min(size, Math.max(fit[0], Math.max(t - b, (r - l) / wide) * fit[1]));
  // 頭や 体の 上の どこかが 分かる ように、もとの 写す 所からは はみ出さない
  const within = (v, mid, room) => Math.min(mid + room, Math.max(mid - room, v));
  return [
    s,
    within((b + t) / 2, y, Math.max((size - s) / 2, 0.02)),
    within((l + r) / 2, x, Math.max(((size - s) * wide) / 2, 0.02)),
  ];
}

/** 撮る 部屋を 開く（1つの 種類で 使い回す）。 */
async function open(w, h) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    // 息と まばたきを 止める（白と 黒で 撮った 絵が ぴったり 重なる）
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/factory?shot=avatar-thumb`);
  await page.waitForFunction(() => window.__thumb, null, { timeout: 60000 });
  return page;
}

/**
 * 1まい 撮って、webp で 返す。tint が あれば、白で 撮った 絵と 黒で 撮った 絵の 差から、
 * 色の 変わる 所だけを ぬきだした 絵も 返す。
 */
const shoot = (page, item, tint, w, h) =>
  again(page, () =>
    page.evaluate(
      async ({ item, tint, w, h }) => {
        const shot = async (p, shade = false) => {
          const img = new Image();
          img.src = await window.__thumb({ ...item, p: { ...item.p, ...p } }, w, h);
          await img.decode();
          const c = document.createElement("canvas");
          [c.width, c.height] = [w, h];
          const g = c.getContext("2d");
          // 白い 部品が 明るい 地に とけない ように、うすい かげを 付ける
          if (shade)
            Object.assign(g, {
              shadowColor: "rgb(112 84 60 / .5)",
              shadowBlur: 7,
              shadowOffsetY: 2,
            });
          g.drawImage(img, 0, 0);
          return { c, g, d: g.getImageData(0, 0, w, h) };
        };
        // 1まい 12KB まで（こまかい 部品の 絵は、少しずつ あらく する）
        const small = (c) => {
          for (let q = 0.86; ; q -= 0.06) {
            const url = c.toDataURL("image/webp", q);
            if (url.length * 0.75 < 12000 || q < 0.4) return url;
          }
        };
        const plain = small((await shot({}, true)).c);
        if (!tint) return [plain];
        const [white, black] = [
          await shot({ [tint]: "#ffffff" }),
          await shot({ [tint]: "#000000" }),
        ];
        const [p, q] = [white.d.data, black.d.data];
        for (let i = 0; i < p.length; i += 4) {
          const diff = (p[i] - q[i] + p[i + 1] - q[i + 1] + p[i + 2] - q[i + 2]) / 765;
          const m = Math.min(1, Math.max(0, (diff - 0.02) / 0.14));
          p[i + 3] = Math.round(p[i + 3] * m);
        }
        white.g.putImageData(white.d, 0, 0);
        return [plain, white.c.toDataURL("image/webp", 0.82)];
      },
      { item, tint, w, h },
    ),
  );

for (const [name, k] of Object.entries(KINDS)) {
  if (only && !only.has(name)) continue;
  const all = k.ids ?? idsOf(k.kind);
  const picked = only?.get(name)?.split("+");
  const ids = all.filter((id, i) => (picked ? picked.includes(id) : i % parts === part - 1));
  const [w, h] = k.size ?? [SIZE, SIZE];
  const page = await open(w, h);
  for (const id of ids) {
    const { look: more, ...own } = k.at?.[id] ?? {};
    const item = {
      view: k.view,
      fit: k.fit,
      yaw: k.yaw,
      pitch: k.pitch,
      hide: k.hide,
      expr: k.expr,
      ...own,
      p: {
        ...PLAIN,
        ...(typeof k.look === "function" ? k.look(id) : k.look),
        ...(k.kind && lookOf(k.kind, id)),
        ...more,
      },
    };
    const none = k.kind && PARTS[k.kind].none;
    if (id !== none) {
      const without = k.without ?? (none && lookOf(k.kind, none));
      item.view = framed(
        item.view,
        item.fit && (await boxOf(page, item, without)),
        item.fit,
        w / h,
      );
    }
    const tint = typeof k.tint === "object" ? k.tint[id] : k.tint;
    const [plain, dye] = await shoot(page, item, tint, w, h);
    const save = (file, url) =>
      writeFile(join(OUT, `${file}.webp`), Buffer.from(url.split(",")[1], "base64"));
    await save(`${name}-${id}`, plain);
    if (dye) await save(`${name}-${id}-tint`, dye);
  }
  await page.close();
  // 一覧から 消えた 部品の 絵を 消す
  const keep = new Set(all.flatMap((id) => [`${name}-${id}.webp`, `${name}-${id}-tint.webp`]));
  for (const f of await readdir(OUT))
    if (f.startsWith(`${name}-`) && !keep.has(f)) await rm(join(OUT, f));
  console.log(`撮影  ${name} ${ids.length}枚`);
}
await browser.close();
