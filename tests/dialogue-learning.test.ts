import { describe, expect, it } from "vitest";
import tasks from "@content/bug-tasks.json";
import sheet from "@content/skillsheet.json";
import data from "@content/talks.json";
import { talksFile } from "@/content/schema";
import { judgeBugReport } from "@/lib/ai/decisions";
import { bugRetryCue } from "@/lib/bug-report";
import { rankFollows } from "@/lib/talk-deep";
import { requestsReplay, lacksTalkDetail } from "@/lib/talk-feedback";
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
    ]) {
      expect(requestsReplay(s), s).toBe(true);
    }
    expect(requestsReplay("もう一度 テストします。")).toBe(false);
    expect(requestsReplay("もう一回 やってみました。")).toBe(false);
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
      get("mensetsu-renshu").steps[1]!,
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
