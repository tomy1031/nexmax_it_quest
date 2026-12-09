import { describe, expect, it } from "vitest";
import { formOf, FORMS } from "@/lib/forms";
import { checkPurpose, checkTel, checkWork, KOZA_FORM, pinProblem } from "@/lib/ginko-form";
import { allPassed, checkFields } from "@/lib/paper-form";

describe("銀行の 口座開設の 申込書", () => {
  it("電話番号は 0から 始まる 10けたか 11けた（ハイフン・全角は 問わない）", () => {
    expect(checkTel("090-0000-1234").ok).toBe(true);
    expect(checkTel("０９０００００１２３４").ok).toBe(true);
    expect(checkTel("06-1234-5678").ok).toBe(true);
    expect(checkTel("1234")).toEqual({ ok: false, fix: "kform.e.tel" });
    expect(checkTel("")).toEqual({ ok: false, fix: "yform.e.empty" });
  });

  it("勤務先は 会社の 名前（株式会社 は 無くても よい）", () => {
    expect(checkWork("株式会社 ネクストメイク").ok).toBe(true);
    expect(checkWork("ネクストメイク").ok).toBe(true);
    expect(checkWork("Nextmake").ok).toBe(true);
    expect(checkWork("会社")).toEqual({ ok: false, fix: "kform.e.work" });
  });

  it("取引の 目的は 給与（給料）の 受け取り", () => {
    expect(checkPurpose("給与の 受け取り").ok).toBe(true);
    expect(checkPurpose("給料を もらう").ok).toBe(true);
    expect(checkPurpose("ちょきん")).toEqual({ ok: false, fix: "kform.e.purpose" });
  });

  it("全部 ○ なら 合格。欄ごとに 直す こと 1つ", () => {
    const texts = {
      name: "SOK PISETH",
      kana: "ソク ピセット",
      address: "大阪市ひまわり区さくら町2丁目5-8 コーポさくら203",
      tel: "090-0000-1234",
      work: "株式会社 ネクストメイク",
      purpose: "給与の 受け取り",
    };
    expect(allPassed(checkFields(KOZA_FORM, texts))).toBe(true);
    const r = checkFields(KOZA_FORM, { ...texts, kana: "そく", purpose: "" });
    expect(r.kana).toEqual({ ok: false, fix: "yform.e.hira" });
    expect(r.purpose).toEqual({ ok: false, fix: "yform.e.empty" });
    expect(r.name!.ok).toBe(true);
    expect(allPassed(r)).toBe(false);
  });

  it("mode で 申込書を 選ぶ（無い ときは 転入届）", () => {
    expect(formOf("koza")).toBe(KOZA_FORM);
    expect(formOf(undefined)).toBe(FORMS.tennyu);
    expect(formOf("tennyu").fields.map((f) => f.id)).toEqual([
      "name",
      "kana",
      "country",
      "address",
    ]);
  });
});

describe("暗証番号の 決まり", () => {
  it("同じ 数字だけ・続いた 数字は だめ", () => {
    expect(pinProblem("1111")).toBe("same");
    expect(pinProblem("1234")).toBe("seq");
    expect(pinProblem("4321")).toBe("seq");
    expect(pinProblem("8901")).toBe("seq");
    expect(pinProblem("7395")).toBeNull();
    expect(pinProblem("2580")).toBeNull();
  });
});
