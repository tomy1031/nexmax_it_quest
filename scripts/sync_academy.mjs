#!/usr/bin/env node
/**
 * academy（tomy1031/nexmax-academy）の まんがと 読みもの（記事）を、ネクストメイクライブラリに 写す
 * （docs/design/11_ネクストメイクライブラリ.md §3「写して使う。手で直さない」）。
 *
 *   node scripts/sync_academy.mjs <academy の フォルダ>
 *
 * - 写す先: content/library/manga/*.json・content/library/articles/*.json・content/library/index.json・
 *   content/library/SOURCE.json・public/library/img/...（画面に 出る 絵だけ。webp だけ）
 * - 何度 動かしても 同じ 結果に なる（写す先を 消してから 書く。並びは id の 順。時刻は academy の コミットの 時刻だけ）。
 * - academy の フォルダは 読むだけ（何も 書かない）。
 *
 * 写さない もの（理由は SOURCE.json の skipped に 残す）:
 * - 「タイ」という国名が 入った 教材（IT Quest の 必ず守るルール7。タイトル・タイプ などの カタカナ語は 別）
 * - ログインした 人だけに 見せる 置き場（gakushu・samples・slides・video・audio・wordtest・tools）の ファイル
 * - 実在の 人の 写真（reference.* など。webp の 絵だけを 写し、jpg・png は 写さない）
 * - academy だけの しくみが 要る ブロック（書きこみフォーム＝DB に 送る・画像の AI判定・動画・academy の 中の 教材への リンク）
 * - シナリオの 答えに あたる ページ（academy のルール6。作り終えた あとに だけ 見せる ページ）と、書きこみが 中心の ページ
 * - academy の ステージに 置かれて いない 記事（学習者に 出して いない もの）
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const academy = process.argv[2] ? resolve(process.argv[2]) : null;
if (!academy || !existsSync(join(academy, "content", "manga"))) {
  console.error(
    "使い方: node scripts/sync_academy.mjs <academy の フォルダ>（content/manga が ある 所）",
  );
  process.exit(1);
}

const OUT_CONTENT = join(ROOT, "content", "library");
const OUT_PUBLIC = join(ROOT, "public", "library");
/** 画面で 使う 絵の 場所の 頭（BASE_URL の あとに 付ける）。 */
const PUBLIC_PREFIX = "library";

/** 写して よい 絵の 置き場（academy の public/ の 下）。ほかは 写さない。 */
const ALLOWED_IMAGE_DIRS = [
  "/img/manga/",
  "/img/articles/",
  "/img/asakai/",
  "/img/hourensou/",
  "/img/kaihatsu/",
  "/img/youken/",
];
/** ログインした 人だけに 見せる 置き場・教材の 外の ファイル（写さない）。 */
const PRIVATE_DIRS = [
  "/gakushu/",
  "/samples/",
  "/slides/",
  "/video/",
  "/audio/",
  "/wordtest/",
  "/tools/",
  "/dictionary/",
];
/** 写真の 名前（人の 写真は 写さない）。 */
const PHOTO_NAME = /(^|\/)(reference|photo|face|selfie)[^/]*$/i;

/** 記事を まるごと 写さない もの（id → 理由）。 */
const SKIP_ARTICLES = {
  youken_kotae:
    "シナリオの 答え（要件定義書・デザインの 決まり）。academy では 作り終えた あとに だけ 開く ページ（academy のルール6）",
  youkenweb_doc:
    "シナリオの 答え（見積もり・決まった 要件）。academy では 会議の あとに だけ 開く ページ（academy のルール6）",
  youken2_doc:
    "シナリオの 答え（三人に 聞いて まとめる 要件定義書・予算・納期）。academy では 会議の あとに だけ 開く ページ（academy のルール6）",
  youken_doc: "書きこみフォームが 中心の ページ（フォームは DB に 送るので 写せない）",
  youken_design: "画像の AI判定と 先生の Miro ボードが 中心の ページ（academy の しくみが 要る）",
};

