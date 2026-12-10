import grammarJson from "@content/grammar.json";
import type { GrammarEntry, JlptLevel } from "@/content/schema";

/** N4 以上の 文法ノート（content/grammar.json）。 */
export const GRAMMAR: readonly GrammarEntry[] = (
  grammarJson as unknown as { items: GrammarEntry[] }
).items;

/** JLPT レベルごとの バッジ色（濃い 地＋白文字。AGENTS.md ルール2）。 */
export function jlptBadgeColor(level: JlptLevel): string {
  switch (level) {
    case "N5":
      return "bg-[#1f8a5e]";
    case "N4":
      return "bg-[#1b74bc]";
    case "N3":
      return "bg-[#b06212]";
    case "N2":
      return "bg-[#b83b5e]";
    case "N1":
      return "bg-[#6b42ad]";
  }
}

/** ことばの カテゴリ色（IT用語／ビジネス用語／日本の生活）。 */
export function kindBadgeColor(kind: "it" | "work" | "life"): string {
  switch (kind) {
    case "it":
      return "bg-[#2563a6]";
    case "work":
      return "bg-[#7f5318]";
    case "life":
      return "bg-[#1f7d64]";
  }
}

export function kindIcon(kind: "it" | "work" | "life"): string {
  switch (kind) {
    case "it":
      return "💻";
    case "work":
      return "💼";
    case "life":
      return "🏠";
  }
}
