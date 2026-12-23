import { describe, expect, it } from "vitest";
import pullreqsJson from "../content/pullreqs.json";
import stage2Json from "../content/stages/stage2.json";
import tipsJson from "../content/tips.json";
import wordsJson from "../content/words.json";
import { pullreqsFile, stageFile } from "../src/content/schema";
import { judgePullLine, judgeReviewRule, repliesForLine } from "../src/lib/pullreqs";
import { judgeTicketComment } from "../src/lib/tickets";

const pulls = pullreqsFile.parse(pullreqsJson).pulls;
const pull = (id: string) => pulls.find((p) => p.id === id)!;

describe("プルリクエスト（アプリの 中の プルリクエストの 画面）", () => {
  it("データが 形に 合い、id が 重ならない", () => {
    expect(pulls.length).toBeGreaterThan(0);
    expect(new Set(pulls.map((p) => p.id)).size).toBe(pulls.length);
  });

  it("台本が 開く プルリクエストの mode が、全部 content/pullreqs.json に ある", () => {
    const ids = new Set(pulls.map((p) => p.id));
    const modes = stageFile
      .parse(stage2Json)
      .sections.flatMap((s) => s.beats)
      .flatMap((b) => (b.t === "choice" ? b.options.flatMap((o) => o.then ?? []) : [b]))
      .filter((b) => b.t === "panel" && b.id === "pullreq")
      .map((b) => (b as { mode?: string }).mode);
    expect(modes.length).toBeGreaterThan(0);
    for (const m of modes) expect(ids.has(m ?? ""), m).toBe(true);
  });

  it("ステージ2は、直した 画面を 確かめた あと。プルリクエストは おまけ（見なくても イシューへ 進める）", () => {
    const beats = stageFile.parse(stage2Json).sections.find((s) => s.id === "s02-bug-work")!.beats;
    const fix = beats.findIndex((b) => b.t === "panel" && b.id === "fix-check");
    const at = beats.findIndex((b) => b.t === "choice");
    const issue = beats.findIndex((b) => b.t === "panel" && b.id === "tickets");
    expect(fix).toBeGreaterThanOrEqual(0);
    expect(fix).toBeLessThan(at);
    expect(at).toBeLessThan(issue);
    const pick = beats[at]!;
    if (pick.t !== "choice") throw new Error("choice では ない");
    expect(pick.options.every((o) => o.correct)).toBe(true);
    expect(pick.options.map((o) => (o.then ?? []).map((b) => b.t))).toEqual([[], ["tip", "panel"]]);
    expect(tipsJson.tips.some((x) => x.id === "pull-request")).toBe(true);
    expect(wordsJson.words.some((x) => x.id === "pull-request")).toBe(true);
  });

  it("diff の 行の 番号は 1から 順。足した 行と 消した 行が ある。コードに 日本語が 無い", () => {
    for (const p of pulls) {
      expect(
        p.diff.map((l) => l.no),
        p.id,
      ).toEqual(p.diff.map((_, i) => i + 1));
      expect(p.diff.some((l) => l.sign === "+")).toBe(true);
      expect(p.diff.some((l) => l.sign === "-")).toBe(true);
      for (const l of p.diff) expect(l.code).toMatch(/^[\x20-\x7e]*$/);
    }
  });

  it("質問の 答えは、diff に ある 行（空の 行では ない）を 指す", () => {
    for (const p of pulls) {
      for (const q of p.questions) {
        for (const no of q.answer) {
          const line = p.diff.find((l) => l.no === no);
          expect(line, `${p.id}/${q.id}`).toBeDefined();
          expect(line!.code.trim().length, `${p.id}/${q.id}`).toBeGreaterThan(0);
        }
      }
    }
    const fix = pull("stage2-fix");
    const added = fix.questions.find((q) => q.id === "added")!;
    for (const no of added.answer) expect(fix.diff.find((l) => l.no === no)!.sign).toBe("+");
    const total = fix.questions.find((q) => q.id === "total")!;
    for (const no of total.answer)
      expect(fix.diff.find((l) => l.no === no)!.code).toContain("price * x.qty");
    expect(judgePullLine(added.answer, 4)).toBe(true);
    expect(judgePullLine(added.answer, 3)).toBe(false);
  });

  it("レビューの コメントは 自分で 書く。お手本の 文は 合格し、足りない 文は 不合格に なる", () => {
    const k = pull("stage2-fix").comment.keywords;
    expect(judgeTicketComment("確認しました。問題 ありません。", k)).toBe(true);
    expect(judgeTicketComment("確認しました。直って います。", k)).toBe(true);
    expect(judgeTicketComment("かくにんしました。だいじょうぶです。", k)).toBe(true);
    expect(judgeTicketComment("コードを 読みました。いいと 思います。", k)).toBe(true);
    expect(judgeTicketComment("確認しました。", k)).toBe(false);
    expect(judgeTicketComment("問題 ありません。", k)).toBe(false);
    expect(judgeTicketComment("はい", k)).toBe(false);
    expect(judgeTicketComment("ok", k)).toBe(false);
  });
});

describe("プルリクエストの 行の 質問（レビューの コメント）", () => {
  const fix = pull("stage2-fix");
  const replies = fix.review!.replies;
  it("ていねいな 質問は 合格。返事は 質問に 合う もの", () => {
    const r = judgeReviewRule("ここは なぜ 変えましたか。", replies);
    expect(r).toMatchObject({ polite: true, question: true, passed: true, reply: "why" });
    expect(judgeReviewRule("テストは しましたか？", replies).reply).toBe("test");
    expect(judgeReviewRule("renderAll は 何を しますか。", replies).reply).toBe("what");
    expect(judgeReviewRule("どうしてですか。", replies).passed).toBe(true);
    expect(judgeReviewRule("これで いいですか。", replies).reply).toBe("fine");
    expect(judgeReviewRule("他の 画面は どうですか。", replies).reply).toBe("other-screens");
    // ことばが 合わない ときは other の 返事（変えた 理由）
    expect(judgeReviewRule("むずかしいですか。", replies).reply).toBe("why");
  });
  it("同じ 質問でも、選んだ 行で 返事が 変わる", () => {
    const on = (line: number) =>
      judgeReviewRule("これは 何ですか。", repliesForLine(replies, line)).reply;
    expect(on(3)).toBe("line-removed");
    expect(on(4)).toBe("line-added");
  });
  it("ていねいで ない・質問の 形で ない・短すぎる 文は 不合格", () => {
    expect(judgeReviewRule("なぜ 変えた？", replies)).toMatchObject({
      polite: false,
      question: true,
      passed: false,
    });
    expect(judgeReviewRule("ここを 変えました。", replies)).toMatchObject({
      polite: true,
      question: false,
      passed: false,
    });
    expect(judgeReviewRule("なぜか", replies).passed).toBe(false);
  });
  it("直した バグの 画面が ある。返事の id が 重ならない", () => {
    expect(fix.task).toBe("food");
    expect(replies.length).toBeGreaterThan(0);
    expect(new Set(replies.map((r) => r.id)).size).toBe(replies.length);
  });
});
