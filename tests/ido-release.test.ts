import { describe, expect, it } from "vitest";
import reportsJson from "@content/reports.json";
import type { IdoPlan, WrapReportData } from "@/content/schema";
import { furikaeriOf, judgeReason } from "@/lib/furikaeri";
import { planForHappyo } from "@/lib/ido-happyo";
import { emptyIdoPlan } from "@/lib/ido-plan";
import {
  FIX_IDS,
  fixEffect,
  judgeFixReason,
  releaseWeek,
  worstSpot,
  type FixId,
} from "@/lib/ido-release";
import { judgeRenrakuRule, judgeSpokenRule, renrakuItem } from "@/lib/renraku";
import { judgeWrapItems, judgeWrapPolite, wrapPassed } from "@/lib/wrap-report";
import { GROUND } from "@/stages/ido/chosa-store";

/** リリースの あと（ido-release。docs/design/19_案件の構成.md §27）の 計算と 判定。 */

const plan = (over: Partial<IdoPlan> = {}): IdoPlan => ({
  ...planForHappyo(emptyIdoPlan("osaka-castle")).plan,
  ...over,
});

describe("1日の 数（作り物の 式）", () => {
  for (const price of [500, 1000, 1500])
    it(`${price}円: 上から 順に 少なく なる。国と 年の 合計が 合う`, () => {
      const w = releaseWeek(GROUND, plan({ price }), null);
      expect(w.passers).toBeGreaterThan(w.qr);
      expect(w.qr).toBeGreaterThan(w.read);
      expect(w.read).toBeGreaterThan(w.buy);
      expect(w.buy).toBeGreaterThan(0);
      expect(w.home.qr + w.away.qr).toBe(w.qr);
      expect(w.home.read + w.away.read).toBe(w.read);
      expect(w.young.read + w.older.read).toBe(w.read);
      expect(w.young.buy + w.older.buy).toBe(w.buy);
      expect(w.yen).toBe(w.buy * price);
      // 台本の 質問の 答え: 読まなかった 人は、ほかの 国から 来た 人が 多い
      expect(w.away.qr - w.away.read).toBeGreaterThan(w.home.qr - w.home.read);
    });

  it("英語の 文を 付けると よく 増える。学生の 値段を 下げると 買う 人が 増える", () => {
    const before = releaseWeek(GROUND, plan(), null);
    for (const fix of ["eigo", "gakusei"] as const) {
      const after = releaseWeek(GROUND, plan(), fix);
      expect(after.buy).toBeGreaterThan(before.buy);
      expect(fixEffect(before, after)).toBe("big");
    }
  });

  it("立て札を 動かす 直し方は、どの スポットも 同じ くらい 人が 通る 時は あまり 変わらない", () => {
    const same = plan();
    const before = releaseWeek(GROUND, same, null);
    expect(new Set(before.spots.map((s) => s.passers)).size).toBe(1);
    expect(fixEffect(before, releaseWeek(GROUND, same, "fuda"))).toBe("small");
  });

  it("人が 少ない スポットが あると、立て札を 動かした あと その スポットの 人が 増える", () => {
    const base = plan();
    const p = plan({
      spots: base.spots.map((s, i) => ({ ...s, qr: i === 0 ? { x: 0.9, z: 4 } : null })),
    });
    const before = releaseWeek(GROUND, p, null);
    const worst = worstSpot(before);
    const after = releaseWeek(GROUND, p, "fuda");
    const moved = after.spots.find((s) => s.id === worst.id)!;
    expect(moved.passers).toBeGreaterThan(worst.passers);
    expect(after.passers).toBeGreaterThan(before.passers);
  });
});

