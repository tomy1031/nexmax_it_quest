import whysJson from "@content/whys.json";
import type { Tip } from "@/content/schema";

/** 日本の なぜ？（content/whys.json。docs/design/07_好奇心と日本の生活.md §6）。 */
export const WHYS = whysJson.whys as Tip[];

export function whyById(id: string): Tip | undefined {
  return WHYS.find((w) => w.id === id);
}
