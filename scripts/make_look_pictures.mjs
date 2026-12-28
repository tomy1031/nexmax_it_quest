// 材質の 模様・遠くの 景色・3D の 中の 絵・画面の 絵を Codex（gpt-image）で 作る（docs/codex/材質と景色の絵.md）。
// 使い方: node scripts/make_look_pictures.mjs [--group 材質|景色|3Dの中の絵|画面の絵|アバター] [id ...]
//   id も group も 書かなければ、まだ 仮の 絵の 物 全部。
//   --list  一覧だけ 出す
//   --print 作らずに、頼む 文だけを 出す（Codex 以外の 道具に 貼る とき）
//   --webp  codex_out/look/<id>.png を、決まった 大きさ・場所に 置く（模様は 灰色に して 明るさと つなぎ目を そろえる）
//   --draft いま 置いて ある 絵を「仮の 絵」と しるす（Claude が 仮の 絵を 作り直した とき だけ）
//   --doc   docs/codex/材質と景色の絵.md の 表と 1まいずつの 指示を、一覧から 書き直す
// 頼む 物は tools/look_pictures/pictures.json。今 置いて ある 物が 仮の 絵（placeholder-sha256.json）なら「まだ 無い」。
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = "tools/look_pictures";
const OUT = "codex_out/look";
/** 作る とき 同時に 動かす 数。 */
const WORKERS = 5;

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const styleOf = (p) => readFileSync(`${SRC}/style-${p.kind}.txt`, "utf8").trim();

/** 切りぬく 所を ぬる 色（あとで すけさせる）。 */
const KEYS = { green: "#00FF00", magenta: "#FF00FF", black: "#000000" };
const sizeOf = (p) => p.gen.split("x").map(Number);

/** 作る 絵の うち、使う 所（まん中）の 大きさ。 */
export function usedArea(p) {
  const [gw, gh] = sizeOf(p);
  const k = Math.min(gw / p.w, gh / p.h);
  return [Math.round(p.w * k), Math.round(p.h * k)];
}

/** 画像生成に わたす 文の、形の 決まり（ます目・使う 所・つなぎ目・切りぬき）。 */
function layoutOf(p) {
  const [gw, gh] = sizeOf(p);
  const out = [];
  if (p.grid) {
    const [c, r] = p.grid.from;
    out.push(
      `Layout: the whole ${gw}x${gh} canvas is a strict grid of ${c} columns x ${r} rows of equal cells (${Math.round(gw / c)}x${Math.round(gh / r)} px each), numbered left to right, then top to bottom. Cells touch each other with no gaps, no lines, no frames. Each picture belongs to its own cell and never crosses into the next cell; keep its main subject in the central 80% of the cell.${p.grid.keep || (p.grid.count ?? c * r) < c * r ? ` Only cells 1 to ${p.grid.count} are used; leave the other cells empty and plain.` : ""}`,
    );
  } else if (p.kind !== "surface") {
    const [w, h] = usedArea(p);
    if (w < gw * 0.98)
      out.push(
        `Layout: only the central ${w} px of the width (full height) is used; the left and right rest is cut off. Compose everything important inside that central part and simply continue the background outside it. All percentages of the width mean this used part.`,
      );
    else if (h < gh * 0.98)
      out.push(
        `Layout: only the central horizontal band, ${h} px high (full width), is used; the rest above and below is cut off. Compose the whole scene inside that band and simply continue the background outside it. All percentages of the height mean this used band.`,
      );
    else out.push("Layout: the picture fills the whole canvas edge to edge.");
  }
  if (p.wrap === "both")
    out.push("It repeats: the left edge continues into the right edge, the top into the bottom.");
  else if (p.wrap && !p.grid)
    out.push("The left edge must continue seamlessly into the right edge.");
  if (p.key === "black")
    out.push(
      `Background: one solid flat pure black (${KEYS.black}) everywhere outside the clouds. Thin and soft cloud edges fade smoothly into the black. The clouds themselves are never darker than a light lavender grey. (The black becomes transparent later: the darker, the clearer.)`,
    );
  else if (p.key)
    out.push(
      `Cut-out: paint every place described as transparent in one solid flat pure ${p.key} (${KEYS[p.key]}) with clean crisp edges, no glow and no shadow on it, and never use that color anywhere else. (It will be cut out later.)`,
    );
  return out.join("\n");
}

