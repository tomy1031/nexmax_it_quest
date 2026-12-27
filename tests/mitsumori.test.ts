import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/mitsumori.json";
import { judgeMailRule, EMPTY_MAIL, MAILS, type MailTexts } from "../src/lib/mail";
import {
  judgeMarineWrite,
  judgeSort,
  knownPlans,
  marineWork,
  MARINE,
  planItems,
  planOf,
  pokerWord,
  sortStep,
} from "../src/lib/marine";
import { judgeRenrakuRule, judgeSpokenRule, tellItem } from "../src/lib/renraku";

/** 受託：見積もり（docs/design/19_案件の構成.md §20）。日数・金額の 計算と、書く 所の 判定。 */

const answerOf = (work: string, step: string): number => {
  const s = marineWork(work)!.steps.find((x) => x.id === step)!;
  if (s.kind !== "number") throw new Error("number では ない");
  return s.answer;
};

describe("日数と 金額（案A）", () => {
  const a = planOf("a");
  it("作る 60日 → 管理 12・設計 9・テスト 12 → 93日 → 4,650,000円", () => {
    expect(planItems("a").reduce((n, g) => n + g.a, 0)).toBe(60);
    expect(a.make).toBe(60);
    expect(Object.fromEntries(a.others.map((o) => [o.id, o.days]))).toEqual({
      kanri: 12,
      sekkei: 9,
      test: 12,
    });
    expect(a.all).toBe(93);
    expect(a.yen).toBe(4_650_000);
    expect(a.over).toBe(1_650_000);
  });
  it("画面の 文と 答えは 計算と 同じ", () => {
    const [w] = marineWork("kingaku")!.steps;
    expect(w!.kind === "show" && `${w!.lead}${w!.text}`).toMatch(
      new RegExp(`${a.make}日.*${a.all}日`),
    );
    expect(answerOf("kingaku", "yen")).toBe(a.yen);
  });
  it("カードで 決まった 日数は、表の 日数と 同じ", () => {
    for (const r of MARINE.poker.rounds)
      expect(MARINE.gamen.find((g) => g.id === r.gamen)!.a, r.id).toBe(r.final);
  });
  it("自分の 数字は 判定しない（一言だけ 変わる）", () => {
    expect(new Set([1, 3, 10].map(pokerWord)).size).toBe(3);
  });
});

describe("カードの 理由", () => {
  const rule = (id: string) => MARINE.poker.rounds.find((r) => r.id === id)!.write!.rule;
  it.each([
    "どうして 10日ですか。",
    "どうして 10ですか",
    "なぜ 10日 かかりますか。",
    "なぜですか。",
    "10日の 理由は 何ですか。",
    "理由を 教えて もらえますか。",
    "どうして 大きいですか？",
    "ヘンディさん、どうして 10日に しましたか。",
    "どうして そんなに かかりますか。",
    "何が むずかしいですか。",
    "どんな 仕事が ありますか。",
  ])("聞く: ○ %s", (x) => expect(judgeMarineWrite(rule("kyuyo"), x).ok).toBe(true));
  it.each(["10日です。", "わかりました。", "いいですか。", "大きい", "10日に します。"])(
    "聞く: ✕ %s",
    (x) => expect(judgeMarineWrite(rule("kyuyo"), x).ok).toBe(false),
  );
  it.each([
    "人が 多いから、10日です。",
    "夜の 勤務が あるから、8日です。",
    "基準と 同じだから、3日です。",
    "基準より 大変だと 思いました。",
    "表が 大きくて、人も 多いので、8日です。",
    "ますが 多いから。",
    "シフトは 複雑だから、10日です。",
    "場所が たくさん あるから、5日です。",
    "画面が 簡単だから 3日に しました。",
    "基準より むずかしいからです。",
  ])("シフト表の 理由: ○ %s", (x) => expect(judgeMarineWrite(rule("shift"), x).ok).toBe(true));
  it.each(["10日です。", "分かりません。", "好きだから。", "シフト表です。"])(
    "シフト表の 理由: ✕ %s",
    (x) => expect(judgeMarineWrite(rule("shift"), x).ok).toBe(false),
  );
});