describe("なぜ そこを 直しますか（理由の 1文）", () => {
  const good: Record<FixId, string[]> = {
    fuda: [
      "人が 少ないからです。",
      "立て札の 前を 通る 人が 少ないからです。",
      "桜門は 人が あまり 通らないからです。",
      "人が 多い 所の ほうが いいからです。",
      "もっと たくさんの 人に 見て ほしいからです。",
      "ひとが すくないからです。",
      "1日 80人だけですから。",
      "この 場所は、だれも 見ないからです。",
      "たくさんの 人が 見る 所に 置きたいです。",
      "桜門は 人が 少ないので、動かします。",
    ],
    eigo: [
      "ほかの 国から 来た 人が、最後まで 読まなかったからです。",
      "日本語が 分からないからです。",
      "外国人は 日本語が 読めないからです。",
      "英語が あると、読む 人が 増えると 思います。",
      "観光客が 多いからです。",
      "がいこくの ひとが よまなかったからです。",
      "日本語だけだと、むずかしいからです。",
      "英語なら、たくさんの 国の 人が 分かるからです。",
      "ほかの 国の 人にも 読んで ほしいからです。",
      "120人の 中で 36人しか 読まなかったからです。",
    ],
    gakusei: [
      "学生には 高いからです。",
      "学生は お金が 少ないからです。",
      "若い 人が 買わなかったからです。",
      "10代と 20代の 人は、あまり 買いませんでしたから。",
      "値段が 高いからです。",
      "安いと、学生も 買えるからです。",
      "学生は お金が ないからです。",
      "がくせいには たかいからです。",
      "学生にも 来て ほしいからです。",
      "半分の 値段なら、買う 人が 増えると 思います。",
    ],
  };
  for (const fix of FIX_IDS)
    it.each(good[fix])(`${fix}「%s」は よい`, (x) =>
      expect(judgeFixReason(fix, x, "桜門")).toBeNull(),
    );
  it.each<[FixId, string, string]>([
    ["fuda", "because few people", "empty"],
    ["fuda", "人が 少ないです。", "reason"],
    ["fuda", "きれいだからです。", "mato"],
    ["fuda", "桜門は 人が 多いからです。", "flip"],
    ["eigo", "日本人が 読まなかったからです。", "flip"],
    ["eigo", "ほかの 国の 人は 英語が 分からないからです。", "flip"],
    ["eigo", "ほかの 国から 来た 人が たくさん 読んだからです。", "flip"],
    ["gakusei", "学生が たくさん 買ったからです。", "flip"],
    ["gakusei", "値段が 安いからです。", "flip"],
    ["gakusei", "天気が いいからです。", "mato"],
  ])("%s「%s」は 止める（%s）", (fix, x, miss) =>
    expect(judgeFixReason(fix, x, "桜門")).toBe(miss),
  );
});

describe("知らない シールを 伝える・知らせる", () => {
  const item = renrakuItem("qr-seal");
  const tell = (a: string, b: string, c: string) =>
    judgeRenrakuRule({ yobikake: a, nani: b, shita: c }, item.tell.fields).passed;
  const post = (a: string, b: string, c: string) =>
    judgeRenrakuRule({ dare: a, nani: b, onegai: c }, item.post.fields).passed;
  const yobi = "ヘンディさん、今 いいですか。";
  it.each([
    ["立て札の QRに、知らない シールが あります。", "まだ 読んで いません。"],
    ["入口の 立て札に シールが はって あります。", "まだ QRを 読んで いません。"],
    ["QRの 上に、変な シールが ありました。", "読みませんでした。"],
    ["QRに ちがう シールが ついて います。", "まだ さわって いません。"],
    ["たてふだに しらない しーるが あります。", "まだ よんで いません。"],
    ["立て札で 怪しい シールを 見つけました。", "まだ 取って いません。"],
    ["入り口の QRの 上に、紙が はって あります。", "写真を 撮りました。"],
    ["大阪城の 立て札に、シールが 貼られて います。", "まだ 開いて いません。"],
    ["QRの シールが おかしいです。", "まだ 使って いません。"],
    ["QRコードの 上に、べつの シールが あります。", "QRは まだ 読んで いません。"],
  ])("伝える「%s」「%s」は よい", (b, c) => expect(tell(yobi, b, c)).toBe(true));
  it.each([
    ["シールは ありません。", "まだ 読んで いません。"],
    ["立て札が きれいです。", "まだ 読んで いません。"],
    ["立て札の QRに、シールが あります。", "もう 読みました。"],
  ])("伝える「%s」「%s」は 止める", (b, c) => expect(tell(yobi, b, c)).toBe(false));
  it("声で 1つの 文に して 言っても よい", () =>
    expect(
      judgeSpokenRule(
        "ヘンディさん今いいですか立て札のQRに知らないシールがありますまだ読んでいません",
        item.tell.fields,
      ).passed,
    ).toBe(true));
  it.each([
    ["みなさん、", "立て札の QRに、知らない シールが あります。", "QRを 読まないで ください。"],
    ["みなさん、", "入口の QRの 上に シールが あります。", "使わないで ください。"],
    ["みんな、", "立て札に 怪しい シールが あります。", "QRを 開かないで ください。"],
    ["みなさん、", "QRの シールを 見つけました。", "さわらないで ください。"],
    ["みなさん、", "大阪城の 立て札に シールが はって あります。", "気を つけて ください。"],
  ])("知らせる「%s%s%s」は よい", (a, b, c) => expect(post(a, b, c)).toBe(true));
  it.each([
    ["みなさん、", "立て札の QRに、シールが あります。", "QRを 読んで ください。"],
    ["ヘンディさん、", "立て札の QRに、シールが あります。", "QRを 読まないで ください。"],
  ])("知らせる「%s%s%s」は 止める", (a, b, c) => expect(post(a, b, c)).toBe(false));
  it("見本の 文は 合格する", () => {
    const [a, b, c] = item.tell.model;
    expect(tell(a!, b!, c!)).toBe(true);
    const [d, e, f] = item.post.model!;
    expect(post(d!, e!, f!)).toBe(true);
  });
});

