import { describe, expect, it } from "vitest";
import {
  ANSWER_MAX,
  LABEL_MAX,
  cleanItemId,
  clip,
  hashText,
  nextTry,
  toAnswerPayload,
} from "@/lib/answers-rules";

const where = { stageId: "stage2", sectionId: "s03-report" };

describe("答えの 記録の 決まり", () => {
  it("同じ 文は 同じ しるし、ちがう 文は ちがう しるしに なる", () => {
    expect(hashText("どの 電車に 乗りますか。")).toBe(hashText("どの 電車に 乗りますか。"));
    expect(hashText("どの 電車に 乗りますか。")).not.toBe(hashText("どの 出口から 出ますか。"));
    expect(hashText("あ")).toMatch(/^[a-z0-9]+$/);
  });

  it("問題の id に 日本語が 入って いたら、しるしに 直す", () => {
    expect(cleanItemId("mail:yamamoto-thanks:subject")).toBe("mail:yamamoto-thanks:subject");
    const id = cleanItemId("form:名前");
    expect(id).toMatch(/^[A-Za-z0-9:._-]+$/);
    expect(id.startsWith("form:")).toBe(true);
    expect(cleanItemId("x".repeat(300)).length).toBe(120);
  });

  it("文を 1行に ならして、長さを 切る", () => {
    expect(clip("  今日は\n 報告します。 ", 50)).toBe("今日は 報告します。");
    const long = clip("あ".repeat(900), ANSWER_MAX);
    expect(Array.from(long).length).toBe(ANSWER_MAX);
    expect(long.endsWith("…")).toBe(true);
  });

  it("何回目の 答えかを 問題ごとに 数える", () => {
    const counts = new Map<string, number>();
    expect(nextTry(counts, "a")).toBe(1);
    expect(nextTry(counts, "a")).toBe(2);
    expect(nextTry(counts, "b")).toBe(1);
    for (let i = 0; i < 200; i++) nextTry(counts, "a");
    expect(nextTry(counts, "a")).toBe(99);
  });

  it("送る 形に 直す（文を 切る・判定の しかたの 初めは rule）", () => {
    const row = toAnswerPayload(
      {
        kind: "write",
        itemId: "wrap:stage2-day:result",
        label: "結論".repeat(200),
        answer: "バグを 3つ 報告しました。",
        result: "part",
      },
      where,
      2,
    );
    expect(row).toMatchObject({
      stage_id: "stage2",
      section_id: "s03-report",
      kind: "write",
      item_id: "wrap:stage2-day:result",
      answer: "バグを 3つ 報告しました。",
      result: "part",
      try: 2,
      judge: "rule",
    });
    expect(Array.from(row?.label ?? "").length).toBe(LABEL_MAX);
    expect(
      toAnswerPayload(
        { kind: "speak", itemId: "t", label: "", answer: "", result: "ok", judge: "ai" },
        where,
        1,
      )?.judge,
    ).toBe("ai");
  });

  it("置き場（ステージ・場面）が 決まりに 合わない ときは 送らない", () => {
    const a = { kind: "choice", itemId: "c", label: "", answer: "", result: "ok" } as const;
    expect(toAnswerPayload(a, { stageId: "", sectionId: "s01" }, 1)).toBeNull();
    expect(toAnswerPayload(a, { stageId: "Stage 1", sectionId: "s01" }, 1)).toBeNull();
    expect(toAnswerPayload(a, { stageId: "words", sectionId: "daily" }, 1)).not.toBeNull();
  });

  it("英語ヒントを 見た ときだけ used_en_hint: true を 入れる（未マイグレーションDB互換）", () => {
    const base = {
      kind: "word",
      itemId: "word:check:teikiken",
      label: "定期券",
      answer: "定期券",
      result: "ok",
    } as const;
    expect(toAnswerPayload(base, where, 1)?.used_en_hint).toBeUndefined();
    expect(toAnswerPayload({ ...base, usedEnHint: true }, where, 1)?.used_en_hint).toBe(true);
  });
});