describe("3つの 案", () => {
  it("案B 40 → 62日 → 3,100,000円（100,000円 超える）", () => {
    const b = planOf("b");
    expect(planItems("b").reduce((n, g) => n + g.b, 0)).toBe(40);
    expect([b.make, b.all, b.yen, b.over]).toEqual([40, 62, 3_100_000, 100_000]);
    const [s] = marineWork("koeta")!.steps;
    const text = s!.kind === "show" ? s!.text : "";
    for (const n of [b.yen, b.over]) expect(text).toContain(`${n.toLocaleString("en-US")}円`);
  });
  it("案C 30 → 46.5日 → 2,325,000円（予算に 入る）", () => {
    const c = planOf("c");
    expect(planItems("c").reduce((n, g) => n + g.c, 0)).toBe(30);
    expect([c.make, c.all, c.yen, c.over]).toEqual([30, 46.5, 2_325_000, 0]);
    const [s] = marineWork("anc")!.steps;
    expect(s!.kind === "show" && s!.text).toContain(`${c.yen.toLocaleString("en-US")}円`);
  });
  it("計算した 案だけ 金額が 出る", () => {
    expect(knownPlans([])).toEqual([]);
    expect(knownPlans(["mitsumori"])).toEqual(["a"]);
    expect(knownPlans(["mitsumori", "anb"])).toEqual(["a", "b"]);
    expect(knownPlans(["mitsumori", "anb", "an"])).toEqual(["a", "b", "c"]);
  });
  it("メールの 表の 数字は 計算と 同じ", () => {
    const lines = MAILS.find((m) => m.id === "mg-mitsumori")!.attach!.lines;
    (["a", "b", "c"] as const).forEach((id, i) => {
      const p = planOf(id);
      expect(lines[i]).toContain(`${p.all}日・${p.yen.toLocaleString("en-US")}円`);
    });
  });
});

describe("試作で 気づいた こと", () => {
  const s = marineWork("shisaku")!.steps.find((x) => x.id === "kizuki")!;
  const rule = s.kind === "write" ? s.rule : null!;
  it.each([
    "承認は、どこで しますか。",
    "現場の リーダーの 承認は、どこで しますか。",
    "リーダーは どこで 実績を 見ますか。",
    "スタッフは、自分の シフトを どこで 見ますか。",
    "自分の シフトは、どこで 見る ことが できますか？",
    "深夜と 残業は、どこで 分けますか。",
    "深夜の お金は、分けて 計算しますか。",
    "給与の 表に、残業が ありますか。",
    "だれが 実績を 承認しますか。",
    "承認の 画面は ありますか。",
    "シフト表は 印刷できますか。",
  ])("○ %s", (x) => expect(judgeMarineWrite(rule, x).ok).toBe(true));
  it.each([
    "承認が ありません。",
    "どこで しますか。",
    "いいと 思います。",
    "シフト",
    "これは 何ですか。",
  ])("✕ %s", (x) => expect(judgeMarineWrite(rule, x).ok).toBe(false));
});

const mailOk = (id: string, texts: Partial<MailTexts>) => {
  const m = MAILS.find((x) => x.id === id)!;
  return judgeMailRule({ ...EMPTY_MAIL, ...m.model, ...texts }, m).passed;
};
describe("質問の メール（mg-shitsumon）", () => {
  it.each<Partial<MailTexts>>([
    {},
    { subject: "システムの 質問" },
    { subject: "ご確認の お願い" },
    { subject: "教えて ください" },
    { hokoku: "1. リーダーの 承認は、スマホで しますか。" },
    { hokoku: "だれが 承認しますか。" },
    { hokoku: "1. 現場の リーダーは、どこで 承認を しますか？" },
    { hokoku: "1. 承認の 方法を 教えて ください。" },
    { yotei: "2. スタッフは、スマホで シフトを 見ますか。" },
    { yotei: "2. 自分の シフトは、どこで 見る ことが できますか。" },
    { yotei: "スタッフも シフトを 見ますか。" },
    { atena: "森本様" },
  ])("○ %o", (x) => expect(mailOk("mg-shitsumon", x)).toBe(true));
  it.each<Partial<MailTexts>>([
    { atena: "森本さん" },
    { subject: "こんにちは" },
    { hokoku: "よろしく お願いします。" },
    { yotei: "給与は 計算しますか。" },
    { yotei: "じゃあ、シフトは どこで 見ますか。" },
  ])("✕ %o", (x) => expect(mailOk("mg-shitsumon", x)).toBe(false));
});

