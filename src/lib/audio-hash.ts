/**
 * 事前生成した 音声ファイル（public/audio/<voice>/<hash>.mp3）の 鍵と 目録。
 *
 * - 鍵は 話者の 声の 名前（geminiVoice）と 読み上げ用の 文（speakText の 結果）から
 *   決定的な 64ビットの ハッシュ（16文字の 16進数）を 作る。ブラウザでも Node でも 同じ 値に なる。
 * - public/audio/manifest.json に 入っている 鍵は、ボタンを押した 瞬間に 静的ファイルを すぐ 再生できる
 *   （Gemini API キー不要・待ち時間なし）。
 * - 目録に 無い 文（ユーザーの 名前入りなど）は、これまでどおり その場で 再生に 切りかわる。
 */

/** 2つの 32ビット FNV-1a ハッシュを つなげた 16桁の 16進数（同期的・衝突しにくい）。 */
export function hashSpeakKey(voice: string, spoken: string): string {
  const input = `${voice}::${spoken}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${p1}${p2}`;
}

/** 音声ファイルの 識別キー（"<voice>/<hash16>"）。 */
export function audioEntryKey(voice: string, spoken: string): string {
  return `${voice}/${hashSpeakKey(voice, spoken)}`;
}

let manifestSet: Set<string> | null = null;
let manifestPromise: Promise<Set<string>> | null = null;

/** public/audio/manifest.json を 1回だけ 読みこむ（失敗時は 空の 集合）。 */
export function loadAudioManifest(baseUrl: string): Promise<Set<string>> {
  if (manifestSet) return Promise.resolve(manifestSet);
  if (manifestPromise) return manifestPromise;
  if (typeof fetch !== "function") {
    manifestSet = new Set();
    return Promise.resolve(manifestSet);
  }
  manifestPromise = fetch(`${baseUrl}audio/manifest.json`)
    .then(async (res) => {
      if (!res.ok) return new Set<string>();
      const list = (await res.json()) as unknown;
      return Array.isArray(list)
        ? new Set(list.filter((x): x is string => typeof x === "string"))
        : new Set<string>();
    })
    .catch(() => new Set<string>())
    .then((set) => {
      manifestSet = set;
      return set;
    });
  return manifestPromise;
}

/** すでに 読みこみ済みの 目録に 1件でも 音声が あるか。 */
export function hasLoadedPrebuiltAudio(): boolean {
  return (manifestSet?.size ?? 0) > 0;
}

/** 事前生成ファイルが あれば URL を 返す（無ければ null）。 */
export async function prebuiltAudioUrl(
  baseUrl: string,
  voice: string,
  spoken: string,
): Promise<string | null> {
  const set = await loadAudioManifest(baseUrl);
  const key = audioEntryKey(voice, spoken);
  return set.has(key) ? `${baseUrl}audio/${key}.mp3` : null;
}

/** テスト用: キャッシュされた 目録を リセットする。 */
export function _resetAudioManifestForTest(): void {
  manifestSet = null;
  manifestPromise = null;
}
