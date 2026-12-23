import { describe, expect, it } from "vitest";
import {
  advFeedback,
  advReplyText,
  applyAdvTurn,
  currentMember,
  decidedFacts,
  halfCards,
  initMeeting,
  judgeAdv,
  judgeMinutesRule,
  meetingContent,
  minutesFix,
  minutesMemo,
  minutesPolite,
  slotsLeft,
  stars,
  type MinutesNotes,
  type TeamMeetingState,
} from "../src/lib/meeting";
import stageJson from "../content/stages/stage3-adv.json";

/** ミーティングの 上級（docs/design/03_ステージ2.md §9）。 */
const m = meetingContent("aoba-kickoff-adv")!;
const members = [
  { id: "a", name: "ソク" },
  { id: "b", name: "ソピア" },
];

/** 1回分を 見て 足す（画面と 同じ 順）。 */
function say(s: TeamMeetingState, q: string, selected: string | null = null) {
  const j = judgeAdv(m, q, {
    selected,
    opened: Object.keys(s.opened),
    half: s.half ?? [],
    follow: s.follow ?? null,
  });
  const a = advReplyText(m, j);
  return { j, a, s: applyAdvTurn(s, m, { q, a, j }) };
}

describe("上級の 教材", () => {
  it("回数 8・星 4・6・8・カード 8まいに 1回目の 答え", () => {
    expect(m.slots).toBe(8);
    expect(m.result.stars).toEqual([4, 6, 8]);
    expect(m.cards).toHaveLength(8);
    for (const c of m.cards) expect(m.adv!.cards[c.id]?.first).toBeTruthy();
    // 文の 型と お手本は 出さない（データにも 無い）
    for (const c of m.cards) {
      expect(c.frame).toBeUndefined();
      expect(c.example).toBeUndefined();
    }
    expect(m.lesson.tips).toHaveLength(3);
    expect(m.lesson.examples).toHaveLength(3);
    // よくない 返事の 例は 架空の 人（山田さん・田中さん）
    for (const ex of m.lesson.examples) expect(["yamada", "tanaka"]).toContain(ex.who);
  });

  it("初級の 質問の 見かたは そのまま（教材の tests）", () => {
    const none = { opened: [], half: [], follow: null };
    for (const t of m.tests) {
      const j = judgeAdv(m, t.say, none);
      if (t.card) expect(j.cardId).toBe(t.card);
      if (t.result) expect(j.result).toBe(t.result);
    }
  });

  it("台本の セリフは 30字まで", () => {
    for (const sec of stageJson.sections)
      for (const b of sec.beats as { t: string; text?: string }[])
        if (b.t === "say") expect([...b.text!].length).toBeLessThanOrEqual(30);
  });
});

