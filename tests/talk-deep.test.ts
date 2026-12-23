import { describe, expect, it } from "vitest";
import talksJson from "@content/talks.json";
import { talksFile, type Talk } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { followPrompt, matchFollow, rankFollows } from "@/lib/talk-deep";
import { repeatOk } from "@/lib/voice-check";

const TALKS = talksFile.parse(talksJson).talks as Talk[];
const standup = TALKS.find((x) => x.deepOf === "chorei-standup")!.deep!;
const soudan = TALKS.find((x) => x.id === "aoba-soudan")!.deep!;
const bugTalk = TALKS.find((x) => x.id === "stage2-bug-deep")!;
const bug = bugTalk.deep!;

describe("見本なしの 会話（docs/design/09_チケットと朝礼.md §7）", () => {
  it("朝礼の 見本なしは、元の 会話（chorei-standup）に つながる", () => {
    expect(TALKS.some((x) => x.id === "chorei-standup")).toBe(true);
    expect(standup.more).toBe(1);
    expect(soudan.more).toBe(2);
  });

  it("答えに 合う 質問を 先に 並べ、もう 言った ことは あとに 回す", () => {
    const said =
      "昨日はテストでバグを見つけました。今日はサイトを調べます。困っていることはありません。";
    const order = rankFollows(standup.follows, [said], new Set());
    // 「困って いる ことは？」は もう 言ったので いちばん 後ろ
    expect(standup.follows[order.at(-1)!]!.ask).toContain("困って");
    expect(standup.follows[order[0]!]!.ask).toContain("何時ごろ");
  });

  it("困って いる ことを 言わなかった ときは「困って いる ことは？」が 前に 出る", () => {
    const order = rankFollows(standup.follows, ["昨日は休みでした。今日は会議です。"], new Set());
    expect(standup.follows[order[0]!]!.ask).toContain("困って");
  });

  it("サイトに 書いて ある ことを 聞きたいと 言うと「サイトに 書いて ありましたか」", () => {
    const order = rankFollows(soudan.follows, ["新しい店はどこか聞きたいです"], new Set());
    expect(soudan.follows[order[0]!]!.ask).toContain("サイト");
    const asked = new Set([order[0]!]);
    expect(rankFollows(soudan.follows, ["x"], asked)).not.toContain(order[0]);
  });

  it("相手が 言った 文字を 候補と くらべる（かなでも、前に ひとこと 付いても）", () => {
    const lines = ["それは 何時ごろ 終わりそうですか。", "どうやって 調べますか。"];
    expect(matchFollow("なるほど。それは何時ごろ終わりそうですか？", lines, FURIGANA)).toBe(0);
    expect(matchFollow("どうやってしらべますか", lines, FURIGANA)).toBe(1);
    expect(matchFollow("こんにちは", lines, FURIGANA)).toBe(-1);
  });

  it("ステージ2の バグの 報告の あと（§7-7）: キーが 無い ときは 出ず、つながらない ときは 見本の ある 形", () => {
    expect(bugTalk.optional).toBe(true);
    expect(bugTalk.deepFirst).toBe(true);
    expect(bugTalk.steps.every((s) => s.kind === "answer" && s.hint)).toBe(true);
    expect(bug.more).toBe(1);
  });

  it("ステージ2: いつも 起きる → ほかの 画面、ときどき → どんな とき、回数を 言わない → 何回", () => {
    const first = (said: string) =>
      bug.follows[rankFollows(bug.follows, [said], new Set())[0]!]!.ask;
    expect(first("はい、いつも起きます。3回やりました。")).toContain("ほかの");
    expect(first("ときどき起きます。")).toContain("どんな");
    expect(first("はい、起きます。")).toContain("何回");
    // 回数を もう 言った ときは「何回？」を 聞かない（いちばん 後ろ）
    const order = rankFollows(bug.follows, ["5回やって、5回起きました。"], new Set());
    expect(bug.follows[order.at(-1)!]!.ask).toContain("何回");
  });

  it("朝の あいさつ・お礼（§7-8）: 短い 会話で、あとの 台本の 変数を 変えない。3回 だめなら 見本が ある", () => {
    for (const id of ["morning", "morning-thanks"]) {
      const talk = TALKS.find((x) => x.id === id)!;
      const d = talk.deep!;
      expect(d.light, id).toBe(true);
      expect(d.more, id).toBe(1);
      // 見本は その 会話の 合格の 決まりを 通る（出した 見本を まねして 落ちない）
      expect(repeatOk(d.model!, d.check!, d.need!), id).toBe(true);
      for (const f of d.follows) expect(f.model, f.ask).toBeTruthy();
    }
    // 「ありがとう」だけでは、何の お礼か 分からない
    const thanks = TALKS.find((x) => x.id === "morning-thanks")!.deep!;
    expect(repeatOk("ありがとうございます", thanks.check!, thanks.need!)).toBe(false);
    expect(repeatOk("昨日はありがとうございました", thanks.check!, thanks.need!)).toBe(true);
  });

  it("相手への 合図に 候補が 全部 入る", () => {
    const p = followPrompt(["A。", "B。"]);
    expect(p).toContain("1「A。」");
    expect(p).toContain("2「B。」");
  });
});
