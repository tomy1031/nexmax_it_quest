#!/usr/bin/env node
/**
 * 日本の 3D 素材（Free Game 3D Assets・CC0）を取り寄せて、小さくしてから置く（npm run assets:fetch:jp）。
 * 設計は docs/design/12_日本の3D素材.md（§3・§4）。
 *
 * 1. assets-jp.json の slug ごとに、公開 API で素材の情報を読む。license が CC0-1.0 でなければ止まる。
 * 2. files の role=glb の download_url から取る（URL を自分で組み立てない）。大きさと sha256 を確かめる。
 *    元の GLB は .cache/fgu/<slug>.glb に置く（リポジトリに入れない）。1つずつ、1秒あけて取る。429 は待つ。
 * 3. pick に合うノードだけ残す → 足もとのまん中を原点に → dedup・prune・weld → 絵を WebP に → meshopt。
 *    public/models/jp/<file>.glb に書く。
 * 4. 大きさを測り、maxKB をこえたら失敗にする。最後に大きさ・寸法の表を出す。
 * 5. CREDITS.md（と public/credits.txt）の「Free Game 3D Assets」の節を書く。polyfork の節は残す。
 *
 * サイトの決まり: 一括ダウンロードとホットリンクは禁止。assets-jp.json にある素材だけを取る。
 *
 * --force      元の GLB も、できたファイルも、作り直す。
 * --list slug  キットの中の形（ノードの名前・寸法・三角形の数）を並べるだけ（pick を決めるため）。
 * --only 先頭   file がその先頭で始まる行だけを作る（例: --only food/。ほかの行の素材は取りに行かない）。
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Logger, NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  flatten,
  join as joinPrims,
  meshopt,
  prune,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import {
  atlasUv,
  cutBand,
  footOffset,
  glbFileOf,
  hexRgb,
  isGlassMaterial,
  recolorHit,
  jpCreditSection,
  keepName,
  moveOf,
  packAtlas,
  replaceJpSection,
  sizeTable,
} from "./jp_assets_lib.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const API = "https://3d-api.freegameui.net/v1/assets/model";
const CACHE = join(ROOT, ".cache/fgu");
const OUT = join(ROOT, "public/models/jp");
// 一般的な名前にする（個人の情報を入れない。python-urllib の名前は 403 になった）
const UA = "curl/8.5.0";
const force = process.argv.includes("--force");
/** 作り方の版（2: 絵を1枚にまとめる＝アトラス）。 */
const PIPELINE = 4;
const listAt = process.argv.indexOf("--list");
const onlyAt = process.argv.indexOf("--only");
const only = onlyAt > 0 ? process.argv[onlyAt + 1] : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastFetch = 0;

async function get(url, as = "buffer") {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    // 1つずつ、1秒あけて取る
    const wait = lastFetch + 1000 - Date.now();
    if (wait > 0) await sleep(wait);
    lastFetch = Date.now();
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" } });
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after") ?? "10");
      console.warn(`429: ${ra} 秒 待ってやり直す ${url}`);
      await sleep(ra * 1000);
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

/** 素材の情報（API）。取ったものは .cache に置き、次からはそれを使う。 */
async function metaOf(slug) {
  const path = join(CACHE, `${slug}.json`);
  if (!force && (await exists(path))) return JSON.parse(await readFile(path, "utf8"));
  const meta = await get(`${API}/${slug}`, "json");
  await mkdir(CACHE, { recursive: true });
  await writeFile(path, JSON.stringify(meta));
  return meta;
}

/** 元の GLB（ライセンス・大きさ・sha256 を確かめる）。 */
async function sourceOf(slug) {
  const meta = await metaOf(slug);
  const file = glbFileOf(meta);
  const path = join(CACHE, `${slug}.glb`);
  let buf = !force && (await exists(path)) ? await readFile(path) : null;
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  if (buf && (buf.length !== file.size || sha(buf) !== file.sha256)) buf = null;
  if (!buf) {
    console.log(`取得  ${slug} (${Math.round(file.size / 1024)} KiB)`);
    buf = await get(file.download_url);
    if (buf.length !== file.size) throw new Error(`大きさがちがう: ${slug}`);
    if (sha(buf) !== file.sha256) throw new Error(`sha256 がちがう: ${slug}`);
    await writeFile(path, buf);
  }
  return path;
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
  "meshopt.decoder": MeshoptDecoder,
});