/** 1まいの 絵の 指示（共通の 記述の あとに 続ける）。 */
export const bodyOf = (p) => [`Picture: ${p.prompt}`, layoutOf(p)].filter(Boolean).join("\n");

/** 画像生成に わたす 文。 */
export function promptFor(p) {
  return `image-gen-2（gpt-image）で絵を1枚生成してください。
出力: ${p.gen} PNG。保存先: ${OUT}/${p.id}.png （このファイルだけを作る。ほかのファイルは変えない）
${p.ref ? `参照画像: ${p.ref}（絵の調子・光${p.kind === "portrait" ? "・写す大きさを、これにそろえる。人は別の人" : "を、これにそろえる"}）\n` : ""}プロンプトは以下（英語のまま逐語で使う）:
${styleOf(p)}
${bodyOf(p)}`;
}

const DOC = "docs/codex/材質と景色の絵.md";
const DOC_MARK = "<!-- ここから 下は node scripts/make_look_pictures.mjs --doc が 書く -->";

/** 指示書の 後半（表・共通の 記述・1まいずつの 指示）。 */
function docBody(pictures) {
  const groups = [...new Set(pictures.map((p) => p.group))];
  const style = (kind) => styleOf({ kind });
  const cell = (t) => t.replaceAll("|", "／").replaceAll("\n", " ");
  const out = [];
  for (const g of groups) {
    const list = pictures.filter((p) => p.group === g);
    out.push(
      `### ${g}（${list.length}まい）\n`,
      "| 名前 | 何の絵か | 使う所 | 置く大きさ |",
      "| --- | --- | --- | --- |",
    );
    for (const p of list)
      out.push(
        `| \`${p.id}\` | ${cell(p.name)} | ${p.name === p.where ? "同じ" : cell(p.where)} | ${p.w}x${p.h}${p.key ? "・切りぬき" : ""} |`,
      );
    out.push("");
  }
  out.push(
    "## 共通の記述（材質の模様）\n",
    `\`\`\`text\n${style("surface")}\n\`\`\`\n`,
    "## 共通の記述（ほかの絵）\n",
    `\`\`\`text\n${style("art")}\n\`\`\`\n`,
    "## 共通の記述（人の顔。参照画像を1まい付ける）\n",
    `\`\`\`text\n${style("portrait")}\n\`\`\`\n`,
    "## 1まいずつの指示\n",
  );
  for (const p of pictures)
    out.push(
      `### ${p.id}\n`,
      `作る大きさ ${p.gen}・保存先 \`${OUT}/${p.id}.png\`${p.ref ? `・参照画像 \`${p.ref}\`` : ""}\n`,
      `\`\`\`text\n${bodyOf(p)}\n\`\`\`\n`,
    );
  return out.join("\n");
}

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * 灰色の 模様を そろえる: 平均を まん中の 灰色に、こさを 決まった 値に、はしを 反対がわと なじませる。
 * px は size×size の 明るさ（0〜255）。
 */
export function evenSurface(px, size, std) {
  const n = size * size;
  let a = Float64Array.from(px, (v) => v / 255);
  // つなぎ目: はしの 1/16 を、半分 ずらした 絵と まぜる
  const band = Math.round(size / 16);
  const half = size / 2;
  const mix = (get, at) => {
    const out = new Float64Array(n);
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        const d = at(x, y);
        const w = d >= band ? 0 : 1 - smooth(d / band);
        out[y * size + x] = a[y * size + x] * (1 - w) + get(x, y) * w;
      }
    a = out;
  };
  const jump = (line) => {
    let e = 0;
    for (let i = 0; i < size; i += 1) e += Math.abs(line(i));
    return e / size;
  };
  const edgeX = jump((y) => a[y * size] - a[y * size + size - 1]);
  const insideX = jump((y) => a[y * size + half] - a[y * size + half - 1]);
  if (edgeX > insideX * 1.6 + 0.01)
    mix(
      (x, y) => a[y * size + ((x + half) % size)],
      (x) => Math.min(x, size - 1 - x),
    );
  const edgeY = jump((x) => a[x] - a[(size - 1) * size + x]);
  const insideY = jump((x) => a[half * size + x] - a[(half - 1) * size + x]);
  if (edgeY > insideY * 1.6 + 0.01)
    mix(
      (x, y) => a[((y + half) % size) * size + x],
      (_, y) => Math.min(y, size - 1 - y),
    );
  const mean = a.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / n) || 1;
  return Uint8Array.from(a, (v) =>
    Math.round(Math.min(1, Math.max(0, 0.5 + ((v - mean) * std) / sd)) * 255),
  );
}

