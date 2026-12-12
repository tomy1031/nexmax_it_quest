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