describe("深掘りの 決まり（カードは 2回で 開く）", () => {
  it("1回目の 答え → 回数を 1回 使って 半分・同じ 人が 続ける", () => {
    const r = say(initMeeting(m.id, members), "給料はいくらですか", "pay");
    expect(r.j.step).toBe("first");
    expect(r.a).toBe("経験で 変わります。");
    expect(r.s.half).toEqual(["pay"]);
    expect(r.s.follow).toEqual({ cardId: "pay", tries: 0 });
    expect(r.s.opened.pay).toBeUndefined();
    expect(slotsLeft(r.s, m)).toBe(7);
    expect(currentMember(r.s).id).toBe("a");
    expect(advFeedback(m, r.j)).toEqual(["あいまいな 答えです。数字や 名前で 確かめましょう。"]);
  });

  it("要る 言葉が あれば 開く。深掘りは 回数を 使わない。次の 人へ", () => {
    let s = say(initMeeting(m.id, members), "給料はいくらですか", "pay").s;
    const r = say(s, "具体的にいくらですか");
    s = r.s;
    expect(r.j.step).toBe("opened");
    expect(r.a).toBe("茶道の 先生は 月 30万円からです。店長は 月 35万円からです。");
    expect(s.opened.pay).toBeDefined();
    expect(s.half).toEqual([]);
    expect(s.follow).toBeNull();
    expect(slotsLeft(s, m)).toBe(7);
    expect(currentMember(s).id).toBe("b");
  });

  it("理由の 形は「なぜ」「どうして」「理由」、どの 形でも「もう 少し くわしく」は 通す", () => {
    const first = say(initMeeting(m.id, members), "ページはいつまでに作りますか", "deadline");
    expect(first.j.step).toBe("first");
    expect(advFeedback(m, first.j)).toEqual(["答えが 出ました。理由も 聞きましょう。"]);
    expect(say(first.s, "どうして6月の終わりですか").j.step).toBe("opened");
    expect(say(first.s, "いくらですか").j.step).toBe("followMiss");
    expect(say(first.s, "もう少しくわしくお願いします").j.step).toBe("opened");
    const r = say(first.s, "なぜですか");
    expect(r.a).toBe("7月から 募集を 始めたいからです。8月ごろから 働いて ほしいです。");
    expect(advFeedback(m, r.j)).toEqual(["理由が 分かりました！ カードが 開きました。"]);
  });

  it("2回まで。2回 続けて 入らなければ 次の 人へ（カードは 半分の まま。回数は 使わない）", () => {
    let s = say(initMeeting(m.id, members), "ページの予算はいくらですか", "budget").s;
    const miss = say(s, "わかりました");
    expect(miss.j.step).toBe("followMiss");
    expect(miss.a).toBe("すみません、もう 一度 お願いします。");
    expect(advFeedback(m, miss.j)).toEqual([
      "まだ あいまいです。「具体的に」を 使って 聞きましょう。",
    ]);
    s = miss.s;
    expect(currentMember(s).id).toBe("a");
    const off = say(s, "ありがとうございます");
    expect(off.j.step).toBe("handoff");
    expect(advFeedback(m, off.j)[1]).toBe(
      "次の 人に 代わります。この カードは あとで もう一度 聞けます。",
    );
    s = off.s;
    expect(currentMember(s).id).toBe("b");
    expect(s.follow).toBeNull();
    expect(s.half).toEqual(["budget"]);
    expect(halfCards(s, m).map((c) => c.id)).toEqual(["budget"]);
    expect(slotsLeft(s, m)).toBe(7);
  });

  it("半分の カードを 選んで 深掘りだけ → 回数を 1回 使って 開く", () => {
    let s = say(initMeeting(m.id, members), "ページの予算はいくらですか", "budget").s;
    s = say(s, "はい").s;
    s = say(s, "はい").s;
    const r = say(s, "予算は具体的にいくらですか", "budget");
    expect(r.j.step).toBe("opened");
    expect(r.s.opened.budget).toBeDefined();
    expect(slotsLeft(r.s, m)).toBe(6);
  });

  it("決まらない 質問は、キーワードに 当たれば「あと ひとこと」、当たらなければ「関係が ない」", () => {
    const none = { opened: [], half: [], follow: null };
    expect(judgeAdv(m, "なぜですか", none).result).toBe("unclear");
    expect(judgeAdv(m, "社長の趣味は何ですか", none).result).toBe("offTopic");
    // ボーナスは 深掘り なしで 開く
    const b = judgeAdv(m, "なぜプノンペンに店を出しますか", none);
    expect(b.result).toBe("bonus");
    expect(b.step).toBeUndefined();
  });

  it("最後の 回数で 1回目の 答えを 聞いても、深掘りは できる", () => {
    let s: TeamMeetingState = { ...initMeeting(m.id, members), slotsUsed: 7 };
    s = say(s, "給料はいくらですか", "pay").s;
    expect(slotsLeft(s, m)).toBe(0);
    expect(s.done).toBe(false);
    s = say(s, "何円ですか").s;
    expect(s.done).toBe(true);
    expect(s.opened.pay).toBeDefined();
  });

  it("星は 開いた カードが 4・6・8まい", () => {
    const base = initMeeting(m.id, members);
    const open = (ids: string[]): TeamMeetingState => ({
      ...base,
      opened: Object.fromEntries(ids.map((id) => [id, { by: "a", q: "" }])),
    });
    const ids = m.cards.map((c) => c.id);
    expect(stars(open(ids.slice(0, 3)), m)).toBe(0);
    expect(stars(open(ids.slice(0, 4)), m)).toBe(1);
    expect(stars(open(ids.slice(0, 6)), m)).toBe(2);
    expect(stars(open(ids), m)).toBe(3);
  });
});

