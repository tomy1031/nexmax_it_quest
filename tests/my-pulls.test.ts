import { describe, expect, it } from "vitest";
import myPullsJson from "../content/my-pulls.json";
import reviewJson from "../content/stages/review.json";
import { myPullsFile, stageFile } from "../src/content/schema";
import { fileOf, judgeConstFix } from "../src/lib/code-fix";
import {
  decidedPull,
  isPoliteReply,
  judgeCommentLine,
  judgeReply,
  parseMyPullMode,
  stepAtLeast,
} from "../src/lib/my-pulls";
import { kangaeById } from "../src/lib/yoyaku";

const pull = myPullsFile.parse(myPullsJson).pulls[0]!;
const change = pull.comments.find((c) => c.kind === "change")!;
const question = pull.comments.find((c) => c.kind === "question")!;

describe("自分の プルリクエストに 来た レビュー（docs/design/09 §9）", () => {
  it("コメントの 行は before と after の 中に あり、変わった 行（＋）に 付いて いる", () => {
    for (const c of pull.comments) {
      expect(pull.before.find((l) => l.no === c.line)?.sign, c.id).toBe("+");
      expect(pull.after.find((l) => l.no === c.afterLine)?.sign, c.id).toBe("+");
    }
    // 3回 だめな ときの 見本は、直した あとの コードと 同じで、見かたを 通る
    const after = pull.after.map((l) => l.code);
    for (const code of pull.fix.model) expect(after).toContain(code);
    expect(judgeConstFix(fileOf(pull.after), fileOf(pull.before), pull.fix.value).ok).toBe(true);
  });

  it("どの 行の 話か: コメントの 行だけが 正解", () => {
    expect(judgeCommentLine(change, change.line)).toBe(true);
    expect(judgeCommentLine(change, question.line)).toBe(false);
    // 同じ 話の ほかの 行（2つ目の 8）も 正解
    expect(judgeCommentLine(change, 9)).toBe(true);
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

  it("なぜの 返事: 理由の 形なら 合格（中身の ○✕は 出さない）", () => {
    for (const ok of [
      "長いと、お客さまが 途中で やめるからです。",
      "お客さまが すぐ 書けるからです。",
      "長いと 読むのが 大変なので です。",
      "長いと お客さまが 途中で やめる ため",
      "長いと お客さまが 途中で やめる ため。",
      "欄は 必要ないと 思ったからです。",
    ])
      expect(judgeReply(ok, question.checks).passed, ok).toBe(true);
    // 理由の 形が 無い
    expect(judgeReply("任意に しました。", question.checks).first).toBe("reason");
    // くだけた 形
    expect(judgeReply("長いと やめるからだ。", question.checks).first).toBe("polite");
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

  it("台本の mode と step", () => {
    expect(parseMyPullMode("yoyaku-form:reply")).toMatchObject({ step: "reply" });
    expect(parseMyPullMode("yoyaku-form")).toMatchObject({ step: "read" });
    expect(stepAtLeast("merge", "fix")).toBe(true);
    expect(stepAtLeast("read", "fix")).toBe(false);
    const modes = stageFile
      .parse(reviewJson)
      .sections.flatMap((s) => s.beats)
      .filter((b) => b.t === "panel" && b.id === "mypull")
      .map((b) => (b as { mode?: string }).mode);
    expect(modes).toEqual([
      "yoyaku-form:read",
      "yoyaku-form:fix",
      "yoyaku-form:reply",
      "yoyaku-form:merge",
    ]);
  });
});

describe("打ち合わせで 決めた 形に 合わせる（decidedPull）", () => {
  const line = (lines: typeof pull.before, no: number) => lines.find((l) => l.no === no)!.code;

  it.each([
    ["nini", "  memo:   { required: false, maxLength: 100 },"],
    ["hitotsu", "  memo:   { required: false, maxLength: 20 },"],
    ["ato", "  memo:   { show: false, maxLength: 100 },"],
  ] as const)("%s: コードの 行・コメント・見本が かわり、直し方は 同じ", (kata, code) => {
    const mine = decidedPull(pull, kata);
    expect(line(mine.before, 7)).toBe(code);
    expect(line(mine.after, 9)).toBe(code);
    const why = mine.comments.find((c) => c.id === "why")!;
    const { review } = kangaeById(kata);
    expect(why).toMatchObject({ ...review, line: 7, afterLine: 9 });
    expect(judgeReply(why.model!, why.checks).passed).toBe(true);
    expect(judgeConstFix(fileOf(mine.after), fileOf(mine.before), mine.fix.value).ok).toBe(true);
  });

  it("打ち合わせを して いない ときは、任意の 欄", () => {
    expect(parseMyPullMode("yoyaku-form:read").pull).toEqual(decidedPull(pull, "nini"));
  });
});

describe("返事の 判定を 広げた 所（A134〜A136）", () => {
  it.each([
    "定数を 作りました。確認して ください。",
    "8に 名前を 付けました。ご確認 お願いします。",
    "定数を 使いました。ご確認 お願いします。",
    "定数を 足しました。ご確認 お願いします。",
    "定数に しました。チェックを お願いします。",
    "500を 定数に しました。レビューを お願いします。",
    "MAX_MESSAGEを 作りました。もう 一度 見て ください。",
    "定数を 作りました。確認 お願いします。",
    "数字を 定数に 変えました。ご確認 お願いいたします。",
    "修正しました。チェックして ください。",
    "定数に 直しました。見て いただけますか。",
  ])("直した 報告 正しい: %s", (text) => {
    expect(judgeReply(text, change.checks).passed).toBe(true);
  });
  it.each([
    "定数を 作ります。確認 お願いします。",
    "定数は まだ 作って いません。確認 お願いします。",
    "定数を 作りましたか。確認 お願いします。",
    "定数を 作りました。",
    "OK",
  ])("直した 報告 まちがい: %s", (text) => {
    expect(judgeReply(text, change.checks).passed).toBe(false);
  });
  it("お手本の 返事は 判定に 通る（3回 まちがえた あと この 文で 先へ 進む）", () => {
    for (const c of pull.comments) {
      expect(c.model, c.id).toBeTruthy();
      expect(judgeReply(c.model!, c.checks).passed, c.id).toBe(true);
    }
  });
});