/**
 * 切りぬきの 色（赤むらさき・緑）で ぬった 所を すけさせる。rgba は w×h、1点 4つ。
 * 色の 近さで 地を 見つけ、ふちの 2点ぶんの、色が まざった 所も 消す（ふちに 赤むらさきが 残らない）。
 */
export function cutKey(rgba, w, h, key = "magenta") {
  const far = (i) =>
    key === "magenta"
      ? Math.hypot(255 - rgba[i], rgba[i + 1], 255 - rgba[i + 2])
      : Math.hypot(rgba[i], 255 - rgba[i + 1], rgba[i + 2]);
  const tint = (i) =>
    key === "magenta"
      ? Math.min(rgba[i], rgba[i + 2]) - rgba[i + 1]
      : rgba[i + 1] - Math.max(rgba[i], rgba[i + 2]);
  const back = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k += 1) back[k] = far(k * 4) < 110 ? 1 : 0;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const k = y * w + x;
      let cut = back[k] === 1;
      if (!cut && tint(k * 4) > 14)
        for (let dy = -2; dy <= 2 && !cut; dy += 1)
          for (let dx = -2; dx <= 2 && !cut; dx += 1) {
            const [u, v] = [x + dx, y + dy];
            cut = u >= 0 && v >= 0 && u < w && v < h && back[v * w + u] === 1;
          }
      if (cut) rgba.fill(0, k * 4, k * 4 + 4);
    }
  return rgba;
}

/** 黒い 地に かいた 雲を、ふちほど すける 雲に する（黒さが、そのまま すける 度合いに なる）。 */
export function cutBlack(rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const top = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
    const a = Math.min(1, Math.max(0, (top - 10) / 170));
    // 黒が まざって 暗く なった 色を、もとの 雲の 色に もどす
    for (let c = 0; c < 3; c += 1) rgba[i + c] = a ? Math.min(255, rgba[i + c] / a) : 255;
    rgba[i + 3] = Math.round(a * 255);
  }
  return rgba;
}

/**
 * 横に つながる 絵に する。parts は 左から 順の 絵（どれも (w+band)×h、1点 4つ）。
 * あまらせた 右の 帯を、次の 絵の 左はしに まぜる（さいごの 絵の 次は、はじめの 絵）。
 */
export function joinSides(parts, w, h, band) {
  const n = parts.length;
  const out = new Uint8Array(w * n * h * 4);
  const from = w + band;
  parts.forEach((own, i) => {
    const before = parts[(i + n - 1) % n];
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const t = x < band ? smooth((x + 0.5) / band) : 1;
        const a = (y * from + x) * 4;
        const b = (y * from + x + w) * 4;
        const to = (y * w * n + i * w + x) * 4;
        // すける 所の 色が まざらない ように、こさを かけて まぜる
        const [wa, wb] = [own[a + 3] * t, t < 1 ? before[b + 3] * (1 - t) : 0];
        const alpha = wa + wb;
        for (let c = 0; c < 3; c += 1)
          out[to + c] = alpha
            ? Math.round((own[a + c] * wa + (wb ? before[b + c] * wb : 0)) / alpha)
            : 0;
        out[to + 3] = Math.round(alpha);
      }
  });
  return out;
}

/** 上から fade（0〜1）の 所まで、上ほど すける ように する。 */
function fadeTop(rgba, w, h, fade) {
  for (let y = 0; y < h * fade; y += 1)
    for (let x = 0; x < w; x += 1) rgba[(y * w + x) * 4 + 3] *= smooth(y / (h * fade));
  return rgba;
}