/** シーンの中の「形の候補」（キットの中で横に並んだ物）。1つだけの入れ物は中を見る。 */
function candidates(scene) {
  let list = scene.listChildren();
  while (list.length === 1 && !list[0].getMesh() && list[0].listChildren().length > 0)
    list = list[0].listChildren();
  return list;
}

function tris(node) {
  let n = 0;
  node.traverse((c) => {
    const m = c.getMesh();
    if (!m) return;
    for (const p of m.listPrimitives()) {
      const idx = p.getIndices();
      n += (idx ? idx.getCount() : (p.getAttribute("POSITION")?.getCount() ?? 0)) / 3;
    }
  });
  return Math.round(n);
}

/**
 * 素材を まとめる。JpProp は法線・金属の絵を使わず、てかりも同じにするので、
 * 「同じ絵・同じ透け方・同じ光り方」の素材は同じ見た目になる。素材の色（baseColorFactor）は頂点の色（COLOR_0）に移す。
 * ガラスは1つの素材（名前 Glass・半透明）にする。
 */
function unifyMaterials(doc) {
  const root = doc.getRoot();
  const ids = new Map();
  const idOf = (t) => {
    if (!t) return "-";
    if (!ids.has(t)) ids.set(t, ids.size);
    return ids.get(t);
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  const merged = new Map();
  let glassMat = null;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const m = prim.getMaterial();
      if (!m) continue;
      const f = m.getBaseColorFactor();
      if (isGlassMaterial(m.getName(), f[3], m.getAlphaMode())) {
        if (!glassMat) {
          glassMat = doc
            .createMaterial("Glass")
            .setAlphaMode("BLEND")
            .setBaseColorFactor([0.8, 0.9, 0.95, 0.5]);
        }
        prim.setMaterial(glassMat);
        continue;
      }
      bakeColor(doc, prim, f);
      const key = [
        idOf(m.getBaseColorTexture()),
        m.getAlphaMode(),
        r2(f[3]),
        r2(m.getAlphaCutoff()),
        m.getDoubleSided(),
        idOf(m.getEmissiveTexture()),
        m.getEmissiveFactor().map(r2).join(","),
      ].join("|");
      let u = merged.get(key);
      if (!u) {
        u = doc
          .createMaterial(m.getName())
          .setBaseColorTexture(m.getBaseColorTexture())
          .setBaseColorFactor([1, 1, 1, f[3]])
          .setAlphaMode(m.getAlphaMode())
          .setAlphaCutoff(m.getAlphaCutoff())
          .setDoubleSided(m.getDoubleSided())
          .setEmissiveTexture(m.getEmissiveTexture())
          .setEmissiveFactor(m.getEmissiveFactor())
          .setRoughnessFactor(0.85)
          .setMetallicFactor(0);
        const bt = m.getBaseColorTextureInfo();
        const ut = u.getBaseColorTextureInfo();
        if (bt && ut) ut.setTexCoord(bt.getTexCoord());
        merged.set(key, u);
      }
      prim.setMaterial(u);
    }
  }
}

/** 素材の色（linear）を、頂点の色にかける。 */
function bakeColor(doc, prim, f) {
  const pos = prim.getAttribute("POSITION");
  if (!pos) return;
  const n = pos.getCount();
  const old = prim.getAttribute("COLOR_0");
  const arr = new Float32Array(n * 3);
  const el = [];
  for (let i = 0; i < n; i += 1) {
    let c = [1, 1, 1];
    if (old) c = old.getElement(i, el).slice(0, 3);
    arr[i * 3] = c[0] * f[0];
    arr[i * 3 + 1] = c[1] * f[1];
    arr[i * 3 + 2] = c[2] * f[2];
  }
  const buf = doc.getRoot().listBuffers()[0];
  const acc = doc.createAccessor().setType("VEC3").setArray(arr).setBuffer(buf);
  prim.setAttribute("COLOR_0", acc);
}

/**
 * 絵の色を置きかえる（retex: 絵の名前の一部 → [元の色, 新しい色] の並び）。
 * 例: コンビニの帯（オレンジと灰色）を、青と緑にする（本物の店に見えないように）。
 */
