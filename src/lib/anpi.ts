import { t, type UiKey } from "@/lib/t";

/**
 * 会社の 安否確認に 書く 返事の 判定（地震の そなえ。docs/design/08_ランチと飲み会.md §5-5）。
 * 「無事です。いま ○○に います。」の 形を 自分で 書く（選択式に しない。必ず守るルール3）。
 * 1. 無事か どうか 2. いる 所（いまは 公園）3. 「います」の 3つが 入って いれば 伝わる。
 * 足りない ときは、足りない こと 1つだけを 返す（上から 順に）。
 * ことばの 組は content/ui.json の anpi.check.*（／で 区切る）。
 */

export type AnpiMiss = "safe" | "place" | "iru";

const CHECK: Record<AnpiMiss, UiKey> = {
  safe: "anpi.check.safe",
  place: "anpi.check.place",
  iru: "anpi.check.iru",
};

export const ANPI_MISS_KEY: Record<AnpiMiss, UiKey> = {
  safe: "anpi.miss.safe",
  place: "anpi.miss.place",
  iru: "anpi.miss.iru",
};

/** 足りない こと（無ければ null = 伝わる）。空白（全角も）は 見ない。 */
export function anpiMiss(text: string): AnpiMiss | null {
  const s = text.replace(/[\s\u3000]/g, "");
  for (const k of ["safe", "place", "iru"] as const) {
    const words = t(CHECK[k])
      .split("／")
      .map((w) => w.trim());
    if (!words.some((w) => w && s.includes(w))) return k;
  }
  return null;
}
