import { describe, expect, it } from "vitest";
import tasks from "@content/bug-tasks.json";
import sheet from "@content/skillsheet.json";
import data from "@content/talks.json";
import { talksFile } from "@/content/schema";
import { judgeBugReport } from "@/lib/ai/decisions";
import { bugRetryCue } from "@/lib/bug-report";
import { rankFollows } from "@/lib/talk-deep";
import { requestsReplay, lacksTalkDetail, conflictsWithTask } from "@/lib/talk-feedback";
import { repeatOk } from "@/lib/voice-check";

const talks = talksFile.parse(data).talks;
const get = (id: string) => talks.find((x) => x.id === id)!;

describe("初級の会話：言い換え、聞き返し、仕事の中身", () => {
  it("聞き直す時は進めない。再テストの予定の報告と区別する", () => {
    for (const s of [
      "すみません、もう一度お願いします。",
      "もう いちど いって ください。",
      "もう少しゆっくりお願いします。",
      "聞き取れませんでした。",
      "よく聞こえませんでした。",
      "もう一度言っていただけませんか。",
      "もう一度お願いいたします。",
      "　すみません！　もう１回、お願いします？！　",
    ]) {
      expect(requestsReplay(s), s).toBe(true);
    }
    expect(requestsReplay("もう一度 テストします。")).toBe(false);
    expect(requestsReplay("もう一回 やってみました。")).toBe(false);
    expect(requestsReplay("もう一度お願いします。ボタンはどこに置きますか。")).toBe(false);
  });

  it("仕事の説明が必要なときだけ、短いあいづちや日付だけの発話に補足を促す", () => {
    expect(lacksTalkDetail("hendy", 1, "はい", false)).toBe(true);
    expect(lacksTalkDetail("hendy", 1, "ソクです", false)).toBe(false);
    expect(lacksTalkDetail("chorei-standup", 0, "きのう", false)).toBe(true);
    expect(lacksTalkDetail("chorei-standup-deep", 0, "昨日と今日", true)).toBe(true);
    expect(lacksTalkDetail("chorei-standup", 1, "今日、テストです。", false)).toBe(false);
    expect(lacksTalkDetail("stage2-bug-deep", 0, "はい", true)).toBe(false);
    expect(lacksTalkDetail("stage2-bug-deep", 1, "はい", true, "次は 何を 確かめますか。")).toBe(
      true,
    );
    expect(
      lacksTalkDetail("stage2-bug-deep", 1, "はい", true, "ほかの 画面でも 起きますか。"),
    ).toBe(false);
  });

  it("朝礼では見出しだけを直し、短い業務の報告や困り事の明示は残す", () => {
    expect(lacksTalkDetail("chorei-standup", 0, "昨日は昨日でした。", false)).toBe(true);
    expect(lacksTalkDetail("chorei-standup", 1, "今日は今日です。", false)).toBe(true);
    expect(lacksTalkDetail("chorei-standup", 2, "質問が あります。", false)).toBe(true);
    expect(lacksTalkDetail("chorei-standup", 0, "昨日はテストをしました。", false)).toBe(false);
    expect(lacksTalkDetail("chorei-standup", 0, "昨日は作業がありませんでした。", false)).toBe(
      false,
    );
    expect(lacksTalkDetail("chorei-standup", 2, "特にありません。", false)).toBe(false);
    expect(lacksTalkDetail("chorei-standup", 2, "テストの方法について質問です。", false)).toBe(
      false,
    );
    expect(lacksTalkDetail("chorei-standup", 2, "テストの方法が分かりません。", false)).toBe(false);
  });

  it.each([
    ["irai-doko", "どの辺に 置きますか。"],
    ["irai-itsu", "しめきりは 何日ですか。"],
    ["irai-ok", "どうなれば OKですか。"],
    ["irai-ok", "押したら 何が 出ますか。"],
  ])("%s は声でも文字でも短い質問を受け付ける: %s", (id, text) => {
    const t = get(id);
    for (const s of [t.steps[0]!, t.write!]) {
      expect(repeatOk(text, s.check!, s.need!)).toBe(true);
      expect(repeatOk("はい。", s.check!, s.need!)).toBe(false);
    }
  });

  it("締め切りの質問と、頻度の「いつも」を区別する", () => {
    const t = get("irai-itsu");
    for (const s of [t.steps[0]!, t.write!]) {
      for (const good of [
        "いつ？",
        "いつまでですか。",
        "いつ もらえますか。",
        "いつもの 画面は いつまでですか。",
      ])
        expect(repeatOk(good, s.check!, s.need!), good).toBe(true);
      for (const bad of ["いつもです。", "いつもの画面です。"])
        expect(repeatOk(bad, s.check!, s.need!), bad).toBe(false);
    }
  });

  it("面接で全ての経験カードを使える。語尾や無関係な経験だけでは進めない", () => {
    const intro = get("mensetsu-renshu").write!;
    expect(repeatOk("ソクと申します。よろしくお願いします。", intro.check!, intro.need!)).toBe(
      true,
    );
    for (const s of [
      get("mensetsu-renshu-keiken").steps[0]!,
      get("mensetsu-honban").steps[1]!,
      get("mensetsu-honban").write!,
    ]) {
      for (const card of sheet.keiken.cards)
        expect(repeatOk(card.text, s.check!, s.need!), card.text).toBe(true);
      for (const valid of [
        "Pythonを使ったことがあります。",
        "Webサイトを作ったことがあります。",
        "システム開発の経験があります。",
      ])
        expect(repeatOk(valid, s.check!, s.need!), valid).toBe(true);
      for (const bad of ["ました。", "朝ごはんを食べました。", "ITです。"])
        expect(repeatOk(bad, s.check!, s.need!), bad).toBe(false);
    }
  });

  it.each([
    ["まだ分かりません。", "次は"],
    ["いつもではありません。", "どんな"],
    ["いつもです。", "ほかの"],
  ])("バグの状況「%s」に合う次の質問：%s", (answer, keyword) => {
    const f = get("stage2-bug-deep").deep!.follows;
    const ask = f[rankFollows(f, [answer], new Set())[0]!]!.ask;
    expect(ask).toContain(keyword);
    expect(ask.match(/[。？]/g)).toHaveLength(1);
  });
});

