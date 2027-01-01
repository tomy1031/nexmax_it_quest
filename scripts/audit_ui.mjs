#!/usr/bin/env node
/**
 * 全画面の見た目・レイアウト自動チェック（npm run audit:ui）。
 *
 * タイトル画面を含む全主要画面を 1280×720 で開き、以下を機械で検査する:
 * 1. public/img/ui/ の飾り画像（背景以外）に、端の切れたゴミ片が残っていないか
 * 2. タイトル画面の帯と3つのボタンの横中心がそろっているか
 * 3. ボタン・ピル・バッジ・リボン内のふりがな（rt）が上縁にくっついていないか、文字が下に押し下げられていないか、アイコンと文字の高さが合っているか
 * 4. 装飾リボン画像と中の文字の横中心が合っているか
 * 5. ボタン（立体ボタンの影を含む）やカードが枠や画面端で切れていないか、閉じるボタン（×）が見出しに重なっていないか
 * 6. ステージの右上のボタン（読み上げ・日報・メニュー）が、メモ・やること・パネル・選択肢の中身に重なっていないか
 * 7. 読み込み中の おおい（loading-cover）が 消えてから 調べて いるか（消えない ときは 問題として 数える）
 * 8. 全画面のスクリーンショットを e2e-screens/ui-audit/ に保存する（目視確認用）
 *
 * 使い方:
 *   npm run build && npm run audit:ui
 *   すでに起動済みのサーバーを使う場合: node scripts/audit_ui.mjs --url http://localhost:4173
 *   スマホの大きさで調べる場合: npm run audit:ui -- --size 390x844（ほかに 320x568・844x390・568x320）
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { kanaToRomaji } from "../e2e/kana-romaji.ts";
import { fixtureStorageState, fixtureUser } from "./playwright_auth_fixture.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
// ほかの 作業と preview の ポートが ぶつからない ように、AUDIT_PORT で かえられる
const PORT = Number(process.env.AUDIT_PORT ?? 4179);

const args = process.argv.slice(2);
const urlArgIdx = args.indexOf("--url");
const externalUrl = urlArgIdx >= 0 ? args[urlArgIdx + 1] : null;
const strict = !args.includes("--no-fail");
// 1つの 組の 画面だけ 調べる（例 --only taki。作っている 間に 使う。PR の 前は 付けずに 全部）
const onlyArgIdx = args.indexOf("--only");
const only = onlyArgIdx >= 0 ? args[onlyArgIdx + 1] : null;
// 全部の 画面を、決めた 大きさで 調べる（例 --size 844x390。スマホの 見え方を 見る とき。写真は 大きさごとの フォルダ）
const sizeArgIdx = args.indexOf("--size");
const size = sizeArgIdx >= 0 ? args[sizeArgIdx + 1].split("x").map(Number) : null;
if (size && !(size.length === 2 && size.every((n) => n >= 200)))
  throw new Error("--size は 390x844 の 形で 書く");
const OUT_DIR = join(ROOT, "e2e-screens", "ui-audit", size ? size.join("x") : "");

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`サーバーが起動しませんでした: ${url}`);
}

function startPreview() {
  return spawn(process.execPath, ["scripts/playwright_fixture_server.mjs", String(PORT)], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function capture(page, name) {
  const cdp = await page.context().newCDPSession(page);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  await cdp.detach();
  const out = join(OUT_DIR, `${name}.png`);
  await writeFile(out, Buffer.from(data, "base64"));
  return out;
}

/** 「この 場面の ことば」: 全部の ことばに 印を 付けて「はじめる」を 押す（付けないと 押せない。2026-12-21 の 決定）。 */
async function passWords(page) {
  const cards = page.locator('[data-testid^="word-preview-card-"]');
  for (let i = 0; i < (await cards.count()); i += 1) {
    if ((await cards.nth(i).getAttribute("data-know")) !== "unset") continue;
    await cards.nth(i).click();
    await page.click('[data-testid="word-card-know"]');
    await page.waitForSelector('[data-testid="word-card"]', { state: "detached" });
  }
  await page.click('[data-testid="word-preview-go"]');
}

async function seedStorage(page, { ready = true, withWords = true } = {}) {
  await page.evaluate(
    ({ ready: isReady, withWords: seedWords }) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", textScale: 1 },
          version: 1,
        }),
      );
      const words = seedWords
        ? {
            nyushashiki: { seen: 1, know: false, ok: true, at: "2026-04-01T09:00:01Z" },
            teikiken: { seen: 1, know: false, ok: true, at: "2026-04-01T09:00:02Z" },
            kaisatsu: { seen: 1, know: true, at: "2026-04-01T09:00:03Z" },
            kenbaiki: { seen: 1, know: false, at: "2026-04-01T09:00:04Z" },
          }
        : {};
      const gameState = {
        state: {
          profile: isReady
            ? {
                name: "ソク ピセット",
                nickname: "ソク",
                university: "AUPP",
                cohort: 1,
                hasPhoto: false,
              }
            : { name: "", nickname: "", university: "", cohort: 0, hasPhoto: false },
          cleared: ["stage1"],
          words,
          foods: ["tonkatsu", "karaage", "curry"],
          tipsSeen: ["tester", "report-timing"],
        },
        version: 3,
      };
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify(gameState));
    },
    { ready, withWords },
  );
}

/**
 * public/img/ui/ の飾り画像（bg-* 以外）に、端へ飛び散った切れた断片がないか検査する。
 */
async function auditUiAssets(page, baseUrl) {
  const uiDir = join(ROOT, "public", "img", "ui");
  const files = (await readdir(uiDir))
    .filter((f) => /\.(webp|png)$/i.test(f) && !f.startsWith("bg-"))
    .sort();

  const findings = [];
  for (const file of files) {
    const url = `${baseUrl}/img/ui/${file}`;
    const res = await page.evaluate(async (imgUrl) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = imgUrl;
      });
      const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      const opaque = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i += 1) {
        if (data[i * 4 + 3] > 40) opaque[i] = 1;
      }
      const visited = new Uint8Array(w * h);
      const comps = [];
      const queue = new Int32Array(w * h);
      for (let idx = 0; idx < w * h; idx += 1) {
        if (!opaque[idx] || visited[idx]) continue;
        let head = 0;
        let tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;
        let count = 0;
        let minX = w;
        let maxX = 0;
        let minY = h;
        let maxY = 0;
        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          count += 1;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          const nbs = [cur - 1, cur + 1, cur - w, cur + w];
          for (const nb of nbs) {
            if (nb < 0 || nb >= w * h) continue;
            const nx = nb % w;
            if (Math.abs(nx - cx) > 1) continue;
            if (opaque[nb] && !visited[nb]) {
              visited[nb] = 1;
              queue[tail++] = nb;
            }
          }
        }
        comps.push({ count, minX, maxX, minY, maxY });
      }
      comps.sort((a, b) => b.count - a.count);
      if (comps.length <= 1) return { ok: true, w, h, comps: comps.length };
      const main = comps[0];
      const strays = [];
      for (let i = 1; i < comps.length; i += 1) {
        const c = comps[i];
        const touchesEdge = c.minX <= 2 || c.maxX >= w - 3 || c.minY <= 2 || c.maxY >= h - 3;
        const separatedY = c.minY > main.maxY + 6 || c.maxY < main.minY - 6;
        const separatedX = c.minX > main.maxX + 6 || c.maxX < main.minX - 6;
        if (touchesEdge && (separatedY || separatedX) && c.count >= 12) {
          strays.push(c);
        }
      }
      return { ok: strays.length === 0, w, h, main, strays };
    }, url);

    if (!res.ok) {
      findings.push({
        screen: "assets:public/img/ui",
        rule: "stray-edge-fragment",
        detail: `${file} (${res.w}x${res.h}) に端の切れた断片あり: ${JSON.stringify(res.strays)}`,
      });
    }
  }
  return { count: files.length, findings };
}

/**
 * 表示中画面の DOM 幾何学チェック（ズレ・ふりがな詰まり・切れ・重なり）。
 */
