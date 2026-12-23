import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * ステージ選択の 札と「きょうの 流れ」の 絵が、本当に ある こと。
 * 絵の 名前だけ 書いて ファイルが 無いと、画面に こわれた 絵の 印が 出る（出張・台風・年末調整・経費で あった）。
 */
it("ステージ選択で 使う 絵（public/img/ui/flow）は 全部 ある", () => {
  const src = readFileSync("src/app/StageSelect.tsx", "utf8");
  const block = src.slice(src.indexOf("public/img/ui/flow/*.webp"));
  const icons = [
    ...block.slice(0, block.indexOf("\n};")).matchAll(/^ {2}[\w"-]+: "([\w-]+)",$/gm),
    ...src.matchAll(/\{ img: "([\w-]+)"/g),
  ].map((m) => m[1]!);
  expect(icons.length).toBeGreaterThan(100);
  const missing = [...new Set(icons)].filter((i) => !existsSync(`public/img/ui/flow/${i}.webp`));
  expect(missing).toEqual([]);
});
