import { describe, expect, it } from "vitest";
import {
  checkAddress,
  checkCountry,
  checkForm,
  checkKana,
  checkName,
  formPassed,
} from "@/lib/yakusho-form";

describe("区役所の 申請書（転入届）の 判定", () => {
  it("名前は ローマ字", () => {
    expect(checkName("SOK PISETH").ok).toBe(true);
    expect(checkName("sok piseth").ok).toBe(true);
    expect(checkName("ソク ピセット")).toEqual({ ok: false, fix: "yform.e.romaji" });
    expect(checkName("  ")).toEqual({ ok: false, fix: "yform.e.empty" });
  });

  it("フリガナは カタカナ（ひらがなは 別の 直し方を 出す）", () => {
    expect(checkKana("ソク ピセット").ok).toBe(true);
    expect(checkKana("ソク・ピセット").ok).toBe(true);
    expect(checkKana("そく ぴせっと")).toEqual({ ok: false, fix: "yform.e.hira" });
    expect(checkKana("SOK")).toEqual({ ok: false, fix: "yform.e.kana" });
  });

  it("国籍・地域は 何か 書いて あれば よい", () => {
    expect(checkCountry("カンボジア").ok).toBe(true);
    expect(checkCountry("")).toEqual({ ok: false, fix: "yform.e.empty" });
  });

  it("住所は 大きい 所から（空白・全角の 数字・番地の 書き方は 問わない）", () => {
    expect(checkAddress("大阪市 ひまわり区 さくら町 2丁目 5-8 コーポ さくら 203").ok).toBe(true);
    expect(checkAddress("大阪市ひまわり区さくら町２丁目５－８コーポさくら２０３").ok).toBe(true);
    expect(checkAddress("大阪市ひまわり区さくら町2-5-8 コーポさくら 203").ok).toBe(true);
  });

  it("住所の 順番が 逆・足りない ときは 直し方が ちがう", () => {
    expect(checkAddress("203 コーポ さくら 2丁目 5-8 さくら町 ひまわり区 大阪市")).toEqual({
      ok: false,
      fix: "yform.e.order",
    });
    expect(checkAddress("大阪市 ひまわり区 さくら町")).toEqual({
      ok: false,
      fix: "yform.e.missing",
    });
  });

  it("全部 ○ なら 合格", () => {
    const r = checkForm({
      name: "SOK PISETH",
      kana: "ソク ピセット",
      country: "カンボジア",
      address: "大阪市 ひまわり区 さくら町 2丁目 5-8 コーポ さくら 203",
    });
    expect(formPassed(r)).toBe(true);
    expect(formPassed({ ...r, kana: { ok: false, fix: "yform.e.hira" } })).toBe(false);
  });
});
