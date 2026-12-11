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
  footOffset,
  glbFileOf,
  hexRgb,
  isGlassMaterial,
  recolorHit,
  jpCreditSection,
  keepName,
  moveOf,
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
async function retexture(doc, retex) {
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
  const stamp = JSON.stringify(a);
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
  // 法線・凹凸・金属の絵は使わない（JpProp が捨てる）ので、ここで外して小さくする
  for (const m of root.listMaterials()) {
    m.setNormalTexture(null);
    m.setOcclusionTexture(null);
    m.setMetallicRoughnessTexture(null);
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
  await retexture(doc, a.retex);
  unifyMaterials(doc);
  // 4) 同じ素材の形を1つにまとめ（描く回数を減らす。キットは小さい部品が何百もある）、小さくする
  await doc.transform(
    flatten(),
    joinPrims({ keepNamed: false }),
    dedup(),
    prune(),
    weld(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [a.tex, a.tex],
      quality: 80,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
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
