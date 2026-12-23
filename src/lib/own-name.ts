import { normalizeJa } from "@/lib/voice-check";

/** 声の 聞きとりで 変わりやすい 音を そろえる（ソピア・ソフィア、ビ・ピ など）。 */
function nameSound(value: string): string {
  return (
    value
      // ふぃ・ゔぃ → ひ（小さい 母音と 1字に する。は行は 文字の 表で 3つ おきに 並ぶ）
      .replace(/[ふぷぶゔ]([ぁぃぅぇぉ])/g, (_, v: string) =>
        String.fromCharCode(0x306f + ((v.charCodeAt(0) - 0x3041) / 2) * 3),
      )
      .normalize("NFD")
      .replace(/[\u3099\u309a]/g, "")
      .replace(/[ぁぃぅぇぉっゃゅょ]/g, "")
  );
}

/** 文字の ちがいの 数（足す・消す・かえる）。 */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length]!;
}

/** 本人の 名前を 言ったか。名字だけ・名前だけでも よい。声の 聞きとりの 1字の ちがいは 許す。 */
export function saysOwnName(s: string, learnerName: string): boolean {
  const names = [learnerName, ...learnerName.split(/[\s\u3000・]+/)]
    .map(normalizeJa)
    .filter((n) => n.length >= 2);
  // 「〇〇の友だちです」は 本人では ない
  const ending =
    /^(?:です|だ|と?申|と?もう|と(?:言|い)い|という|入社|にゅうしゃ|今日|きょう|本日|ほんじつ|$)/;
  return names.some((name) => {
    const sound = nameSound(name);
    const slack = sound.length >= 3 ? 1 : 0;
    for (let from = 0; from < s.length; from += 1) {
      for (let size = name.length - 1; size <= name.length + 2; size += 1) {
        if (size < 1 || from + size > s.length || !ending.test(s.slice(from + size))) continue;
        const said = s.slice(from, from + size);
        if (said === name || editDistance(nameSound(said), sound) <= slack) return true;
      }
    }
    return false;
  });
}
