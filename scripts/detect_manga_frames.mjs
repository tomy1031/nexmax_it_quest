#!/usr/bin/env node
/**
 * まんがの ページの 絵から、コマの 四角を 見つける（docs/design/11_ネクストメイクライブラリ.md §10）。
 *
 *   npm run manga:frames                 # content/library/frames.json を 作り直す
 *   npm run manga:frames -- --preview <フォルダ>   # 見つけた コマを 絵に 重ねた 確認用の 写真も 書く
 *
 * - 読む もの: content/library/manga/*.json の 絵（public/ の 下）。写した 絵は 手で 直さない。
 * - 見つけ方: コマの 間の 白い 溝（横 または 縦に 端から 端まで ほぼ 白い 線）で、絵を くり返し 切る（XY カット）。
 *   横の 溝で 段に 分け、段の 中を 縦の 溝で 分け、その 中を また 横の 溝で…。溝が 無く なったら 1つの コマ。
 *   ななめの コマ・溝を ふきだしが またぐ コマは、切れずに 大きめの 1つに なる（それで よい）。
 * - 並び: 上の 段から。同じ 段の 中は 左から（絵の ふきだしは 横書きで、左から 読む 作りの ため）。
 * - 1コマ 1枚の 絵（size が page 以外）は、絵 全体を 1つの コマに する（ゆっくり 寄る だけ）。
 * - 機械で 取れない ページは content/library/frames-fix.json（IT Quest が 持つ 直しの 表。理由を 1行）で 上書きする。
 * - 画素は Playwright の Chromium の canvas で 読む（node_modules に sharp が 無い ため）。同じ 絵からは 同じ 結果が 出る。
 */
/* global Image, document -- page.evaluate の 中は ブラウザで 動く */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const MANGA_DIR = join(ROOT, "content", "library", "manga");
const OUT = join(ROOT, "content", "library", "frames.json");
const FIX = join(ROOT, "content", "library", "frames-fix.json");

const args = process.argv.slice(2);
const previewAt = args.indexOf("--preview");
const previewDir = previewAt >= 0 ? resolve(args[previewAt + 1] ?? "") : null;

/** 見つけ方の 決まり（変えたら 全ページの 確認用の 写真を 見直す）。 */
const RULES = {
  /** 白と みなす 明るさ（0〜255。r・g・b の いちばん 小さい 値）。 */
  white: 228,
  /** 溝の 線と みなす 白の 割合（ふきだしの 線や 字の かすれを 少し ゆるす）。 */
  gutterRatio: 0.985,
  /** 溝の 太さの 下限（px）。 */
  minGap: 3,
  /** コマの 大きさの 下限（絵の 幅・高さに 対する 割合）。これより 小さい 切れはしは となりの コマに まぜる。 */
  minSide: 0.05,
};

