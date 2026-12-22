// ことば・料理・「日本の なぜ？」・豆知識・地球儀の 看板の 絵を Codex（gpt-image）で 作る（docs/codex/まとめて作る.md）。
// 使い方: node scripts/make_word_pictures.mjs [--foods|--whys|--tips|--globe] [id ...]
//   id を 書かなければ、絵の まだ 無い 物 全部。
//   --foods 料理（tools/food_pictures/）・--whys 日本の なぜ？（tools/why_pictures/）・--tips 豆知識（tools/tip_pictures/）・--globe 地球儀の 看板（tools/globe_signs/signs.json）
//   --print 作らずに、頼む 文だけを 出す（Codex 以外の 道具に 貼る とき）
// できた PNG は codex_out/<種類>/<id>.png。目で 確かめてから --webp で public/img/ に 置く。
// --webp は データの 絵の 名前（words・foods の img、whys・tips の image）も 書く（地球儀の 看板は 同じ 名前で 上書き する だけ）。
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const KIND = args.includes("--foods")
  ? "foods"
  : args.includes("--whys")
    ? "whys"
    : args.includes("--tips")
      ? "tips"
      : args.includes("--globe")
        ? "globe"
        : "words";
const CONF = {
  words: { src: "tools/word_pictures", out: "codex_out/words", pub: "public/img/words" },
  foods: { src: "tools/food_pictures", out: "codex_out/foods", pub: "public/img/foods" },
  whys: { src: "tools/why_pictures", out: "codex_out/whys", pub: "public/img/tips" },
  tips: { src: "tools/tip_pictures", out: "codex_out/tips", pub: "public/img/tips" },
  globe: { src: "tools/globe_signs", out: "codex_out/globe", pub: "public/img/globe" },
}[KIND];
const { out: OUT, pub: PUB } = CONF;
const toWebp = args.includes("--webp");
const ids = args.filter((a) => !a.startsWith("--"));

/** 置く ファイルの 名前（id から）。 */
const pubName = (id) => (KIND === "whys" ? `why-${id}.webp` : KIND === "globe" ? id : `${id}.webp`);

// 地球儀の 看板: id は ファイル名。今 置いて ある 物が 仮の 画像（ハッシュが 一覧に ある）なら「まだ 無い」。
const globe =
  KIND === "globe" ? JSON.parse(readFileSync(`${CONF.src}/signs.json`, "utf8")).signs : [];
const placeholderSha =
  KIND === "globe"
    ? JSON.parse(readFileSync(`${CONF.src}/placeholder-sha256.json`, "utf8")).sha256
    : {};
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const isMissing = (id) => {
  const path = `${PUB}/${pubName(id)}`;
  if (!existsSync(path)) return true;
  return KIND === "globe" && placeholderSha[id] === sha(path);
};

const style = KIND === "globe" ? "" : readFileSync(`${CONF.src}/style.txt`, "utf8").trim();
const scenes =
  KIND === "globe"
    ? Object.fromEntries(globe.map((s) => [s.file, s]))
    : JSON.parse(readFileSync(`${CONF.src}/scenes.json`, "utf8"));
const targets = (ids.length ? ids : Object.keys(scenes).filter((k) => !k.startsWith("$"))).filter(
  (id) => ids.length || isMissing(id),
);
mkdirSync(OUT, { recursive: true });
mkdirSync(PUB, { recursive: true });

/** データの 絵の 名前を 書く（words・foods: img、whys・tips: image）。 */
function writeDataImage(done) {
  if (!done.length || KIND === "globe") return;
  const file = `content/${KIND}.json`;
  const data = JSON.parse(readFileSync(file, "utf8"));
  for (const item of data[KIND]) {
    if (!done.includes(item.id)) continue;
    if (KIND === "whys" || KIND === "tips") item.image = `/img/tips/${pubName(item.id)}`;
    else item.img = pubName(item.id);
  }
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  execFileSync("npx", ["prettier", "--write", file], { stdio: "ignore" });
  console.log(`${file} に 絵の 名前を ${done.length} 件 書いた`);
}

