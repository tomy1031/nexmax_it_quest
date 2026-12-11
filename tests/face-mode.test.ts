import { describe, expect, it } from "vitest";
import { faceModeOf, migrateGame, useGame } from "@/lib/store";

/** 自分の 顔（はじめは アバター。設定で 写真の 顔。tomy さん 2026-12-10）。 */
describe("自分の 顔の 設定", () => {
  it("はじめは アバターの 顔", () => {
    expect(useGame.getState().profile.faceMode).toBe("avatar");
    expect(faceModeOf(useGame.getState().profile)).toBe("avatar");
  });

  it("写真の 顔は 写真が ある ときだけ。写真が 無ければ アバターの 顔", () => {
    expect(faceModeOf({ faceMode: "photo", hasPhoto: true })).toBe("photo");
    expect(faceModeOf({ faceMode: "photo", hasPhoto: false })).toBe("avatar");
    expect(faceModeOf({ faceMode: "avatar", hasPhoto: true })).toBe("avatar");
    expect(faceModeOf({ hasPhoto: true })).toBe("avatar");
  });

  it("setProfile で 写真の 顔に 変えられる", () => {
    useGame.getState().setProfile({ hasPhoto: true, faceMode: "photo" });
    expect(faceModeOf(useGame.getState().profile)).toBe("photo");
    useGame.getState().setProfile({ hasPhoto: false, faceMode: "avatar" });
    expect(faceModeOf(useGame.getState().profile)).toBe("avatar");
  });

  it("前の 保存（版5）は、写真が あっても アバターの 顔から はじまる", () => {
    const old = {
      profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: true },
      avatar: {},
      stages: {},
    };
    const next = migrateGame(old, 5) as { profile: { faceMode?: string; hasPhoto: boolean } };
    expect(next.profile.faceMode).toBe("avatar");
    expect(next.profile.hasPhoto).toBe(true);
  });

  it("版6 の 保存で 選んだ 写真の 顔は そのまま", () => {
    const saved = {
      profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: true, faceMode: "photo" },
      avatar: {},
      stages: {},
      words: {},
      foods: [],
      foodNotes: [],
      whys: [],
      wrapReports: {},
    };
    const next = migrateGame(saved, 6) as { profile: { faceMode?: string } };
    expect(next.profile.faceMode).toBe("photo");
  });
});
