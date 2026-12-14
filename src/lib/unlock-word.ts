/**
 * 先生の パスワード（docs/design/16_社長の話.md §4）。聞く 練習で 50％に 届かずに 止まって いる 学生を、
 * 先生が 先に 進める ための 1つの 言葉。先生（管理者）が 管理者の 画面で 決め、教室で 口で 伝える。
 *
 * DB（itquest_settings.listen_unlock）は だれでも 読めるので、言葉 そのものは 置かない。
 * 決まった 頭を 付けて SHA-256 に した 16進の 文字だけを 置き、学生の 端末で 同じ 計算を して くらべる。
 * 書き方の ちがい（全角・半角・カタカナ・ひらがな・大文字・空白）は 同じ 言葉と みなす。
 */

const SALT = "itquest-unlock:";

/** くらべる 形（NFKC・小文字・カタカナ→ひらがな・空白を 取る）。 */
export function normalizeUnlockWord(word: string): string {
  return word
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, "");
}

/** 決められる 言葉か（2〜20字）。 */
export function validUnlockWord(word: string): boolean {
  const n = [...normalizeUnlockWord(word)].length;
  return n >= 2 && n <= 20;
}

/** DB に 置く 形（64字の 16進）。 */
export async function hashUnlockWord(word: string): Promise<string> {
  const bytes = new TextEncoder().encode(SALT + normalizeUnlockWord(word));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 入れた 言葉が 先生の パスワードか（まだ 決まって いない ときは いつも ちがう）。 */
export async function matchesUnlockWord(word: string, savedHash: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(savedHash) || !validUnlockWord(word)) return false;
  return (await hashUnlockWord(word)) === savedHash;
}

export const isUnlockHash = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