const files = readdirSync(MANGA_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();
/** @type {{ src: string; whole: boolean }[]} */
const images = [];
for (const f of files) {
  const manga = JSON.parse(readFileSync(join(MANGA_DIR, f), "utf8"));
  for (const page of manga.pages)
    for (const panel of page.panels)
      if (panel.image && !images.some((i) => i.src === panel.image))
        images.push({ src: panel.image, whole: panel.size !== "page" });
}

const fixes = existsSync(FIX) ? JSON.parse(readFileSync(FIX, "utf8")).pages : {};

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<!doctype html><html><body></body></html>");

/** ブラウザの 中で 動かす 見つけ方（引数: 絵の data URL と 決まり）。 */
async function detect(dataUrl, rules, whole) {
  return page.evaluate(
    async ({ dataUrl, rules, whole }) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const W = img.naturalWidth;
      const H = img.naturalHeight;
      if (whole) return { w: W, h: H, frames: [[0, 0, W, H]] };
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, W, H).data;
      const white = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i += 1) {
        const m = Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
        white[i] = m >= rules.white ? 1 : 0;
      }
      // 線ごとの 白の 割合（rect の 中だけ）
      const rowWhite = (y, x0, x1) => {
        let n = 0;
        for (let x = x0; x < x1; x += 1) n += white[y * W + x];
        return n / (x1 - x0);
      };
      const colWhite = (x, y0, y1) => {
        let n = 0;
        for (let y = y0; y < y1; y += 1) n += white[y * W + x];
        return n / (y1 - y0);
      };
      /** rect を 溝で 切った 区間（溝を のぞく）。horizontal = 横の 溝で 上下に 切る。 */
      const segments = (r, horizontal) => {
        const [x0, y0, x1, y1] = r;
        const len = horizontal ? y1 - y0 : x1 - x0;
        const isGap = [];
        for (let i = 0; i < len; i += 1)
          isGap.push(
            (horizontal ? rowWhite(y0 + i, x0, x1) : colWhite(x0 + i, y0, y1)) >= rules.gutterRatio,
          );
        const segs = [];
        let i = 0;
        while (i < len) {
          if (isGap[i]) {
            i += 1;
            continue;
          }
          let j = i;
          // 溝（minGap 以上 続く 白）に 当たるまで のばす
          while (j < len) {
            if (isGap[j]) {
              let k = j;
              while (k < len && isGap[k]) k += 1;
              if (k - j >= rules.minGap || k === len) break;
              j = k;
            } else j += 1;
          }
          segs.push([i, j]);
          i = j;
        }
        return segs.map(([a, b]) =>
          horizontal ? [x0, y0 + a, x1, y0 + b] : [x0 + a, y0, x0 + b, y1],
        );
      };
      const minW = W * rules.minSide;
      const minH = H * rules.minSide;
      /** 小さい 切れはしを となりと まぜる（並びの 中で 前か 後ろへ）。 */
      const mergeSmall = (segs) => {
        const out = segs.map((s) => [...s]);
        let changed = true;
        while (changed && out.length > 1) {
          changed = false;
          for (let i = 0; i < out.length; i += 1) {
            const s = out[i];
            if (s[2] - s[0] >= minW && s[3] - s[1] >= minH) continue;
            const j = i === 0 ? 1 : i - 1;
            const t = out[j];
            out[j] = [
              Math.min(s[0], t[0]),
              Math.min(s[1], t[1]),
              Math.max(s[2], t[2]),
              Math.max(s[3], t[3]),
            ];
            out.splice(i, 1);
            changed = true;
            break;
          }
        }
        return out;
      };
      const leaves = [];
      const split = (r, horizontal, depth) => {
        let segs = depth < 6 ? mergeSmall(segments(r, horizontal)) : [r];
        if (segs.length > 1) {
          for (const s of segs) split(s, !horizontal, depth + 1);
          return;
        }
        const s0 = segs[0] ?? r;
        segs = depth < 6 ? mergeSmall(segments(s0, !horizontal)) : [s0];
        if (segs.length > 1) {
          for (const s of segs) split(s, horizontal, depth + 1);
          return;
        }
        leaves.push(segs[0] ?? s0);
      };
      split([0, 0, W, H], true, 0);
      return { w: W, h: H, frames: leaves.map(([a, b, cc, d]) => [a, b, cc - a, d - b]) };
    },
    { dataUrl, rules, whole },
  );
}

const round = (v) => Math.round(v * 10000) / 10000;
const out = {};
let fixed = 0;
for (const { src, whole } of images) {
  const file = join(ROOT, "public", src);
  const data = `data:image/webp;base64,${readFileSync(file).toString("base64")}`;
  const r = await detect(data, RULES, whole);
  let frames = r.frames.map(([x, y, w, h]) => [
    round(x / r.w),
    round(y / r.h),
    round(w / r.w),
    round(h / r.h),
  ]);
  const fix = fixes[src];
  if (fix) {
    frames = fix.frames;
    fixed += 1;
  }
  out[src] = { w: r.w, h: r.h, frames, ...(fix ? { fixed: true } : {}) };
  if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
    const png = await page.evaluate(
      async ({ data, frames }) => {
        const img = new Image();
        img.src = data;
        await img.decode();
        const S = 560 / img.naturalWidth;
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * S);
        c.height = Math.round(img.naturalHeight * S);
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, c.width, c.height);
        frames.forEach(([x, y, w, h], i) => {
          g.strokeStyle = "rgba(255,0,80,0.9)";
          g.lineWidth = 4;
          g.strokeRect(x * c.width + 2, y * c.height + 2, w * c.width - 4, h * c.height - 4);
          g.fillStyle = "rgba(255,0,80,0.9)";
          g.fillRect(x * c.width + 4, y * c.height + 4, 34, 34);
          g.fillStyle = "#fff";
          g.font = "bold 26px sans-serif";
          g.fillText(String(i), x * c.width + 12, y * c.height + 31);
        });
        return c.toDataURL("image/png");
      },
      { data, frames },
    );
    const name = src.replace(/^library\/img\/manga\//, "").replace(/[/.]/g, "_");
    writeFileSync(join(previewDir, `${name}.png`), Buffer.from(png.split(",")[1], "base64"));
  }
}
await browser.close();

const result = {
  $comment:
    "scripts/detect_manga_frames.mjs が 作る（手で 直さない）。絵の 場所 → コマの 四角 [x, y, 幅, 高さ]（絵の 幅・高さに 対する 割合）。直しは frames-fix.json。",
  rules: RULES,
  images: out,
};
writeFileSync(OUT, `${JSON.stringify(result, null, 2)}\n`);
const counts = Object.values(out).map((v) => v.frames.length);
console.log(
  `${Object.keys(out).length} 枚の 絵・コマ ${counts.reduce((a, b) => a + b, 0)}（手の 直し ${fixed} 枚）→ content/library/frames.json`,
);
