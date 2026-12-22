import { describe, expect, it } from "vitest";
import {
  checkAllergy,
  checkBirth,
  checkDegree,
  checkMedicine,
  checkSince,
  checkSymptom,
  MONSHIN_FORM,
  SHINSATSU_FORM,
} from "@/lib/byoin-form";
import { FORMS } from "@/lib/forms";
import { allPassed, checkFields } from "@/lib/paper-form";

describe("病院の 問診票と 診察の 答え", () => {
  it("生年月日は 年・月・日の 3つ", () => {
    expect(checkBirth("2004年5月12日").ok).toBe(true);
    expect(checkBirth("2004/5/12").ok).toBe(true);
    expect(checkBirth("5月12日")).toEqual({ ok: false, fix: "mform.e.birth" });
    expect(checkBirth("2004年13月1日")).toEqual({ ok: false, fix: "mform.e.birth" });
    expect(checkBirth("")).toEqual({ ok: false, fix: "yform.e.empty" });
  });

  it("症状は のどが 痛い ことと 熱の 両方", () => {
    expect(checkSymptom("のどが痛いです。熱があります。").ok).toBe(true);
    expect(checkSymptom("喉が 痛くて、37.8度 あります").ok).toBe(true);
    expect(checkSymptom("熱が あります")).toEqual({ ok: false, fix: "mform.e.nodo" });
    expect(checkSymptom("のどが 痛いです")).toEqual({ ok: false, fix: "mform.e.netsu" });
  });

  it("いつから・アレルギー・薬・何度", () => {
    // 薬局の 朝（13日）から 始まって いるので、今日（15日）から 見て「おととい」
    expect(checkSince("おとといの朝から").ok).toBe(true);
    expect(checkSince("4月13日から").ok).toBe(true);
    expect(checkSince("昨日の夜から")).toEqual({ ok: false, fix: "mform.e.since" });
    expect(checkSince("今日から")).toEqual({ ok: false, fix: "mform.e.since" });
    expect(checkAllergy("えび").ok).toBe(true);
    expect(checkAllergy("なし")).toEqual({ ok: false, fix: "mform.e.allergy" });
    expect(checkMedicine("ネクマール").ok).toBe(true);
    expect(checkMedicine("なし")).toEqual({ ok: false, fix: "mform.e.medicine" });
    expect(checkDegree("37.8度です").ok).toBe(true);
    expect(checkDegree("３７．８").ok).toBe(true);
    expect(checkDegree("37度8分").ok).toBe(true);
    expect(checkDegree("38度")).toEqual({ ok: false, fix: "sform.e.degree" });
  });

  it("全部 ○ なら 合格。台本の mode から 引ける", () => {
    const texts = {
      kana: "ソク ピセット",
      birth: "2004年5月12日",
      symptom: "のどが痛いです。熱があります。",
      since: "おとといの朝から",
      allergy: "えび",
      medicine: "ネクマール",
    };
    expect(allPassed(checkFields(MONSHIN_FORM, texts))).toBe(true);
    const r = checkFields(MONSHIN_FORM, { ...texts, kana: "そく", allergy: "" });
    expect(r.kana).toEqual({ ok: false, fix: "yform.e.hira" });
    expect(r.allergy).toEqual({ ok: false, fix: "yform.e.empty" });
    // キーが 無い 人の 診察は、問診票で 書いた ことを 省いて 熱の 数字だけ
    const s = { nando: "37.8度" };
    expect(allPassed(checkFields(SHINSATSU_FORM, s))).toBe(true);
    expect(FORMS.monshin).toBe(MONSHIN_FORM);
    expect(FORMS.shinsatsu).toBe(SHINSATSU_FORM);
  });
});
