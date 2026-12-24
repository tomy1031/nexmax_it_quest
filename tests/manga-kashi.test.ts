import { describe, expect, it } from "vitest";
import { buildUnits } from "@/app/library/manga-direction";
import type { LibraryManga } from "@/content/schema";
import { MANGA_KASHI, judgeKoma, judgeKomaRule, kashiItem, lendUnits } from "@/lib/manga-kashi";
import kuuki from "@content/library/manga/kuuki_manga.json";
import renraku from "@content/library/manga/renraku_manga.json";
import soudan from "@content/library/manga/soudan_manga.json";

const MANGA = Object.fromEntries(
  [kuuki, renraku, soudan].map((m) => [m.id, m as unknown as LibraryManga]),
);
const ok = (id: string, text: string, spoken = false) =>
  judgeKomaRule(kashiItem(id)!, text, spoken).passed;

/** 正しい 言いかえ ／ 反対・足りない 文。 */
const GOOD: Record<string, string[]> = {
  kuuki: [
    "お注ぎしましょうか？",
    "ビールを 飲みませんか。",
    "おかわりは いかがですか。",
    "次は 何を 飲みますか。",
    "のみものを ちゅうもんしましょうか",
    "お茶に しましょうか。",
  ],
  sekkeisho: [
    "設計書に ルールが 書いて いません。どう しますか。",
    "今、いいですか。計算の ルールを 教えて ください。",
    "せっけいしょに ルールが ありません。そうだんしても いいですか。",
    "四捨五入で いいですか。",
    "自分で 決めても いいですか。設計書に 書いて ありません。",
  ],
  renraku: [
    "@ヘンディさん ログイン画面で エラー500が 出ました。",
    "ヘンディさん、ログイン できません。昨日は できました。",
    "ヘンディさん ろぐいんの 画面で えらーが 出ました",
  ],
  conflict: [
    "コンフリクトが 起きました。どちらの コードを 残しますか。",
    "コードが ぶつかりました。一緒に 見て ください。",
    "マージが できません。教えて もらえますか。",
    "この コードを 消しても いいですか。",
  ],
  test: [
    "在庫が ない 場合は どう なりますか？",
    "カードが 使えない 時も、テストして ください。",
    "0個の 時も テストしましょう。売り切れの 時も お願いします。",
    "支払いに 失敗したら、どう なりますか。",
  ],
  tsugi: [
    "次は 11:10に 連絡します。",
    "まだ 分かりません。30分後に また 連絡します。",
    "原因を 調べて います。次は 午後1時に 報告します。",
    "11時に もう 一度 チャットします。",
  ],
};
const BAD: Record<string, string[]> = {
  kuuki: [
    "",
    "ありがとう ございます。",
    "ビールを 飲まないで ください。",
    "ビールを 飲みました。",
    "いい 天気ですか。",
  ],
  sekkeisho: [
    "設計書に ルールが ありません。自分で 決めます。",
    "ルールが ありません。",
    "すみません、いいですか。",
    "設計書に 書いて いない。教えて。",
  ],
  renraku: [
    "ログイン できないです。どうしよう。",
    "ヘンディさん、助けて ください。",
    "@ヘンディさん ログイン画面です。",
  ],
  conflict: [
    "コンフリクトが 起きました。",
    "自分の コードだけ 残します。いいですか。",
    "他の 人の コードを 消しました。確認して ください。",
    "すみません、一緒に 見て ください。",
  ],
  test: [
    "テストは 1個と 10個で いいです。",
    "足す テストは いりません。",
    "在庫の テストは 必要ないです。",
    "これで いいです。エラーは ありません。",
  ],
  tsugi: [
    "原因は まだ 分かりません。",
    "また 連絡します。",
    "11時まで 連絡しません。",
    "がんばります。",
  ],
};

describe("先輩が 貸して くれる まんが", () => {
  it("6つ あって、見本は 自分の 判定を 通り、もとの まんがの 言葉も 通る", () => {
    expect(MANGA_KASHI.map((x) => x.id)).toEqual(Object.keys(GOOD));
    for (const x of MANGA_KASHI) {
      expect(judgeKomaRule(x, x.model).passed, x.id).toBe(true);
      // 声の ときと 同じ 見かた（もとの 言葉は @ヘンディさん を 別の 行に 書く）
      const moto = x.manga === "renraku_manga" ? `@ヘンディさん ${x.moto.text}` : x.moto.text;
      expect(judgeKomaRule(x, moto, true).passed, `${x.id} moto`).toBe(true);
    }
  });

  it.each(Object.entries(GOOD).flatMap(([id, l]) => l.map((x) => [id, x])))(
    "%s: 正しい 言いかえ「%s」が 通る",
    (id, text) => expect(ok(id!, text!)).toBe(true),
  );
  it.each(Object.entries(BAD).flatMap(([id, l]) => l.map((x) => [id, x])))(
    "%s: 足りない・反対の 文「%s」は 通らない",
    (id, text) => expect(ok(id!, text!)).toBe(false),
  );

  it("読む 所だけに しぼる。まだ 読まない コマは 紙で かくし、セリフも 出さない", () => {
    for (const x of MANGA_KASHI) {
      const all = buildUnits(MANGA[x.manga]!);
      const read = lendUnits(all, x.read, { cover: true });
      expect(read.map((u) => u.pageIndex + 1)).toEqual(x.read.map((r) => r.page));
      expect(read.every((u) => u.beats.length > 0)).toBe(true);
      const said = read.flatMap((u) => u.beats.map((b) => b.line?.text ?? "")).join("");
      expect(said).not.toContain(x.moto.text);
      const after = lendUnits(all, x.after ?? [], { cover: false });
      expect(after.every((u) => u.beats.length > 0 && !u.covered?.length)).toBe(true);
    }
    const t = kashiItem("test")!;
    const units = lendUnits(buildUnits(MANGA[t.manga]!), t.read, { cover: true });
    expect(units[1]!.covered).toHaveLength(1);
  });

  it("1回の 話は 7ページまで（長く しない）", () => {
    for (const x of MANGA_KASHI)
      expect(x.read.length + (x.after?.length ?? 0), x.id).toBeLessThanOrEqual(7);
  });

  it("決まりで ✕の 文は AI に 聞かない。AI が つながらない ときは 決まりの まま 進める", async () => {
    let called = 0;
    const down = (() => {
      called += 1;
      return Promise.reject(new Error("offline"));
    }) as unknown as typeof fetch;
    const item = kashiItem("kuuki")!;
    expect((await judgeKoma("k", item, "はい。", false, down)).passed).toBe(false);
    expect(called).toBe(0);
    const res = await judgeKoma("k", item, item.model, false, down);
    expect([called, res.passed, res.source]).toEqual([1, true, "rule"]);
  });
});
