import { describe, expect, it } from "vitest";
import { speakText } from "@/lib/speak";

describe("speakText（声に わたす 文）", () => {
  it("分かち書きの 空白を 消す", () => {
    expect(speakText("まず、元気に あいさつしましょう。")).toBe("まず、元気にあいさつしましょう。");
  });
  it("読みまちがえやすい 駅の 名前を 読みに 置きかえる", () => {
    expect(speakText("本町で 乗りかえます。")).toBe("ほんまちで乗りかえます。");
    expect(speakText("阿波座駅に 着きました！")).toBe("あわざ駅に着きました！");
  });
  it("英字の 名前を カタカナの 読みに する", () => {
    expect(speakText("NMChatを 読みましょう。")).toBe("エヌエムチャットを読みましょう。");
  });
});