if (toWebp) {
  const done = [];
  for (const id of targets) {
    const png = `${OUT}/${id.replace(/\.webp$/, "")}.png`;
    if (!existsSync(png)) continue;
    const dest = `${PUB}/${pubName(id)}`;
    if (KIND === "globe") {
      // 決まった 大きさに 切る（まん中を 残す）。透明の 物は 透明の まま。
      const s = scenes[id];
      const sharp = (await import("sharp")).default;
      await sharp(png)
        .resize(s.w, s.h, { fit: "cover", position: "centre" })
        .webp({ quality: 85, alphaQuality: 100 })
        .toFile(dest);
    } else if (KIND === "tips") {
      // 豆知識の カードの 枠は 4:3
      const sharp = (await import("sharp")).default;
      await sharp(png)
        .resize(960, 720, { fit: "cover", position: "centre" })
        .webp({ quality: 82 })
        .toFile(dest);
    } else {
      execFileSync("cwebp", ["-quiet", "-q", "82", "-resize", "768", "768", png, "-o", dest]);
    }
    done.push(id);
    console.log(`webp ${id}`);
  }
  writeDataImage(done);
  process.exit(0);
}

function promptFor(id) {
  const base = id.replace(/\.webp$/, "");
  if (KIND === "globe") {
    const s = scenes[id];
    return `image-gen-2（gpt-image）で絵を1枚生成してください。
出力: ${s.gen} PNG${s.transparent ? "（背景は透明。アルファ付き）" : ""}。保存先: ${OUT}/${base}.png （このファイルだけを作る。ほかのファイルは変えない）
あとで ${s.w}x${s.h} に まん中を 切りぬく。
絵に入れる字（このとおり、一字も変えない。ほかの字・数字は入れない）: ${s.text}
プロンプトは以下（英語のまま逐語で使う）:
${s.prompt}
The Japanese text to draw exactly: ${s.text}`;
  }
  const [meaning, scene] = scenes[id];
  const label =
    KIND === "foods"
      ? "Dish"
      : KIND === "whys"
        ? "Japanese custom and its reason to show"
        : KIND === "tips"
          ? "Tip to show"
          : "Word meaning to show";
  return `image-gen-2（gpt-image）で絵を1枚生成してください。
出力: ${KIND === "tips" ? "1536x1024" : "1024x1024"} PNG。保存先: ${OUT}/${base}.png （このファイルだけを作る。ほかのファイルは変えない）
プロンプトは以下（英語のまま逐語で使う）:
${style}
${label}: ${meaning}
Scene: ${scene}`;
}

if (args.includes("--print")) {
  for (const id of targets) console.log(`### ${id}\n\n${promptFor(id)}\n`);
  process.exit(0);
}

function run(id) {
  const png = `${OUT}/${id.replace(/\.webp$/, "")}.png`;
  return new Promise((resolve) => {
    const p = spawn(
      "codex",
      [
        "exec",
        "-m",
        "gpt-6.2-sol",
        "-c",
        "model_reasoning_effort=low",
        "-s",
        "workspace-write",
        "--skip-git-repo-check",
        "-C",
        process.cwd(),
        "-",
      ],
      { stdio: ["pipe", "ignore", "ignore"] },
    );
    p.stdin.end(promptFor(id));
    p.on("close", () => {
      console.log(`${existsSync(png) ? "ok  " : "FAIL"} ${id}`);
      resolve();
    });
  });
}

const queue = targets.filter((id) => !existsSync(`${OUT}/${id.replace(/\.webp$/, "")}.png`));
console.log(
  `${KIND}: 作る ${queue.length} 件（${targets.length - queue.length} 件は もう PNG が ある）`,
);
const workers = Array.from({ length: 5 }, async () => {
  while (queue.length) await run(queue.shift());
});
await Promise.all(workers);
