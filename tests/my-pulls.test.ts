import { describe, expect, it } from "vitest";
import myPullsJson from "../content/my-pulls.json";
import reviewJson from "../content/stages/review.json";
import { myPullsFile, stageFile } from "../src/content/schema";
import {
  isPoliteReply,
  judgeCommentLine,
  judgeReply,
  parseMyPullMode,
  stepAtLeast,
} from "../src/lib/my-pulls";

const pull = myPullsFile.parse(myPullsJson).pulls[0]!;
const change = pull.comments.find((c) => c.kind === "change")!;
const question = pull.comments.find((c) => c.kind === "question")!;

describe("自分の プルリクエストに 来た レビュー（docs/design/09 §9）", () => {
  it("コメントの 行は before と after の 中に あり、変わった 行（＋）に 付いて いる", () => {
    for (const c of pull.comments) {
      expect(pull.before.find((l) => l.no === c.line)?.sign, c.id).toBe("+");
      expect(pull.after.find((l) => l.no === c.afterLine)?.sign, c.id).toBe("+");
    }
    // 直した あとの 行は、直し方の 正解の コードと 同じ
    const ok = pull.fix.options.find((o) => o.correct)!;
    const after = pull.after.map((l) => l.code);
    for (const code of ok.code) expect(after).toContain(code);
    expect(pull.fix.options.filter((o) => o.correct)).toHaveLength(1);
    for (const o of pull.fix.options.filter((x) => !x.correct)) expect(o.miss).toBeTruthy();
  });

  it("どの 行の 話か: コメントの 行だけが 正解", () => {
    expect(judgeCommentLine(change, change.line)).toBe(true);
    expect(judgeCommentLine(change, question.line)).toBe(false);
  });

  it("直した ことの 返事: 「修正しました。ご確認 お願いします。」は 合格", () => {
    expect(judgeReply("修正しました。ご確認 お願いします。", change.checks).passed).toBe(true);
    expect(judgeReply("定数に 直しました。確認を お願いいたします。", change.checks).passed).toBe(
      true,
    );
  });

  it("山田さんの 返事（OK・言い返す）は 不合格", () => {
    const ok = judgeReply("OK", change.checks);
    expect(ok.passed).toBe(false);
    expect(ok.first).toBe("fixed");
    const argue = judgeReply("前も これで 動きました。直しません。", change.checks);
    expect(argue.passed).toBe(false);
    // ていねいでも、言い返す 文は ていねいの ✕
    const polite = judgeReply("修正は 必要ないと 思います。確認 お願いします。", change.checks);
    expect(polite.items.find((i) => i.id === "polite")?.ok).toBe(false);
  });

  it("くだけた 文は ていねいの ✕（直す ことは 1つだけ）", () => {
    const r = judgeReply("修正した。確認 よろしく", change.checks);
    expect(r.passed).toBe(false);
    expect(r.first).toBe("polite");
    expect(isPoliteReply("修正しました。ご確認 お願いします。")).toBe(true);
    expect(isPoliteReply("修正した。")).toBe(false);
  });

  it("なぜの 返事: 理由の 形と 空白の 話が 両方 あれば 合格", () => {
    expect(
      judgeReply("空白 だけの 名前を、空と 同じに する ためです。", question.checks).passed,
    ).toBe(true);
    expect(
      judgeReply("スペース だけでも 送信 できて しまう からです。", question.checks).passed,
    ).toBe(true);
    // 理由の 形が 無い
    expect(judgeReply("空白を 消しました。", question.checks).first).toBe("reason");
    // 空白の 話が 無い
    expect(judgeReply("ヘンディさんが 言った からです。", question.checks).first).toBe("topic");
  });

  it.each([
    ["まだ修正していません。ご確認お願いします。", "fixed"],
    ["これから修正します。見てください。", "fixed"],
    ["修正しましたか。ご確認お願いします。", "fixed"],
    ["修正しました。自分で確認しました。", "ask"],
  ])("完了・確認依頼が足りない場合は該当欄を返す: %s", (text, first) => {
    expect(judgeReply(text, change.checks).first).toBe(first);
  });

  it.each([
    "500を定数に修正しました。ご確認お願いします。",
    "contact.jsの数字を定数にしました。もう一度見てください。",
    "しゅうせいしました。かくにんをおねがいします。",
    "変更しました。確認していただけますか。",
  ])("変更済みの事実と確認の依頼を伝える: %s", (text) => {
    expect(judgeReply(text, change.checks).passed).toBe(true);
  });

  it.each([
    ["空白が好きだからです。", false],
    ["スペースがあるからです。", false],
    ["空白だけでも送信できるようにするためです。", false],
    ["空白をそのまま送信したいからです。", false],
    ["空白だけの名前を送らないためです。", true],
    ["スペースだけの名前を未入力にするためです。", true],
    ["くうはくだけでそうしんできてしまうからです。", true],
  ])("空白を消す理由と結果を確かめる: %s", (text, passes) => {
    const result = judgeReply(text, question.checks);
    expect(result.passed).toBe(passes);
    if (!passes) expect(result.first).toBe("topic");
  });

  it("台本の mode と step", () => {
    expect(parseMyPullMode("contact-fix:reply")).toMatchObject({ step: "reply" });
    expect(parseMyPullMode("contact-fix")).toMatchObject({ step: "read" });
    expect(stepAtLeast("merge", "fix")).toBe(true);
    expect(stepAtLeast("read", "fix")).toBe(false);
    const modes = stageFile
      .parse(reviewJson)
      .sections.flatMap((s) => s.beats)
      .filter((b) => b.t === "panel" && b.id === "mypull")
      .map((b) => (b as { mode?: string }).mode);
    expect(modes).toEqual([
      "contact-fix:read",
      "contact-fix:fix",
      "contact-fix:reply",
      "contact-fix:merge",
    ]);
  });
});