async function auditScreenDom(page, screenName, { checkTitleStack = false } = {}) {
  return page.evaluate(
    ({ screen, doTitleStack }) => {
      const issues = [];
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const isVisible = (el) => {
        const style = getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          Number(style.opacity) === 0
        )
          return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };

      const hasScrollableY = (el) => {
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const ps = getComputedStyle(p);
          if (
            (ps.overflowY === "auto" || ps.overflowY === "scroll") &&
            p.scrollHeight > p.clientHeight + 2
          ) {
            return true;
          }
          p = p.parentElement;
        }
        return false;
      };

      const labelOf = (el) => {
        const tid = el.getAttribute("data-testid");
        const aria = el.getAttribute("aria-label");
        const txt = (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 28);
        return tid ? `[${tid}] "${txt}"` : aria ? `(${aria}) "${txt}"` : `"${txt}"`;
      };

      // 1. タイトル画面の縦並び要素の横中心そろいチェック
      if (doTitleStack) {
        const sub = document.querySelector('[data-testid="title-sub"]');
        const start = document.querySelector('[data-testid="title-start"]');
        const settings = document.querySelector('[data-testid="title-settings"]');
        const locked = document.querySelector('[data-testid="title-locked"]');
        const story = [...document.querySelectorAll("button")].find(
          (b) => b.innerText.trim() === "ストーリー",
        );
        if (sub && isVisible(sub)) {
          const subRect = sub.getBoundingClientRect();
          const subCx = (subRect.left + subRect.right) / 2;
          for (const [name, el] of [
            ["title-start", start],
            ["story", story],
            ["title-settings", settings],
            ["title-locked", locked],
          ]) {
            if (!el || !isVisible(el)) continue;
            const r = el.getBoundingClientRect();
            const cx = (r.left + r.right) / 2;
            const dx = cx - subCx;
            if (Math.abs(dx) > 3) {
              issues.push({
                screen,
                rule: "title-horizontal-misalign",
                detail: `${name} の横中心が帯より ${dx.toFixed(1)}px ズレています (帯=${subCx.toFixed(1)}, ${name}=${cx.toFixed(1)})`,
              });
            }
          }
        }
      }

      // 2. ボタン・ピル・バッジ内のふりがな＆光学的縦バランス検査
      const pillTargets = new Set([
        ...document.querySelectorAll("button"),
        ...document.querySelectorAll('[data-testid="title-sub"], [data-testid="title-locked"]'),
      ]);
      // 色のついた丸ピル（バッジ・話者札など）も対象に含める
      for (const el of document.querySelectorAll("span, p, div")) {
        if (el.closest("button")) continue;
        if (!el.querySelector("rt")) continue;
        const r = el.getBoundingClientRect();
        if (r.height < 18 || r.height > 64 || r.width < 28) continue;
        const cs = getComputedStyle(el);
        const rad = parseFloat(cs.borderTopLeftRadius) || 0;
        const hasBg =
          cs.backgroundImage !== "none" ||
          (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent");
        if (rad >= 12 && hasBg) {
          pillTargets.add(el);
        }
      }

      for (const el of pillTargets) {
        if (!isVisible(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) continue;

        const style = getComputedStyle(el);
        const bt = parseFloat(style.borderTopWidth) || 0;
        const bb = parseFloat(style.borderBottomWidth) || 0;
        const innerTop = rect.top + bt;
        const innerBottom = rect.bottom - bb;
        const innerH = innerBottom - innerTop;
        const innerCy = (innerTop + innerBottom) / 2;

        // 2a. 単一行のふりがな付きボタン・ピル・バッジの縦バランス＆上縁詰まり
        const rts = [...el.querySelectorAll("rt")].filter((rt) => {
          const r = rt.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });

        if (rts.length > 0 && innerH <= 84 && innerH >= 20) {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let textMinTop = Infinity;
          let textMaxBottom = -Infinity;
          let node;
          while ((node = walker.nextNode())) {
            if (!node.nodeValue || !node.nodeValue.trim()) continue;
            if (node.parentElement && node.parentElement.closest("rt")) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const cr of range.getClientRects()) {
              if (cr.width < 0.5 || cr.height < 0.5) continue;
              if (cr.top < textMinTop) textMinTop = cr.top;
              if (cr.bottom > textMaxBottom) textMaxBottom = cr.bottom;
            }
          }

          let rtMinTop = Infinity;
          for (const rt of rts) {
            const rr = rt.getBoundingClientRect();
            if (rr.top < rtMinTop) rtMinTop = rr.top;
          }

          if (textMinTop < Infinity && rtMinTop < Infinity) {
            const baseHeight = textMaxBottom - textMinTop;
            const isSingleLine = baseHeight <= 36;
            if (isSingleLine) {
              const rtTopGap = rtMinTop - innerTop;
              const textBottomGap = innerBottom - textMaxBottom;
              const visualTop = Math.min(textMinTop, rtMinTop);
              const topGap = visualTop - innerTop;
              const baseCy = (textMinTop + textMaxBottom) / 2;
              const baseOffset = baseCy - innerCy;

              if (rtTopGap < 1.0) {
                issues.push({
                  screen,
                  rule: "rt-top-crowding",
                  detail: `${labelOf(el)} のふりがなが上縁に近すぎます (上余白=${rtTopGap.toFixed(1)}px, 下余白=${textBottomGap.toFixed(1)}px, 高さ=${innerH.toFixed(0)}px)`,
                });
              }
              if (textBottomGap < 1.5) {
                issues.push({
                  screen,
                  rule: "text-bottom-crowding",
                  detail: `${labelOf(el)} の文字が下縁に近すぎます (上余白=${topGap.toFixed(1)}px, 下余白=${textBottomGap.toFixed(1)}px, 高さ=${innerH.toFixed(0)}px)`,
                });
              }
              if (
                Math.abs(topGap - textBottomGap) > 7.5 &&
                Math.abs(baseOffset) > 4.5 &&
                innerH <= 72
              ) {
                issues.push({
                  screen,
                  rule: "ruby-vertical-imbalance",
                  detail: `${labelOf(el)} のふりがな付き文字の上下バランスが偏っています (上余白=${topGap.toFixed(1)}px, 下余白=${textBottomGap.toFixed(1)}px, 文字中心ズレ=${baseOffset.toFixed(1)}px)`,
                });
              }

              const icons = [...el.querySelectorAll("svg, img")].filter((ic) => {
                if (
                  ic.getAttribute("aria-hidden") === "true" &&
                  String(ic.className?.baseVal ?? ic.className ?? "").includes(
                    "pointer-events-none",
                  )
                ) {
                  return false;
                }
                const ir = ic.getBoundingClientRect();
                return ir.width >= 12 && ir.width <= 44 && ir.height >= 12 && ir.height <= 44;
              });
              if (icons.length === 1) {
                const ir = icons[0].getBoundingClientRect();
                const iconCy = (ir.top + ir.bottom) / 2;
                const dy = baseCy - iconCy;
                if (Math.abs(dy) > 4.5) {
                  issues.push({
                    screen,
                    rule: "icon-text-vertical-mismatch",
                    detail: `${labelOf(el)} の文字中心がアイコン中心より ${dy.toFixed(1)}px ズレています`,
                  });
                }
              }
            }
          }
        }

        // 2b. ボタンのはみ出し・切れチェック（立体ボタンの影 4px 分を含む）
        if (el.tagName === "BUTTON") {
          const has3dShadow = el.classList.contains("btn");
          const shadowPad = has3dShadow ? 4 : 0;
          const inScrollY = hasScrollableY(el);

          if (!inScrollY) {
            if (
              rect.left < -1 ||
              rect.right > vw + 1 ||
              rect.top < -1 ||
              rect.bottom + shadowPad > vh + 1
            ) {
              issues.push({
                screen,
                rule: "button-viewport-clip",
                detail: `${labelOf(el)} が画面からはみ出しています (rect=${rect.left.toFixed(0)},${rect.top.toFixed(0)}..${rect.right.toFixed(0)},${rect.bottom.toFixed(0)})`,
              });
            }
          }

          let p = el.parentElement;
          while (p && p !== document.body) {
            const ps = getComputedStyle(p);
            const isScrollYContainer =
              (ps.overflowY === "auto" || ps.overflowY === "scroll") &&
              p.scrollHeight > p.clientHeight + 2;
            if (isScrollYContainer) break;
            const clipsY = ["hidden", "clip", "auto", "scroll"].includes(ps.overflowY);
            const clipsX = ["hidden", "clip", "auto", "scroll"].includes(ps.overflowX);
            if (clipsY || clipsX) {
              const pr = p.getBoundingClientRect();
              const intersectsY = rect.bottom > pr.top + 1 && rect.top < pr.bottom - 1;
              const intersectsX = rect.right > pr.left + 1 && rect.left < pr.right - 1;
              if (clipsY && intersectsY && !inScrollY) {
                if (rect.top < pr.top - 1 || rect.bottom + shadowPad > pr.bottom + 1.5) {
                  issues.push({
                    screen,
                    rule: "button-parent-clip-y",
                    detail: `${labelOf(el)} が親要素で上下に切れています (btn=${rect.top.toFixed(0)}..${(rect.bottom + shadowPad).toFixed(0)}, parent=${pr.top.toFixed(0)}..${pr.bottom.toFixed(0)})`,
                  });
                  break;
                }
              }
              if (
                clipsX &&
                intersectsX &&
                !(ps.overflowX === "auto" || ps.overflowX === "scroll")
              ) {
                if (rect.left < pr.left - 1.5 || rect.right > pr.right + 1.5) {
                  issues.push({
                    screen,
                    rule: "button-parent-clip-x",
                    detail: `${labelOf(el)} が親要素で左右に切れています (btn=${rect.left.toFixed(0)}..${rect.right.toFixed(0)}, parent=${pr.left.toFixed(0)}..${pr.right.toFixed(0)})`,
                  });
                  break;
                }
              }
            }
            p = p.parentElement;
          }
        }
      }

      // 3. 装飾リボン画像（ribbon-*.webp）と文字の横中心そろいチェック
      for (const img of document.querySelectorAll('img[src*="/img/ui/ribbon-"]')) {
        if (!isVisible(img)) continue;
        const ir = img.getBoundingClientRect();
        const imgCx = (ir.left + ir.right) / 2;
        const parent = img.parentElement;
        if (!parent) continue;
        const heading = parent.querySelector("h1, h2, h3, span, p");
        if (heading && isVisible(heading) && heading.innerText.trim()) {
          const hr = heading.getBoundingClientRect();
          const hCx = (hr.left + hr.right) / 2;
          if (Math.abs(hCx - imgCx) > 6) {
            issues.push({
              screen,
              rule: "ribbon-text-misalign",
              detail: `リボン見出し "${heading.innerText.trim()}" の横中心がリボン画像と ${(hCx - imgCx).toFixed(1)}px ズレています`,
            });
          }
        }
      }

      // 4. 閉じるボタン（×）と見出しの重なりチェック
      const closeButtons = [...document.querySelectorAll("button")].filter(
        (b) =>
          isVisible(b) &&
          (b.innerText.trim() === "×" || (b.getAttribute("aria-label") || "").includes("閉じる")),
      );
      const headings = [...document.querySelectorAll("h1, h2, h3")].filter((h) => isVisible(h));
      for (const cb of closeButtons) {
        const cr = cb.getBoundingClientRect();
        for (const h of headings) {
          const hr = h.getBoundingClientRect();
          const overlapX = Math.min(cr.right, hr.right) - Math.max(cr.left, hr.left);
          const overlapY = Math.min(cr.bottom, hr.bottom) - Math.max(cr.top, hr.top);
          if (overlapX > 2 && overlapY > 2) {
            issues.push({
              screen,
              rule: "close-button-overlap",
              detail: `閉じるボタンが見出し "${h.innerText.trim()}" と重なっています (${overlapX.toFixed(0)}x${overlapY.toFixed(0)}px)`,
            });
          }
        }
      }

      // 4b. ボタン・札の 字が、地の 色の 上で 読めるか（字の 色と 地の 色の 差。docs/design/34_画面の部品の一覧.md）
      const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgba = (css) => {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = css;
        pen.fillRect(0, 0, 1, 1);
        return pen.getImageData(0, 0, 1, 1).data;
      };
      const light = ([r, g, b]) => {
        const f = (v) =>
          v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const readable = new Set();
      const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const el = words.currentNode.parentElement;
        const part = el?.closest("button, .btn, .tag, .name-tag, .look-tag");
        // ★ などの 飾りの 記号は 字では ない
        if (!part || !/[\p{L}\p{N}]/u.test(words.currentNode.nodeValue) || !isVisible(el)) continue;
        let ground = null;
        for (let a = el; a; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.backgroundImage !== "none") break;
          const c = rgba(cs.backgroundColor);
          if (c[3] > 150) {
            ground = [...c];
            break;
          }
        }
        if (!ground) continue;
        const [hi, lo] = [light(rgba(getComputedStyle(el).color)), light(ground)].sort(
          (x, y) => y - x,
        );
        const ratio = (hi + 0.05) / (lo + 0.05);
        if (ratio < 3.5 && !readable.has(part)) {
          readable.add(part);
          issues.push({
            screen,
            rule: "button-unreadable",
            detail: `${labelOf(part)} の 字が 読みにくい です（色の 差 ${ratio.toFixed(1)}。3.5 より 大きく する）`,
          });
        }
      }

      // 5. ステージの右上のボタンが、メモ・パネルなどの中身に重なっていないか。
      // ボタンの列を一時的に隠し、その場所に「見えている札・文字・ボタン」があれば重なりとする
      // （画面全体を暗くするだけの幕と、ボタンより上に出るメニューは数えない）。
      const toolbar = document.querySelector("[data-stage-toolbar]");
      const hud = document.querySelector('[data-testid="hud"]');
      if (toolbar && hud && isVisible(toolbar)) {
        const css = document.createElement("style");
        css.textContent = '[data-testid="hud"] * { pointer-events: auto !important; }';
        document.head.append(css);
        const paints = (el) => {
          if (/^(img|svg|input|textarea|button|canvas|video)$/i.test(el.tagName)) return true;
          const cs = getComputedStyle(el);
          return (
            cs.backgroundImage !== "none" ||
            !/^(transparent|rgba\(.*, 0\)|oklab\(.* \/ 0\))$/.test(cs.backgroundColor) ||
            [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim())
          );
        };
        const isVeil = (el) => {
          const r = el.getBoundingClientRect();
          return r.width >= vw * 0.98 && r.height >= vh * 0.98;
        };
        const targets = [...toolbar.querySelectorAll('button, [data-testid="trust-cup"]')]
          .filter(isVisible)
          .map((el) => {
            const r = el.getBoundingClientRect();
            // 立体ボタンの下の影（3px）も含める
            return { el, label: labelOf(el), l: r.left, t: r.top, r: r.right, b: r.bottom + 3 };
          })
          .filter((b) =>
            toolbar.contains(document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2)),
          );
        const before = toolbar.style.visibility;
        toolbar.style.visibility = "hidden";
        for (const b of targets) {
          const hits = new Set();
          for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) {
            for (const fy of [0.02, 0.5, 0.99]) {
              let el = document.elementFromPoint(b.l + (b.r - b.l) * fx, b.t + (b.b - b.t) * fy);
              if (!el || !hud.contains(el)) continue;
              while (el && el !== hud && !isVeil(el)) {
                if (paints(el)) {
                  hits.add(el.closest("[data-testid]") ?? el);
                  break;
                }
                el = el.parentElement;
              }
            }
          }
          for (const hit of hits) {
            issues.push({
              screen,
              rule: "toolbar-overlap",
              detail: `右上の ${b.label} が ${labelOf(hit)} の上に重なっています (${b.l.toFixed(0)},${b.t.toFixed(0)}..${b.r.toFixed(0)},${b.b.toFixed(0)})`,
            });
          }
        }
        toolbar.style.visibility = before;
        css.remove();
      }

      return issues;
    },
    { screen: screenName, doTitleStack: checkTitleStack },
  );
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const baseUrl = externalUrl ?? `http://localhost:${PORT}`;
  const preview = externalUrl ? null : startPreview();

  let browser;
  try {
    await waitForServer(baseUrl);
    browser = await chromium.launch({
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      ...(externalUrl ? {} : { storageState: fixtureStorageState(PORT) }),
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    if (size) {
      await page.setViewportSize({ width: size[0], height: size[1] });
      page.setViewportSize = async () => {};
    }
    // 日付と 時間の 札（台本の time-card）が 始めに ある ステージは、札を 閉じてから 調べる
    await page.addInitScript(() => {
      setInterval(() => document.querySelector('[data-testid="time-card-next"]')?.click(), 200);
    });
    page.on("pageerror", (e) => console.error("[pageerror]", e.message));

    const allIssues = [];

    // Part 1: 飾り画像アセットの切れ端チェック
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    const assetAudit = await auditUiAssets(page, baseUrl);
    console.log(
      `[UI Assets] ${assetAudit.count} 枚チェック完了 (問題: ${assetAudit.findings.length} 件)`,
    );
    allIssues.push(...assetAudit.findings);

    async function checkScreen(name, opts = {}) {
      // 読み込み中の おおいが 出て いる 間は 調べない（下の 画面が 見えない まま「問題なし」に しない）
      const covered = await page
        .waitForFunction(() => !document.querySelector('[data-testid="loading-cover"]'), null, {
          timeout: 90000,
        })
        .then(() => false)
        .catch(() => true);
      await page.waitForTimeout(350);
      const issues = await auditScreenDom(page, name, opts);
      if (covered)
        issues.push({
          screen: name,
          rule: "loading-cover-visible",
          detail:
            "読み込み中の おおいが 90秒 たっても 消えません（下の 画面を 調べられて いません）",
        });
      await capture(page, name);
      console.log(`[Screen] ${name.padEnd(20)} → 問題 ${issues.length} 件`);
      for (const it of issues) {
        console.log(`   - [${it.rule}] ${it.detail}`);
      }
      allIssues.push(...issues);
    }

    /** ことばの 予告が 出て いたら 閉じる（出るまで 少し 待つ）。 */
    async function closePreview() {
      await page
        .waitForSelector('[data-testid="word-preview"]', { timeout: 4000 })
        .catch(() => null);
      await page.evaluate(() => window.__quest?.closeWords?.());
      await page.waitForTimeout(200);
    }

    /** 38. 先輩が 貸して くれる まんが（docs/design/24_レクチャーの時間.md §10）: PC と スマホの 幅。 */
    async function auditManga() {
      await seedStorage(page);
      const { items } = JSON.parse(readFileSync(join(ROOT, "content/manga-kashi.json"), "utf8"));
      for (const [size, width, height] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${baseUrl}/stage/irai?fast=1&from=s05-tanaka`, {
          waitUntil: "domcontentloaded",
        });
        await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
          timeout: 60000,
        });
        for (const item of items) {
          await page.evaluate((id) => window.__quest.openPanel("manga", id), item.id);
          await page.waitForSelector(`[data-item="${item.id}"] [data-testid="manga-start"]`);
          await page.waitForSelector('[data-testid="book-open"]', { state: "detached" });
          await page.click('[data-testid="manga-start"]');
          for (let i = 0; i < 80; i += 1) {
            if ((await page.locator('[data-testid="koma-write"]').count()) > 0) break;
            // となりの 人と 話す 所
            if ((await page.locator('[data-testid="manga-talk"]').count()) > 0)
              await checkScreen(`38_${item.id}_1_talk_${size}`);
            await page.click('[data-testid="manga-next"]', { timeout: 3000 }).catch(() => null);
            await page.waitForTimeout(150);
          }
          await page.waitForSelector('[data-testid="koma-write"]');
          if (item.id === "kuuki") {
            // 3回 だめな とき（直し方・見本・ヒントが いっしょに 出る）
            await page.click('[data-testid="hint-ladder-btn"]');
            for (let i = 0; i < 3; i += 1) {
              await page.fill('[data-testid="koma-input"]', "分かりません。");
              await page.click('[data-testid="koma-send"]');
              await page.waitForSelector('[data-testid="koma-fb"]');
            }
            await page.waitForSelector('[data-testid="koma-stuck"]');
            await checkScreen(`38_${item.id}_2_stuck_${size}`);
          }
          await page.fill('[data-testid="koma-input"]', item.model);
          await checkScreen(`38_${item.id}_3_write_${size}`);
          await page.click('[data-testid="koma-send"]');
          await page.waitForSelector('[data-testid="koma-compare"]');
          await checkScreen(`38_${item.id}_4_compare_${size}`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }

    /** 36. ウォーターフォールの 時間（docs/design/24_レクチャーの時間.md）: PC と スマホの 幅。 */
    async function auditTaki() {
      await seedStorage(page);
      for (const [size, width, height] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => localStorage.removeItem("nexmax-it-quest:taki"));
        await page.goto(`${baseUrl}/stage/stage3?fast=1&from=s01-taki`, {
          waitUntil: "domcontentloaded",
        });
        await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
          timeout: 60000,
        });
        await page.evaluate(() => window.__quest.openPanel("taki", "play"));
        await page.waitForSelector('[data-testid="taki-start"]');
        await checkScreen(`36_01_taki_title_${size}`);
        await page.click('[data-testid="taki-code"]');
        await page.fill('[data-testid="taki-code-input"]', "12");
        await page.click('[data-testid="taki-code-send"]');
        await checkScreen(`36_02_taki_code_${size}`);
        // 4人の 途中の 記録を 置いて 開き直す（4人で 選ぶ 所・1人の 理由・テストの 図・終わり）
        const team = ["ソク", "ソピア", "ダラ", "チャンナ"];
        const picks = {
          s1: "s1-sugu",
          s2: "s2-hai",
          s3: "s3-zenbu",
          s4: "s4-ato",
          s5: "s5-30",
          s6: "s6-sugu",
          s7: "s7-hai",
          s8: "s8-mama",
          s9: "s9-sugu",
          s10: "s10-naosu",
        };
        const upTo = (n) => Object.fromEntries(Object.entries(picks).slice(0, n));
        for (const [name, game, step] of [
          ["03_choose", { names: team, scene: 2, picks: upTo(2) }, "choose"],
          ["04_reason", { names: ["ソク"], scene: 2, picks: upTo(3) }, "reason"],
          ["05_test", { names: team, scene: 7, picks: upTo(7) }, "map"],
          ["06_end", { names: team, scene: 10, picks }, "end"],
        ]) {
          await page.evaluate((g) => {
            localStorage.setItem(
              "nexmax-it-quest:taki",
              JSON.stringify({ state: { game: { reasons: {}, ...g }, team: [] }, version: 1 }),
            );
          }, game);
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await page.evaluate(() => window.__quest.openPanel("taki", "play"));
          const wanted = step === "end" ? '[data-testid="taki-end"]' : `[data-step="${step}"]`;
          for (let i = 0; i < 80 && (await page.locator(wanted).count()) === 0; i += 1) {
            const next = page.locator('[data-testid="taki"] [data-quest="next"]');
            if ((await next.count()) > 0) await next.click();
            else await page.waitForTimeout(200);
          }
          await page.waitForSelector(wanted);
          await checkScreen(`36_${name.replace("_", "_taki_")}_${size}`);
        }
        // 滝の 地図: いつもの 段と、上に もどった 段（第13週・第16週）
        for (const [name, stage, from] of [
          ["07", "stage3", "s01-chizu"],
          ["08", "sekkei", "s01-hyo"],
          ["09", "shogai", "s02-saigen"],
        ]) {
          await page.goto(`${baseUrl}/stage/${stage}?fast=1&from=${from}`, {
            waitUntil: "domcontentloaded",
          });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await closePreview();
          await page.evaluate(() => window.__quest.openPanel("taki", "map"));
          await page.waitForSelector('[data-testid="taki-map"]');
          await checkScreen(`36_${name}_taki_map_${stage}_${size}`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(() => localStorage.removeItem("nexmax-it-quest:taki"));
    }
    /** 37. 練習の 相手が 困らせる 所（docs/design/24_レクチャーの時間.md §11）: PC と スマホの 幅。 */
    async function auditKomaru() {
      await seedStorage(page);
      for (const [size, width, height] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        for (const [name, stage, from, panel, mode, testid] of [
          ["01_kaisha", "skillsheet", "s04-renshu", "talk", "mensetsu-renshu-kaisha", "talk-write"],
          ["02_site", "skillsheet", "s04-renshu", "research", "neon", "research"],
          ["03_mou", "skillsheet", "s04-renshu", "talk", "mensetsu-renshu-mou", "talk-write"],
          ["04_mtg", "youken", "s04b-renshu", "talk", "mtg-renshu", "talk-typed-start"],
          ["06_mtg_mou", "youken", "s04b-renshu", "talk", "mtg-renshu-mou", "talk-typed-start"],
          ["07_yamada", "ido-compe", "s02-junbi", "marine", "yamada", "marine"],
        ]) {
          await page.goto(`${baseUrl}/stage/${stage}?fast=1&from=${from}`, {
            waitUntil: "domcontentloaded",
          });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await closePreview();
          await page.evaluate(([p, m]) => window.__quest.openPanel(p, m), [panel, mode]);
          await page.waitForSelector(`[data-testid="${testid}"]`);
          await checkScreen(`37_${name}_${size}`);
          if (testid === "talk-typed-start") {
            await page.click(`[data-testid="${testid}"]`);
            await page.waitForSelector('[data-testid="talk-typed-input"]');
            await checkScreen(`37_${name}_answer_${size}`);
          }
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    /** 39. 手本と、仕事の 物の 中（docs/design/24_レクチャーの時間.md §12）: PC と スマホの 幅。 */
    async function auditTehon() {
      await seedStorage(page);
      for (const [size, width, height] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        for (const [name, stage, from, panel, mode, testid] of [
          ["01_doushite", "skillsheet", "s01-ticket", "talk", "ses-doushite", "talk-write"],
          ["03_kami", "hajimete", "s01-tsuku", "marine", "neon-hito", "marine"],
          ["04_harada", "hajimete", "s04-mado", "talk", "harada-aisatsu", "talk-write"],
          ["05_shacho", "kisha", "s01-modoru", "talk", "kisha-ev", "talk-write"],
          ["07_matcha", "stage3", "s01-shirabe", "research", "aoba", "research"],
          ["08_mamoru", "youken", "s08-goui", "marine", "goui", "marine"],
        ]) {
          await page.goto(`${baseUrl}/stage/${stage}?fast=1&from=${from}`, {
            waitUntil: "domcontentloaded",
          });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await closePreview();
          await page.evaluate(([p, m]) => window.__quest.openPanel(p, m), [panel, mode]);
          await page.waitForSelector(`[data-testid^="${testid}"]`);
          await checkScreen(`39_${name}_${size}`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    /** 予約の ページ（docs/design/28_予約のページ.md）。PCと スマホの 縦の 2つの 大きさで 見る。 */
    async function auditYoyaku() {
      await seedStorage(page);
      // 打ち合わせで いくつか 聞いた 学生（設計書に カードが 出る）
      await page.evaluate((owner) => {
        const state = {
          owner,
          asked: ["nani", "ninzu", "itsumade", "dare", "nanide", "shashin"],
          given: ["kakunin"],
          kangae: "hitotsu",
          kata: "hitotsu",
          hitotsu: "アレルギー",
          riyu: "",
          kyunin: false,
          kotoba: "",
          rule: "",
          naze: "",
        };
        localStorage.setItem("nexmax-it-quest:yoyaku", JSON.stringify({ state, version: 1 }));
      }, fixtureUser.id);
      for (const [size, w, h] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [name, url, id, mode] of [
          ["40_01_saiyo_miru", "/stage/mail?fast=1", "kokai", "saiyo:miru"],
          ["40_02_saiyo_kokai", "/stage/mail?fast=1", "kokai", "saiyo:kokai"],
          ["40_03_uchiawase_kiku", "/stage/aoba-uchiawase?fast=1", "uchiawase", "kiku"],
          ["40_04_uchiawase_iken", "/stage/aoba-uchiawase?fast=1", "uchiawase", "iken"],
          ["40_05_uchiawase_owari", "/stage/aoba-uchiawase?fast=1", "uchiawase", "owari"],
          ["40_06_sekkeisho_hyo", "/stage/sekkei?fast=1", "sekkeisho", "hyo"],
          ["40_08_sekkeisho_kakunin", "/stage/sekkei?fast=1", "sekkeisho", "kakunin"],
          ["40_09_ai", "/stage/review?fast=1", "sekkeisho", "ai"],
          ["40_10_ai_kiku", "/stage/review?fast=1", "sekkeisho", "ai-kiku"],
          ["40_11_saitest", "/stage/aoba-kokai?fast=1", "incident", "aoba-reserve:saitest"],
          ["40_12_miseru", "/stage/aoba-kokai?fast=1&from=s02-miseru", "kokai", "yoyaku:miseru"],
          ["40_13_yoyaku_kokai", "/stage/aoba-kokai?fast=1", "kokai", "yoyaku:kokai"],
          ["40_14_genin", "/stage/shogai?fast=1", "incident", "aoba-reserve:genin"],
          ["40_15_hyo_tasu", "/stage/shogai?fast=1", "incident", "aoba-reserve:hyo-tasu"],
          ["40_16_video", "/stage/shogai?fast=1", "video", "aoba-mise"],
          ["40_17_video_naze", "/stage/shogai?fast=1", "video", "naze"],
          ["40_18_video_tsugi", "/stage/shogai?fast=1", "video", "aoba-tsugi"],
        ]) {
          await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await closePreview();
          await page.evaluate(([i, m]) => window.__quest.openPanel(i, m), [id, mode]);
          await page.waitForFunction((i) => window.__quest.play().panel?.id === i, id);
          await checkScreen(`${name}_${size}`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    /** ネオンモールの 仕事の 画面（docs/design/29_ネオンモールの仕事.md）。PCと スマホの 縦の 2つの 大きさで 見る。 */
    async function auditNeon() {
      await seedStorage(page);
      for (const [size, w, h] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [name, url, mode] of [
          ["41_01_shashin", "/stage/hajimete?fast=1&from=s04-mado", "shashin"],
          ["41_02_wakeru", "/stage/hajimete?fast=1&from=s05-rule", "wakeru"],
          ["41_03_erabu", "/stage/shiyosho?fast=1&from=s07-miseru", "erabu"],
          ["41_04_toosu", "/stage/shiyosho?fast=1&from=s07-miseru", "toosu:han"],
          ["41_05_point", "/stage/shokudo?fast=1&from=s02-erabu", "point"],
          ["41_06_tokei", "/stage/card?fast=1&from=s02-dou", "tokei"],
          ["41_07_tomatta", "/stage/card?fast=1&from=s02-dou", "tomatta"],
          ["41_08_ichipun", "/stage/kisha?fast=1&from=s04-yugata", "ichipun"],
        ]) {
          await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
            timeout: 60000,
          });
          await closePreview();
          await page.evaluate((m) => window.__quest.openPanel("neon", m), mode);
          await page.waitForSelector(`[data-testid="neon-${mode.split(":")[0]}"]`);
          await checkScreen(`${name}_${size}`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    /** ステージを 開いて、画面を 1つ 出す。 */
    const openStagePanel = async (stage, panel, mode, testid) => {
      await page.goto(`${baseUrl}/stage/${stage}?fast=1`, { waitUntil: "load" });
      await page.waitForFunction(() => Boolean(window.__quest));
      await page.waitForFunction(() => {
        const p = window.__quest.play();
        return p.line !== null || p.wordPreview !== null;
      });
      if (await page.evaluate(() => window.__quest.play().wordPreview !== null)) {
        await passWords(page);
        await page.waitForFunction(() => window.__quest.play().line !== null);
      }
      await page.waitForTimeout(800);
      await page.evaluate(([p, m]) => window.__quest.openPanel(p, m), [panel, mode]);
      await page.waitForSelector(`[data-testid="${testid}"]`);
      await page.waitForTimeout(300);
    };
    /** 聞く 練習: 全体を 聞いて うめる 流れ（docs/design/16_社長の話.md §12）。 */
    async function auditKiku() {
      await seedStorage(page);
      await openStagePanel("ido-compe", "listening-lines", "shacho-compe", "lines-intro");
      await checkScreen("20l_compe_kiku_intro");
      await page.click('[data-testid="lines-start"]');
      await page.waitForSelector('[data-testid="lines-stage-hear"]');
      await checkScreen("20m_compe_kiku_hear");
      // 全部の 文を 打って、中身の 問題・答えた あと・行動・まとめ
      const compe = JSON.parse(readFileSync("content/listenings/shacho-compe.json", "utf8"));
      for (const l of compe.script) {
        await page.fill('[data-testid="lines-input"]', l.text);
        await page.click('[data-testid="lines-submit"]');
      }
      await page.waitForSelector('[data-testid="lines-line-0"]');
      await checkScreen("20m2_compe_kiku_full");
      await page.click('[data-testid="lines-to-questions"]');
      for (let i = 0; i < compe.lines.questions.length; i += 1) {
        await page.waitForSelector(`[data-testid="lines-stage-question"][data-at="${i}"]`);
        if (i === 0) await checkScreen("20m3_compe_kiku_question");
        await page.click('[data-testid^="lines-picture-"][data-correct]');
        await page.waitForSelector('[data-testid="lines-answer-text"]');
        if (i === 0) await checkScreen("20m4_compe_kiku_answer");
        await page.click('[data-testid="lines-next"]');
      }
      for (let i = 0; i < compe.lines.actions.length; i += 1) {
        await page.waitForSelector(`[data-testid="lines-stage-action"][data-at="${i}"]`);
        await page.click('button[data-testid^="lines-action-"][data-correct]');
        await page.waitForSelector('[data-testid="work-ok"]');
        if (i === 0) await checkScreen("20m5_compe_kiku_action");
        await page.click('[data-testid="lines-next"]');
      }
      await page.waitForSelector('[data-testid="lines-finish"]');
      await checkScreen("20m6_compe_kiku_finish");
      // パン屋の 悩み（聞く・確かめる）と、3人が 話す 朝礼（docs/design/16_社長の話.md §12）
      for (const [stage, mode, k] of [
        ["youken", "panya-nayami", "20m7_panya_kiku"],
        ["test", "chorei-test", "20m9_chorei_kiku"],
      ]) {
        await openStagePanel(stage, "listening-lines", mode, "lines-intro");
        await page.click('[data-testid="lines-start"]');
        await page.waitForSelector('[data-testid="lines-stage-hear"]');
        await checkScreen(k);
        await page.setViewportSize({ width: 390, height: 844 });
        await checkScreen(`${k}_sp`);
        await page.setViewportSize({ width: 1280, height: 720 });
      }
      await openStagePanel("youken", "talk", "panya-kakunin", "talk-typed-start");
      await checkScreen("20m8_panya_kakunin");
    }
    /** 会社の AIと 働く 画面（docs/design/31_AIと働く.md）。消す・頼む・見つける・話すを、PCと スマホの 縦で 見る。 */
    async function auditAi() {
      await seedStorage(page);
      const file = (name) => JSON.parse(readFileSync(join(ROOT, `content/${name}.json`), "utf8"));
      const { tasks } = file("ai-shigoto");
      const { tells } = file("renraku");
      for (const [size, w, h] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [stage, id, tell] of [
          ["ticket", "ticket-naosu", "ai-ticket"],
          ["security", "security-kesu", null],
          ["test", "test-koumoku", null],
          ["irai", null, "ai-irai"],
          ["shiyosho", null, "ai-neon"],
        ]) {
          const task = tasks.find((x) => x.id === id);
          if (task) {
            await openStagePanel(stage, "ai", id, "ai");
            if (task.hide) {
              await checkScreen(`42_${id}_hide_${size}`);
              for (const p of task.hide.lines.flat().filter((x) => x.secret))
                await page.click(`[data-testid="ai-hide-${p.id}"]`);
              await checkScreen(`42_${id}_hidden_${size}`);
              await page.click('[data-testid="ai-next"]');
            }
            for (const [i, f] of task.ask.fields.entries())
              await page.fill(`[data-testid="tsutaeru-input-${f.id}"]`, task.ask.model[i]);
            await page.click('[data-testid="tsutaeru-send"]');
            await page.waitForSelector('[data-testid="ai-next"]');
            await checkScreen(`42_${id}_ask_${size}`);
            const wrong = task.answer.kurabe?.lines.find((l) => l.wrong);
            if (wrong) {
              await page.click('[data-testid="ai-next"]');
              await page.click(`[data-testid="ai-line-${wrong.no}"]`);
              await page.click('[data-testid="ai-edit-fix"]');
              await checkScreen(`42_${id}_check_${size}`);
            }
          }
          if (tell) {
            await openStagePanel(stage, "tsutaeru", tell, "tsutaeru");
            await page.click('[data-testid="tsutaeru-way-write"]');
            const { fields, model } = tells.find((x) => x.id === tell).tell;
            for (const [i, f] of fields.entries())
              await page.fill(`[data-testid="tsutaeru-input-${f.id}"]`, model[i]);
            await checkScreen(`42_${tell}_${size}`);
          }
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    /** 1人で 進める 仕事の 画面（docs/design/32_1人で進める仕事.md）。 */
    async function auditHitori() {
      await seedStorage(page);
      for (const [size, w, h] of [
        ["pc", 1280, 720],
        ["sp", 390, 844],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [stage, mode] of [
          ["ticket2", "soryo:kiku"],
          ["ticket2", "soryo:tsukuru"],
          ["ticket2", "soryo-henko:tsukuru"],
          ["ticket2", "soryo-henko:dasu"],
          ["mittsu", "yasumi:tsukuru"],
          ["mittsu", "ninzu-review:kiku"],
        ]) {
          await openStagePanel(stage, "code", mode, "code");
          const name = `43_${mode.replace(":", "_")}_${size}`;
          await checkScreen(name);
          if (mode === "soryo-henko:tsukuru") {
            await page.click('[data-testid="code-run"]');
            await page.waitForSelector('[data-testid="code-note"]');
            await checkScreen(`${name}_run`);
          }
        }
        await openStagePanel("mittsu", "junban", "mittsu", "junban");
        for (const c of ["review", "yoyaku", "shiryo"])
          await page.click(`[data-testid="junban-${c}"]`);
        await checkScreen(`43_junban_${size}`);
        await page.click('[data-testid="junban-set"]');
        await checkScreen(`43_junban_ng_${size}`);
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    const group = {
      hitori: auditHitori,
      ai: auditAi,
      kiku: auditKiku,
      neon: auditNeon,
      yoyaku: auditYoyaku,
      taki: auditTaki,
      manga: auditManga,
      komaru: auditKomaru,
      tehon: auditTehon,
    }[only];
    if (group) {
      await group();
      console.log(`\n合計: ${allIssues.length} 件の問題（--only ${only}）。${OUT_DIR}`);
      if (strict && allIssues.length > 0) process.exitCode = 1;
      return;
    }

    // 01. タイトル（初回・設定前）
    await seedStorage(page, { ready: false });
    await page.goto(`${baseUrl}/`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="title-sub"]');
    await checkScreen("01_title_locked", { checkTitleStack: true });

    // 02. タイトル（設定済み）
    await seedStorage(page, { ready: true });
    await page.goto(`${baseUrl}/`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="title-start"]');
    await checkScreen("02_title_ready", { checkTitleStack: true });

    // 03. 設定
    await page.goto(`${baseUrl}/settings`, { waitUntil: "load" });
    await page.waitForSelector("h1, h2");
    await checkScreen("03_settings");

    // 04. ストーリー（最初は 仮の ムービー → とばして 絵の 1枚目・アイコンの 8枚目）
    await page.goto(`${baseUrl}/story`, { waitUntil: "load" });
    await checkScreen("04_story");
    await page.getByTestId("story-movie-skip").click();
    await page.waitForTimeout(900);
    await checkScreen("04b_story_page1");
    for (let n = 1; n < 8; n += 1) await page.getByTestId("story-next").click();
    await page.waitForTimeout(1400);
    await checkScreen("04c_story_page8");

    // 05. エリア選択（ネクストシティ大阪の 3D 球体）→ ステージ選択（画像背景＋3Dアバター＋流れカード）
    await page.goto(`${baseUrl}/stages`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="area-tab-join"]', { timeout: 30000 });
    await page
      .waitForSelector('[data-testid="loading-cover"]', { state: "detached", timeout: 30000 })
      .catch(() => {});
    await page.waitForTimeout(800);
    await checkScreen("05_planet");
    const area1Btn = page.getByTestId("area-tab-join");
    if (await area1Btn.isVisible().catch(() => false)) {
      await area1Btn.click();
      await page.waitForTimeout(450);
      await checkScreen("05a_planet_picked");
      await area1Btn.click();
      await page.waitForSelector('[data-testid="stage-select-screen"]', { timeout: 5000 });
      await page.waitForTimeout(650);
      await checkScreen("05b_stages_area1");
    }
    const lunchTab = page.getByTestId("stage-tab-life");
    if (await lunchTab.isVisible().catch(() => false)) {
      await lunchTab.click();
      await page.waitForTimeout(350);
      await checkScreen("05c_stages_flow");
    }
    const area2Btn = page.getByTestId("area-tab-protect");
    if (await area2Btn.isVisible().catch(() => false)) {
      await area2Btn.click();
      await page.waitForTimeout(450);
      await checkScreen("05d_stages_area2");
    }
    // のこりの エリア（src/app/stage-order.ts の AREAS。エリアごとの 背景の 絵・ステージの 道を 見る）
    for (const [n, id] of [
      [3, "request"],
      [4, "ses"],
      [5, "aoba"],
      [6, "deliver"],
      [7, "town1"],
      [8, "town2"],
      [9, "town3"],
      [2, "tickets"],
      [10, "ido"],
    ]) {
      const btn = page.getByTestId(`area-tab-${id}`);
      if (!(await btn.isVisible().catch(() => false))) continue;
      await btn.click();
      await page.waitForTimeout(450);
      await checkScreen(`05e_stages_area${n}`);
    }
    // 自社開発の「物語と 売り方」の カードと、チームの 企画シートの 札（docs/design/19_案件の構成.md §25-5）
    const kikakuTab = page.getByTestId("stage-tab-ido-kikaku");
    if (await kikakuTab.isVisible().catch(() => false)) {
      await kikakuTab.click();
      await page.waitForTimeout(450);
      await checkScreen("05f_stages_ido_kikaku");
    }
    // 「社内コンペ」の カードと チームの 発表の 札（§26-5）・「リリースの あと」の カード（§27）
    for (const [id, name] of [
      ["ido-compe", "05g_stages_ido_compe"],
      ["ido-release", "05h_stages_ido_release"],
    ]) {
      const tab = page.getByTestId(`stage-tab-${id}`);
      if (!(await tab.isVisible().catch(() => false))) continue;
      await tab.click();
      await page.waitForTimeout(450);
      await checkScreen(name);
    }

    // 20. 資料の 画面（共有フォルダの 仕様書。長い 目次と 短い 本文。docs/design/13_はじめての日.md §7）
    await page.goto(`${baseUrl}/stage/hajimete?fast=1&from=s06-shiryo`, {
      waitUntil: "load",
    });
    await page.waitForFunction(() => Boolean(window.__quest));
    await page.evaluate(() => window.__quest.openPanel("shiryo", "pick,find:3-2,read:3-2"));
    await page.waitForSelector('[data-testid="shiryo"][data-step="pick"]');
    await checkScreen("20_shiryo_pick");
    await page.click('[data-testid="shiryo-file-v1-3"]');
    await page.waitForSelector('[data-testid="shiryo"][data-step="find"]');
    await page.click('[data-testid="shiryo-toc-3-2"]');
    await page.waitForSelector('[data-testid="shiryo"][data-step="read"]');
    await page.waitForTimeout(300);
    await checkScreen("20b_shiryo_read");

    // 21. 仕様書の とおりに 作る（レシートを 数える・ブロックで 組み立てる。docs/design/19_案件の構成.md §9・§10）
    await page.goto(`${baseUrl}/stage/shiyosho?fast=1&from=s03-tsukuru`, {
      waitUntil: "load",
    });
    await page.waitForFunction(() => Boolean(window.__quest));
    // 場面の 始まり（服・席）が 終わってから 開く
    await page.waitForFunction(() => {
      const p = window.__quest.play();
      return p.line !== null || p.wordPreview !== null;
    });
    if (await page.evaluate(() => window.__quest.play().wordPreview !== null)) {
      await passWords(page);
      await page.waitForFunction(() => window.__quest.play().line !== null);
    }
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__quest.openPanel("shiryo", "pick,find:3-2,count:3-2"));
    await page.waitForSelector('[data-testid="shiryo"][data-step="pick"]');
    await page.click('[data-testid="shiryo-file-v1-3"]');
    await page.waitForSelector('[data-testid="shiryo"][data-step="find"]');
    await page.click('[data-testid="shiryo-toc-3-2"]');
    await page.waitForSelector('[data-testid="shiryo"][data-step="count"]');
    await page.waitForTimeout(300);
    await checkScreen("21_shiryo_count");
    await page.evaluate(() => window.__quest.openPanel("kumitate", "build"));
    await page.waitForSelector('[data-testid="kumitate"][data-mode="build"]');
    for (const id of ["waru", "kakeru", "suteru"])
      await page.click(`[data-testid="kumitate-block-${id}"]`);
    await page.click('[data-testid="kumitate-spec-toggle"]');
    await page.click('[data-testid="kumitate-run"]');
    await page.waitForSelector('[data-testid="kumitate-verdict"]');
    await checkScreen("21b_kumitate_red");
    await page.evaluate(() => window.__quest.openPanel("kumitate", "kizuku"));
    await page.waitForSelector('[data-testid="kumitate"][data-mode="kizuku"]');
    await page.click('[data-testid="kumitate-run"]');
    await page.waitForSelector('[data-testid="kumitate-unknown"]');
    await checkScreen("21c_kumitate_kizuku");

    // 22. カードが ない！（奥田さんに 報告・NMチャットで 連絡・報告書。docs/design/19_案件の構成.md §13）
    await page.goto(`${baseUrl}/stage/card?fast=1&from=s04-renraku`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__quest));
    await page.waitForFunction(() => {
      const p = window.__quest.play();
      return p.line !== null || p.wordPreview !== null;
    });
    if (await page.evaluate(() => window.__quest.play().wordPreview !== null)) {
      await passWords(page);
      await page.waitForFunction(() => window.__quest.play().line !== null);
    }
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__quest.openPanel("tsutaeru", "card"));
    await page.waitForSelector('[data-testid="tsutaeru-pick"]');
    await page.click('[data-testid="tsutaeru-way-write"]');
    await page.waitForSelector('[data-testid="tsutaeru"][data-way="write"]');
    await page.waitForTimeout(300);
    await checkScreen("22_card_tell");
    await page.evaluate(() => window.__quest.openPanel("nmchat", "post:card"));
    await page.waitForSelector('[data-testid="renraku-post"]');
    await page.waitForTimeout(300);
    await checkScreen("22b_card_post");
    await page.evaluate(() => window.__quest.openPanel("form", "card-report"));
    await page.waitForSelector('[data-testid="yform"][data-mode="card-report"]');
    await page.waitForTimeout(300);
    await checkScreen("22c_card_report");

    // 23. 帰社日（スキルシートに 増えた 行・ふりかえり。docs/design/19_案件の構成.md §14）
    await page.goto(`${baseUrl}/stage/kisha?fast=1&from=s03-sheet`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__quest));
    await page.waitForFunction(() => {
      const p = window.__quest.play();
      return p.line !== null || p.wordPreview !== null;
    });
    if (await page.evaluate(() => window.__quest.play().wordPreview !== null)) {
      await passWords(page);
      await page.waitForFunction(() => window.__quest.play().line !== null);
    }
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__quest.openPanel("skillsheet", "genba:neon-point"));
    await page.waitForSelector('[data-testid="sheet-genba-paper"]');
    await page.waitForTimeout(300);
    await checkScreen("23_kisha_sheet");
    await page.evaluate(() => window.__quest.openPanel("furikaeri", "ses"));
    await page.waitForSelector('[data-testid="furikaeri"][data-step="sort"]');
    await page.waitForTimeout(300);
    await checkScreen("23b_kisha_furikaeri");

    // 24. 受託：要件定義の 後半と 見積もり（panel "marine"。docs/design/19_案件の構成.md §19・§20）
    for (const [stage, from, mode] of [
      ["youken", "s07-youken", "nagare"],
      ["youken", "s07-youken", "youken"],
      ["youken", "s07-youken", "goui"],
      ["mitsumori", "s08-poker", "modoru"],
      ["mitsumori", "s08-poker", "shisaku"],
      ["mitsumori", "s08-poker", "poker"],
      ["mitsumori", "s08-poker", "kingaku"],
      ["mitsumori", "s08-poker", "soudan"],
      ["mitsumori", "s08-poker", "koeta"],
      ["mitsumori", "s08-poker", "anc"],
    ]) {
      if (mode === "nagare" || mode === "modoru") {
        await page.goto(`${baseUrl}/stage/${stage}?fast=1&from=${from}`, { waitUntil: "load" });
        await page.waitForFunction(() => {
          const p = window.__quest?.play();
          return Boolean(p && (p.line !== null || p.wordPreview !== null || p.waitingFor));
        });
        if (await page.evaluate(() => window.__quest.play().wordPreview !== null))
          await passWords(page);
        await page.waitForTimeout(800);
      }
      await page.evaluate((m) => window.__quest.openPanel("marine", m), mode);
      await page.waitForSelector(`[data-testid="marine"][data-mode="${mode}"]`);
      await page.waitForTimeout(300);
      await checkScreen(`24_${stage}_${mode}`);
    }
    await page.goto(`${baseUrl}/mitsumori-card`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="mg-print"]');
    await checkScreen("24z_mitsumori_card");

    // 25. 生活の ステージの 後半（panel "kurashi"。content/kurashi.json の 作業を 全部。docs/design/25_生活のステージ2.md §4）
    // 外した ステージの 作業（戻す ときに 使う）は 開けないので、見ない
    const kurashiWorks = JSON.parse(readFileSync("content/kurashi.json", "utf8")).works.filter(
      ({ id }) => existsSync(`content/stages/${id.split("-")[0]}.json`),
    );
    let kurashiStage = "";
    for (const { id } of kurashiWorks) {
      const stage = id.split("-")[0];
      if (stage !== kurashiStage) {
        kurashiStage = stage;
        await page.goto(`${baseUrl}/stage/${stage}?fast=1`, { waitUntil: "load" });
        await page.waitForFunction(() => {
          const p = window.__quest?.play();
          return Boolean(p && (p.line !== null || p.wordPreview !== null || p.waitingFor));
        });
        if (await page.evaluate(() => window.__quest.play().wordPreview !== null))
          await passWords(page);
        await page.waitForTimeout(800);
      }
      await page.evaluate((m) => window.__quest.openPanel("kurashi", m), id);
      await page.waitForSelector(`[data-testid="kurashi"][data-mode="${id}"]`);
      await page.waitForTimeout(300);
      await checkScreen(`25_${id}`);
    }

    // 31. ステージの 上の 段（読み上げ・日報・メニューと、メモ・やること）。画面の はばを かえて 見る
    await page.goto(`${baseUrl}/stage/stage1?fast=1&from=s13-awaza`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
      timeout: 60000,
    });
    await page.waitForSelector('[data-testid="memo-box"]', { timeout: 30000 });
    await closePreview();
    // 場面は 先へ 進むので、調べて いる 間に 出た ことばの 予告も すぐ 閉じる
    await page.evaluate(() => {
      window.setInterval(() => {
        if (window.__quest.play().wordPreview) window.__quest.closeWords();
      }, 50);
    });
    /** メモが ほかの 画面に かくれて いたら、調べた ことに しない。 */
    const checkMemo = async (name) => {
      await checkScreen(name);
      const seen = await page.evaluate(() => {
        const box = document.querySelector('[data-testid="memo-box"]');
        const b = box?.getBoundingClientRect();
        return Boolean(
          b && box.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
        );
      });
      if (seen) return;
      const issue = {
        screen: name,
        rule: "memo-not-visible",
        detail: "メモが ほかの 画面に かくれて いて、重なりを 調べられて いません",
      };
      console.log(`   - [${issue.rule}] ${issue.detail}`);
      allIssues.push(issue);
    };
    for (const [w, h] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [390, 844],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await checkMemo(`31_hud_memo_${w}`);
    }
    // 文字を いちばん 大きく した とき（設定の 文字の 大きさ 1.3）。信頼の コップも 出した 形は e2e/hud-layout.spec.ts で 見る
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = `${16 * 1.3}px`;
    });
    await checkMemo("31b_hud_memo_large");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "16px";
    });

    // 32. 3D の 物を 読んで 答える 選択肢（電光掲示板・ビルの 案内板）。箱が 画面の 下の 半分に あるか
    for (const [name, url, w, h] of [
      ["32_choice_board", "/stage/ame?fast=1&from=a03-delay", 1280, 720],
      ["32b_choice_sign", "/stage/byoin?fast=1&from=s02-kanban", 1280, 720],
      ["32c_choice_phone", "/stage/ame?fast=1&from=a03-delay", 390, 844],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
        timeout: 60000,
      });
      await page.waitForFunction(
        () => {
          const q = window.__quest;
          const s = q.play();
          if (s.choice) return true;
          if (s.wordPreview) q.closeWords();
          // 前に ある 聞く 練習（駅の 放送）は 閉じて 進む
          if (s.panel) q.closePanel("ok");
          if (s.line || s.verdict || s.dream || s.tip) q.advance();
          return false;
        },
        null,
        { timeout: 60000, polling: 200 },
      );
      await checkScreen(name);
      const box = await page.getByTestId("choice").boundingBox();
      if (!box || box.y < h / 2) {
        const it = {
          screen: name,
          rule: "choice-covers-view",
          detail: `選択肢の 箱が 画面の 上の 半分に かかって います (上=${box?.y.toFixed(0)}px, 画面=${h}px)`,
        };
        console.log(`   - [${it.rule}] ${it.detail}`);
        allIssues.push(it);
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    // 33. ステージの 大きい パネル（上の 段の ボタンと 重ならない）
    for (const [name, url, id, mode] of [
      ["33_panel_mail", "/stage/mail?fast=1", "mail", "kouho"],
      ["33b_panel_nmchat", "/stage/stage1?fast=1&from=s00-yoru", "nmchat", undefined],
      ["33c_panel_test", "/stage/test?fast=1", "incident", "aoba-reserve:yaru"],
      ["33d_panel_test_koumoku", "/stage/test?fast=1", "incident", "aoba-reserve:koumoku"],
      ["33e_panel_kikaku", "/stage/ido-kikaku?fast=1", "ido-plan", "story"],
      ["33f_panel_kikaku_price", "/stage/ido-kikaku?fast=1", "ido-plan", "price"],
      ["33g_panel_youken", "/stage/youken?fast=1", "youken", "mail"],
      // 自分で 話す・自分で 打つ 練習（docs/design/09 §7-8・§10-6・§12-9・§11-8、08 §5-8）
      ["33i_panel_tsukaimichi", "/stage/kyuryo?fast=1", "talk", "kyuryo-tsukaimichi"],
      ["33j_panel_terminal_type", "/stage/shitsumon-adv?fast=1", "shitsumon", "aoba-port:fix"],
      ["33k_panel_code_fix", "/stage/review?fast=1", "mypull", "yoyaku-form:fix"],
      ["33l_panel_call_out", "/stage/denwa-adv?fast=1", "dengon", "call:aoyama-orikaeshi"],
      // 生活の ステージ2（docs/design/25_生活のステージ2.md）の 部屋・経費・健診の 作業の 画面（kurashi の 作業は 25）
      ["34_02_heya_joken", "/stage/heya?fast=1", "tsutaeru", "heya-joken"],
      ["34_03_heya_madori", "/stage/heya?fast=1", "seikatsu", "heya:madori"],
      ["34_05_heya_okane", "/stage/heya?fast=1", "seikatsu", "heya:okane-a"],
      ["34_07_keihi_rireki", "/stage/keihi?fast=1", "seikatsu", "keihi:rireki"],
      ["34_08_keihi_shinsei", "/stage/keihi?fast=1", "seikatsu", "keihi:shinsei"],
      ["34_10_kenshin_oshirase", "/stage/kenshin?fast=1", "seikatsu", "kenshin:oshirase"],
      ["34_11_kenshin_yoru", "/stage/kenshin?fast=1", "seikatsu", "kenshin:yoru"],
      ["34_12_kenshin_asagohan", "/stage/kenshin?fast=1", "tsutaeru", "kenshin-asagohan"],
      ["34_14_kenshin_kekka", "/stage/kenshin?fast=1", "seikatsu", "kenshin:kekka"],
      ["34_18_taifu_zaitaku", "/stage/taifu?fast=1", "tsutaeru", "taifu-zaitaku"],
      // 買い物と 印鑑（docs/design/27_買い物と印鑑.md）
      ["34_20_hyakkin_ask", "/stage/hyakkin?fast=1", "talk", "hyakkin-ask"],
      ["34_21_hyakkin_regi", "/stage/hyakkin?fast=1", "seikatsu", "hyakkin:regi"],
      ["34_22_hyakkin_tomo", "/stage/hyakkin?fast=1", "talk", "hyakkin-tomo"],
      ["34_23_hanko_chumon", "/stage/hanko?fast=1", "inkan", "chumon"],
      ["34_25_hanko_kakunin", "/stage/hanko?fast=1", "inkan", "kakunin"],
      ["34_26_hanko_osu", "/stage/hanko?fast=1", "inkan", "osu"],
      ["34_27_yubin_inkan", "/stage/hanko?fast=1", "inkan", "yubin"],

      // パソコンの 準備（docs/design/36_パソコンの準備.md）: 箱の カード・あかさたな・例外・変換・名札・メッセージ・ゲームの はじめ
      ...["kibodo", "check", "kana", "reigai", "henkan", "namae", "chat", "game"].map((m, i) => [
        `36_0${i + 1}_junbi_${m}`,
        "/stage/junbi?fast=1&from=j07-game",
        "junbi",
        m,
      ]),

      // ページを 見せる（docs/design/26_ページを見せる.md）: AIに 伝える・見せながら 聞く・見くらべる
      ["35_01_miseru_tsutaeru", "/stage/aoba-miseru?fast=1", "miseru", "tsutaeru"],
      ["35_02_miseru_miseru", "/stage/aoba-miseru?fast=1&from=s02-miseru", "miseru", "miseru"],
      ["35_03_miseru_kurabe", "/stage/aoba-miseru?fast=1&from=s04-kurabe", "miseru", "kurabe"],
    ]) {
      await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => Boolean(window.__quest?.play().scene), null, {
        timeout: 60000,
      });
      await closePreview();
      await page.evaluate(([i, m]) => window.__quest.openPanel(i, m), [id, mode]);
      await page.waitForFunction((i) => window.__quest.play().panel?.id === i, id);
      await checkScreen(name);
    }

    await auditTaki();
    await auditManga();
    await auditKomaru();
    await auditTehon();
    await auditNeon();
    await auditYoyaku();

    // 06. 修了証
    await page.goto(`${baseUrl}/certificate/stage1`, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await checkScreen("06_certificate");

    // 19. 単語 セット（12語の 一覧・単語 テスト・点。docs/design/04_ことばと読む補助.md §12）
    await page.goto(`${baseUrl}/words/w1`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="wset-list"]');
    await checkScreen("19_word_set");
    await page.goto(`${baseUrl}/words/w2`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="wset-list"][data-set="w2"]');
    await checkScreen("19b_word_set_w2");
    await page.click('[data-testid="wset-test-open"]');
    // テストの 前の 番号の 画面（docs/design/04_ことばと読む補助.md §13）
    await page.waitForSelector('[data-testid="wtest-gate"]');
    await checkScreen("19f_word_test_gate");
    // 番号を 入れた 印を 端末に 置いて（今日の 日付）、開き直す
    await page.evaluate(() => {
      const d = new Date();
      const p = (n) => String(n).padStart(2, "0");
      const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      localStorage.setItem("nexmax-it-quest:wtest-open", JSON.stringify({ w2: day, m1: day }));
    });
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector('[data-testid="wtest-q"]');
    await checkScreen("19c_word_test");
    // academy と 同じ 形: 1語ごとに 読みを ローマ字で 打つ → 意味を 4つから 選ぶ。
    // はじめの 3語は 意味を まちがえる（点と ○× の 一覧を 見る）
    for (let i = 0; i < 5; i += 1) {
      const q = page.locator('[data-testid="wtest-q"]');
      await page.waitForSelector('[data-testid="wtest-q"][data-phase="reading"]');
      const word = await q.getAttribute("data-word");
      await page.keyboard.type(kanaToRomaji(await q.getAttribute("data-reading")));
      await page.keyboard.press("Enter");
      await page.waitForSelector('[data-testid="wtest-q"][data-phase="meaning"]');
      if (i === 0) await checkScreen("19e_word_test_meaning");
      const ids = await q
        .locator('[data-testid^="wtest-option-"]')
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
      const pick = i < 3 ? ids.find((id) => id !== `wtest-option-${word}`) : `wtest-option-${word}`;
      await q.locator(`[data-testid="${pick}"]`).click();
      await page.click('[data-testid="wtest-next"]');
    }
    await page.waitForSelector('[data-testid="wtest-result"]');
    await page.waitForTimeout(1800);
    await checkScreen("19d_word_test_result");

    // 19g〜19i. 宿題: 第3週の 単語 セット（まとめの テストの 札）・スキットの 一覧・台本（§13）
    await page.goto(`${baseUrl}/words/w3`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="wset-list"][data-set="w3"]');
    await checkScreen("19g_word_set_w3");
    await page.goto(`${baseUrl}/skits`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="skit-list"]');
    await checkScreen("19h_skits");
    // 19n・19o. 聞く 練習: 週ごとの 一覧・くり返す 画面（docs/design/16_社長の話.md §11）
    await page.evaluate(() => {
      const key = "nexmax-it-quest:game";
      const g = JSON.parse(localStorage.getItem(key) ?? '{"state":{},"version":3}');
      g.state.stages = { ...g.state.stages, sekkei: { ...g.state.stages?.sekkei, cleared: true } };
      localStorage.setItem(key, JSON.stringify(g));
    });
    await page.goto(`${baseUrl}/listen`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="listen-list"]');
    await checkScreen("19n_listen_list");
    await page.click('[data-testid="listen-open-chorei-sekkei"]');
    await page.waitForSelector('[data-testid="lines-start"]');
    await checkScreen("19o_listen_practice");
    await page.click('[data-testid="lines-start"]');
    await page.waitForSelector('[data-testid="lines-stage-hear"]');
    await checkScreen("19o2_listen_typing");
    await page.goto(`${baseUrl}/skits/nyukan`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="skit-page"]');
    await checkScreen("19i_skit");
    // 19j・19k. 宿題の 材料2: 第16週の 単語 セット（タブが 10週に ふえた 形）・お客さまの 名前が 入る スキット（§14）
    await page.goto(`${baseUrl}/words/w16`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="wset-list"][data-set="w16"]');
    await checkScreen("19j_word_set_w16");
    await page.goto(`${baseUrl}/skits/kiku-genba`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="skit-page"]');
    await checkScreen("19k_skit_client");
    // 19l・19m. 宿題の 材料3: 見積もりの 説明の スキット・チームの 発表の カード（企画シートを 端末に 置く。§15）
    await page.goto(`${baseUrl}/skits/mitsumori-setsumei`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="skit-page"]');
    await checkScreen("19l_skit_mitsumori");
    await page.evaluate(() => {
      localStorage.setItem(
        "nexmax-it-quest:ido-plan:phnom-penh",
        JSON.stringify({
          placeId: "phnom-penh",
          teamName: "チームA",
          spots: [
            {
              id: "a",
              name: "ワットプノン",
              story: ["とても きれいです。", "ふるい おてらです。"],
            },
            { id: "b", name: "マーケット", story: ["なんでも かえます。"] },
          ],
          freeSpotId: "b",
          price: 500,
          shops: ["カフェ"],
          reward: "えはがきを あげます。",
        }),
      );
      localStorage.setItem("nexmax-it-quest:happyo-mine", JSON.stringify(["spot:b", "free"]));
    });
    await page.goto(`${baseUrl}/happyo`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="happyo-card"]');
    await checkScreen("19m_happyo_card");
    // 20. チームの 企画シート（プノンペン。物語・値段の タブ。docs/design/19_案件の構成.md §25）
    await page.goto(`${baseUrl}/ido-team`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="ido-team"]');
    await page.fill('[data-testid="plan-add-input"]', "中央市場");
    await page.click('[data-testid="plan-add"]');
    await page.fill(
      '[data-testid="plan-line-0"]',
      "毎朝、たくさんの 人が 市場で 買い物を します。",
    );
    await page.click('[data-testid="plan-check"]');
    await page.waitForSelector('[data-testid="plan-story-ok"]');
    await checkScreen("20_ido_team_story");
    await page.click('[data-testid="plan-tab-price"]');
    await page.click('[data-testid="plan-price-1000"]');
    await checkScreen("20b_ido_team_price");
    await page.click('[data-testid="plan-tab-shop"]');
    await checkScreen("20c_ido_team_shop");
    // 20d〜20g. チームの 発表の 画面（準備・物語の スライド・言う 文・質問の 時間。§26-5）
    await page.goto(`${baseUrl}/ido-happyo`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="team-happyo-start"]');
    await page.fill('[data-testid="team-happyo-who"]', "日本人の 観光客に 来て ほしいです。");
    await checkScreen("20d_ido_happyo_start");
    await page.click('[data-testid="team-happyo-start"]');
    await page.waitForSelector('[data-testid="team-slides"]');
    for (let i = 0; i < 20; i += 1) {
      const at = await page.getAttribute('[data-testid="team-slides"]', "data-slide");
      if (at?.startsWith("spot:")) {
        await page.click('[data-testid="team-text-toggle"]');
        await checkScreen("20e_ido_happyo_story");
      }
      if (await page.isDisabled('[data-testid="team-slide-next"]')) break;
      await page.click('[data-testid="team-slide-next"]');
    }
    await page.waitForSelector('[data-testid="team-questions"]');
    await checkScreen("20f_ido_happyo_questions");
    // 20g〜20k. 社内コンペの 発表の 紙（§26）と、リリースの あとの 数・直す 所（§27）
    await auditKiku();
    await auditAi();
    await auditHitori();
    // 20n〜20s. 週末の 奈良・神戸（docs/design/13_週ごとの並び.md §15・§16）: 月曜日に 話す 画面
    for (const [stage, k] of [
      ["nara", "20p"],
      ["kobe", "20s"],
    ]) {
      await openStagePanel(stage, "talk", `${stage}-shumatsu`, "talk-write");
      await checkScreen(`${k}_${stage}_getsuyo`);
    }
    // 20t〜20w. はじめての 週末の 花見（同 §17）: 持ち物を 分ける・カンボジアの 話
    await openStagePanel("hanami", "kurashi", "hanami-buntan", "marine-check");
    await checkScreen("20v_hanami_buntan");
    await openStagePanel("hanami", "talk", "hanami-hanashi", "talk-typed-start");
    await checkScreen("20w_hanami_hanashi");
    // 20x. 季節の 行事（同 §20〜§22。夏祭り・忘年会・初詣）: 書く・話す
    for (const [stage, work, talk] of [
      ["matsuri", "matsuri-yotei", "matsuri-hanashi"],
      ["bonenkai", "bonenkai-henji", "bonenkai-speech"],
      ["hatsumode", "hatsumode-ema", "hatsumode-hanashi"],
    ]) {
      await openStagePanel(stage, "kurashi", work, "marine-check");
      await checkScreen(`20x_${stage}_1_kaku`);
      await openStagePanel(stage, "talk", talk, "talk-typed-start");
      await checkScreen(`20x_${stage}_2_hanashi`);
    }
    await openStagePanel("ido-compe", "ido-happyo", "junbi", "compe-junbi");
    await checkScreen("20g_compe_junbi");
    await openStagePanel("ido-release", "ido-release", "kazu", "release-kazu");
    await page.click('[data-testid="release-view-kuni"]');
    await checkScreen("20h_release_kazu");
    await page.evaluate(() => window.__quest.openPanel("ido-release", "naosu"));
    await page.waitForSelector('[data-testid="release-naosu"]');
    await checkScreen("20i_release_naosu");
    await page.click('[data-testid="release-fix-eigo"]');
    await page.fill('[data-testid="release-why-input"]', "日本語が 分からないからです。");
    await checkScreen("20j_release_why");
    await page.click('[data-testid="release-why-check"]');
    await page.waitForSelector('[data-testid="release-effect"]');
    await checkScreen("20k_release_after");

    // 07. ステージ1 → この場面のことば（予告）＆ ことばカード（★付き含む）
    await page.goto(`${baseUrl}/stage/stage1?fast=1&from=s13-awaza`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => Boolean(window.__quest), null, { timeout: 30000 });
    await page.waitForTimeout(700);
    for (let i = 0; i < 12; i += 1) {
      if (
        await page
          .getByTestId("word-preview")
          .isVisible()
          .catch(() => false)
      ) {
        break;
      }
      await page.evaluate(() => window.__quest?.advance?.());
      await page.waitForTimeout(200);
    }

    const previewVisible = await page
      .getByTestId("word-preview")
      .isVisible()
      .catch(() => false);
    if (previewVisible) {
      await checkScreen("07_word_preview");
      const firstWord = page.locator('[data-testid^="word-preview-card-"]').first();
      if (await firstWord.isVisible().catch(() => false)) {
        await firstWord.click();
        await page
          .waitForSelector('[data-testid="word-card"]', { timeout: 5000 })
          .catch(() => null);
        if (
          await page
            .getByTestId("word-card")
            .isVisible()
            .catch(() => false)
        ) {
          await checkScreen("08_word_card");
          await page
            .getByTestId("word-card-close")
            .click()
            .catch(() => null);
          await page.waitForTimeout(200);
        }
      }
      await page.evaluate(() => window.__quest?.closeWords?.());
      await page.waitForTimeout(300);
    }

    // 08b. 日報（授業の おわりの 3行。どの 場面からでも 開ける。docs/design/05_先生の画面.md §14）
    const nippoBtn = page.getByTestId("hud-nippo");
    if (await nippoBtn.isVisible().catch(() => false)) {
      await nippoBtn.click();
      await page.waitForSelector('[data-testid="nippo-day"]', { timeout: 5000 }).catch(() => null);
      await page.waitForTimeout(400);
      await checkScreen("08b_nippo_day");
      await page
        .getByTestId("nippo-day-later")
        .click()
        .catch(() => null);
      await page.waitForTimeout(200);
    }

    // 09〜14. メニュー・ことばノート・ことばテスト・NMChat・食べ物ずかん・豆知識
    const openMenu = async () => {
      if (
        await page
          .getByTestId("menu")
          .isVisible()
          .catch(() => false)
      ) {
        const backBtn = page.getByTestId("menu").locator("button", { hasText: "戻る" }).first();
        if (await backBtn.isVisible().catch(() => false)) {
          await backBtn.click();
          await page.waitForTimeout(200);
        }
        return true;
      }
      const btn = page.getByTestId("hud-menu");
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForSelector('[data-testid="menu"]', { timeout: 5000 });
        await page.waitForTimeout(250);
        return true;
      }
      return false;
    };

    if (await openMenu()) {
      await checkScreen("09_menu");

      // 10. ことばノート ＆ 文法ノート（N4以上）
      await page.getByTestId("menu-words").click();
      await page.waitForSelector('[data-testid="wordbook"]', { timeout: 5000 });
      await checkScreen("10_word_book");
      await page.getByTestId("wordbook-tab-grammar").click();
      await page.waitForSelector('[data-testid="grammar-book"]', { timeout: 5000 });
      await checkScreen("10b_grammar_book");
      await page.getByTestId("wordbook-tab-words").click();
      await page.waitForTimeout(150);

      // 11. ことばテスト
      const quizBtn = page.getByTestId("wordbook-quiz");
      if (
        (await quizBtn.isVisible().catch(() => false)) &&
        (await quizBtn.isEnabled().catch(() => false))
      ) {
        await quizBtn.click();
        await page.waitForSelector('[data-testid="word-quiz"]', { timeout: 5000 });
        await checkScreen("11_word_quiz");
        await page
          .getByTestId("word-quiz-close")
          .click()
          .catch(async () => {
            const x = page.getByTestId("word-quiz").locator("button").first();
            await x.click().catch(() => null);
          });
        await page.waitForTimeout(200);
      }

      // メニューを閉じて開き直す（確実にメニュー一覧へ戻す）
      await page
        .getByTestId("menu-close")
        .click()
        .catch(() => null);
      await page.waitForTimeout(250);

      // 12. NMChat
      if (await openMenu()) {
        await page.getByTestId("menu").locator("button", { hasText: "NMChat" }).click();
        await page.waitForSelector('[data-testid="nmchat"]', { timeout: 5000 });
        await checkScreen("12_nmchat");
        await page
          .getByTestId("menu-close")
          .click()
          .catch(() => null);
        await page.waitForTimeout(250);
      }

      // 13. 食べ物ずかん
      if (await openMenu()) {
        await page.getByTestId("menu-foods").click();
        await page.waitForSelector('[data-testid="food-book"]', { timeout: 5000 });
        await checkScreen("13_food_book");
        await page
          .getByTestId("menu-close")
          .click()
          .catch(() => null);
        await page.waitForTimeout(250);
      }

      // 14. 豆知識カード
      if (await openMenu()) {
        await page.getByTestId("menu-tips").click();
        await page.waitForTimeout(300);
        const tipBtn = page.getByTestId("menu").locator("button.btn-sub").first();
        if (await tipBtn.isVisible().catch(() => false)) {
          await tipBtn.click();
          await page.waitForTimeout(300);
          await checkScreen("14_tip_card");
        }
      }
    }

    // 15〜18. ネクストメイクライブラリ（たな・まんが・読みもの・3D の 図書館）
    // 2D の 本だなは /library/shelf（/library は 3D の 図書館。docs/design/11 §9）
    await page.goto(`${baseUrl}/library/shelf`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="library"]');
    await checkScreen("15_library");
    await page.goto(`${baseUrl}/library/manga/kuuki_manga`, { waitUntil: "load" });
    // はじめは アニメで 読む 見方（docs/design/11 §10）。本が 開く 動きが 終わってから、読みはじめて 止めた 所を 見る
    await page.waitForSelector('[data-testid="manga-stage"]');
    await page.waitForSelector('[data-testid="book-open"]', { state: "detached", timeout: 5000 });
    await page.click('[data-testid="manga-start"]');
    await page.click('[data-testid="manga-play"]');
    await page.waitForTimeout(1400);
    await checkScreen("16_library_manga");
    await page.goto(`${baseUrl}/library/manga/kuuki_manga?view=page`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="manga-reader"]');
    await page.waitForSelector('[data-testid="book-open"]', { state: "detached", timeout: 5000 });
    await checkScreen("16b_library_manga_page");
    await page.goto(`${baseUrl}/library/article/renraku_lecture`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="article-view"]');
    await checkScreen("17_library_article");
    // 3D の 図書館は 画質「ふつう」の ときだけ（「かるい」では 2D の たな）
    await page.evaluate(() => {
      const key = "nexmax-it-quest:settings";
      const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      saved.state = { ...saved.state, quality: "normal" };
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await page.goto(`${baseUrl}/library`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="library-world"]', { timeout: 60000 });
    await page
      .waitForSelector('[data-testid="loading-cover"]', { state: "detached", timeout: 90000 })
      .catch(() => {});
    await page.waitForTimeout(2500);
    await checkScreen("18_library_world");

    console.log(
      `\n合計: ${allIssues.length} 件の問題が見つかりました。スクリーンショット: ${OUT_DIR}`,
    );
    if (strict && allIssues.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    if (preview) preview.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
