import grammarJson from "@content/grammar.json";
import type { GrammarEntry, JlptLevel } from "@/content/schema";

/** 文法ノート（content/grammar.json）。 */
export const GRAMMAR: readonly GrammarEntry[] = (
  grammarJson as unknown as { items: GrammarEntry[] }
).items;

export type GrammarFilter = {
  scope: "all" | "first" | "second" | "other" | number;
  jlpt: "all" | (GrammarEntry["jlpt"] & string);
  category: "all" | GrammarEntry["category"];
  query: string;
};

export const defaultGrammarFilter: GrammarFilter = {
  scope: "all",
  jlpt: "all",
  category: "all",
  query: "",
};

const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s〜~]/gu, "");

/** 課の集計に比較用の形を混ぜない。単独の課では、その課と比べる例を別に返す。 */
export function selectGrammar({ scope, jlpt, category, query }: GrammarFilter) {
  const needle = normalize(query);
  const pool = GRAMMAR.filter((g) => {
    if (jlpt !== "all" && g.jlpt !== jlpt) return false;
    if (category !== "all" && g.category !== category) return false;
    return (
      !needle ||
      [g.pattern, g.easy, g.en, g.used.text, g.used.where, g.example].some((field) =>
        normalize(field).includes(needle),
      )
    );
  });
  const matches = pool.filter(({ minna }) => {
    if (minna === undefined) return false;
    if (scope === "first") return minna <= 25;
    if (scope === "second") return minna >= 26;
    return scope === "all" || scope === minna;
  });
  const others = pool.filter(({ reference }) => {
    if (!reference) return false;
    if (scope === "all" || scope === "other") return true;
    return (
      typeof scope === "number" &&
      reference.kind !== "unverified" &&
      reference.lessons.includes(scope)
    );
  });
  return { matches, others };
}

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
