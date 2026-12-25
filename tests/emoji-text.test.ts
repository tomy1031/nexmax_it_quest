import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmojiText } from "@/ui/EmojiPic";

const html = (text: string) => renderToStaticMarkup(createElement(EmojiText, { text }));
const pics = (text: string) => html(text).match(/class="emo /g)?.length ?? 0;

describe("文の 中の 絵文字を 絵に する", () => {
  it("1つ目の 絵文字も、うしろの 絵文字も 絵に なる", () => {
    expect(pics("✅")).toBe(1);
    expect(pics("💡 ヒントを 見る")).toBe(1);
    expect(pics("📍 駅から 🚃 で 🏢 へ")).toBe(3);
  });
  it("つなぎの 組は 1つの 絵。表に 無い 組と はだの 色は さわらない", () => {
    expect(pics("🧑‍💼 ヘンディさん")).toBe(1);
    expect(pics("🧑‍🚒")).toBe(0);
    expect(pics("👍🏽")).toBe(0);
  });
  it("字は 変わらない", () => {
    expect(html("📍 駅 🏢").replace(/<[^>]+>/g, "")).toBe("📍 駅 🏢");
  });
  it("字として 使う ✔ と、絵文字の 無い 文は そのまま", () => {
    expect(html("✔ 正解")).toBe("✔ 正解");
    expect(html("会社へ 行く")).toBe("会社へ 行く");
  });
});
