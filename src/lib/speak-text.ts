import speakJson from "../../content/speak.json";

/**
 * 声に わたす 文の 変換（分かち書きの 空白を 消し、読みまちがえやすい 言葉を 読みに 置きかえる）。
 *
 * 1回の 左から 右への 最長一致で 置きかえるため、
 * 「山本社長 → やまもとしゃちょう」や「改札 → かいさつ」の 中の 短い 語（「本社」「札」など）が
 * 誤って 当たって 文が 壊れる ことが ない。
 */

type ReadingPair = readonly [string, string];

const BASE_READINGS: ReadingPair[] = (speakJson.readings as [string, string][]).map(
  ([word, reading]) => [word.replace(/\s+/g, ""), reading],
);

let runtimeReadings: ReadingPair[] = [];
let compiledRegex: RegExp | null = null;
let compiledMap = new Map<string, string>();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function rebuildMatcher(): void {
  const map = new Map<string, string>();
  for (const [w, r] of BASE_READINGS) {
    if (w && r) map.set(w, r);
  }
  // 実行時に 決まる 読み（管理者が 設定した 先生の 名前など）は 後勝ちで 上書き
  for (const [w, r] of runtimeReadings) {
    const cleanW = w.replace(/\s+/g, "");
    const cleanR = r.replace(/\s+/g, "");
    if (cleanW && cleanR) map.set(cleanW, cleanR);
  }
  const keys = [...map.keys()].sort((a, b) => b.length - a.length);
  compiledMap = map;
  compiledRegex = keys.length > 0 ? new RegExp(keys.map(escapeRe).join("|"), "g") : null;
}

rebuildMatcher();

/** 実行時に 決まる 読み（先生の名前 など）を 声の 変換にも 反映する。 */
export function setRuntimeSpeakReadings(entries: readonly ReadingPair[]): void {
  const next = entries.filter(([w, r]) => w.trim() && r.trim());
  const same =
    next.length === runtimeReadings.length &&
    next.every((e, i) => e[0] === runtimeReadings[i]![0] && e[1] === runtimeReadings[i]![1]);
  if (same) return;
  runtimeReadings = next;
  rebuildMatcher();
}

/**
 * 分かち書きの 空白を 消し、読みまちがえやすい 語を 1回の 最長一致で 読みに 置きかえる。
 * 英単語どうしの 空白（例: "IT company"）は 読みやすく 残し、辞書に ある 英字句は 先に 置きかえる。
 */
export function speakText(text: string): string {
  // 日本語の 分かち書きの 空白を 取る（英数字どうしの 空白は まず 1つ 残してから 辞書を 当てる）
  let s = text
    .replace(/\s+/g, (m, offset: number, whole: string) => {
      const before = whole[offset - 1] ?? "";
      const after = whole[offset + m.length] ?? "";
      return /[A-Za-z0-9]/.test(before) && /[A-Za-z0-9]/.test(after) ? " " : "";
    })
    .trim();
  // スペース付き 英語フレーズ（"npm install"・"To Do"・"command not found"）も 確実に 当たるように
  const spaced = s.replace(/\s+/g, "");
  if (compiledRegex) {
    s = spaced.replace(compiledRegex, (hit) => compiledMap.get(hit) ?? hit);
  } else {
    s = spaced;
  }
  return s;
}