describe("議事録の 決まり", () => {
  const notes: MinutesNotes = {
    opened: ["pay", "budget", "deadline"],
    half: ["start"],
    undecided: ["photo"],
  };
  const good = {
    decided: "予算は 50万円です。ページは 6月の 終わりまでに 作ります。",
    open: "写真は まだ 相談中です。",
    next: "来週、山本社長の メールを 待ちます。",
  };

  it("3つとも ○で 合格", () => {
    const r = judgeMinutesRule(m, good, notes);
    expect(r.items).toEqual({ decided: "ok", open: "ok", next: "ok" });
    expect(r.passed).toBe(true);
    expect(r.source).toBe("rule");
  });

  it("決まった ことは 事実が 2つ 以上（1つなら △）", () => {
    const r = judgeMinutesRule(m, { ...good, decided: "予算は 50万円です。" }, notes);
    expect(r.items.decided).toBe("partial");
    expect(r.passed).toBe(false);
    expect(minutesFix(m, r, "decided")).toBe("決まった ことを もう 1つ 書きましょう。");
    // 開いた カードが 1まいなら 1つで よい
    expect(decidedFacts(m, "予算は 50万円です。", { ...notes, opened: ["budget"] })).toEqual({
      count: 1,
      need: 1,
    });
    // 開いて いない カードの 事実は 数えない
    expect(
      decidedFacts(m, "給料は 30万円です。", { ...notes, opened: ["budget", "deadline"] }).count,
    ).toBe(0);
  });

  it("5字より 短い 欄は ✕", () => {
    const r = judgeMinutesRule(m, { ...good, next: "はい。" }, notes);
    expect(r.items.next).toBe("missing");
    expect(minutesFix(m, r, "next")).toBe("だれが・いつ・何を するかを 書きましょう。");
  });

  it("まだ 決まって いない ことは、写真・相談中・半分の カードの 言葉", () => {
    expect(
      judgeMinutesRule(m, { ...good, open: "いつから 働くかは まだです。" }, notes).items.open,
    ).toBe("ok");
    expect(judgeMinutesRule(m, { ...good, open: "とくに ありません。" }, notes).items.open).toBe(
      "partial",
    );
  });

  it("次に する ことは 来週・メール・返事・確認 など", () => {
    expect(
      judgeMinutesRule(m, { ...good, next: "ページを がんばって 作ります。" }, notes).items.next,
    ).toBe("partial");
  });

  it("です・ます で 書いて いない 欄は ○に しない", () => {
    expect(minutesPolite("予算は 50万円。")).toBe(false);
    expect(minutesPolite("予算は 50万円です。6月までに 作ります。")).toBe(true);
    const r = judgeMinutesRule(m, { ...good, open: "写真は まだ 相談中。" }, notes);
    expect(r.items.open).toBe("partial");
    expect(r.impolite).toEqual(["open"]);
    expect(minutesFix(m, r, "open")).toBe("です・ます で 書きましょう。");
  });

  it("単語が同じでも、決まったことを否定・未決を決定・次の行動を否定すると正解ではない", () => {
    const r = judgeMinutesRule(
      m,
      {
        decided: "50万円でも 6月でも ありません。",
        open: "写真は 決まりました。",
        next: "誰にも 連絡しません。",
      },
      notes,
    );
    expect(r.items).toEqual({ decided: "missing", open: "missing", next: "missing" });
    expect(r.passed).toBe(false);
  });

  it("メモは 欄の 名前と 書いた 文", () => {
    expect(minutesMemo(m, good)).toContain("決まった こと: 予算は 50万円です。");
  });
});

it("上級の予算では、別のテーマや単なる感想で開かない", () => {
  const first = say(initMeeting(m.id, members), "ページの予算はいくらですか", "budget");
  for (const q of ["給料はいくらですか", "いくらか分かりません。"]) {
    expect(say(first.s, q).j.step).toBe("followMiss");
  }
  expect(say(first.s, "具体的にいくらですか").j.step).toBe("opened");
});

