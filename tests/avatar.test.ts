import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR, type AvatarConfig, type HairStyle } from "../src/lib/store";
import { bagStyleOf, casualStyleOf, cheekOf, glassesStyleOf } from "../src/three/avatar-parts";
import {
  FREE_PRESETS,
  PRESET_THEMES,
  SUIT_PRESETS,
  buildRandomAvatar,
  presetPicture,
  recommendationsFor,
} from "../src/three/avatar-presets";
import fs from "node:fs";
import path from "node:path";

describe("アバター設定の 互換性と プリセット", () => {
  it("古い保存データ（glasses/bag/blush の boolean のみ）から 正しく形を 読み取る", () => {
    const legacyOn: AvatarConfig = {
      ...DEFAULT_AVATAR,
      glasses: true,
      glassesStyle: undefined,
      bag: true,
      bagStyle: undefined,
      blush: true,
      cheek: undefined,
      casualStyle: undefined,
    };
    expect(glassesStyleOf(legacyOn)).toBe("round");
    expect(bagStyleOf(legacyOn)).toBe("backpack");
    expect(cheekOf(legacyOn)).toBe("round");
    expect(casualStyleOf(legacyOn)).toBe("hoodie");

    const legacyOff: AvatarConfig = {
      ...DEFAULT_AVATAR,
      glasses: false,
      glassesStyle: undefined,
      bag: false,
      bagStyle: undefined,
      blush: false,
      cheek: undefined,
    };
    expect(glassesStyleOf(legacyOff)).toBe("none");
    expect(bagStyleOf(legacyOff)).toBe("none");
    expect(cheekOf(legacyOff)).toBe("none");
  });

  it("新しい詳細設定（glassesStyle/bagStyle/cheek）が 優先される", () => {
    const cfg: AvatarConfig = {
      ...DEFAULT_AVATAR,
      glasses: true,
      glassesStyle: "visor",
      bag: true,
      bagStyle: "wings",
      blush: true,
      cheek: "freckles",
      casualStyle: "cardigan",
    };
    expect(glassesStyleOf(cfg)).toBe("visor");
    expect(bagStyleOf(cfg)).toBe("wings");
    expect(cheekOf(cfg)).toBe("freckles");
    expect(casualStyleOf(cfg)).toBe("cardigan");
  });

  it("入社式モードの プリセットと おまかせは 必ずスーツ＋革ぐつになる", () => {
    for (const p of SUIT_PRESETS) {
      expect(p.patch.outfit).toBe("suit");
      expect(p.patch.shoeType).toBe("leather");
    }
    const styles: HairStyle[] = ["model", "bob", "twoblock", "longwave"];
    for (let i = 0; i < 10; i += 1) {
      const r = buildRandomAvatar("suit", styles);
      expect(r.outfit).toBe("suit");
      expect(r.shoeType).toBe("leather");
      expect(r.hat).toBe("none");
    }
    expect(FREE_PRESETS.length).toBeGreaterThanOrEqual(6);
  });
});

describe("おすすめの アバター（tomy さん 2026-12-24「バリエーションほしい」）", () => {
  const all = [...SUIT_PRESETS, ...FREE_PRESETS];
  const looked = all.filter((p) => p.patch.outfit !== "kigurumi");

  it("名前が 重ならず、どの テーマも 男女 どちらでも 4つ以上 えらべる", () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(30);
    for (const { id } of PRESET_THEMES)
      for (const figure of ["m", "f"] as const)
        expect(
          recommendationsFor(figure, false, id).length,
          `${id} ${figure}`,
        ).toBeGreaterThanOrEqual(4);
  });

  it("同じ 見た目が 無い（髪型と 服の 組み合わせが 全部 ちがう）", () => {
    const key = (p: (typeof all)[number]) =>
      [p.patch.outfit, p.patch.casualStyle, p.patch.hairStyle, p.patch.coat ?? p.patch.suit].join();
    expect(new Set(looked.map(key)).size).toBe(looked.length);
    const hair = looked.map((p) => p.patch.hairStyle);
    expect(new Set(hair).size).toBeGreaterThanOrEqual(24);
  });

  it("はだの 色は、明るい 色から こい 色まで かたよらない", () => {
    const skins = looked.flatMap((p) => (p.patch.skin ? [p.patch.skin] : []));
    expect(new Set(skins).size).toBeGreaterThanOrEqual(8);
    const bright = (hex: string) => parseInt(hex.slice(3, 5), 16);
    expect(skins.filter((s) => bright(s) >= 0xc9).length).toBeGreaterThanOrEqual(6);
    expect(skins.filter((s) => bright(s) < 0xb0).length).toBeGreaterThanOrEqual(6);
  });

  it("前の 小物が 残らない（ぼうし・めがね・かざり・かばんを 必ず 決める）", () => {
    for (const p of all)
      for (const k of ["hat", "glassesStyle", "accessory", "neckwear", "bagStyle"] as const)
        expect(p.patch[k], `${p.id} ${k}`).toBeDefined();
  });

  it("はじめの 4まいは 4つの テーマ・スーツの 日は スーツが 先", () => {
    expect(
      new Set(
        recommendationsFor("all")
          .slice(0, 4)
          .map((p) => p.theme),
      ).size,
    ).toBe(4);
    for (const p of recommendationsFor("all", true).slice(0, SUIT_PRESETS.length))
      expect(p.patch.outfit).toBe("suit");
  });

  it("カードの 絵が 1つずつ ある（npm run shots:avatar）", () => {
    for (const p of all)
      expect(fs.existsSync(path.resolve(__dirname, "../public", presetPicture(p.id))), p.id).toBe(
        true,
      );
  });
});
