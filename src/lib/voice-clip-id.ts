/**
 * 作り置きの 声の id。「だれの 声で・何と 読むか」だけで 決まる（セリフを 直すと id も 変わるので、
 * 古い 声が まちがって 鳴る ことは ない）。アプリと scripts/voice/ の 両方が 使う。
 * 計算は cyrb53（53ビット。数千の 文で 重なる 心配は ない）。
 */
export function voiceClipId(geminiVoice: string, spoken: string): string {
  const s = `${geminiVoice}::${spoken}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}