/**
 * 絵の色合いを変える（tint: 素材の名前の一部 → 色）。絵の明るさのむらは残し、平均が その色になるようにする。
 * 例: 看板建築の横と後ろの 灰色の なみ板を、パステルの色に ぬった なみ板にする（広く見えて さびしいので）。
 */
async function tintTextures(doc, tint) {
  if (!tint) return;
  const done = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    const hit = Object.entries(tint).find(([k]) => m.getName().includes(k));
    const t = m.getBaseColorTexture();
    if (!hit || !t || done.has(t)) continue;
    done.add(t);
    const { data, info } = await sharp(t.getImage())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const lum = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += lum(i);
    const mean = Math.max(1, sum / (data.length / 4));
    const to = hexRgb(hit[1]);
    for (let i = 0; i < data.length; i += 4) {
      const k = lum(i) / mean;
      for (let c = 0; c < 3; c += 1) data[i + c] = Math.min(255, Math.round(to[c] * k));
    }
    const png = await sharp(data, { raw: info }).png().toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType("image/png");
  }
}

async function retexture(doc, retex, fill) {
  // fill: 絵の名前の一部 → 色。絵を1色にぬる（字の入ったポスターなど。ふりがなの付けられない漢字・本物の店に見える字を消す）
  for (const t of doc.getRoot().listTextures()) {
    const hit = Object.entries(fill ?? {}).find(([k]) => t.getName().includes(k));
    if (!hit) continue;
    const [r, g, b] = hexRgb(hit[1]);
    const png = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r, g, b } },
    })
      .png()
      .toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType("image/png");
  }
  if (!retex) return;
  for (const t of doc.getRoot().listTextures()) {
    const rule = Object.entries(retex).find(([k]) => t.getName().includes(k));
    if (!rule) continue;
    const { data, info } = await sharp(t.getImage())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pairs = rule[1].map(([a, b]) => [hexRgb(a), hexRgb(b)]);
    for (let i = 0; i < data.length; i += 4) {
      for (const [from, to] of pairs) {
        if (recolorHit([data[i], data[i + 1], data[i + 2]], from)) {
          data[i] = to[0];
          data[i + 1] = to[1];
          data[i + 2] = to[2];
          break;
        }
      }
    }
    const png = await sharp(data, { raw: info }).png().toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType("image/png");
  }
}

/**
 * 絵の一部をぬる・青をほかの色にする（2026-12-12。コンビニの ATM）。
 * patch: 絵の名前の一部 → [[u0, v0, u1, v1, 色], …]（0〜1 の 割合。焼きこまれた漢字の 字を 消す）。
 * blueTo: 絵の名前の一部 → 色（青い 所＝青が 赤・緑より 40 以上 強い 画素を、明るさを 残して その色にする。
 * 実在の 店・銀行に 見える 青を 店の 色に 変える）。
 */
async function patchTextures(doc, patch, blueTo) {
  if (!patch && !blueTo) return;
  for (const t of doc.getRoot().listTextures()) {
    const rects = Object.entries(patch ?? {}).find(([k]) => t.getName().includes(k))?.[1];
    const blue = Object.entries(blueTo ?? {}).find(([k]) => t.getName().includes(k))?.[1];
    if (!rects && !blue) continue;
    const { data, info } = await sharp(t.getImage())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    if (blue) {
      const to = hexRgb(blue);
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (b - Math.max(r, g) < 40) continue;
        // ふつうの 青（明るさ 約 90）が ちょうど その色に なる
        const k = (0.299 * r + 0.587 * g + 0.114 * b) / 90;
        for (let c = 0; c < 3; c += 1) data[i + c] = Math.min(255, Math.round(to[c] * k));
      }
    }
    for (const [u0, v0, u1, v1, color] of rects ?? []) {
      const [r, g, b] = hexRgb(color);
      for (let y = Math.floor(v0 * h); y < Math.ceil(v1 * h); y += 1)
        for (let x = Math.floor(u0 * w); x < Math.ceil(u1 * w); x += 1) {
          const i = (y * w + x) * 4;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
        }
    }
    const png = await sharp(data, { raw: info }).png().toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType("image/png");
  }
}

/** アトラスの のりしろ（px）。 */
const PAD = 8;