describe("好きな 働き方の 3文", () => {
  const report = (reportsJson as unknown as { reports: WrapReportData[] }).reports.find(
    (r) => r.id === "hatarakikata",
  )!;
  const ok = (result: string, reason: string, next: string) => {
    const texts = { result, reason, next };
    return wrapPassed(judgeWrapItems(texts, report.three), judgeWrapPolite(texts));
  };
  const why = "おもしろいからです。";
  const next = "これから、アプリを 作りたいです。";
  it.each([
    ["自社開発が 好きです。", "自分で 決める ことが できるからです。", next],
    ["SESが 好きです。", "いろいろな 会社を 見られるからです。", "日本の 会社で 働きたいです。"],
    [
      "受託開発が 好きです。",
      "お客さまと 話せるので、楽しいです。",
      "もっと 日本語を 勉強します。",
    ],
    ["わたしは 受託が 好きです。", "お客さまが 喜ぶからです。", next],
    ["じしゃかいはつが すきです。", "たのしいからです。", "いい サービスを つくりたいです。"],
    ["3つとも 好きです。", "どれも 勉強に なるからです。", "いろいろな 仕事を したいです。"],
    ["お客さまの 会社で 働く ことが 好きです。", why, "これから、テストを がんばります。"],
    ["ＳＥＳが いちばん 好きです。", "食堂の ごはんが おいしかったからです。", next],
    ["SESは 好きじゃ ありませんが、受託は 好きです。", why, next],
    ["自社開発と 受託開発が 好きです。", why, "ゲームを 作る 会社で 働きたいです。"],
  ])("「%s」「%s」「%s」は よい", (a, b, c) => expect(ok(a, b, c)).toBe(true));
  it.each([
    ["自社開発が 好きでは ありません。", why, next],
    ["ラーメンが 好きです。", why, next],
    ["自社開発が 好きです。", "楽しいです。", next],
    ["自社開発が 好きです。", why, "日本で 働きたくないです。"],
    ["自社開発が 好き", why, next],
  ])("「%s」「%s」「%s」は 止める", (a, b, c) => expect(ok(a, b, c)).toBe(false));
  it("見本の 文は 合格する", () => {
    const [a, b, c] = report.model!;
    expect(ok(a!, b!, c!)).toBe(true);
  });
  it("ふりかえりの 見本の 1文は 合格する", () => {
    const { reason } = furikaeriOf("owari")!;
    expect(judgeReason(reason.model!, reason)).toBe(true);
  });
});
