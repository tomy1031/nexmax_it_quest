/** 金額の 数（$11.00・１１ドル・11.0 など）を 読む。数が 無い・2つ 以上 あるときは null。 */
export function readAmount(text: string): number | null {
  const found = text.normalize("NFKC").match(/\d+(?:\.\d+)?/g);
  return found?.length === 1 ? Number(found[0]) : null;
}

/**
 * 直した 画面の 確認の 判定。qty は カートの 中で いちばん 大きい 数、total は 画面の 合計。
 * 数が 2に なる まで（＋を 押す まで）は、直ったか どうか 分からないので not-yet。
 */
export function judgeFixCheck(
  answer: string,
  qty: number,
  total: string,
): "ok" | "miss" | "not-yet" {
  if (qty < 2) return "not-yet";
  const said = readAmount(answer);
  const shown = readAmount(total);
  return said !== null && shown !== null && Math.abs(said - shown) < 0.005 ? "ok" : "miss";
}
