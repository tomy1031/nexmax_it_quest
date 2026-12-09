/**
 * 電車が おくれる 連絡（雨の 朝）が 書けているか。学生に 有利に 見る。
 * おくれる ことと、何分 おくれるか（数字＋分）の 2つが 要る。足りない ほうを 返す。
 */
export function delayReportCheck(text: string): "ok" | "late" | "minutes" {
  const s = text.replace(/\s/g, "");
  if (!/おく|遅|オク|delay|late/i.test(s)) return "late";
  if (!/([0-9０-９]|[一二三四五六七八九十])+(分|ふん|ぷん|min)/i.test(s)) return "minutes";
  return "ok";
}
