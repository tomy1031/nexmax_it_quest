import { ROMAJI_KEY } from "@/lib/text/romaji";

/**
 * 押された キーの ローマ字（a〜z・-・'）。
 * ふつうは key を 見る。IME が キーを 取った ときの "Process" や、英字の 無い 配列（クメール語など）の 字は、
 * 物理キーの code から 引く。
 */
export function romajiKeyOf(e: Pick<KeyboardEvent, "key" | "code">): string | null {
  const key = e.key.length === 1 ? e.key.toLowerCase() : "";
  if (ROMAJI_KEY.test(key)) return key;
  if (/^[\x20-\x7e]$/.test(key)) return null;
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  if (e.code === "Minus") return "-";
  return null;
}