/** 「タイ」の 国名（カタカナ語の 一部は 別。lint_content.ts と 同じ 見方）。 */
const TAI = /(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/;

/** 外の サイトの うち、写さない もの（先生の ボード・社内の 文書など。公開リポジトリに 置かない）。 */
const PRIVATE_HOSTS = [
  "miro.com",
  "docs.google.com",
  "drive.google.com",
  "slack.com",
  "figma.com",
  "notion.so",
];

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const listJson = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();

// ── academy の 版 ──
function academyVersion() {
  try {
    const git = (...args) => execFileSync("git", args, { cwd: academy, encoding: "utf8" }).trim();
    return { commit: git("rev-parse", "HEAD"), date: git("log", "-1", "--format=%cI") };
  } catch {
    // git が 使えない ときは .git を 直に 読む（日付は 分からない）
    const head = readFileSync(join(academy, ".git", "HEAD"), "utf8").trim();
    if (!head.startsWith("ref: ")) return { commit: head, date: null };
    const ref = head.slice(5);
    const loose = join(academy, ".git", ref);
    if (existsSync(loose)) return { commit: readFileSync(loose, "utf8").trim(), date: null };
    const packed = readFileSync(join(academy, ".git", "packed-refs"), "utf8");
    const commit =
      packed
        .split("\n")
        .find((l) => l.endsWith(` ${ref}`))
        ?.split(" ")[0] ?? null;
    return { commit, date: null };
  }
}

// ── 読み方・ことば・人物・ステージ ──
const vocabWords = new Map();
for (const f of listJson(join(academy, "content", "vocab"))) {
  for (const w of readJson(join(academy, "content", "vocab", f)).words ?? [])
    vocabWords.set(w.id, w);
}
const characters = new Map();
for (const f of listJson(join(academy, "content", "characters"))) {
  const c = readJson(join(academy, "content", "characters", f));
  characters.set(c.id, c);
}
/** 記事・まんがが academy の どの ステージの 何番目に あるか（棚の 並びに 使う）。 */
const placed = new Map();
{
  const stages = listJson(join(academy, "content", "stages"))
    .map((f) => readJson(join(academy, "content", "stages", f)))
    .filter((s) => s.status === "published" && s.listed !== false)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  stages.forEach((s, si) =>
    (s.contents ?? []).forEach((c, ci) => {
      const key = `${c.type}:${c.ref}`;
      if (!placed.has(key))
        placed.set(key, { order: si * 100 + ci, stage: s.title, stageFurigana: s.furigana ?? [] });
    }),
  );
}

/** 読み方を 合わせる（同じ 字は あとが 勝つ）。並びは 安定させる。 */
function mergeFurigana(...sources) {
  const map = new Map();
  for (const src of sources) for (const [s, r] of src ?? []) if (s && r) map.set(s, r);
  return [...map.entries()];
}

/** ことば（正）を 記事・まんがの ことばカードの 形に する（academy の toVocabItem と 同じ）。 */
function vocabItem(w) {
  return {
    term: w.term,
    reading: w.reading,
    meaning: w.meaningJa,
    ...(w.englishTerm ? { en: w.englishTerm } : {}),
  };
}
/** 借りた ことばの 読み（academy の borrowedFurigana と 同じ。借り手が あとで 勝つ）。 */
function borrowedFurigana(words) {
  return [...words.map((w) => [w.term, w.reading]), ...words.flatMap((w) => w.furigana ?? [])];
}

// ── 絵 ──
const images = new Map(); // 元の 場所 → 写した 先（PUBLIC_PREFIX/...）
const skippedImages = [];
/** 絵を 写す 予定に 入れ、画面で 使う 場所を 返す。写せない 絵は null。 */
function takeImage(src, where) {
  if (!src) return null;
  const path = src.split("?")[0];
  const deny = (reason) => {
    skippedImages.push({ src: path, where, reason });
    return null;
  };
  if (PRIVATE_DIRS.some((d) => path.startsWith(d)))
    return deny("ログインした 人だけに 見せる 置き場");
  if (PHOTO_NAME.test(path)) return deny("人の 写真");
  if (!path.endsWith(".webp")) return deny("webp では ない（写真の おそれ・大きい）");
  if (
    !ALLOWED_IMAGE_DIRS.some((d) => path.startsWith(d)) &&
    !/^\/img\/characters\/[a-z0-9_-]+\/portrait\.webp$/.test(path)
  )
    return deny("写して よい 置き場の 外");
  if (!existsSync(join(academy, "public", path))) return deny("academy に ファイルが 無い");
  const out = `${PUBLIC_PREFIX}${path}`;
  images.set(path, out);
  return out;
}
/** 絵の わく（imageSlot）から 画面に 要る ものだけ 残す（prompt・refs は 生成の ための もの）。 */
function slot(s, where) {
  if (!s?.src) return undefined;
  const src = takeImage(s.src, where);
  return src ? { src } : undefined;
}

/** 文字列を ぜんぶ 集める（「タイ」の 見張り）。 */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

const skipped = [];
const skippedBlocks = [];

// ── まんが ──
const mangas = [];
for (const f of listJson(join(academy, "content", "manga"))) {
  const m = readJson(join(academy, "content", "manga", f));
  if (!placed.has(`manga:${m.id}`)) {
    skipped.push({ kind: "manga", id: m.id, reason: "academy の ステージに 置かれて いない" });
    continue;
  }
  const borrowed = (m.vocabIds ?? []).map((id) => vocabWords.get(id)).filter(Boolean);
  const imagesBefore = new Map(images);
  const out = {
    kind: "manga",
    id: m.id,
    format: m.format,
    title: m.title,
    description: m.description,
    speechInImage: m.speechInImage ?? false,
    characters: m.characters ?? [],
    furigana: mergeFurigana(borrowedFurigana(borrowed), m.furigana),
    vocab: m.vocab ?? borrowed.map(vocabItem),
    pages: m.pages.map((p, pi) => ({
      ...(p.title ? { title: p.title } : {}),
      ...(p.note ? { note: p.note } : {}),
      panels: p.panels.map((pa, ci) => ({
        size: pa.size ?? "normal",
        ...(slot(pa.image, `${m.id} p${pi + 1}c${ci + 1}`)
          ? { image: images.get(pa.image.src.split("?")[0]) }
          : {}),
        ...(pa.caption ? { caption: pa.caption } : {}),
        lines: pa.lines ?? [],
      })),
    })),
  };
  const bad = strings({ ...out, furigana: [] }).find((s) => TAI.test(s));
  if (bad) {
    // 予定に 入れた 絵も 取り消す
    for (const k of [...images.keys()]) if (!imagesBefore.has(k)) images.delete(k);
    skipped.push({
      kind: "manga",
      id: m.id,
      reason: `「タイ」という 国名が ある（「${bad.slice(0, 40)}」）`,
    });
    continue;
  }
  mangas.push(out);
}

// ── 記事 ──
/** academy の 記事・まんがの うち、ライブラリで 開ける もの（あとで 決まる）。 */
const articleSources = listJson(join(academy, "content", "articles")).map((f) =>
  readJson(join(academy, "content", "articles", f)),
);
const willSync = new Set([
  ...mangas.map((m) => `manga:${m.id}`),
  ...articleSources
    .filter((a) => !SKIP_ARTICLES[a.id] && placed.has(`article:${a.id}`))
    .map((a) => `article:${a.id}`),
]);

const articles = [];
for (const a of articleSources) {
  if (SKIP_ARTICLES[a.id]) {
    skipped.push({ kind: "article", id: a.id, reason: SKIP_ARTICLES[a.id] });
    continue;
  }
  if (!placed.has(`article:${a.id}`)) {
    skipped.push({
      kind: "article",
      id: a.id,
      reason: "academy の ステージに 置かれて いない（学習者に 出して いない）",
    });
    continue;
  }
  const imagesBefore = new Map(images);
  const borrowed = [];
  const extraReadings = [];
  const blocks = [];
  const drop = (i, kind, reason) => skippedBlocks.push({ id: a.id, block: i, kind, reason });
  a.blocks.forEach((b, i) => {
    const where = `${a.id} blocks[${i}]`;
    switch (b.kind) {
      case "heading":
      case "paragraph":
      case "callout":
      case "list":
      case "compare":
      case "banner":
        blocks.push(b);
        return;
      case "image": {
        const img = slot(b, where);
        if (!img) return drop(i, b.kind, "絵を 写せない");
        blocks.push({
          kind: "image",
          ...img,
          ...(b.caption ? { caption: b.caption } : {}),
          ...(b.size ? { size: b.size } : {}),
        });
        return;
      }
      case "steps":
        blocks.push({
          kind: "steps",
          items: b.items,
          ...(b.images
            ? { images: b.images.map((s, k) => slot(s, `${where}.images[${k}]`) ?? null) }
            : {}),
        });
        return;
      case "hero": {
        const { image, ...rest } = b;
        const img = slot(image, where);
        blocks.push({ ...rest, ...(img ? { image: img } : {}) });
        return;
      }
      case "cards":
        blocks.push({
          ...b,
          items: b.items.map((it, k) => {
            const { image, video, ...rest } = it;
            // 動画は 写さない（mp4・ログインの 内側）。押す 前の 絵（poster）が あれば 絵として 出す
            const img =
              slot(image, `${where}.items[${k}]`) ??
              (video?.poster
                ? slot({ src: video.poster }, `${where}.items[${k}].poster`)
                : undefined);
            if (video) drop(i, "cards.video", "動画は 写さない（mp4。絵だけ 出す）");
            return { ...rest, ...(img ? { image: img } : {}) };
          }),
        });
        return;
      case "missions":
        blocks.push({
          ...b,
          items: b.items.map((it, k) => {
            const { image, ...rest } = it;
            const img = slot(image, `${where}.items[${k}]`);
            return { ...rest, ...(img ? { image: img } : {}) };
          }),
        });
        return;
      case "vocab": {
        const words = (b.wordIds ?? []).map((id) => vocabWords.get(id)).filter(Boolean);
        borrowed.push(...words);
        const items = b.items ?? words.map(vocabItem);
        if (items.length === 0) return drop(i, b.kind, "ことばが 見つからない");
        blocks.push({ kind: "vocab", items });
        return;
      }
      case "characters": {
        const items = b.items
          .map((it) => {
            const c = characters.get(it.ref);
            if (!c) return null;
            if (c.reading && /[㐀-鿿々]/.test(c.name)) extraReadings.push([c.name, c.reading]);
            const portrait = c.portrait ? takeImage(c.portrait, `${where} ${c.id}`) : null;
            return {
              name: c.name,
              role: it.role,
              note: it.note,
              ...(portrait ? { image: portrait } : {}),
            };
          })
          .filter(Boolean);
        if (items.length === 0) return drop(i, b.kind, "人物カードが 見つからない");
        blocks.push({ kind: "characters", items });
        return;
      }
      case "extlink": {
        const host = new URL(b.url).hostname.replace(/^www\./, "");
        if (PRIVATE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)))
          return drop(i, b.kind, `先生・社内の ページ（${host}）は 公開しない`);
        blocks.push(b);
        return;
      }
      case "link": {
        const key = `${b.type}:${b.ref}`;
        if (!willSync.has(key))
          return drop(i, b.kind, `academy の 中の 教材（${key}）へ 行く リンク`);
        blocks.push({ kind: "link", to: `${b.type}/${b.ref}`, label: b.label });
        return;
      }
      case "video":
        return drop(i, b.kind, "動画は 写さない（mp4・YouTube。ログインの 内側の ファイル）");
      case "form":
        return drop(i, b.kind, "書きこみフォーム（academy の DB に 送る）");
      case "aiImageCheck":
        return drop(i, b.kind, "画像の AI判定（academy の AI の 窓口が 要る）");
      default:
        return drop(i, b.kind, "知らない ブロック");
    }
  });
  const out = {
    kind: "article",
    id: a.id,
    title: a.title,
    description: a.description,
    furigana: mergeFurigana(borrowedFurigana(borrowed), extraReadings, a.furigana),
    blocks,
  };
  const bad = strings({ ...out, furigana: [] }).find((s) => TAI.test(s));
  if (bad || blocks.length < 3) {
    for (const k of [...images.keys()]) if (!imagesBefore.has(k)) images.delete(k);
    skipped.push({
      kind: "article",
      id: a.id,
      reason: bad
        ? `「タイ」という 国名が ある（「${bad.slice(0, 40)}」）`
        : "写せる ブロックが ほとんど 無い",
    });
    continue;
  }
  articles.push(out);
}

