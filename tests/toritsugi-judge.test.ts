import { describe, expect, it } from "vitest";
import talksJson from "@content/talks.json";
import type { Talk } from "@/content/schema";
import { DENGON_MEMOS, EMPTY_DENGON, judgeDengonRule } from "@/lib/dengon";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";

/**
 * 電話の 取り次ぎ（toritsugi）の 書いて 伝える 判定（A119〜A122）。
 * 正しい 短い 答えを 落とさず、「さん」を 付けた 文・意味が 反対の 文は 止める。
 */
const talks = (talksJson as unknown as { talks: Talk[] }).talks;
const talk = (id: string) => talks.find((x) => x.id === id)!;

/** 書く 形（TalkWrite）と 同じ 見かた。 */
function writeOk(id: string, text: string): boolean {
  const w = talk(id).write!;
  return (
    !conflictsWithTask(id, 0, text) &&
    Boolean(judgeWorkplaceReply(id, 0, text, "", true) ?? repeatOk(text, w.check, w.need))
  );
}

describe("いない ことを 伝える（A119・A120）", () => {
  it.each([
    "申し訳 ございません。ヘンディは ただいま 席を 外して おります。折り返し お電話 いたしましょうか。",
    "ヘンディは 今 席を 外して おります。折り返し お電話 いたしましょうか。",
    "ヘンディは 今 いません。あとで 電話します。",
    "ヘンディは 今 いません。あとで 電話しても いいですか。",
    "ヘンディは ただいま 席を 外して おります。あとで 折り返し お電話 いたします。",
    "すみません。ヘンディは 席に いません。折り返し 電話しましょうか。",
    "申し訳 ございません。ヘンディは 席を 外して おります。後ほど お電話 いたしましょうか。",
    "ヘンディは いま 席を はずして おります。折り返し でんわ しましょうか。",
    "ヘンディは 席を 外して います。あとで 電話を しても いいですか。",
    "申し訳ありません。ヘンディは 不在です。折り返し お電話 します。",
  ])("正しい: %s", (text) => {
    expect(writeOk("toritsugi-seki", text)).toBe(true);
  });
  it.each([
    // 「さん」を 付けた（自分の 会社の 人に）
    "申し訳 ございません。ヘンディさんは ただいま 席を 外して おります。折り返し お電話 いたしましょうか。",
    "ヘンディさんは 今 いません。あとで 電話します。",
    // 席に いる（反対）
    "ヘンディは 席に います。折り返し お電話 いたしましょうか。",
    // 折り返しの お願いは お客さまに 電話を お願いする 文
    "ヘンディは 席を 外して おります。折り返し お電話を お願いします。",
    // 片方だけ
    "ヘンディは いません。",
    "折り返し お電話 いたしましょうか。",
    // 電話しない
    "ヘンディは 席を 外して おります。電話は しません。",
  ])("まちがい: %s", (text) => {
    expect(writeOk("toritsugi-seki", text)).toBe(false);
  });
  it("声の 1つ目の 返事でも「さん」は 通らない", () => {
    expect(judgeWorkplaceReply("toritsugi-seki", 0, "ヘンディさんは 席を 外して おります。")).toBe(
      false,
    );
    expect(judgeWorkplaceReply("toritsugi-seki", 0, "ヘンディは 席を 外して おります。")).toBe(true);
  });
});

describe("待って もらう（A121）", () => {
  const check = (text: string) =>
    writeOk("toritsugi-shosho", text) && repeatOk(text, talk("toritsugi-shosho").steps[0]!.check!, 1);
  it.each([
    "少々 お待ち ください。",
    "お待ち ください。",
    "少々 お待ちください。",
    "ヘンディですね。お待ち ください。",
    "ヘンディですね。少々 お待ち ください。",
    "しょうしょう おまち ください。",
    "少し お待ち ください。",
    "お待ち いただけますか。",
  ])("正しい: %s", (text) => {
    expect(check(text)).toBe(true);
  });
  it.each(["ヘンディですね。", "はい。分かりました。", "待ちます。"])("まちがい: %s", (text) => {
    expect(check(text)).toBe(false);
  });
});

describe("用件の メモ（A122）", () => {
  const memo = DENGON_MEMOS.find((m) => m.id === "toritsugi-yamamoto")!;
  const status = (ken: string) =>
    judgeDengonRule({ ...EMPTY_DENGON, dare: "Aobaの 山本社長", ken }, memo).items.ken;
  it.each([
    ["ホームページの 地図", "ok"],
    ["ホームページの 地図の 件", "ok"],
    ["HPの 地図", "ok"],
    ["サイトの マップ", "ok"],
    ["地図の 件", "partial"],
    ["地図", "partial"],
    ["ホームページ", "partial"],
    ["ちず", "partial"],
    ["予約の 画面", "missing"],
    ["新しい メニュー", "missing"],
    ["", "missing"],
  ])("%s → %s", (ken, want) => {
    expect(status(ken)).toBe(want);
  });
  it("「地図の 件」でも メモは 合格（△）", () => {
    const r = judgeDengonRule(
      { ...EMPTY_DENGON, dare: "Aobaの 山本社長", ken: "地図の 件" },
      memo,
    );
    expect(r.passed).toBe(true);
  });
});