/** 点検の 直し: 店長の「どんな」・月の 数字での 確かめ・議事録の「まだ」の 欄。 */
describe("深掘りの 言い方（学生が 書きそうな 確かめ方）", () => {
  const opens = (card: string, first: string, q: string) => {
    const s = say(initMeeting(m.id, members), first, card).s;
    return say(s, q).j.step;
  };

  it("店長の 仕事: 「どんな」でも 開く", () => {
    for (const q of [
      "どんな 仕事ですか",
      "どんなことをしますか",
      "具体的に何をしますか",
      "たとえば何をしますか",
      "もう少しくわしく教えてください",
      "くわしく教えてください",
      "何をしますか",
      "店長はどんなことをしますか",
    ])
      expect(opens("job2", "店長の仕事は何ですか", q), q).toBe("opened");
    for (const q of ["そうですか", "給料はいくらですか", "いつからですか", "分かりました。"])
      expect(opens("job2", "店長の仕事は何ですか", q), q).not.toBe("opened");
  });

  it("働き始める 月: 月の 数字で 確かめても 開く", () => {
    for (const q of [
      "8月ですか",
      "7月ですか",
      "9月ですか",
      "何月ですか",
      "いつですか",
      "具体的にいつですか",
      "8月ごろですか",
      "7月か8月ですか",
      "何月から働きますか",
      "いつからですか",
    ])
      expect(opens("start", "いつから働きますか", q), q).toBe("opened");
    for (const q of ["50万円ですか", "いくらですか", "そうですか", "写真はありますか"])
      expect(opens("start", "いつから働きますか", q), q).not.toBe("opened");
  });
});

describe("議事録の「まだ 決まって いない こと」", () => {
  const notes: MinutesNotes = {
    opened: ["pay", "budget", "deadline"],
    half: ["start"],
    undecided: ["photo"],
  };
  const good = {
    decided: "予算は 50万円です。ページは 6月の 終わりまでに 作ります。",
    open: "写真は まだ 相談中です。",
    next: "来週、山本社長の メールを 待ちます。",
  };
  const openOf = (open: string) => judgeMinutesRule(m, { ...good, open }, notes).items.open;

  it("名前だけでも ○（欄の 名前が もう「まだ」と 言って いる）", () => {
    for (const t of [
      "店の 写真です。",
      "写真の ことです。",
      "写真が まだです。",
      "写真は まだ 相談中です。",
      "写真は まだ 決まって いません。",
      "いつから 働くかです。",
      "いつから 働くかは まだ 決まって いません。",
      "写真と いつから 働くかです。",
      "相談中の ことです。",
    ])
      expect(openOf(t), t).toBe("ok");
  });

  it("関係ない 文・決まった・反対の 意味は ○に しない", () => {
    for (const t of ["とくに ありません。", "予算の ことです。", "はい、分かりました。"])
      expect(openOf(t), t).toBe("partial");
    expect(openOf("写真は 決まりました。")).toBe("missing");
    expect(openOf("写真では ありません。")).not.toBe("ok");
  });

  it("直す 文は「〜は まだ 決まって いません。」の 形", () => {
    const r = judgeMinutesRule(m, { ...good, open: "とくに ありません。" }, notes);
    expect(minutesFix(m, r, "open")).toContain("まだ 決まって いません");
  });
});

describe("上級の はじまり", () => {
  const texts = (stageJson.sections as { beats: { t: string; text?: string }[] }[])
    .flatMap((s) => s.beats)
    .map((b) => b.text ?? "");
  it("初級の 続きだと 言い、深掘りの 意味を 教える", () => {
    expect(texts).toContain("前の ミーティングの 続きです。");
    expect(texts).toContain("あいまいな 答えを、くわしく 聞きます。");
    expect(texts.some((t) => t.includes("深掘り"))).toBe(true);
  });
});

describe("3回 続けて 合格できない ときの 見本（議事録）", () => {
  it("見本は 合格する", () => {
    const mn = m.adv!.minutes;
    const model = mn.model!;
    const notes: MinutesNotes = {
      opened: ["pay", "budget", "deadline"],
      half: ["start"],
      undecided: ["photo"],
    };
    const r = judgeMinutesRule(
      m,
      { decided: model.decided!, open: model.open!, next: model.next! },
      notes,
    );
    expect(r.passed).toBe(true);
  });
});