describe("ヘンディさんに 伝える（hani-mg）", () => {
  const { tell } = tellItem("hani-mg");
  it("見本は 合格する", () => {
    expect(tell.fields).toHaveLength(1);
    expect(judgeSpokenRule(tell.model.join(""), tell.fields).passed).toBe(true);
  });
  const t = (nani: string) => judgeRenrakuRule({ nani }, tell.fields).passed;
  it.each([
    "スタッフにも、全員の 時給が 見えます。",
    "試作の 画面で、時給が 見えます。",
    "ほかの 人の 時給が 見えました。",
    "だれでも 給料を 見る ことが できます。",
    "みんなの お金が 見えて います。",
    "給与の 表で、全員の 時給が 見られます。",
    "スタッフの 画面に、時給が 出て います。",
    "時給が スタッフに 見えます。",
    "全員の 時給が スタッフにも 見えて しまいます。",
    "スタッフも 時給を 見る ことが できます。",
  ])("伝える: ○ %s", (x) => expect(t(x)).toBe(true));
  it.each(["シフトが 見えます。", "時給は 1,200円です。", "見えます。"])("伝える: ✕ %s", (x) =>
    expect(t(x)).toBe(false),
  );
});

describe("見積もりの メール（mg-mitsumori）", () => {
  it.each<Partial<MailTexts>>([
    {},
    { subject: "お見積もり" },
    { subject: "見積もりの 件" },
    { hokoku: "全部 作ると、予算を 超えます。" },
    { hokoku: "案Aは 予算より 高いです。" },
    { hokoku: "全部の 案は、予算に 入りません。" },
    { hokoku: "すみませんが、案Aは 予算を 1,650,000円 超えて います。" },
    { hokoku: "予算を 超えました。" },
    { hokoku: "全部 作る 案は、予算が 足りません。" },
    { yotei: "どれが よいですか。" },
    { yotei: "どの 案が いいですか？" },
    { yotei: "1つ 選んで ください。" },
    { yotei: "ご意見を 教えて ください。" },
  ])("○ %o", (x) => expect(mailOk("mg-mitsumori", x)).toBe(true));
  it.each<Partial<MailTexts>>([
    { atena: "森本さん" },
    { subject: "こんにちは" },
    { hokoku: "全部 作る 案は、予算に 入ります。" },
    { hokoku: "予算を 超えません。" },
    { hokoku: "がんばって 作ります。" },
    { yotei: "よろしく お願いします。" },
  ])("✕ %o", (x) => expect(mailOk("mg-mitsumori", x)).toBe(false));
});

describe("予算を 超えた とき、自分なら どう するか", () => {
  const s = marineWork("soudan")!.steps[0]!;
  const rule = s.kind === "write" ? s.rule : null!;
  it.each([
    "お客さまに 正直に 話します。",
    "森本さんに 電話で 伝えます。",
    "機能を 減らします。",
    "「必ず」の 機能だけ 作ります。",
    "ヘンディさんに 相談します。",
    "案を 2つ 作って、選んで もらいます。",
    "少しだけ 作って、残りは 来年に します。",
    "お客さまに 予算を 聞きます。",
    "安く できる 方法を お客さまと 考えます。",
    "お客さまに 大事な 物を 選んで もらいたいです。",
  ])("○ %s", (x) => expect(judgeMarineWrite(rule, x)).toEqual({ ok: true, fix: "" }));
  it.each([
    "テストを 減らします。",
    "お客さまに 話さないで、だまって 減らします。",
    "分かりません。",
    "機能を 減らす",
    "がんばります。",
  ])("✕ %s", (x) => expect(judgeMarineWrite(rule, x).ok).toBe(false));
});

describe("先に 作る 物を 考える（目的に 戻る）", () => {
  const s = sortStep("modoru", "nokosu")!;
  const put = (f: (id: string) => string) =>
    judgeSort(s, Object.fromEntries(s.cards.map((c) => [c.id, f(c.id)])));
  it("分け方は 自由（正解は 1つでは ない）", () => {
    expect(put((id) => (id === "shift" ? "saki" : "tsugi")).ok).toBe(true);
    expect(put((id) => (id === "kyuyo" ? "saki" : "tsugi")).ok).toBe(true);
  });
  it("全部を 先に すると、予算の 質問が 出る", () => {
    const r = put(() => "saki");
    expect(r.ok).toBe(false);
    expect(r.allIn?.text).toContain("予算");
  });
});

describe("台本", () => {
  it("章と 場面が つながって いる・セリフは 場面ごとに 少ない", () => {
    const nos = stageJson.chapters.map((c) => c.no);
    for (const s of stageJson.sections) {
      expect(nos).toContain(s.chapter);
      const says = s.beats.filter((b) => b.t === "say").length;
      expect(says, s.id).toBeLessThanOrEqual(7);
    }
  });
});