/**
 * 絵を1枚にまとめる（アトラス）。ガラス・半透明の物のほかは、全部 1つの素材「JpAtlas」（切り抜きは「JpAtlasMask」）にする。
 * - 素材ごとの絵（無ければ白）を1枚の絵に並べ、形ごとに「絵の場所」を頂点の _ATLAS（左・上・幅・高さ）に持たせる。
 *   絵はくり返して貼られている（UV が 0〜1 をこえる）ので、JpProp の描き方が fract で場所の中に折りかえす。
 * - 光る素材は、光の色を頂点の _EMIT に持たせる（絵がある物は 絵の色 × 光の色）。
 * これで 1つの建物は「絵の素材 1つ ＋ ガラス 1つ」になり、描く回数が減る（docs/design/12_日本の3D素材.md §10）。
 */
async function atlasify(doc) {
  const root = doc.getRoot();
  const buf = root.listBuffers()[0];
  const groups = new Map(); // alphaMode|cutoff → [{prim, mat}]
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const m = prim.getMaterial();
      if (!m || m.getName() === "Glass" || m.getAlphaMode() === "BLEND") continue;
      const ti = m.getBaseColorTextureInfo();
      if (ti && ti.getTexCoord() !== 0) continue;
      if (m.getBaseColorTexture() && m.getExtension("KHR_texture_transform")) continue;
      const key = `${m.getAlphaMode()}|${m.getAlphaCutoff()}`;
      groups.set(key, [...(groups.get(key) ?? []), { prim, mat: m }]);
    }
  }
  if (groups.size === 0) return;
  // 1) 使う絵（白を1つ足す）
  const textures = [];
  const texOf = (m) => m.getBaseColorTexture() ?? m.getEmissiveTexture() ?? null;
  for (const list of groups.values())
    for (const { mat } of list) {
      const t = texOf(mat);
      if (t && !textures.includes(t)) textures.push(t);
    }
  const tiles = [];
  for (const t of textures) {
    const { data, info } = await sharp(t.getImage())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    tiles.push({ w: info.width, h: info.height, data, info });
  }
  const white = {
    w: 8,
    h: 8,
    data: Buffer.alloc(8 * 8 * 4, 255),
    info: { width: 8, height: 8, channels: 4 },
  };
  tiles.push(white);
  const { width, height, rects } = packAtlas(tiles, PAD);
  // 2) 絵を並べる（のりしろは、くり返しの写し）
  const parts = [];
  for (let i = 0; i < tiles.length; i += 1) {
    const t = tiles[i];
    const r = rects[i];
    const padded = await sharp(t.data, { raw: t.info })
      .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: "repeat" })
      .png()
      .toBuffer();
    parts.push({ input: padded, left: r.x - PAD, top: r.y - PAD });
  }
  const img = await sharp({
    create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .composite(parts)
    .webp({ quality: 80 })
    .toBuffer();
  const atlasTex = doc
    .createTexture("JpAtlas")
    .setImage(new Uint8Array(img))
    .setMimeType("image/webp");
  // 3) 形ごとに、絵の場所と光の色を頂点に持たせ、素材を1つにする
  for (const [key, list] of groups) {
    const [mode, cutoff] = key.split("|");
    const mat = doc
      .createMaterial(mode === "MASK" ? "JpAtlasMask" : "JpAtlas")
      .setBaseColorTexture(atlasTex)
      .setBaseColorFactor([1, 1, 1, 1])
      .setAlphaMode(mode)
      .setAlphaCutoff(Number(cutoff))
      .setDoubleSided(true)
      .setRoughnessFactor(0.85)
      .setMetallicFactor(0);
    mat.getBaseColorTextureInfo().setWrapS(33071).setWrapT(33071); // CLAMP_TO_EDGE（折りかえしは JpProp がする）
    for (const { prim, mat: m } of list) {
      const n = prim.getAttribute("POSITION").getCount();
      const t = texOf(m);
      const uvRect = atlasUv(rects[t ? textures.indexOf(t) : tiles.length - 1], width, height);
      const ef = m.getEmissiveFactor();
      const emit = ef[0] + ef[1] + ef[2] > 0 ? ef : [0, 0, 0];
      const atl = new Float32Array(n * 4);
      const em = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) {
        atl.set(uvRect, i * 4);
        em.set(emit, i * 3);
      }
      prim.setAttribute(
        "_ATLAS",
        doc.createAccessor().setType("VEC4").setArray(atl).setBuffer(buf),
      );
      prim.setAttribute("_EMIT", doc.createAccessor().setType("VEC3").setArray(em).setBuffer(buf));
      if (!prim.getAttribute("TEXCOORD_0") || !texOf(m))
        prim.setAttribute(
          "TEXCOORD_0",
          doc
            .createAccessor()
            .setType("VEC2")
            .setArray(new Float32Array(n * 2))
            .setBuffer(buf),
        );
      for (const s of prim.listSemantics())
        if (/^(TEXCOORD_[1-9]|COLOR_[1-9]|TANGENT)$/.test(s)) prim.setAttribute(s, null);
      if (!prim.getAttribute("COLOR_0")) bakeColor(doc, prim, [1, 1, 1, 1]);
      prim.setMaterial(mat);
    }
  }
}

