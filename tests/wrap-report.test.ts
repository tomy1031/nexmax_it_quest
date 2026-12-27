import { describe, expect, it } from "vitest";
import reportsJson from "@content/reports.json";
import type { WrapReportData } from "@/content/schema";
import {
  applyStrict,
  judgeWrapItems,
  judgeWrapOne,
  judgeWrapPolite,
  judgeWrapRule,
  wrapPassed,
} from "@/lib/wrap-report";

const reports = reportsJson.reports as unknown as WrapReportData[];
const day = reports.find((r) => r.id === "stage2-day")!;
const meeting = reports.find((r) => r.id === "stage3-meeting")!;

describe("1文の 報告", () => {
  it("キーワードの 組が need 個 以上 入って いれば 合格", () => {
    expect(judgeWrapOne("バグを 報告しました。", day.one!.keywords, day.one!.need)).toBe(true);
    expect(judgeWrapOne("今日は 楽しかったです。", day.one!.keywords, day.one!.need)).toBe(false);
  });
  it("4字より 短いと 不合格（空白は 数えない）", () => {
    expect(judgeWrapOne("バ グ", day.one!.keywords, 1)).toBe(false);
    expect(judgeWrapOne("バグです", day.one!.keywords, 1)).toBe(true);
  });
  it("need が 2 なら 2組 とも 要る", () => {
    const k = [["山本"], ["ミーティング"]];
    expect(judgeWrapOne("山本社長と はなしました", k, 2)).toBe(false);
    expect(judgeWrapOne("山本社長と ミーティングを しました", k, 2)).toBe(true);
  });
  it("ステージ3の 例", () => {
    expect(
      judgeWrapOne(
        "山本社長と ミーティングを しました。",
        meeting.one!.keywords,
        meeting.one!.need,
      ),
    ).toBe(true);
  });
});

describe("3文の 報告", () => {
  const good = {
    result: "バグを 見つけて 報告しました。",
    reason: "合計が 変わらなかったからです。",
    next: "次は、ログイン画面を テストします。",
  };
  it("項目ごとに ok / partial / missing", () => {
    const r = judgeWrapItems({ ...good, reason: "" }, day.three);
    expect(r).toEqual({ result: "ok", reason: "missing", next: "ok" });
    expect(judgeWrapItems({ ...good, reason: "おかしかったです。" }, day.three).reason).toBe(
      "partial",
    );
    expect(judgeWrapItems({ ...good, reason: "   " }, day.three).reason).toBe("missing");
    // 短すぎる 文（句読点を 除いて 5字より 短い）は、書けて いないと 見る
    expect(judgeWrapItems({ ...good, reason: "からです。" }, day.three).reason).toBe("missing");
    expect(judgeWrapItems({ ...good, next: "します。" }, day.three).next).toBe("missing");
  });
  it("next は キーワードが 無くても「ます。」で 終われば ok（「ました」は partial）", () => {
    expect(judgeWrapItems({ ...good, next: "ログイン画面を テストします。" }, day.three).next).toBe(
      "ok",
    );
    expect(
      judgeWrapItems({ ...good, next: "ログイン画面を テストしました。" }, day.three).next,
    ).toBe("partial");
  });
  it("ていねいさ", () => {
    expect(judgeWrapPolite(good)).toBe(true);
    expect(judgeWrapPolite({ ...good, reason: "変わらなかったから。" })).toBe(false);
    expect(judgeWrapPolite({ ...good, result: "報告したよ。" })).toBe(false);
    expect(judgeWrapPolite({ result: "", reason: "", next: "" })).toBe(false);
    expect(judgeWrapPolite({ ...good, next: "次は テストしましょう。" })).toBe(true);
    expect(judgeWrapPolite({ ...good, next: "次は テストしますよ。" })).toBe(true);
  });
  it("合格の 決まり: missing が 無く、ていねい", () => {
    expect(judgeWrapRule(good, day)).toMatchObject({ passed: true, source: "rule" });
    expect(judgeWrapRule({ ...good, reason: "" }, day).passed).toBe(false);
    expect(judgeWrapRule({ ...good, result: "報告したよ" }, day).passed).toBe(false);
    // partial が あっても、missing が 無く ていねいなら 合格
    expect(wrapPassed({ result: "ok", reason: "partial", next: "ok" }, true)).toBe(true);
    expect(wrapPassed({ result: "ok", reason: "ok", next: "ok" }, false)).toBe(false);
  });
});

