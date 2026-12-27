import whysJson from "@content/whys.json";
import type { Tip } from "@/content/schema";

/** 日本の なぜ？（content/whys.json。docs/design/07_好奇心と日本の生活.md §6）。 */
export const WHYS = whysJson.whys as Tip[];

export function whyById(id: string): Tip | undefined {
  return WHYS.find((w) => w.id === id);
}

/** 町の 場所（「ここは 神社です。」。id は basho- で 始まる。docs/design/12_日本の3D素材.md §7）。 */
export function isBasho(id: string): boolean {
  return id.startsWith("basho-");
}

/** 日本の なぜ？だけ（町の 場所を のぞく）。 */
export const NAZE = WHYS.filter((w) => !isBasho(w.id));
/** 町の 場所だけ。 */
export const BASHO = WHYS.filter((w) => isBasho(w.id));

/** 1つの ステージの 中だけに ある「なぜ？」。先生が その ステージを 隠すと 見つけられないので、数に 入れない。 */
const ONLY_IN: Readonly<Record<string, string>> = {
  "kyuryo-koza": "kyuryo",
  hikareru: "kyuryo",
  juminzei: "kyuryo",
};

/**
 * 「見つけた 数 / 全部」。今 ある 物だけ 数える（外した「なぜ？」は、前に 見つけて いても 数えない）。
 * 隠した ステージの 物は、もう 見つけた 人だけ 数に 入れる。
 */
export function whyCount(
  found: readonly string[],
  isHidden: (stage: string) => boolean = () => false,
): { found: number; all: number } {
  const seen = new Set(found);
  const list = WHYS.filter((w) => seen.has(w.id) || !ONLY_IN[w.id] || !isHidden(ONLY_IN[w.id]!));
  return { found: list.filter((w) => seen.has(w.id)).length, all: list.length };
}