/** 残した形の高さ lo〜hi を抜く（cutBand）。ノードは動かしていない物だけ（キットの形は原点のまま）。 */
function cutFloors(doc, nodes, [lo, hi]) {
  const done = new Set();
  const visit = (n) => {
    const t = n.getTranslation();
    const r = n.getRotation();
    const s = n.getScale();
    if (t[1] !== 0 || r[0] || r[1] || r[2] || s.some((v) => v !== 1))
      throw new Error(`cutY は 高さを動かした・回した ノードに 使えない: ${n.getName()}`);
    for (const p of n.getMesh()?.listPrimitives() ?? []) {
      const pos = p.getAttribute("POSITION");
      if (done.has(pos)) throw new Error(`cutY: 点を ほかの形と 共有している: ${n.getName()}`);
      done.add(pos);
      const uv = p.getAttribute("TEXCOORD_0");
      const pa = Array.from(pos.getArray());
      const ua = uv ? Array.from(uv.getArray()) : null;
      const old = p.getIndices();
      const idx = old ? Array.from(old.getArray()) : [...Array(pos.getCount()).keys()];
      const next = cutBand(pa, ua, idx, lo, hi);
      pos.setArray(new Float32Array(pa));
      if (uv) uv.setArray(new Float32Array(ua));
      const acc = doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(next));
      const buf = doc.getRoot().listBuffers()[0];
      if (buf) acc.setBuffer(buf);
      p.setIndices(acc);
    }
    n.listChildren().forEach(visit);
  };
  nodes.forEach(visit);
}

const dims = (b) => [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(2));

if (listAt > 0) {
  const slug = process.argv[listAt + 1];
  const doc = await io.read(await sourceOf(slug));
  const scene = doc.getRoot().listScenes()[0];
  console.log(`${slug}: 全体 ${dims(getBounds(scene)).join(" × ")} m`);
  // 名前の先頭（"_" まで）でまとめて出す（キットは「CVS_」「CVT_」のように形ごとに先頭がそろっている）
  const groups = new Map();
  for (const n of candidates(scene)) {
    const name = n.getName();
    const key = name.includes("_") ? name.slice(0, name.indexOf("_") + 1) : name;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  for (const [key, nodes] of groups) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let t = 0;
    for (const n of nodes) {
      const b = getBounds(n);
      for (let i = 0; i < 3; i += 1) {
        min[i] = Math.min(min[i], b.min[i]);
        max[i] = Math.max(max[i], b.max[i]);
      }
      t += tris(n);
    }
    console.log(
      `  ${key.padEnd(28)} ${String(nodes.length).padStart(3)}こ ${dims({ min, max }).join(" × ").padEnd(22)} 中心 x=${((min[0] + max[0]) / 2).toFixed(1)} z=${((min[2] + max[2]) / 2).toFixed(1)} y0=${min[1].toFixed(1)}  △${t}`,
    );
  }
  process.exit(0);
}

const manifest = JSON.parse(await readFile(join(ROOT, "assets-jp.json"), "utf8"));
const builtPath = join(CACHE, "built.json");
const built = JSON.parse(await readFile(builtPath, "utf8").catch(() => "{}"));
const rows = [];
let failed = false;

