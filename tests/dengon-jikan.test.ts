import { describe, expect, it } from "vitest";
import { DENGON_MEMOS, judgeDengonField } from "@/lib/dengon";

/** 電話の 折り返しの 時間（4時・6時）の 欄。学生が 書きそうな 正しい 答えを 落とさず、反対の 意味は 止める。 */
const field = (memoId: string) =>
  DENGON_MEMOS.find((m) => m.id === memoId)!.fields.find((f) => f.id === "jikan")!;
const status = (memoId: string, text: string) => judgeDengonField(text, field(memoId));

describe("4時までの メモ（会社の 電話）", () => {
  it.each([
    "4時までに電話する",
    "4時までに折り返し電話してください",
    "4時までに お電話 ください",
    "4時まで",
    "4時までに折り返し",
    "午後4時までに電話をする",
    "16時までに連絡",
    "16:00までに",
    "4時までに電話をお願いします",
    "山本社長に4時までに電話する",
    "今日の4時までに電話してください。",
    "四時までに電話します",
  ])("正しい: %s", (text) => {
    expect(status("aoba-yamamoto", text)).toBe("ok");
  });
  it.each([
    "4時までに電話しません",
    "5時までに電話する",
    "2時30分まで",
    "4時半までに電話する",
    "午前4時まで",
    "4時と5時までに電話する",
    "16時05分までに電話",
    "4月16日までに電話する",
    "電話する",
  ])("まちがい: %s", (text) => {
    expect(status("aoba-yamamoto", text)).toBe("missing");
  });
});

describe("6時までの メモ（会社の 電話 上級。5時から 6時に 変わった）", () => {
  it.each([
    "6時までに電話する",
    "6時までに折り返し電話してください",
    "6時までに携帯に電話",
    "18時までに電話してください",
    "午後6時までに電話をお願いします",
    "5時ではなく6時までに電話する",
    "6時までに電話をください",
    "六時までに電話する",
    "6時まで 携帯",
    "18:00までに電話する",
  ])("正しい: %s", (text) => {
    expect(status("umeda-tencho", text)).toBe("ok");
  });
  it.each([
    "5時までに電話する",
    "5時までに電話してください",
    "5時と6時までに電話する",
    "6時半までに電話する",
    "午前6時まで",
    "6時までに電話しません",
    "18時30分までに",
  ])("まちがい: %s", (text) => {
    expect(status("umeda-tencho", text)).toBe("missing");
  });
});
