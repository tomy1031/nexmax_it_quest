#!/usr/bin/env node
/**
 * 空気読みゲームを academy から 写す — `public/tools/kuuki-yomi/`
 * （docs/design/11_ネクストメイクライブラリ.md §ゲーム: 空気読み）
 *
 * ## 何を するか
 *
 * ゲーム「空気読み〜IT業界編〜」は、academy（tomy1031/nexmax-academy）が 別の リポジトリから
 * `public/tools/kuuki-yomi/` に 写して 使って いる（静的な HTML と JS。ビルド 不要）。
 * IT Quest は その academy の フォルダを **そのまま** 写す（1字も 変えない）。
 * academy が 足した「おわった」の 合図（`nexmax-bridge.js`）も そのまま 使う。
 *
 * - 中身を 直すときは、ゲームの リポジトリで 直す → academy が 写し直す → ここで 写し直す。
 * - **ただ 1つの 足し物**: 写した あとで、見張り `nexmax-gate.js`（下の GATE_JS）を 置き、`index.html` の
 *   `<meta charset="utf-8">` の 次の 行に `<script src="nexmax-gate.js"></script>` を 1行 足す
 *   （tomy さん 2026-12-10「ログインしないとできないようにしてください。」docs/design/11_ネクストメイクライブラリ.md §9）。
 *   ほかの ファイルは academy と 1字も ちがわない（写した あとで 比べて、ちがえば 止まる）。
 *   足す 前の `index.html` の 指紋（sha256）を `SOURCE.json` の `academy.indexSha256` に 残す（テストが 1行を 抜いて 比べる）。
 * - `SOURCE.json` は academy の もの（ゲームの 版）を 残し、`academy` に 写した academy の 版を 足す。
 *
 * ## 写す 前に 止める もの（AGENTS.md ルール7・「このリポジトリは公開している」）
 *
 * - 「タイ」という国名（タイトル・タイミング などの カタカナ語は 通す。lint_content と 同じ 見方）
 * - 写真に なりうる もの: 絵の ファイル（png・jpg・webp など）と、JS・CSS に 埋めた 絵のうち
 *   まだ 目で 見て いない もの。見た 絵は 下の REVIEWED_IMAGES に 指紋（sha256 の 頭16字）で 書いて ある。
 *   新しい 絵が 出たら、止まった ときに 書き出す 絵を 開いて、写真で ない ことを 確かめてから 足す。
 * - `index.html` の 読みこみが `/` で 始まる（GitHub Pages の `/nexmax_it_quest/` の 下で 開けなく なる）
 *
 * ## 使いかた
 *
 * ```
 * node scripts/sync_kuuki_yomi.mjs <academy の フォルダ>
 * npx vitest run tests/kuuki-yomi.test.ts
 * ```
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { extname, join, relative, resolve } from "node:path";

const SUB = join("public", "tools", "kuuki-yomi");
const TARGET = resolve(SUB);
/** 写して よい ファイルの 種類（絵は 写真の おそれが あるので 入れない）。 */
const ALLOWED = new Set([".html", ".css", ".js", ".json"]);
const COUNTRY = /(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/;
/** JS・CSS に 埋めた 絵（線の 絵の svg は 除く）。 */
const EMBEDDED = /data:image\/(png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+/g;
/**
 * 目で 見て、写真では ないと 確かめた 埋めた 絵（2026-12-10）。指紋 → 何の 絵か。
 * 指紋は「data:image/…」から 終わりまでの sha256 の 頭16字。
 */
const REVIEWED_IMAGES = {
  b56b208824ec00ba: "roles.js 役の 顔（赤の 線画）",
  c2bac9d28b04264d: "roles.js 役の 顔（青の 線画）",
  af2accdfb352113d: "roles.js 役の 顔（緑の 線画）",
  "691a87d7197f4668": "roles.js 役の 顔（オレンジの 線画）",
  a685485f118f7e37: "roles.js 役の 顔（むらさきの 線画）",
  "643d9a58f814df9b": "ch3.js 選択肢の 絵 jump（ピクトグラム）",
  "93cba6e67cc2448d": "ch3.js 選択肢の 絵 bow（ピクトグラム）",
  "45e67c4ed785d091": "ch3.js 選択肢の 絵 sad（ピクトグラム）",
  "119fe2092845896f": "ch3.js 選択肢の 絵 contract（ピクトグラム）",
};

/**
 * ゲームの 見張り（アプリの 外で 開かれたら ライブラリへ もどす）。
 * - いちばん 上の 窓で 開かれた（URL を 直に 開いた）→ ライブラリ（<置き場の 頭>library）へ 置きかえる。
 * - 同じ 置き場の アプリの iframe の 中 → 親に「開いて いい？」（nexmax:gate-ask）を 送り、
 *   親が ログインの 見張りを 通した ときだけ 返す「どうぞ」（nexmax:gate-open）を 1.5秒 待つ。来なければ ライブラリへ。
 * - ほかの 置き場の iframe の 中 → 中身を 消す（よその 画面には 出さない）。
 * GitHub Pages は 置いた ファイルを だれにでも 配るので、ファイルを 直に 読む ことまでは 止められない（設計の 文書 §9）。
 */
export const GATE_FILE = "nexmax-gate.js";
export const GATE_TAG = `<script src="${GATE_FILE}"></script>`;
export const GATE_JS = `/*
 * IT Quest の ライブラリの 見張り（scripts/sync_kuuki_yomi.mjs が 足す。ゲーム本体では ない）。
 * ゲームコーナーは ログインした 人だけ（docs/design/11_ネクストメイクライブラリ.md §9）。
 * アプリの 外で 開かれたら、アプリの ライブラリへ もどす。
 */
(function (root) {
  "use strict";
  var back = new URL("../../library", root.location.href).href;
  var parent = null;
  try {
    if (root.top !== root && root.parent.location.origin === root.location.origin) parent = root.parent;
  } catch (e) {
    parent = null;
  }
  function leave() {
    // 置きかわるまでの 間も ゲームを 見せない
    root.document.documentElement.style.visibility = "hidden";
    try {
      (parent ? root.top : root).location.replace(back);
    } catch (e) {
      root.location.replace(back);
    }
  }
  if (root.top === root) {
    leave();
    return;
  }
  if (!parent) {
    root.document.documentElement.innerHTML = "";
    root.stop && root.stop();
    return;
  }
  var open = false;
  root.addEventListener("message", function (e) {
    if (e.source !== parent || e.origin !== root.location.origin) return;
    if (e.data && e.data.type === "nexmax:gate-open") open = true;
  });
  var tries = 0;
  (function ask() {
    if (open) return;
    if (tries * 250 >= 1500) {
      leave();
      return;
    }
    tries += 1;
    parent.postMessage({ type: "nexmax:gate-ask" }, root.location.origin);
    root.setTimeout(ask, 250);
  })();
})(window);
`;

/** index.html に 見張りの 1行を 足す（<meta charset> の 次の 行。同じ 字下げ）。 */
export function injectGate(html) {
  const m = html.match(/^([ \t]*)<meta charset="utf-8">\r?\n/im);
  if (!m) throw new Error('index.html に <meta charset="utf-8"> の 行が ありません');
  const at = m.index + m[0].length;
  return html.slice(0, at) + `${m[1]}${GATE_TAG}\n` + html.slice(at);
}

/** 足した 1行を 抜く（テストが 元と 比べる ため）。 */
export function stripGate(html) {
  return html
    .split("\n")
    .filter((line) => line.trim() !== GATE_TAG)
    .join("\n");
}

const isMain = import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href;
if (isMain) main();

function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error("使いかた: node scripts/sync_kuuki_yomi.mjs <academy の フォルダ>");
    process.exit(1);
  }
  const academy = resolve(arg);
  const from = join(academy, SUB);
  if (!existsSync(join(from, "index.html"))) {
    console.error(`academy に ${SUB}/index.html が ありません: ${academy}`);
    process.exit(1);
  }

  const git = (...args) =>
    execFileSync("git", ["-C", academy, ...args], { encoding: "utf8" }).trim();
  const dirty = git("status", "--porcelain", "--", SUB);
  if (dirty) {
    console.error(
      "academy の ゲームの フォルダに コミットして いない 変更が あります（どの 版か 分からなく なる）:\n" +
        dirty,
    );
    process.exit(1);
  }

  /** フォルダの 中の ファイルを ぜんぶ（相対の 道で）。 */
  function walk(dir) {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => relative(dir, join(d.parentPath, d.name)));
  }

  const files = walk(from);
  const problems = [];
  let imageCount = 0;
  let unseenDir = "";
  for (const file of files) {
    if (!ALLOWED.has(extname(file).toLowerCase())) {
      problems.push(
        `${file}: 絵などの ファイルは 写さない（写真かも しれない。目で 見て から 決める）`,
      );
      continue;
    }
    const text = readFileSync(join(from, file), "utf8");
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      if (COUNTRY.test(line)) problems.push(`${file}:${i + 1}: 「タイ」という国名（ルール7）`);
    });
    for (const [data, type] of text.matchAll(EMBEDDED)) {
      imageCount++;
      const print = createHash("sha256").update(data).digest("hex").slice(0, 16);
      if (REVIEWED_IMAGES[print]) continue;
      unseenDir ||= mkdtempSync(join(tmpdir(), "kuuki-yomi-images-"));
      mkdirSync(unseenDir, { recursive: true });
      const out = join(unseenDir, `${print}.${type}`);
      writeFileSync(out, Buffer.from(data.slice(data.indexOf(",") + 1), "base64"));
      problems.push(
        `${file}: まだ 見て いない 埋めた 絵 ${print}（${out} を 開いて、写真で なければ REVIEWED_IMAGES に 足す）`,
      );
    }
  }
  const html = readFileSync(join(from, "index.html"), "utf8");
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (url.startsWith("/"))
      problems.push(`index.html: 「${url}」が / で 始まる（相対の 道に する）`);
  }
  if (problems.length) {
    console.error("写すのを やめました:\n" + problems.map((p) => "  - " + p).join("\n"));
    process.exit(1);
  }

  rmSync(TARGET, { recursive: true, force: true });
  cpSync(from, TARGET, { recursive: true });

  // ただ 1つの 足し物: 見張り（ファイル 1つと、index.html の 1行）
  if (files.includes(GATE_FILE)) {
    console.error(`academy に もう ${GATE_FILE} が あります（名前が ぶつかる）`);
    process.exit(1);
  }
  const indexSha256 = createHash("sha256").update(html).digest("hex");
  writeFileSync(join(TARGET, "index.html"), injectGate(html));
  writeFileSync(join(TARGET, GATE_FILE), GATE_JS);
  // 足し物の ほかは academy と 同じか（diff -r。index.html は 足した 1行を 抜いて 比べる）
  const same = files.every((file) => {
    if (file === "SOURCE.json") return true;
    const a = readFileSync(join(from, file));
    const b = readFileSync(join(TARGET, file));
    if (file === "index.html") return stripGate(b.toString("utf8")) === a.toString("utf8");
    return a.equals(b);
  });
  if (!same || stripGate(injectGate(html)) !== html) {
    console.error("写した ファイルが academy と ちがいます（足し物の ほかは 変えない）");
    process.exit(1);
  }

  const gameSource = JSON.parse(readFileSync(join(from, "SOURCE.json"), "utf8"));
  writeFileSync(
    join(TARGET, "SOURCE.json"),
    JSON.stringify(
      {
        ...gameSource,
        academy: {
          note: "scripts/sync_kuuki_yomi.mjs（IT Quest）が academy の public/tools/kuuki-yomi/ を そのまま 写した 版。",
          commit: git("log", "-1", "--format=%H", "--", SUB),
          head: git("rev-parse", "HEAD"),
          indexSha256,
          gate: `${GATE_FILE} と index.html の 1行（${GATE_TAG}）だけ 足した（ログインの 見張り）。`,
        },
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `写しました: ${from} → ${TARGET}（${files.length} ファイル。埋めた 絵 ${imageCount} 個は ぜんぶ 見た もの。見張りを 足した）`,
  );
}