describe("報告に必要なことは省かず、直すところを1つに絞る", () => {
  const params = {
    screen: "注文画面",
    about: "合計を確認",
    bugs: [{ model: "合計が変わらない", note: "数を変えても金額が同じ" }],
    spokenText: "注文画面。数を変えました。合計は同じです。本当は変わります。",
    writtenReport: {
      where: "注文画面",
      action: "数を変更",
      actual: "合計不変",
      expected: "合計は変わる",
    },
  };
  const score = (n: number) => ({ type: "score", score: n });
  const yes = { type: "noul", noul: 0.98 };
  async function grade(changes: Record<string, unknown>) {
    const answers = {
      where: score(2),
      action: score(2),
      actual: score(2),
      expected: score(2),
      matches_bug: yes,
      understandable: yes,
      ...changes,
    };
    return judgeBugReport("test-key", params, async () => Response.json({ answers }));
  }

  it("対話役には採点用の答えを渡さない", () => {
    expect(tasks.hendyPersona).not.toContain("%bugs%");
    expect(tasks.hendyPersona).toContain("Never grade");
    for (const s of get("stage2-bug-deep").steps)
      if (s.kind === "answer") expect(s.hint).not.toContain("3回");
  });
  it.each([
    ["where", "どの 画面"],
    ["action", "何を しましたか"],
    ["actual", "何が 起きましたか"],
    ["expected", "本当は どう"],
  ])("他の3項目が満点でも %s が欠ければ再挑戦", async (id, question) => {
    const res = await grade({ [id]: score(0) });
    expect(res.source).toBe("decision");
    expect(res.passed).toBe(false);
    expect(bugRetryCue(res)).toContain(question);
    expect(bugRetryCue(res)).toContain("はじめから");
  });
  it("短くても4項目が伝われば合格。内容に矛盾があれば再確認", async () => {
    expect((await grade({ expected: score(0.75) })).passed).toBe(true);
    expect((await grade({ matches_bug: { type: "noul", noul: 0.01 } })).passed).toBe(false);
  });
  it("採点APIの欠落や異常値は学生の不合格にしない", async () => {
    for (const changes of [
      { expected: undefined },
      { matches_bug: undefined },
      { understandable: { type: "noul", noul: 2 } },
      { where: score(3) },
    ]) {
      expect(await grade(changes)).toMatchObject({
        source: "fallback",
        passed: false,
        needsReview: true,
      });
    }
  });
});

