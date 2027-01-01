/**
 * 先輩が 貸して くれる まんが（panel "manga"。docs/design/24_レクチャーの時間.md §10）の 計算だけ。
 * - どこを 読むか・どの コマを 書くかは content/manga-kashi.json。絵と セリフは ライブラリの まんがを そのまま 使う。
 * - 判定は 先輩に 伝える 画面と 同じ 作り（src/lib/renraku.ts）。書いた 1つの 文を、どの 部分でも 見る。
 */
import { canAskAi } from "@/lib/test-mode";
import kashiJson from "@content/manga-kashi.json";
import type { MangaKashiItem, MangaRead } from "@/content/schema";
import type { Rect, Unit } from "@/app/library/manga-direction";
import { judgeRenraku, judgeRenrakuRule } from "@/lib/renraku";
import type { ShitsumonJudgeResult } from "@/lib/shitsumon";

export const MANGA_KASHI: readonly MangaKashiItem[] = (
  kashiJson as unknown as { items: MangaKashiItem[] }
).items;

export function kashiItem(id: string | undefined): MangaKashiItem | null {
  return MANGA_KASHI.find((x) => x.id === id) ?? null;
}

/** その まんがの 書く コマ（ライブラリの 読みおわりの 画面から 開く）。 */
export function kashiOf(mangaId: string): MangaKashiItem[] {
  return MANGA_KASHI.filter((x) => x.manga === mangaId);
}

/**
 * 読む 所だけに しぼる。units は まんが 全部の 並び（演出の 表は 全部の 番号で 引くので、先に しぼらない）。
 * cover: その ページで まだ 読まない コマを 紙で かくす（書く 前に 答えが 見えない ように）。
 */
export function lendUnits(
  units: readonly Unit[],
  refs: readonly MangaRead[],
  opts: { cover: boolean },
): Unit[] {
  return refs.flatMap((ref) => {
    const unit = units.find((u) => u.pageIndex === ref.page - 1);
    if (!unit) return [];
    const { frames, talk } = ref;
    if (!frames) return [{ ...unit, talk }];
    const beats = unit.beats.filter((b) => b.frame !== null && frames.includes(b.frame));
    const covered: Rect[] = opts.cover ? unit.frames.filter((_, i) => !frames.includes(i)) : [];
    return [{ ...unit, beats, covered, talk }];
  });
}

/** 書いた 文を 決まりで 見る（キーが 無くても 動く）。spoken は 声の 文字起こし（です・ます を 見ない）。 */
export function judgeKomaRule(
  item: MangaKashiItem,
  text: string,
  spoken = false,
): ShitsumonJudgeResult {
  const texts = Object.fromEntries(item.fields.map((f) => [f.id, text]));
  return judgeRenrakuRule(texts, item.fields, { spoken });
}

/** 決まりで 通った 文だけ、キーが あれば AI にも 意味を 見て もらう（つながらない ときは 決まりの まま）。 */
export async function judgeKoma(
  apiKey: string,
  item: MangaKashiItem,
  text: string,
  spoken = false,
  fetchImpl: typeof fetch = fetch,
): Promise<ShitsumonJudgeResult> {
  const rule = judgeKomaRule(item, text, spoken);
  if (!rule.passed || !canAskAi(apiKey)) return rule;
  const texts = Object.fromEntries(item.fields.map((f) => [f.id, text]));
  // 1つの 文を 1回だけ わたす 形（spoken の 形）で たずねる
  return judgeRenraku(apiKey, item.context, item.fields, texts, { spoken: true }, fetchImpl);
}

/** 紙の 中に 入る 字の 大きさ（コマの はばに 対する %）。ふりがなの 分も 高さに 入れる。 */
export function komaFontSize(text: string, area: Rect, aspect: number): number {
  const w = area[2] * 100;
  const h = (area[3] * 100) / aspect;
  let size = 5.4;
  while (size > 1.6) {
    const perLine = Math.max(1, Math.floor(w / size));
    const lines = text
      .split("\n")
      .reduce((sum, l) => sum + Math.max(1, Math.ceil(([...l].length * 1.08) / perLine)), 0);
    if (lines * size * 1.75 <= h) break;
    size -= 0.2;
  }
  return Math.round(size * 10) / 10;
}
