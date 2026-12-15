import { describe, expect, it } from "vitest";
import stageJson from "@content/stages/horenso.json";
import ui from "@content/ui.json";
import type { MineEntry } from "@/lib/answers";
import { HORENSO, judgeKotoba, pastItemIds, pickPast } from "@/lib/horenso";

/** 3つの 伝え方（docs/design/19_案件の構成.md §5）。 */

const mine = (a: string, ok = true, at = "2027-01-27T00:00:00.000Z"): MineEntry => ({ a, ok, at });
const NAMES = ["報告", "連絡", "相談", "報連相"];

describe("前に 書いた 文を 選ぶ", () => {
  it("どこにも 無ければ、全部 見本の 文", () => {
    const got = pickPast(HORENSO.cards, {});
    expect(got.map((p) => p.mine)).toEqual(HORENSO.cards.map(() => false));
    expect(got.map((p) => p.text)).toEqual(HORENSO.cards.map((c) => c.sample));
  });

  it("2つに 分かれた 文（見た こと・考えた こと）は、両方 ある ときだけ つなげる", () => {
    const one = pickPast(HORENSO.cards, {
      "hajiticket:tsutaeru:mita": mine("合計が ちがいます。"),
    });
    expect(one[0]!.mine).toBe(false);
    const both = pickPast(HORENSO.cards, {
      "hajiticket:tsutaeru:mita": mine("合計が ちがいます。"),
      "hajiticket:tsutaeru:kangaeta": mine("税だと 思います。"),
    });
    expect(both[0]).toMatchObject({ mine: true, text: "合計が ちがいます。 税だと 思います。" });
  });

  it("伝え方の ちがう id（書く・声）の どれでも よい。合格した 文を 先に 使う", () => {
    const got = pickPast(HORENSO.cards, {
      "tsutaeru:ayashii-mail:write": mine("まちがいの 文", false),
      "tsutaeru:ayashii-mail:voice": mine("合格の 文", true),
    });
    const tell = got.find((p) => p.card.id === "ayashii-tell")!;
    expect(tell).toMatchObject({ mine: true, text: "合格の 文" });
  });

  it("端末に 無い 文は DB の 文を 使う。両方 あって 端末が 不合格なら、DB の 合格を 使う", () => {
    const got = pickPast(
      HORENSO.cards,
      { "report:delay:text": mine("端末の 文", false) },
      {
        "report:delay:text": mine("DBの 文", true),
        "nmchat-post:ayashii-mail": mine("みなさん、押さないで ください。"),
      },
    );
    expect(got.find((p) => p.card.id === "ame")!.text).toBe("DBの 文");
    expect(got.find((p) => p.card.id === "ayashii-post")!.mine).toBe(true);
  });

  it("さがす id は 重ならない", () => {
    const ids = pastItemIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("shitsumon:aoba-dev:ask-onegai");
  });
});

describe("最初の 1文の 判定", () => {
  it("名前・だれに・です ます が そろえば 合格", () => {
    expect(judgeKotoba("ヘンディさん、今 いいですか。仕様の 相談です。", "sodan")).toEqual([]);
    expect(judgeKotoba("みなさん、会議の 部屋の れんらくです", "renraku")).toEqual([]);
  });

  it("足りない 所を 前から 返す", () => {
    expect(judgeKotoba("仕様の ことです。", "sodan")).toEqual(["name", "call"]);
    expect(judgeKotoba("ヘンディさん、バグの 報告だ", "hokoku")).toEqual(["polite"]);
    // ちがう 名前では 通さない
    expect(judgeKotoba("ヘンディさん、バグの 相談です。", "hokoku")).toEqual(["name"]);
  });
});

describe("名前は 場面3から", () => {
  const texts = (v: unknown): string[] =>
    typeof v === "string"
      ? [v]
      : Array.isArray(v)
        ? v.flatMap(texts)
        : v && typeof v === "object"
          ? Object.values(v).flatMap(texts)
          : [];

  it("場面1・2の セリフと、分ける 画面の 言葉に、報告・連絡・相談 が 出ない", () => {
    const early = stageJson.sections.filter((s) => s.chapter <= 2);
    expect(early.length).toBe(2);
    const uiText = ui.text as Record<string, string>;
    const all = [
      ...texts(early.map((s) => s.beats)),
      uiText["horenso.title.wakeru"]!,
      uiText["horenso.help.wakeru"]!,
      uiText["horenso.sorted"]!,
      ...HORENSO.boxes.map((b) => b.label),
      ...HORENSO.cards.flatMap((c) => [c.where, c.sample, c.reason]),
      ...texts(HORENSO.wakeruLadder),
    ];
    for (const s of all) for (const n of NAMES) expect(s, s).not.toContain(n);
  });

  it("セリフは 30字まで", () => {
    for (const s of stageJson.sections)
      for (const b of s.beats)
        if (b.t === "say" && typeof b.text === "string")
          expect(b.text.replace(/\s/g, "").length, b.text).toBeLessThanOrEqual(30);
  });
});
