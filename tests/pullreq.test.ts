import { describe, expect, it } from "vitest";
import pullreqsJson from "../content/pullreqs.json";
import stage2Json from "../content/stages/stage2.json";
import tipsJson from "../content/tips.json";
import wordsJson from "../content/words.json";
import { pullreqsFile, stageFile } from "../src/content/schema";
import { judgePullLine } from "../src/lib/pullreqs";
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
      .filter((b) => b.t === "panel" && b.id === "pullreq")
      .map((b) => (b as { mode?: string }).mode);
    expect(modes.length).toBeGreaterThan(0);
    for (const m of modes) expect(ids.has(m ?? ""), m).toBe(true);
  });

  it("ステージ2は、プルリクエストを 見てから、イシューで 確認を 伝える 順", () => {
    const beats = stageFile.parse(stage2Json).sections.find((s) => s.id === "s02-bug-work")!.beats;
    const tip = beats.findIndex((b) => b.t === "tip" && b.id === "pull-request");
    const pr = beats.findIndex((b) => b.t === "panel" && b.id === "pullreq");
    const issue = beats.findIndex((b) => b.t === "panel" && b.id === "tickets");
    expect(tip).toBeGreaterThanOrEqual(0);
    expect(tip).toBeLessThan(pr);
    expect(pr).toBeLessThan(issue);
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