describe("朝礼の 報告（chorei-standup。昨日・今日・困って いる こと）", () => {
  const standup = reports.find((r) => r.id === "chorei-standup")!;
  const good = {
    result: "昨日は テストで バグを 見つけました。",
    reason: "今日は Aobaの サイトを 調べます。",
    next: "困って いる ことは ありません。",
  };
  it("1文の 報告が 無い（選ぶ 画面を 出さず、3つの 欄から 始める）", () => {
    expect(standup.one).toBeUndefined();
    expect(standup.reply.three.length).toBeGreaterThan(0);
    expect(standup.three.map((item) => item.label)).toEqual([
      "昨日 した こと",
      "今日 する こと",
      "困って いる こと",
    ]);
    // AI に たずねる ことは、項目ごとに 朝礼の 中身に 合わせて ある
    for (const item of standup.three) expect(item.check).toBeTruthy();
  });
  it("3つ そろって ていねいなら 合格", () => {
    expect(judgeWrapItems(good, standup.three)).toEqual({ result: "ok", reason: "ok", next: "ok" });
    expect(judgeWrapRule(good, standup).passed).toBe(true);
    expect(
      judgeWrapItems({ ...good, next: "下調べの しかたが 分かりません。" }, standup.three).next,
    ).toBe("ok");
  });
  it("困って いる ことを 書かないと 不合格（✕）", () => {
    const r = judgeWrapRule({ ...good, next: "" }, standup);
    expect(r.items.next).toBe("missing");
    expect(r.passed).toBe(false);
  });
  it("ていねいで ない 文は 不合格", () => {
    expect(judgeWrapRule({ ...good, reason: "今日は サイトを 調べる。" }, standup).passed).toBe(
      false,
    );
  });
  it("ことばが 合わない 文は △（もう少し くわしく）", () => {
    expect(judgeWrapItems({ ...good, result: "いろいろ しました。" }, standup.three).result).toBe(
      "partial",
    );
  });
});

describe("夕方の 日報（stage2-nippo。今日 した こと・分かった こと・明日 する こと）", () => {
  const nippo = reports.find((r) => r.id === "stage2-nippo")!;
  const good = {
    result: "今日は テストで バグを 見つけました。",
    reason: "バグの 報告の 書き方が 分かりました。",
    next: "明日は お客さまと ミーティングを します。",
  };
  it("朝礼の 報告と 同じ 形（1文の 報告が 無く、3つの 欄から 始める）", () => {
    expect(nippo.one).toBeUndefined();
    expect(nippo.three.map((item) => item.label)).toEqual([
      "今日 した こと",
      "分かった こと",
      "明日 する こと",
    ]);
    for (const item of nippo.three) expect(item.check).toBeTruthy();
  });
  it("3つ そろって ていねいなら 合格", () => {
    expect(judgeWrapItems(good, nippo.three)).toEqual({ result: "ok", reason: "ok", next: "ok" });
    expect(judgeWrapRule(good, nippo).passed).toBe(true);
  });
  it("明日 する ことを 書かないと 不合格（✕）", () => {
    const r = judgeWrapRule({ ...good, next: "" }, nippo);
    expect(r.items.next).toBe("missing");
    expect(r.passed).toBe(false);
  });
  it("ていねいで ない 文は 不合格", () => {
    expect(judgeWrapRule({ ...good, reason: "書き方が 分かった。" }, nippo).passed).toBe(false);
  });
});

describe("夕方の 日報の ステージ（nippo-yugata。今日 やった こと・明日 やる こと・困って いる こと）", () => {
  const nippo = reports.find((r) => r.id === "nippo-yugata")!;
  const good = {
    result: "今日は #41の 開発の 環境を 作りました。",
    reason: "明日は #43の 注文の APIを 動かします。",
    next: "特に ありません。",
  };
  it("書く 形（1文の 報告が 無い）。3つの 欄の 名前", () => {
    expect(nippo.one).toBeUndefined();
    expect(nippo.three.map((item) => item.label)).toEqual([
      "今日 やった こと",
      "明日 やる こと",
      "困って いる こと",
    ]);
  });
  it("チケットの 番号と です・ます が あれば 合格", () => {
    expect(judgeWrapRule(good, nippo)).toMatchObject({
      items: { result: "ok", reason: "ok", next: "ok" },
      polite: true,
      passed: true,
    });
  });
  it("「がんばりました」だけは 不合格（今日 やった ことが ✕）", () => {
    const r = judgeWrapRule({ ...good, result: "今日は がんばりました。" }, nippo);
    expect(r.items.result).toBe("missing");
    expect(r.passed).toBe(false);
  });
  it("です・ます で ない 文は 不合格", () => {
    expect(judgeWrapRule({ ...good, next: "特に ない。" }, nippo).passed).toBe(false);
  });
  it("AI が ○と 見ても、チケットの ことばが 無い 欄は ✕に もどす", () => {
    const items = applyStrict(
      { result: "ok", reason: "ok", next: "ok" },
      { ...good, result: "今日は いろいろ がんばりました。" },
      nippo,
    );
    expect(items.result).toBe("missing");
    expect(wrapPassed(items, true)).toBe(false);
  });
});

