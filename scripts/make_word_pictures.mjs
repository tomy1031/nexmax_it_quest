// ことばの 絵を Codex（gpt-image）で 作る（docs/codex/word_pictures.md）。
// 使い方: node scripts/make_word_pictures.mjs [--foods] [id ...]   （id を 書かなければ、絵の まだ 無い 物 全部。--foods は 料理の 絵）
// 絵柄は tools/word_pictures/style.txt、場面は tools/word_pictures/scenes.json。
// できた PNG は codex_out/words/<id>.png。目で 確かめてから public/img/words/<id>.webp に する（--webp）。
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
// --foods: 料理の 絵（tools/food_pictures/ → codex_out/foods/ → public/img/foods/）
const foods = args.includes("--foods");
const SRC = foods ? "tools/food_pictures" : "tools/word_pictures";
const OUT = foods ? "codex_out/foods" : "codex_out/words";
const PUB = foods ? "public/img/foods" : "public/img/words";
const style = readFileSync(`${SRC}/style.txt`, "utf8").trim();
const scenes = JSON.parse(readFileSync(`${SRC}/scenes.json`, "utf8"));
const toWebp = args.includes("--webp");
const ids = args.filter((a) => !a.startsWith("--"));
const targets = (ids.length ? ids : Object.keys(scenes)).filter(
  (id) => ids.length || !existsSync(`${PUB}/${id}.webp`),
);
mkdirSync(OUT, { recursive: true });
mkdirSync(PUB, { recursive: true });

if (toWebp) {
  for (const id of targets) {
    const png = `${OUT}/${id}.png`;
    if (!existsSync(png)) continue;
    execFileSync("cwebp", [
      "-quiet",
      "-q",
      "82",
      "-resize",
      "768",
      "768",
      png,
      "-o",
      `${PUB}/${id}.webp`,
    ]);
    console.log(`webp ${id}`);
  }
  process.exit(0);
}

function run(id) {
  const [meaning, scene] = scenes[id];
  const prompt = `image-gen-2（gpt-image）で絵を1枚生成してください。
出力: 1024x1024 PNG。保存先: ${OUT}/${id}.png （このファイルだけを作る。ほかのファイルは変えない）
プロンプトは以下（英語のまま逐語で使う）:
${style}
${foods ? "Dish" : "Word meaning to show"}: ${meaning}
Scene: ${scene}`;
  return new Promise((resolve) => {
    const p = spawn(
      "codex",
      [
        "exec",
        "-m",
        "gpt-5.6-sol",
        "-s",
        "workspace-write",
        "--skip-git-repo-check",
        "-C",
        process.cwd(),
        "-",
      ],
      { stdio: ["pipe", "ignore", "ignore"] },
    );
    p.stdin.end(prompt);
    p.on("close", () => {
      console.log(`${existsSync(`${OUT}/${id}.png`) ? "ok  " : "FAIL"} ${id}`);
      resolve();
    });
  });
}

const queue = targets.filter((id) => !existsSync(`${OUT}/${id}.png`));
const workers = Array.from({ length: 5 }, async () => {
  while (queue.length) await run(queue.shift());
});
await Promise.all(workers);
