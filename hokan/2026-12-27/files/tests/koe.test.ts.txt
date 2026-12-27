import { describe, expect, it } from "vitest";
import { hendySystem, KOE_SCENE, SAVE_ANSWER_FN, saveAnswerFn } from "@/lib/jiko/hendy";
import { newRecord, nextSpeaker, setStatus } from "@/lib/jiko/rules";
import { countGrades, heardOf, setGrade, type KoeRecord } from "@/lib/koe";
import { cleanKoeRecord } from "@/lib/koe-records";

/** 「声で 言う（1分）」（docs/design/04_ことばと読む補助.md §14）。 */

const now = new Date("2027-03-05T03:00:00Z");

describe("先生が 付ける 評価", () => {
  it("言えた・もう1回を 付け、まだに もどすと 消える", () => {
    let r: KoeRecord = newRecord("p1", "ソク");
    r = setGrade(r, "ok", now);
    expect(r.grade).toBe("ok");
    expect(r.gradedAt).toBe(now.toISOString());
    r = setGrade(r, "again", now);
    expect(r.grade).toBe("again");
    r = setGrade(r, "todo", now);
    expect(r.grade).toBeUndefined();
    expect(r.gradedAt).toBeUndefined();
  });

  it("人数: 付けて いない 人（後日・欠席も）は まだ", () => {
    const a = setGrade(newRecord("a", "A"), "ok", now);
    const b = setGrade(newRecord("b", "B"), "again", now);
    const c = setStatus(newRecord("c", "C"), "absent", now);
    expect(countGrades([a, b, c, newRecord("d", "D")])).toEqual({ ok: 1, again: 1, todo: 2 });
  });

  it("状態と 次の 人は 自己紹介と 同じ（後日・欠席は 呼ばない）", () => {
    const list: KoeRecord[] = [
      setStatus(newRecord("a", "A"), "later", now),
      setStatus(newRecord("b", "B"), "done", now),
      newRecord("c", "C"),
    ];
    expect(nextSpeaker(list, "order")?.id).toBe("c");
  });
});

describe("答えの 文字", () => {
  it("聞きとった 文字、無ければ 記録の 関数の 文。先生が 読んだ ときは 空", () => {
    const r: KoeRecord = {
      ...newRecord("p", "P"),
      turns: [
        { q: "what", heard: "ポイントの 計算を 作りました" },
        { q: "hard", heard: "", saved: "仕様書が 大変でした" },
        { q: "next", heard: "" },
      ],
    };
    expect(heardOf(r, "what")).toBe("ポイントの 計算を 作りました");
    expect(heardOf(r, "hard")).toBe("仕様書が 大変でした");
    expect(heardOf(r, "next")).toBe("");
    expect(heardOf(undefined, "what")).toBe("");
  });

  it("端末や DB から 読んだ 物を 形に 合わせる（へんな 評価は 落とす）", () => {
    const ok = cleanKoeRecord({ id: "p", name: "P", status: "done", grade: "ok", gradedAt: "t" });
    expect(ok?.grade).toBe("ok");
    expect(ok?.status).toBe("done");
    const bad = cleanKoeRecord({ id: "p", grade: "perfect", gradedAt: "t" });
    expect(bad?.grade).toBeUndefined();
    expect(cleanKoeRecord(null)).toBeNull();
    expect(cleanKoeRecord({ name: "x" })).toBeNull();
  });
});

describe("ヘンディさんの 指示文", () => {
  it("自己紹介の 指示文は 今までどおり（5つの 質問・入社式）", () => {
    expect(SAVE_ANSWER_FN.parameters.properties.question.description).toBe(
      "The question number, 1 to 5.",
    );
    expect(SAVE_ANSWER_FN.description).toContain("self-introduction");
    expect(hendySystem(false)).toContain("self-introductions of new employees");
  });

  it("声で 言うは 3つの 質問・決まった 答えを 求めない・点を 付けない", () => {
    expect(
      saveAnswerFn(3, "short speaking practice").parameters.properties.question.description,
    ).toBe("The question number, 1 to 3.");
    const s = hendySystem(true, KOE_SCENE);
    expect(s).toContain("no fixed right answer");
    expect(s).toContain("never give a score");
    expect(s).not.toContain("self-introductions");
  });
});