/** 1点 4つの 生の 絵を sharp に わたす。 */
const rawOf = (width, height) => ({ raw: { width, height, channels: 4 } });

/** 作った PNG を 読む（切りぬきは、小さく する 前の 大きさで する。ふちが きれいに 残る）。 */
async function readMade(sharp, p) {
  const { data, info } = await sharp(`${OUT}/${p.id}.png`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (p.key === "black") cutBlack(data);
  else if (p.key) cutKey(data, info.width, info.height, p.key);
  return { data, w: info.width, h: info.height };
}

/** 作った ます目の i番目を 切り出して、tw×th に する（ふちを trim だけ 捨てる）。 */
const cellOf = (sharp, made, p, i, tw, th, trim) => {
  const [fc, fr] = p.grid.from;
  const [cw, ch] = [made.w / fc, made.h / fr];
  return sharp(made.data, rawOf(made.w, made.h))
    .extract({
      left: Math.round(((i % fc) + trim) * cw),
      top: Math.round((Math.floor(i / fc) + trim) * ch),
      width: Math.floor(cw * (1 - trim * 2)),
      height: Math.floor(ch * (1 - trim * 2)),
    })
    .resize(tw, th, { fit: "cover" });
};

/** ます目の 絵を 1つずつ 切り出し、置く ます目に ならべ直す（となりの 絵が はみ出して いても 入らない）。 */
async function regrid(sharp, made, p) {
  const [tc, tr] = p.grid.to;
  const count = p.grid.count ?? tc * tr;
  const parts = [];
  for (let i = 0; i < tc * tr; i += 1) {
    const [x, y] = [i % tc, Math.floor(i / tc)];
    const left = Math.round((x * p.w) / tc);
    const top = Math.round((y * p.h) / tr);
    const w = Math.round(((x + 1) * p.w) / tc) - left;
    const h = Math.round(((y + 1) * p.h) / tr) - top;
    if (i < count) {
      const input = await cellOf(sharp, made, p, i, w, h, 0.015).png().toBuffer();
      parts.push({ input, left, top });
    } else if (p.grid.keep) {
      // 光・湯気など、画像生成が にがてな ますは、今の 絵を 残す
      const input = await sharp(p.file)
        .extract({ left, top, width: w, height: h })
        .png()
        .toBuffer();
      parts.push({ input, left, top });
    }
  }
  const empty = {
    width: p.w,
    height: p.h,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  };
  return sharp({ create: empty }).composite(parts).raw().toBuffer();
}

/** 左右を つなぐ 絵（横に 切った 段も、1本に つなぐ）。 */
async function loop(sharp, made, p) {
  const n = p.grid ? p.grid.to[0] : 1;
  const w = p.w / n;
  const band = Math.round(w * 0.06);
  const parts = [];
  for (let i = 0; i < n; i += 1) {
    const one = p.grid
      ? cellOf(sharp, made, p, i, w + band, p.h, 0)
      : sharp(made.data, rawOf(made.w, made.h)).resize(w + band, p.h, { fit: "cover" });
    parts.push(await one.raw().toBuffer());
  }
  return joinSides(parts, w, p.h, band);
}

/** 上下と 左右を 入れかえる（たての つなぎ目も 同じ しくみで 直す）。 */
function turn(px, w, h) {
  const out = new Uint8Array(px.length);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      for (let c = 0; c < 4; c += 1) out[(x * h + y) * 4 + c] = px[(y * w + x) * 4 + c];
  return out;
}

async function place(p) {
  const sharp = (await import("sharp")).default;
  mkdirSync(dirname(p.file), { recursive: true });
  if (p.kind === "surface") {
    const { data, info } = await sharp(`${OUT}/${p.id}.png`)
      .resize(p.w, p.h, { fit: "cover" })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const one = data.filter((_, i) => i % info.channels === 0);
    await sharp(evenSurface(one, p.w, p.std), { raw: { width: p.w, height: p.h, channels: 1 } })
      .webp({ quality: 74, effort: 6 })
      .toFile(p.file);
    return;
  }
  const made = await readMade(sharp, p);
  let px;
  if (p.wrap === "both") {
    const band = Math.round(p.h * 0.06);
    const tall = await loop(sharp, made, { ...p, h: p.h + band });
    px = turn(joinSides([turn(tall, p.w, p.h + band)], p.h, p.w, band), p.h, p.w);
  } else if (p.wrap) px = await loop(sharp, made, p);
  else if (p.grid) px = await regrid(sharp, made, p);
  else
    px = await sharp(made.data, rawOf(made.w, made.h))
      .resize(p.w, p.h, { fit: "cover" })
      .raw()
      .toBuffer();
  if (p.fade) px = fadeTop(px, p.w, p.h, p.fade);
  const img = sharp(px, rawOf(p.w, p.h));
  await (p.key || p.fade ? img : img.removeAlpha())
    .webp({ quality: p.quality ?? 82, alphaQuality: 90, effort: 6 })
    .toFile(p.file);
}

function run(p) {
  return new Promise((resolve) => {
    const c = spawn(
      "codex",
      [
        "exec",
        "-m",
        "gpt-6.2-sol",
        "-c",
        "model_reasoning_effort=low",
        "-s",
        "workspace-write",
      ].concat(p.ref ? ["-i", p.ref] : [], ["--skip-git-repo-check", "-C", process.cwd(), "-"]),
      { stdio: ["pipe", "ignore", "ignore"] },
    );
    c.stdin.end(promptFor(p));
    c.on("close", () => {
      console.log(`${existsSync(`${OUT}/${p.id}.png`) ? "ok  " : "FAIL"} ${p.id}`);
      resolve();
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const g = args.indexOf("--group");
  const group = g >= 0 ? args.splice(g, 2)[1] : null;
  const ids = args.filter((a) => !a.startsWith("--"));
  const { pictures } = readJson(`${SRC}/pictures.json`);
  const marks = `${SRC}/placeholder-sha256.json`;
  const draft = existsSync(marks) ? readJson(marks).sha256 : {};
  const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
  const isDraft = (p) => !existsSync(p.file) || draft[p.id] === sha(p.file);
  if (args.includes("--doc")) {
    const head = readFileSync(DOC, "utf8").split(DOC_MARK)[0];
    writeFileSync(DOC, `${head}${DOC_MARK}\n\n${docBody(pictures)}`);
    execFileSync("npx", ["prettier", "--write", DOC], { stdio: "ignore" });
    console.log(`${DOC} を 書いた（${pictures.length} まい）`);
    return;
  }
  if (args.includes("--draft")) {
    const sha256 = Object.fromEntries(
      pictures.filter((p) => existsSync(p.file)).map((p) => [p.id, sha(p.file)]),
    );
    writeFileSync(
      `${SRC}/placeholder-sha256.json`,
      `${JSON.stringify({ $comment: "仮の 絵の しるし。絵を 差しかえると 変わるので、「まだ 無い 絵」が 分かる", sha256 }, null, 2)}\n`,
    );
    console.log(`仮の 絵 ${Object.keys(sha256).length} まい`);
    return;
  }
  const targets = pictures.filter((p) =>
    ids.length ? ids.includes(p.id) : (!group || p.group === group) && isDraft(p),
  );
  if (args.includes("--list")) {
    for (const p of targets) console.log(`${p.group}\t${p.id}\t${p.w}x${p.h}\t${p.name}`);
    console.log(`${targets.length} まい`);
  } else if (args.includes("--print")) {
    for (const p of targets) console.log(`### ${p.id}\n\n${promptFor(p)}\n`);
  } else if (args.includes("--webp")) {
    for (const p of targets) {
      if (!existsSync(`${OUT}/${p.id}.png`)) continue;
      await place(p);
      console.log(`webp ${p.id} → ${p.file}`);
    }
  } else {
    mkdirSync(OUT, { recursive: true });
    const queue = targets.filter((p) => !existsSync(`${OUT}/${p.id}.png`));
    console.log(
      `作る ${queue.length} まい（${targets.length - queue.length} まいは もう PNG が ある）`,
    );
    await Promise.all(
      Array.from({ length: WORKERS }, async () => {
        while (queue.length) await run(queue.shift());
      }),
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
