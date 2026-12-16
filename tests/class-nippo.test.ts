import { describe, expect, it } from "vitest";
import {
  checkNippo,
  emptyLines,
  fillBlank,
  lineStatus,
  putEntry,
  resumeOf,
  type NippoEntry,
} from "@/lib/class-nippo-rules";

const entry = (date: string, stageId = "stage1", sectionId = "s05-routemap"): NippoEntry => ({
  date,
  at: `${date}T10:00:00.000Z`,
  stageId,
  sectionId,
  lines: { ...emptyLines(), did: "今日は 改札 まで しました。" },
});

describe("授業の おわりの 日報", () => {
  it("1行の 判定（空・＿＿・日本語で ない・ok）", () => {
    expect(lineStatus("  ")).toBe("empty");
    expect(lineStatus("今日は ＿＿ を しました。")).toBe("blank");
    expect(lineStatus("今日は __ を しました。")).toBe("blank");
    expect(lineStatus("test")).toBe("notJa");
    expect(lineStatus("今日は 電車に 乗りました。")).toBe("ok");
  });

  it("したこと だけ 書けば 出せる。ほかの 行は 空か ok", () => {
    expect(checkNippo({ ...emptyLines(), did: "今日は 入社式 まで しました。" })).toMatchObject({
      ok: true,
      written: 1,
    });
    expect(checkNippo(emptyLines()).ok).toBe(false);
    expect(checkNippo({ did: "今日は 受付 まで しました。", learned: "abc", next: "" }).ok).toBe(
      false,
    );
    expect(
      checkNippo({
        did: "今日は 受付 まで しました。",
        learned: "あいさつが わかりました。",
        next: "次は 入社式です。",
      }),
    ).toMatchObject({ ok: true, written: 3 });
  });

  it("＿＿ に 言葉を 入れる（無ければ うしろに 足す）", () => {
    expect(fillBlank("今日は ＿＿ を しました。", "定期券")).toBe("今日は 定期券 を しました。");
    expect(fillBlank("", "改札")).toBe("改札");
    expect(fillBlank("今日は", "改札")).toBe("今日は 改札");
  });

  it("同じ 日は 置きかえ、新しい ものが 先頭", () => {
    const a = putEntry([], entry("2027-01-06"));
    const b = putEntry(a, entry("2027-01-08", "stage1", "s15-hall"));
    const c = putEntry(b, entry("2027-01-08", "stage1", "s16-jugyo"));
    expect(c.map((e) => `${e.date}:${e.sectionId}`)).toEqual([
      "2027-01-08:s16-jugyo",
      "2027-01-06:s05-routemap",
    ]);
  });

  it("つづきから: 保存の 場面を 先に 使う。終えた ステージは 出さない", () => {
    const list = [entry("2027-01-06")];
    expect(resumeOf([], {})).toBeNull();
    expect(resumeOf(list, {})).toMatchObject({ stageId: "stage1", sectionId: "s05-routemap" });
    expect(resumeOf(list, { stage1: { section: "s07-gate" } })?.sectionId).toBe("s07-gate");
    expect(resumeOf(list, { stage1: { cleared: true } })).toBeNull();
  });
});