// ── 書く ──
rmSync(join(OUT_CONTENT, "manga"), { recursive: true, force: true });
rmSync(join(OUT_CONTENT, "articles"), { recursive: true, force: true });
rmSync(OUT_PUBLIC, { recursive: true, force: true });
mkdirSync(join(OUT_CONTENT, "manga"), { recursive: true });
mkdirSync(join(OUT_CONTENT, "articles"), { recursive: true });

const write = (p, data) => writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`);
for (const m of mangas) write(join(OUT_CONTENT, "manga", `${m.id}.json`), m);
for (const a of articles) write(join(OUT_CONTENT, "articles", `${a.id}.json`), a);

let bytes = 0;
for (const [src, out] of [...images.entries()].sort()) {
  const to = join(ROOT, "public", out);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(academy, "public", src), to);
  bytes += statSync(to).size;
}

/** 棚に 出す 一覧（題・説明・表紙。中身は 開いた ときに 読む）。題と 説明に 要る 読みだけ 持つ。 */
function shelfReadings(c) {
  const text = `${c.title}${c.description}`;
  return c.furigana.filter(([s]) => text.includes(s));
}
const byPlace = (kind) => (x, y) =>
  placed.get(`${kind}:${x.id}`).order - placed.get(`${kind}:${y.id}`).order ||
  x.id.localeCompare(y.id);
const index = {
  $comment: "scripts/sync_academy.mjs が 作る。手で 直さない。",
  manga: [...mangas].sort(byPlace("manga")).map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    cover: m.pages[0]?.panels[0]?.image ?? null,
    panels: m.pages.reduce((n, p) => n + p.panels.length, 0),
    furigana: shelfReadings(m),
  })),
  articles: [...articles].sort(byPlace("article")).map((a) => {
    // 表紙: 表紙ブロックの 絵 → 記事の 中の いちばん 前の 絵（カード・てじゅんの 絵も 見る）
    const hero = a.blocks.find((b) => b.kind === "hero");
    const first = JSON.stringify(a.blocks).match(/"(?:src|image)":"(library\/img\/[^"]+)"/);
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      cover: hero?.image?.src ?? first?.[1] ?? null,
      furigana: shelfReadings(a),
    };
  }),
};
write(join(OUT_CONTENT, "index.json"), index);

const version = academyVersion();
write(join(OUT_CONTENT, "SOURCE.json"), {
  $comment:
    "academy（tomy1031/nexmax-academy）から scripts/sync_academy.mjs で 写した 版。中身を 直すときは academy で 直して 写し直す。",
  repository: "tomy1031/nexmax-academy",
  commit: version.commit,
  commitDate: version.date,
  manga: mangas.map((m) => m.id),
  articles: articles.map((a) => a.id),
  images: { count: images.size, bytes },
  skipped: skipped.sort((x, y) => `${x.kind}:${x.id}`.localeCompare(`${y.kind}:${y.id}`)),
  skippedBlocks,
  skippedImages: skippedImages
    .sort((x, y) => x.src.localeCompare(y.src) || x.where.localeCompare(y.where))
    .filter((x, i, all) => i === 0 || x.src !== all[i - 1].src || x.where !== all[i - 1].where),
});

// コミットの とき prettier が 整える ので、ここでも 同じ 形に 整えて おく（写し直しても 差が 出ない）
execFileSync(
  join(ROOT, "node_modules", ".bin", "prettier"),
  [
    "--write",
    "--log-level",
    "warn",
    OUT_CONTENT + "/manga",
    OUT_CONTENT + "/articles",
    join(OUT_CONTENT, "index.json"),
    join(OUT_CONTENT, "SOURCE.json"),
  ],
  { cwd: ROOT, stdio: "inherit" },
);

console.log(
  `まんが ${mangas.length}・記事 ${articles.length}・絵 ${images.size}枚（${(bytes / 1e6).toFixed(1)}MB）を 写しました。` +
    ` 写さなかった 教材 ${skipped.length}・ブロック ${skippedBlocks.length}・絵 ${skippedImages.length}。`,
);
