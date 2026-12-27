import { describe, expect, it } from "vitest";
import { checkDegree, checkSince, checkSymptom, SHINSATSU_FORM } from "@/lib/byoin-form";
import { FORMS } from "@/lib/forms";
import { allPassed, checkFields } from "@/lib/paper-form";

describe("病院の 診察の 答え（キーが 無い 人）", () => {
  it("症状は のどが 痛い ことと 熱の 両方", () => {
    expect(checkSymptom("のどが痛いです。熱があります。").ok).toBe(true);
    expect(checkSymptom("喉が 痛くて、37.8度 あります").ok).toBe(true);
    expect(checkSymptom("熱が あります")).toEqual({ ok: false, fix: "mform.e.nodo" });
    expect(checkSymptom("のどが 痛いです")).toEqual({ ok: false, fix: "mform.e.netsu" });
  });

  it("いつから・何度", () => {
    // 薬局の 朝（5日）から 始まって いるので、今日（7日）から 見て「おととい」
    expect(checkSince("おとといの朝から").ok).toBe(true);
    expect(checkSince("7月5日から").ok).toBe(true);
    expect(checkSince("7月５日の朝").ok).toBe(true);
    for (const s of ["7月15日から", "25日です", "十五日から", "12日前から", "いつからですか"])
      expect(checkSince(s), s).toEqual({ ok: false, fix: "mform.e.since" });
    expect(checkSince("昨日の夜から")).toEqual({ ok: false, fix: "mform.e.since" });
    expect(checkSince("今日から")).toEqual({ ok: false, fix: "mform.e.since" });
    expect(checkDegree("37.8度です").ok).toBe(true);
    expect(checkDegree("３７．８").ok).toBe(true);
    expect(checkDegree("37度8分").ok).toBe(true);
    expect(checkDegree("38度")).toEqual({ ok: false, fix: "sform.e.degree" });
  });

  it("全部 ○ なら 合格。台本の mode から 引ける", () => {
    const texts = {
      doushita: "のどが痛いです。熱があります。",
      itsu: "おとといの朝から",
      nando: "37.8度",
    };
    expect(allPassed(checkFields(SHINSATSU_FORM, texts))).toBe(true);
    const r = checkFields(SHINSATSU_FORM, { ...texts, itsu: "" });
    expect(r.itsu).toEqual({ ok: false, fix: "yform.e.empty" });
    expect(FORMS.shinsatsu).toBe(SHINSATSU_FORM);
  });
});
