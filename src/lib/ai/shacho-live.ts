/**
 * ページを 見る 山本社長（Gemini Live）の 役の 文と 関数（docs/design/26_ページを見せる.md §5）。
 * 事実は content/miseru.json に ある 物だけ。画面に 出す 文は、いつも 端末が 決めた 台本の 文（src/lib/miseru.ts）。
 */
import { MISERU_FACES } from "@/content/schema";
import { MISERU, remaining, sectionLabel, type MiseruPage, type MiseruSection } from "@/lib/miseru";

export const SHACHO_VOICE = "Kore";

export const SHACHO_FUNCTIONS = [
  {
    name: "told",
    description: "Call this when you have told the student one of the facts.",
    parameters: {
      type: "OBJECT",
      properties: {
        factId: {
          type: "STRING",
          enum: MISERU.zairyo.map((z) => z.id),
          description: "the id of the fact",
        },
      },
      required: ["factId"],
    },
  },
  {
    name: "face",
    description: "Call this when your feeling changes, so that the student can see your face.",
    parameters: {
      type: "OBJECT",
      properties: { expression: { type: "STRING", enum: [...MISERU_FACES] } },
      required: ["expression"],
    },
  },
];

export function shachoSystem(
  page: MiseruPage,
  heard: readonly string[],
  section: MiseruSection,
): string {
  const vars: Record<string, string> = {
    facts: MISERU.zairyo
      .filter((z) => z.id !== "mata")
      .map((z) => `- ${z.id}: ${z.tell.join(" ")}`)
      .join("\n"),
    section: sectionLabel(section),
    left: remaining(page, heard).map(sectionLabel).join(", ") || "nothing",
  };
  return MISERU.persona
    .join("\n")
    .replace(/%(facts|section|left)%/g, (m, k: string) => vars[k] ?? m);
}

/** 画面に 出した 文を、同じ 声で 言って もらう。 */
export const sayExactly = (lines: readonly string[]): string =>
  `Now say exactly this to the student, then stop and wait: 「${lines.join(" ")}」`;
