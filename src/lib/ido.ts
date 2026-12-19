import type { IdoData, IdoPlace } from "@/content/schema";

/**
 * IDO の スマホの 画面（src/ui/hud/IdoPanel.tsx）の 画面に よらない 計算（tests/ido.test.ts）。
 * docs/design/19_案件の構成.md §23-3。
 */

/** 台本の panel "ido" の mode。 */
export type IdoMode =
  | { kind: "start" }
  | { kind: "story"; id: string }
  | { kind: "ticket" }
  | { kind: "map" }
  | { kind: "write" };

/** 物語の id が ある 場所（無ければ 最初の 場所）。 */
export function idoPlaceOfStory(data: IdoData, storyId: string): IdoPlace {
  return data.places.find((p) => p.stories.some((s) => s.id === storyId)) ?? data.places[0]!;
}

const JA = /[぀-ヿ一-鿿]/g;

/**
 * 「どこが 見たいですか」の 1文が 足りないか。正解の ない 入力なので、日本語が 4字より 少ない ときだけ 足りないと する
 * （どの 場所を 書いても よい。英語だけ・空白だけは 書き直して もらう）。
 */
export function idoWriteMiss(text: string): boolean {
  return (text.match(JA) ?? []).length < 4;
}
