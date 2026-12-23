import { describe, expect, it } from "vitest";
import compeJson from "@content/listenings/shacho-compe.json";
import owariJson from "@content/listenings/shacho-owari.json";
import { listeningFile } from "@/content/schema";
import {
  canOpenPicture,
  lineFull,
  linePercent,
  startLine,
  submitHeard,
} from "@/lib/listening/lines";

const compe = listeningFile.parse(compeJson);
const owari = listeningFile.parse(owariJson);

/** 社内コンペの 朝の 社長の 話・おわりの 社長の 話（docs/design/19_案件の構成.md §26-8・§27-8）。 */
describe.each([
  ["shacho-compe", compe],
  ["shacho-owari", owari],
])("%s", (_, file) => {
  const lines = file.lines!;
  it("6〜8文・1文 30字まで・「どう しますか」は 2問まで", () => {
    expect(file.script.length).toBeGreaterThanOrEqual(6);
    expect(file.script.length).toBeLessThanOrEqual(8);
    for (const s of file.script) expect([...s.text].length).toBeLessThanOrEqual(30);
    expect(lines.works).toHaveLength(file.script.length);
    expect(lines.works.filter((w) => w.action).length).toBeLessThanOrEqual(2);
  });
  it.each(file.script.map((s, i) => [i, s.text] as const))(
    "%i「%s」: 打つ 前は 絵へ 進めない・全部 打つと 100％",
    (i, text) => {
      const s = startLine(file, i);
      expect(canOpenPicture(linePercent(s), lines.unlockRate, false)).toBe(false);
      expect(lineFull(submitHeard(s, text).state)).toBe(true);
    },
  );
  it("正しい 絵が、いつも 同じ 場所に ならない", () => {
    const at = lines.works.map((w) =>
      w.picture.options.findIndex((o) => o.id === w.picture.answer),
    );
    expect(new Set(at).size).toBe(3);
  });
});

it.each([
  ["社内コンペ", compe, 2, "ひとつめ だれに きて ほしい"],
  ["社内コンペ", compe, 3, "ふたつめ ねだん りゆう"],
  ["社内コンペ", compe, 5, "かみは みないで"],
  ["社内コンペ", compe, 6, "しつもん こたえ さきに"],
  ["おわり", owari, 1, "にゅうしゃ しんらい ぜろ"],
  ["おわり", owari, 3, "えすいーえす せんぱい つたえました"],
  ["おわり", owari, 4, "じゅたく おきゃくさま よく ききました"],
  ["おわり", owari, 5, "じしゃかいはつ じぶん きめました"],
] as const)("%s %#: ひらがなで 打っても 絵へ 進める", (_, file, i, heard) => {
  expect(linePercent(submitHeard(startLine(file, i), heard).state)).toBeGreaterThan(50);
});