describe("実務会話の内容と事実を確認する", () => {
  const check = (id: string, index: number, text: string, write = false) => {
    const t = get(id);
    const step = write ? t.write! : t.steps[index]!;
    return !conflictsWithTask(id, index, text) && repeatOk(text, step.check!, step.need ?? 1);
  };
  it.each([
    ["shacho-check", 0, "会社の情報を外に出します。", "会社の情報を外に出しません。"],
    ["shacho-check", 0, "時間を守りません。", "時間を守ります。"],
    ["shacho-check", 0, "会社の情報を外に出すことです。", "会社の情報を外に出してはいけません。"],
    ["sec-hokoku", 1, "いいえ、押しました。", "いいえ、押していません。"],
    ["jikan-kakunin", 0, "19時45分です。", "午前9時45分です。"],
    ["jikan-kakunin", 0, "午後9時45分です。", "朝9時45分です。"],
    ["mensetsu-jikan", 1, "遅れても連絡しません。", "すぐ連絡します。"],
    ["jikan-kakunin", 1, "電話はしません。", "電話できません。チャットで連絡します。"],
    ["mensetsu-honban", 2, "相談しません。", "まず自分で調べます。"],
    ["mensetsu-renshu-komatta", 0, "だれにも聞きません。", "先輩に聞きます。"],
    ["irai-ok", 0, "どこを押しますか。", "押したらどこに行きますか。"],
    ["irai-doko", 0, "場所はここです。", "場所を教えてください。"],
    ["irai-itsu", 0, "期限はありません。", "いつですか。"],
    ["yukyu-sodan", 2, "引き継ぎはしません。", "前の日に引き継ぎをします。"],
    ["toritsugi-tsutaeru", 0, "山本さんから電話はありません。", "山本社長から電話がありました。"],
    ["toritsugi-tsutaeru", 1, "ホームページです。", "ホームページの地図です。"],
  ] as const)("%s: %s 手目で「%s」と区別する", (id, index, bad, good) => {
    expect(check(id, index, bad)).toBe(false);
    expect(check(id, index, good)).toBe(true);
  });
  it("記述の代替も、用件・引き継ぎ・必要な質問を確認する", () => {
    expect(check("toritsugi-tsutaeru", 0, "山本さんから電話です。ホームページです。", true)).toBe(
      false,
    );
    expect(check("toritsugi-tsutaeru", 0, "山本さんから電話です。サイトの地図です。", true)).toBe(
      true,
    );
    expect(check("yukyu-sodan", 0, "木曜日と金曜日に休みます。引き継ぎはしません。", true)).toBe(
      false,
    );
    expect(check("irai-ok", 0, "どこを押しますか。", true)).toBe(false);
  });
  it("来られない人に、来ると言わせない", () => {
    for (const s of ["9時には来られません。", "9時に来ます。", "9時は難しいです。"])
      expect(check("mensetsu-jikan", 0, s)).toBe(true);
    expect(get("mensetsu-jikan").steps[0]!.retry).not.toContain("はい、来ます");
  });
  it("氏名・休日には補足を求める。未確認のバグには推測させない", () => {
    expect(lacksTalkDetail("hendy", 1, "わかりません。", false)).toBe(true);
    expect(lacksTalkDetail("nomikai-adv-boss", 2, "はい。", false)).toBe(true);
    expect(lacksTalkDetail("stage2-bug-deep", 0, "わかりません。", true)).toBe(false);
  });
});

describe("内容を含む一言と、単語だけの返答を区別する", () => {
  it.each([
    [
      "denwa-uketsuke",
      0,
      "お電話ありがとうございます。",
      "お電話ありがとうございます。ネクストメイクでございます。",
    ],
    [
      "toritsugi-nanori",
      0,
      "お電話ありがとうございます。ネクストメイクです。",
      "お電話ありがとうございます。ネクストメイクのみなです。",
    ],
    [
      "toritsugi-seki",
      0,
      "申し訳ありません。席におります。",
      "申し訳ありません。席を外しております。",
    ],
    ["toritsugi-seki", 1, "折り返し電話しません。", "折り返しお電話いたしましょうか。"],
    ["toritsugi-shosho", 0, "少し待ちます。", "少々お待ちください。"],
    ["irai-doko", 0, "トイレはどこですか。", "ボタンはどこに置きますか。"],
    ["irai-itsu", 0, "何時に始まりますか。", "いつまでに作りますか。"],
    ["mensetsu-shitsumon", 0, "ですか。", "開発で使う言語を教えてください。"],
    ["mensetsu-renshu", 0, "です。よろしく。", "ミナです。よろしくお願いします。"],
    ["mensetsu-renshu-shitsumon", 0, "ますか。", "チームは何人ですか。"],
    ["shogai-renraku", 0, "予約のボタンは押せます。", "予約のボタンが押せないと連絡がありました。"],
    ["chorei", 0, "Aobaのサイトは調べません。", "Aobaのサイトを調べます。"],
    ["yukyu-sodan", 1, "木曜日と金曜日の3日です。", "木曜日と金曜日の2日です。"],
    ["sec-hokoku", 0, "メールが来ました。", "怪しいメールが来ました。"],
    ["sec-hokoku", 1, "いいえ、開きました。", "いいえ、開いていません。"],
  ] as const)("%s: %s 手目で「%s」を確かめ直す", (id, index, bad, good) => {
    const step = get(id).steps[index]!;
    const judge = (text: string) =>
      !conflictsWithTask(id, index, text) && repeatOk(text, step.check!, step.need ?? 1);
    expect(judge(bad)).toBe(false);
    expect(judge(good)).toBe(true);
  });
  it("再現記録・発見方法の追質問も、伝えた内容に応じて候補に入る", () => {
    const fs = get("stage2-bug-deep").deep!.follows;
    const top = (s: string) =>
      rankFollows(fs, [s], new Set())
        .slice(0, 3)
        .map((i) => fs[i]!.ask);
    expect(top("画面にエラーが出ました。")).toContain("スクリーンショットは ありますか。");
    expect(top("テスト中に見つけました。")).toContain("どうやって 見つけましたか。");
    expect(top("スクリーンショットをとりました。")).not.toContain(
      "スクリーンショットは ありますか。",
    );
  });
});