describe("夕方の日報: カンバンの事実と矛盾しない", () => {
  const nippo = reports.find((report) => report.id === "nippo-yugata")!;
  const good = {
    result: "＃４１の 開発の 環境を 作りました。",
    reason: "明日は #43を 動かします。",
    next: "なし。",
  };

  it("全角の番号と短い「なし」でも内容が正しければ合格", () => {
    expect(judgeWrapRule(good, nippo).passed).toBe(true);
    expect(
      judgeWrapRule(
        {
          ...good,
          result: "かいはつの かんきょうを 作りました。",
          reason: "よやくの えーぴーあいを うごかします。",
        },
        nippo,
      ).passed,
    ).toBe(true);
  });

  it("番号があっても未完了の否定や取り違えは正解にしない", () => {
    expect(
      judgeWrapRule(
        { ...good, result: "#41は していません。", reason: "明日は 何も しません。" },
        nippo,
      ).items,
    ).toEqual({ result: "missing", reason: "missing", next: "ok" });
    expect(judgeWrapRule({ ...good, result: "#43を 動かしました。" }, nippo).items.result).toBe(
      "missing",
    );
    expect(judgeWrapRule({ ...good, reason: "#42を します。" }, nippo).items.reason).toBe(
      "missing",
    );
  });
});

describe("夕方の日報: 正しい短い答えを落とさない（点検 A040〜A042）", () => {
  const nippo = reports.find((report) => report.id === "nippo-yugata")!;
  const good = {
    result: "#41の 開発の 環境を 作りました。",
    reason: "明日は #43の 注文の APIを 動かします。",
    next: "特に ありません。",
  };
  const status = (patch: Partial<typeof good>) => judgeWrapRule({ ...good, ...patch }, nippo);

  it("今日の欄: 番号でも、仕事の名前でもよい", () => {
    for (const result of [
      "開発の 環境を 作りました。",
      "注文の サイトの 開発の 環境を 作りました。",
      "エラーを 直しました。",
      "注文の サイトの エラーを 直しました。",
      "注文の サイトの 準備を しました。",
      "#42の エラーを 直しました。",
      "Node.jsを 新しく しました。",
      "ヘンディさんに エラーを 質問しました。",
      "#41を しました。",
      "#41と #42が 終わりました。",
      "今日は #42の エラーを 直しました。",
      "開発の 環境を 作って、エラーを 直しました。",
    ])
      expect(status({ result }).items.result, result).toBe("ok");
    for (const result of [
      "今日は がんばりました。",
      "#41は していません。",
      "注文の APIを 動かしました。",
      "エラーは まだ 直して いません。",
    ])
      expect(status({ result }).items.result, result).toBe("missing");
  });

  it("明日の欄: 「始めます」「見ます」「#43です」も予定", () => {
    for (const reason of [
      "明日、#43を 始めます。",
      "明日は #43を 見ます。",
      "明日は #43です。",
      "あした #43を します。",
      "明日は 注文の APIを 見ます。",
      "明日は 予約の APIを 見ます。",
      "明日は APIを 動かします。",
      "明日は #43を 予定して います。",
      "明日 #43を はじめます。",
      "明日は #43を やります。",
      "明日、予約の APIの 環境を 作ります。",
    ])
      expect(status({ reason }).items.reason, reason).toBe("ok");
    for (const reason of [
      "明日は #43を 見ません。",
      "明日は #43を しません。",
      "明日は #43を 終わりました。",
      "明日は #42を 見ます。",
      "明日は 休みます。",
      "明日は #43は 予定では ありません。",
    ])
      expect(status({ reason }).items.reason, reason).toBe("missing");
  });

  it("困っている欄: 日本語の本当の困りごとを通す", () => {
    for (const next of [
      "日本語が 難しいです。",
      "漢字が むずかしいです。",
      "だいじょうぶです。",
      "大丈夫です。",
      "心配です。",
      "バグの 書き方が 分かりません。",
      "イシューの 書き方を 教えて ください。",
      "特に ありません。",
      "日本語の メールが 少し 心配です。",
      "質問が あります。",
    ])
      expect(status({ next }).passed, next).toBe(true);
    expect(status({ next: "" }).items.next).toBe("missing");
    expect(status({ next: "あ。" }).items.next).toBe("missing");
  });
});

/** 点検の 直し: ミーティングの 1文の 報告は「だれと」と「何を」の 両方が 要る。 */
describe("ミーティングの 1文の 報告（だれと 何を）", () => {
  const one = meeting.one!;
  const judge = (t: string) => judgeWrapOne(t, one.keywords, one.need);
  it("だれと 何を したかが 書いて あれば 合格", () => {
    for (const t of [
      "山本社長と ミーティングを しました。",
      "Aobaの 社長と 会議を しました。",
      "山本社長に 質問しました。",
      "山本社長と 話しました。",
      "Aobaの 山本社長の 話を 聞きました。",
      "お客さまと ミーティングを しました。",
      "アオバの 社長と 打ち合わせを しました。",
      "山本社長に 会って、質問しました。",
      "Aobaの 人と 会議を しました。",
      "山本社長と 採用ページの ことを 話しました。",
    ])
      expect(judge(t), t).toBe(true);
  });
  it("だれとも 何をも 足りない 文は 不合格", () => {
    for (const t of [
      "質問しました。",
      "ミーティングを しました。",
      "楽しかったです。",
      "バグを 直しました。",
    ])
      expect(judge(t), t).toBe(false);
  });
  it("足りない ときは「だれと」「何を」を 書く ことを 出す", () => {
    // 3つ目は「〜ました」（しなかった 報告を 止める）
    expect(one.need).toBe(3);
    expect(one.miss).toContain("だれと");
    expect(one.miss).toContain("何を");
  });
});
