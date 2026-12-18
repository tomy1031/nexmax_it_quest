import review from "@content/stages/review.json";
import { describe, expect, it } from "vitest";
import { iraiFile, type IraiFieldId } from "@/content/schema";
import {
  answeredByFx,
  baseOf,
  INITIAL_IRAI,
  IRAI,
  judgeHatena,
  judgeMemo,
  MEMO_FIELDS,
  mergeIrai,
  rightChip,
} from "@/lib/irai";

/** 先輩の 依頼（docs/design/12_1日目の流れ.md §5-3）の 判定。 */
describe("依頼の データ", () => {
  it("形に 合う", () => {
    expect(iraiFile.safeParse(IRAI).success).toBe(true);
  });
  it("分からない 欄は どこに・いつまで・どう なれば OK の 3つ", () => {
    expect(MEMO_FIELDS).toEqual(["doko", "itsu", "ok"]);
  });
  it("分からない 欄には それぞれ 正解の 札が 1つ ある", () => {
    for (const f of MEMO_FIELDS) expect(rightChip(f)?.correct).toBe(true);
  });
});

describe("？を 置く 謎解き", () => {
  it("分からない 3つに 置けば 正解", () => {
    const r = judgeHatena(new Set<IraiFieldId>(["doko", "itsu", "ok"]));
    expect(r).toEqual({ ok: true, misses: [] });
  });
  it("分かる 欄（何を）に 置くと ✕", () => {
    const r = judgeHatena(new Set<IraiFieldId>(["nani", "doko", "itsu", "ok"]));
    expect(r.ok).toBe(false);
    expect(r.misses.map((x) => x.field)).toEqual(["nani"]);
  });
  it("下書きが 書いて ある 欄（どこに・OK）を 見のがすと ✕", () => {
    const r = judgeHatena(new Set<IraiFieldId>(["itsu"]));
    expect(r.misses.map((x) => x.field)).toEqual(["doko", "ok"]);
  });
});

describe("依頼メモを 札で うめる", () => {
  const right = Object.fromEntries(MEMO_FIELDS.map((f) => [f, rightChip(f)!.id]));
  it("正しい 札で 全部 うめれば 正解", () => {
    expect(judgeMemo(right, "x")).toEqual({ ok: true, misses: [] });
  });
  it("まだ うめて いない 欄が あれば 正解に ならない（✕ も 付かない）", () => {
    const r = judgeMemo({ doko: right.doko }, "x");
    expect(r).toEqual({ ok: false, misses: [] });
  });
  it("ちがう 欄の 札は「この 欄の 答えでは ない」", () => {
    const r = judgeMemo({ ...right, doko: right.itsu, itsu: right.doko }, "wrong-field");
    expect(r.misses).toEqual([
      { field: "doko", text: "wrong-field" },
      { field: "itsu", text: "wrong-field" },
    ]);
  });
  it("同じ 欄の まちがいの 札は、その 札の 理由", () => {
    const r = judgeMemo({ ...right, doko: "doko-ng" }, "x");
    expect(r.ok).toBe(false);
    expect(r.misses[0]?.text).toBe(IRAI.memo.chips.find((c) => c.id === "doko-ng")!.miss);
  });
});

describe("進み具合", () => {
  it("fx の 名前から 答えを 聞いた 欄", () => {
    expect(answeredByFx("irai-ans-doko")).toBe("doko");
    expect(answeredByFx("phone-ring")).toBeNull();
  });
  it("途中の 場面から 始めた ときは、その 前までが 終わって いる", () => {
    expect(baseOf("s01-kiku")).toEqual(INITIAL_IRAI);
    expect(baseOf("s03-shitsumon").hatena).toBe(true);
    expect(baseOf("s04-memo").answered).toEqual(MEMO_FIELDS);
    expect(baseOf("s05-tanaka").memo).toBe(true);
  });
  it("進んで いる 方を 残す", () => {
    const m = mergeIrai(baseOf("s03-shitsumon"), {
      ...INITIAL_IRAI,
      answered: ["doko"],
      ai: "memo",
    });
    expect(m).toEqual({ hatena: true, answered: ["doko"], memo: false, ai: "memo" });
  });
});

describe("依頼とコードレビューの学習順", () => {
  it("依頼文だけでは何が足りないか、実際の確認はどこまでか伝える", () => {
    expect(IRAI.ai.ng).toContain("場所や 動き");
    expect(IRAI.ai.done).toContain("書く 画面が 開きました");
    expect(IRAI.ai.done).not.toContain("送れ");
  });
  it("先に返事の問題を考え、あとで豆知識を見る", () => {
    const beats = review.sections.find((section) => section.id === "r03-reply")!.beats;
    const question = beats.findIndex((beat) => beat.t === "choice");
    const explanation = beats.findIndex((beat) => beat.t === "tip" && beat.id === "review-reply");
    const exercise = beats.findIndex(
      (beat) => beat.t === "panel" && beat.mode === "contact-fix:reply",
    );
    expect(question).toBeGreaterThanOrEqual(0);
    expect(explanation).toBeGreaterThan(question);
    expect(exercise).toBeGreaterThan(explanation);
  });
});
