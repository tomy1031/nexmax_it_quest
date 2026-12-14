/** 信頼の コップと 先生の パスワード（docs/design/16_社長の話.md）。 */
import { describe, expect, it } from "vitest";
import {
  applyTrust,
  initialTrust,
  showTrustIn,
  startTrust,
  TRUST_GAIN,
  TRUST_MAX,
} from "../src/lib/trust-cup-rules";
import {
  hashUnlockWord,
  isUnlockHash,
  matchesUnlockWord,
  normalizeUnlockWord,
  validUnlockWord,
} from "../src/lib/unlock-word";

describe("信頼の コップの 水", () => {
  it("コップが 出る 前は 水が 入らない", () => {
    expect(applyTrust(initialTrust, "a", 3).added).toBe(0);
  });
  it("空から 始まり、よい 行動と 100％で 水が ふえる", () => {
    let s = startTrust(initialTrust);
    expect(s.level).toBe(0);
    s = applyTrust(s, "pic", TRUST_GAIN.picture).state;
    s = applyTrust(s, "full", TRUST_GAIN.full).state;
    expect(s.level).toBe(TRUST_GAIN.picture + TRUST_GAIN.full);
  });
  it("同じ ことでは 2回 入らない", () => {
    const s1 = applyTrust(startTrust(initialTrust), "x", 2).state;
    const r = applyTrust(s1, "x", 2);
    expect(r.added).toBe(0);
    expect(r.state.level).toBe(2);
  });
  it("100 より 多くは 入らない", () => {
    const s = { ...startTrust(initialTrust), level: TRUST_MAX - 1 };
    const r = applyTrust(s, "y", 5);
    expect(r.state.level).toBe(TRUST_MAX);
    expect(r.added).toBe(1);
  });
  it("もう 出て いる コップは、もう 一度 出しても 空に ならない", () => {
    const s = { ...startTrust(initialTrust), level: 10 };
    expect(startTrust(s).level).toBe(10);
  });
  it("1週目の ステージだけで 出す", () => {
    expect(showTrustIn("stage1")).toBe(true);
    expect(showTrustIn(null)).toBe(false);
    expect(showTrustIn("no-such-stage")).toBe(false);
  });
});

describe("先生の パスワード", () => {
  it("全角・大文字・カタカナ・空白の ちがいは 同じに する", () => {
    expect(normalizeUnlockWord(" ＳａＫｕＲａ ")).toBe("sakura");
    expect(normalizeUnlockWord("サクラ")).toBe("さくら");
  });
  it("2字から 20字", () => {
    expect(validUnlockWord("a")).toBe(false);
    expect(validUnlockWord("ab")).toBe(true);
    expect(validUnlockWord("a".repeat(21))).toBe(false);
  });
  it("保存は ハッシュだけ・同じ 言葉なら 合う・ちがう 言葉は 合わない", async () => {
    const h = await hashUnlockWord("さくら");
    expect(isUnlockHash(h)).toBe(true);
    expect(h).not.toContain("さくら");
    expect(await matchesUnlockWord("サクラ", h)).toBe(true);
    expect(await matchesUnlockWord("もも", h)).toBe(false);
    expect(await matchesUnlockWord("さくら", "")).toBe(false);
  });
});
