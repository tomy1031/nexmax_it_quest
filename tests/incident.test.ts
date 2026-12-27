import { describe, expect, it } from "vitest";
import {
  allTried,
  EMPTY_ISSUE,
  INCIDENTS,
  initialIssue,
  judgeIssue,
  parseIncidentMode,
  stepResults,
  type IssueTexts,
} from "@/lib/incident";
import { TICKET_BOARDS } from "@/lib/tickets";
import { PULL_REQUESTS } from "@/lib/pullreqs";

/** 本番の エラー（障害。docs/design/09_チケットと朝礼.md §8）の 決まりの 判定。 */
const incident = INCIDENTS.find((x) => x.id === "aoba-reserve")!;

const GOOD: IssueTexts = {
  title: "スマホで、予約の ボタンが 押せない",
  where: "Aobaの 予約の ページ",
  action: "スマホの 幅で、「席を 予約する」を 押しました",
  actual: "何も 起きません",
  expected: "予約の 画面が 開く はずです",
  why: "お客さまが 予約 できないので、重要度が 高いです。",
};

describe("本番の エラーの 画面の mode", () => {
  it("「id:issue」を 分ける。分からない ときは 再現", () => {
    expect(parseIncidentMode("aoba-reserve:issue").mode).toBe("issue");
    expect(parseIncidentMode("aoba-reserve:verify").mode).toBe("verify");
    expect(parseIncidentMode("aoba-reserve").mode).toBe("repro");
    expect(parseIncidentMode("nai:repro").incident.id).toBe("aoba-reserve");
  });

  it("イシューの 組・プルリクエストが つながって いる", () => {
    const board = TICKET_BOARDS.find((b) => b.id === incident.board);
    expect(board?.own?.task).toBe(incident.id);
    const pull = PULL_REQUESTS.find((p) => p.id === "shogai-fix");
    expect(pull?.task).toBe(incident.id);
    expect(pull?.issue).toBe(board?.goal);
  });
});

describe("再現の 手順", () => {
  const steps = incident.repro.steps;

  it("押して いない 幅は まだ（null）。最後に 押した 結果を 使う", () => {
    expect(stepResults(steps, [])).toEqual([null, null]);
    const r = stepResults(steps, [
      { device: "pc", ok: true },
      { device: "sp", ok: false },
    ]);
    expect(r).toEqual([true, false]);
    expect(allTried(r)).toBe(true);
  });

  it("スマホの 幅だけ 押せない、が 再現の 正しい 結果", () => {
    expect(steps.map((s) => s.ok)).toEqual([true, false]);
    expect(incident.repro.done).toContain("スマホ");
  });
});

describe("イシューを 書く", () => {
  it("はじめから 入って いる 文は、その 欄の 決まりを 通る（学生は 題と 重要度だけ）", () => {
    expect(judgeIssue(incident.issue, initialIssue(incident.issue), "high").items).toEqual({
      title: false,
      where: true,
      action: true,
      actual: true,
      expected: true,
    });
  });

  it("全部 書けて、重要度が「高い」なら 合格", () => {
    const r = judgeIssue(incident.issue, GOOD, "high");
    expect(r.passed).toBe(true);
    expect(r.fix).toBeNull();
  });

  it("どの 幅かを 書かないと ✕（題と した こと）", () => {
    const r = judgeIssue(
      incident.issue,
      { ...GOOD, title: "予約の ボタンが 押せない", action: "「席を 予約する」を 押しました" },
      "high",
    );
    expect(r.items.title).toBe(false);
    expect(r.items.action).toBe(false);
    expect(r.fix).toBe("title");
  });

  it("重要度が「低い」だと 不正解（欄が 全部 よい ときに 直す こと）", () => {
    const r = judgeIssue(incident.issue, GOOD, "low");
    expect(r.priority).toBe(false);
    expect(r.passed).toBe(false);
    expect(r.fix).toBe("priority");
  });

  it("理由は、予約できない影響がないと ✕", () => {
    const r = judgeIssue(incident.issue, { ...GOOD, why: "お客さまが 困ります。" }, "high");
    expect(r.why).toBe(false);
    expect(r.fix).toBe("why");
  });

  it("欄ごとに違う事実を指し、他の欄は正解のまま", () => {
    const wrong = {
      where: "Aobaの 会社情報ページです。",
      action: "スマホで メニューを タップしました。",
      actual: "何も 困りません。予約できました。",
      expected: "開く 必要は ありません。",
      why: "お客さまに 影響は ありません。",
    };
    for (const [field, text] of Object.entries(wrong)) {
      const result = judgeIssue(incident.issue, { ...GOOD, [field]: text }, "high");
      expect(result.passed).toBe(false);
      expect(result.fix).toBe(field);
      for (const [key, ok] of Object.entries(result.items)) expect(ok).toBe(key !== field);
    }
  });

  it("かな・タップ・別の言い方で同じ事実を伝えたら正解", () => {
    expect(
      judgeIssue(
        incident.issue,
        {
          title: "すまほで よやくを おせません",
          where: "よやくの がめん",
          action: "スマホで よやくの ボタンを タップしました",
          actual: "なにも でません",
          expected: "よやくの フォームが ひらきます",
          why: "おきゃくさまは よやく できません",
        },
        "high",
      ).passed,
    ).toBe(true);
  });

  it("空の イシューは 題から 直す", () => {
    const r = judgeIssue(incident.issue, EMPTY_ISSUE, null);
    expect(r.passed).toBe(false);
    expect(r.fix).toBe("title");
  });
});