for (const a of manifest.models) {
  if (only && !a.file.startsWith(only)) continue;
  const out = join(OUT, `${a.file}.glb`);
  // 作り方を変えたら PIPELINE を上げる（できたファイルを作り直す。元の GLB は取り直さない）
  const stamp = JSON.stringify({ pipeline: PIPELINE, ...a });
  if (!force && built[a.file]?.stamp === stamp && (await exists(out))) {
    const kb = Math.round((await stat(out)).size / 1024);
    rows.push({ file: a.file, kb, size: built[a.file].size, maxKB: a.maxKB });
    continue;
  }
  const doc = await io.read(await sourceOf(a.slug));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  // 1) pick に合う形だけ残す
  const keep = [];
  for (const n of candidates(scene)) {
    if (keepName(n.getName(), a.pick, a.drop)) keep.push(n);
    else n.dispose();
  }
  // キットの中で離れて置かれた形を寄せる（例: アパートの端の形を、入口の形のとなりに動かす）
  for (const n of keep) {
    const mv = moveOf(n.getName(), a.move);
    if (!mv) continue;
    const t = n.getTranslation();
    n.setTranslation([t[0] + mv[0], t[1] + mv[1], t[2] + mv[2]]);
  }
  if (keep.length === 0) throw new Error(`pick に合う形が無い: ${a.file} (${a.pick})`);
  // 階を抜く（cutY。例: 5階建てのアパートの 4・5階を抜いて 3階建てにする）
  if (a.cutY) cutFloors(doc, keep, a.cutY);
  // 法線・凹凸・金属の絵は使わない（JpProp が捨てる）ので、ここで外して小さくする
  for (const m of root.listMaterials()) {
    m.setNormalTexture(null);
    m.setOcclusionTexture(null);
    m.setMetallicRoughnessTexture(null);
    // てかり・透過などの拡張（KHR_materials_*）も JpProp は使わない
    for (const ext of m.listExtensions()) m.setExtension(ext.extensionName, null);
  }
  // 2) 正面を +z に回し、足もとのまん中を原点にする
  const top = doc.createNode(a.file.split("/").pop());
  for (const n of [...scene.listChildren()]) {
    scene.removeChild(n);
    top.addChild(n);
  }
  scene.addChild(top);
  if (a.rotY) {
    const h = (a.rotY * Math.PI) / 180 / 2;
    top.setRotation([0, Math.sin(h), 0, Math.cos(h)]);
  }
  const b0 = getBounds(scene);
  top.setTranslation(footOffset(b0.min, b0.max));
  const size = dims(getBounds(scene));
  // 3) 素材をまとめる（色は頂点の色に移し、同じ絵の素材は1つにする）
  await retexture(doc, a.retex, a.fill);
  await patchTextures(doc, a.patch, a.blueTo);
  await tintTextures(doc, a.tint);
  unifyMaterials(doc);
  // 4) 絵を小さくして WebP にし、1枚にまとめる（アトラス。a.atlas が false の物は しない）
  await doc.transform(
    dedup(),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [a.tex, a.tex],
      quality: 80,
    }),
  );
  if (a.atlas !== false) await atlasify(doc);
  // 5) 同じ素材の形を1つにまとめ（描く回数を減らす。キットは小さい部品が何百もある）、小さくする
  await doc.transform(
    flatten(),
    joinPrims({ keepNamed: false }),
    dedup(),
    prune(),
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  // どこからも使われない絵（拡張が持っていた絵など）を捨てる
  for (const t of root.listTextures())
    if (!t.listParents().some((p) => p.propertyType === "Material")) t.dispose();
  await mkdir(dirname(out), { recursive: true });
  await io.write(out, doc);
  const kb = Math.round((await stat(out)).size / 1024);
  built[a.file] = { stamp, size };
  rows.push({ file: a.file, kb, size, maxKB: a.maxKB });
  console.log(`作成  ${a.file} ${kb} KB ${size.join(" × ")} m`);
}

await mkdir(CACHE, { recursive: true });
await writeFile(builtPath, JSON.stringify(built, null, 1));

for (const r of rows) {
  if (r.kb > r.maxKB) {
    console.error(`大きすぎる: ${r.file} ${r.kb} KB > ${r.maxKB} KB`);
    failed = true;
  }
}

// 5) CREDITS.md の節（polyfork の節は残す）
const section = jpCreditSection(manifest.models);
for (const p of [join(ROOT, "CREDITS.md"), join(ROOT, "public/credits.txt")]) {
  const old = await readFile(p, "utf8").catch(() => "");
  await writeFile(p, replaceJpSection(old, section));
}

console.log("");
console.log(sizeTable(rows));
if (failed) process.exit(1);
