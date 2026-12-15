import { describe, expect, it } from "vitest";
import { migrateGame, useGame } from "@/lib/store";

/**
 * キャラクターの 顔は いつも アバターの 顔（tomy さん 2026-12-15「アバターはアバターの顔だけを出すようにしてください。」）。
 * 設定の「自分の 顔」（版6 の faceMode）は 消した。写真そのもの（hasPhoto）は 先生が 学生を 覚える ために 残す。
 */
describe("自分の 顔は アバターの 顔だけ", () => {
  const saved6 = () => ({
    profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: true, faceMode: "photo" },
    avatar: {},
    stages: {},
    words: {},
    foods: [],
    foodNotes: [],
    whys: [],
    wrapReports: {},
  });

  it("はじめの 保存に 顔の 選び方は 無い", () => {
    expect(useGame.getState().profile).not.toHaveProperty("faceMode");
  });

  it("版6 で 写真の 顔を 選んで いた 保存も、顔の 選び方を 捨てる。写真が ある ことは 残す", () => {
    const next = migrateGame(saved6(), 6) as unknown as { profile: Record<string, unknown> };
    expect(next.profile).not.toHaveProperty("faceMode");
    expect(next.profile.hasPhoto).toBe(true);
    expect(next.profile.name).toBe("ソク ピセット");
    expect(next.profile.nickname).toBe("ソク");
  });

  it("版5 の 保存（写真あり）も 読める。顔の 選び方は 足さない", () => {
    const old = {
      profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: true },
      avatar: {},
      stages: {},
    };
    const next = migrateGame(old, 5) as unknown as { profile: Record<string, unknown> };
    expect(next.profile).not.toHaveProperty("faceMode");
    expect(next.profile.hasPhoto).toBe(true);
  });

  it("版7 の 保存は そのまま", () => {
    const s = saved6();
    const { faceMode: _f, ...profile } = s.profile;
    expect(_f).toBe("photo");
    const next = migrateGame({ ...s, profile }, 7) as unknown as {
      profile: Record<string, unknown>;
    };
    expect(next.profile).toEqual(profile);
  });
});
