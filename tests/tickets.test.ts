import { describe, expect, it } from "vitest";
import stage2Json from "../content/stages/stage2.json";
import stage3Json from "../content/stages/stage3.json";
import talksJson from "../content/talks.json";
import ticketsJson from "../content/tickets.json";
import { stageFile, ticketsFile } from "../src/content/schema";
import {
  fixedIssueNo,
  judgeTicketComment,
  myIssueNo,
  myIssueTitle,
  resetMyIssues,
  saveMyIssue,
  useMyIssues,
} from "../src/lib/tickets";

const boards = ticketsFile.parse(ticketsJson).boards;
const board = (id: string) => boards.find((b) => b.id === id)!;

describe("チケット（アプリの 中の イシューの 画面）", () => {
  it("どの board も、開く イシュー（goal）が 一覧に あり、自分の イシューで、開いて いる", () => {
    for (const b of boards) {
      const goal = b.issues.find((i) => i.no === b.goal);
      expect(goal, b.id).toBeDefined();
      expect(goal!.mine, b.id).toBe(true);
      expect(goal!.state, b.id).toBe("open");
    }
  });

  it("台本が 開く チケットの mode が、全部 content/tickets.json に ある", () => {
    const ids = new Set(boards.map((b) => b.id));
    for (const json of [stage2Json, stage3Json]) {
      const modes = stageFile
        .parse(json)
        .sections.flatMap((s) => s.beats)
        .filter((b) => b.t === "panel" && b.id === "tickets")
        .map((b) => (b as { mode?: string }).mode);
      expect(modes.length).toBeGreaterThan(0);
      for (const m of modes) expect(ids.has(m ?? ""), m).toBe(true);
    }
  });

  it("コメントは 自分で 書く。お手本の 文は 合格し、足りない 文は 不合格に なる", () => {
    const bug = board("stage2-bug").comment.keywords;
    expect(judgeTicketComment("確認しました。直って います。", bug)).toBe(true);
    expect(judgeTicketComment("かくにんしました。もんだい ありません。問題 ないです。", bug)).toBe(
      true,
    );
    expect(judgeTicketComment("確認しました。", bug)).toBe(false);
    expect(judgeTicketComment("はい", bug)).toBe(false);

    const c = board("stage2-bug").comment;
    for (const ok of [
      "確認しました。直って います。",
      "確認しました。問題 ありません。",
      "確認しました。合計が 変わりました。",
      "確認しました。合計は 正しいです。",
      "もう一度 確認しました。バグは 直りました。",
      "確認しました。だいじょうぶです。",
      "かくにんしました。なおって います。",
      "見ました。直って います。ありがとう ございます。",
      "テストしました。問題は ありません。",
      "確認しました。前は 問題が ありましたが、今は 直って います。",
      "確認しました。OKです。",
    ])
      expect(judgeTicketComment(ok, c.keywords, c.reject), ok).toBe(true);
    for (const ng of [
      "確認しました。直って いません。",
      "確認しました。まだ 直って いないです。",
      "確認しました。問題が あります。",
      "確認しました。合計が 変わりません。",
      "確認して いません。直って います。",
      "確認しました。大丈夫じゃ ありません。",
      "確認しました。",
      "直って います。",
    ])
      expect(judgeTicketComment(ng, c.keywords, c.reject), ng).toBe(false);

    const take = board("aoba-take").comment.keywords;
    expect(judgeTicketComment("わたしが します。", take)).toBe(true);
    expect(judgeTicketComment("ok", take)).toBe(false);

    const done = board("aoba-done").comment.keywords;
    expect(judgeTicketComment("下調べが 終わりました。新しい 店は プノンペンです。", done)).toBe(
      true,
    );
    expect(judgeTicketComment("終わりました。", done)).toBe(false);
  });

  it("aoba-30 は 開く → 数を 直す → コメント。直す 行は 1つで、見本の コメントは 合格", () => {
    const b = board("aoba-30");
    expect(b.steps).toEqual(["open", "edit", "comment"]);
    const rows = b.issues.find((i) => i.no === b.goal)!.comments.filter((c) => c.edit);
    expect(rows).toHaveLength(1);
    const edit = rows[0]!.edit!;
    expect([edit.number, edit.want]).toEqual(["10", "8"]);
    expect(rows[0]!.text).toContain(edit.number);
    expect(b.edit!.ladder.look.target).toBe(`ticket-comment-${edit.id}`);
    const { keywords, reject, model } = b.comment;
    expect(judgeTicketComment(model!, keywords, reject)).toBe(true);
    expect(judgeTicketComment("人数を 直しました。", keywords, reject)).toBe(false);
  });

  it("見積もり: 14時に 間に合わない 時間も 選べる・理由は「〜ので」で 書く", () => {
    const est = board("aoba-take").estimate!;
    expect(board("aoba-take").steps).toContain("estimate");
    expect(est.hours.some((h) => h > est.max)).toBe(true);
    expect(est.hours.some((h) => h <= est.max)).toBe(true);
    expect(judgeTicketComment("ページが 3つ あるので、2時間 かかります。", est.keywords)).toBe(
      true,
    );
    expect(judgeTicketComment("2時間です。", est.keywords)).toBe(false);
  });

  it("おくれそうな ときの コメント: すみません・おくれそう・〜までに の 3つが 要る", () => {
    const late = board("aoba-late").comment.keywords;
    expect(
      judgeTicketComment(
        "すみません、パソコンの アップデートで おくれそうです。12時までに できます。",
        late,
      ),
    ).toBe(true);
    expect(judgeTicketComment("申し訳ありません。遅れます。11時半までに 終わります。", late)).toBe(
      true,
    );
    expect(judgeTicketComment("すみません、おくれそうです。", late)).toBe(false);
    expect(judgeTicketComment("12時までに できます。", late)).toBe(false);
  });

  it("ステージ3は、朝礼（声の 会話 chorei）→ イシューを 受ける → 下調べ → イシューを 閉じる の 順", () => {
    expect(talksJson.talks.some((x) => x.id === "chorei")).toBe(true);
    const beats = stageFile.parse(stage3Json).sections.flatMap((s) => s.beats);
    const at = (id: string, mode: string) =>
      beats.findIndex(
        (b) => b.t === "panel" && b.id === id && (b as { mode?: string }).mode === mode,
      );
    const order = [
      at("talk", "chorei"),
      at("tickets", "aoba-take"),
      at("research", "aoba"),
      at("tickets", "aoba-done"),
    ];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("学生が 作った イシュー（テスターの 報告書から。§2-3）", () => {
  const draft = {
    where: "フード注文画面",
    action: "＋を 押しました",
    actual: "合計が 変わりませんでした。",
    expected: "合計も 変わる はずです",
  };
  it("報告書を 出すと、番号が goal から 順に 付く。同じ 画面は 書きかえ（番号は 同じ）", () => {
    resetMyIssues();
    saveMyIssue({ task: "login", screen: "ログイン画面", draft });
    saveMyIssue({ task: "food", screen: "フード注文画面", draft });
    saveMyIssue({ task: "login", screen: "ログイン画面", draft: { ...draft, actual: "ちがう" } });
    const list = useMyIssues.getState().issues;
    expect(list.map((i) => i.task)).toEqual(["login", "food"]);
    expect(list[0]!.draft.actual).toBe("ちがう");
    expect(myIssueNo(list, "food", 12)).toBe(13);
    expect(myIssueNo(list, "notice", 12)).toBeNull();
    // 直した バグ（food）の イシューが goal。無ければ 1つ目
    expect(fixedIssueNo(list, "food", 12)).toBe(13);
    expect(fixedIssueNo(list, "booking", 12)).toBe(12);
    expect(fixedIssueNo([], "food", 12)).toBeNull();
    resetMyIssues();
    expect(useMyIssues.getState().issues).toEqual([]);
  });
  it("題は「画面： どう なったか」（終わりの「。」を 取る）", () => {
    expect(myIssueTitle({ screen: "フード注文画面", draft })).toBe(
      "フード注文画面： 合計が 変わりませんでした",
    );
  });
  it("ステージ2の board は、学生の イシューを 出す", () => {
    const own = board("stage2-bug").own!;
    expect(own.task).toBe("food");
    expect(own.wait.who).toBe("hendy");
  });
});
