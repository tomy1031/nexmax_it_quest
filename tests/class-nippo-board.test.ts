import { describe, expect, it } from "vitest";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import { nippoDays, nippoRowOf } from "@/lib/class-nippo-board";

let id = 0;
const row = (who: string, at: string, item: string, answer: string) =>
  ({
    id: ++id,
    profile_id: who,
    display_name: who,
    created_at: new Date(at).toISOString(),
    stage_id: "stage2",
    section_id: "s01",
    kind: "write",
    item_id: item,
    label: "",
    answer,
    result: "ok",
    try: 1,
  }) as unknown as ClassAnswerRow;

const D = "free:nippo-day:";

describe("先生の 画面の 日報（class-nippo-board）", () => {
  it("日報の 行だけを 見分ける（ステージの「夕方の 日報」や ほかの 答えは 入れない）", () => {
    expect(nippoRowOf(`${D}did`)).toBe("did");
    expect(nippoRowOf("free:nippo-yugata:did")).toBeNull();
    expect(nippoRowOf(`${D}other`)).toBeNull();
    expect(nippoRowOf("nippo-day:did")).toBeNull();
  });

  it("1人 1日 1枚。3行を まとめて、まだ 出して いない 人も 出す", () => {
    const [day] = nippoDays([
      row("b", "2026-12-15T10:00:00", `${D}did`, "会社へ 行きました。"),
      row("b", "2026-12-15T10:00:00", `${D}next`, "次は 日報を 書きます。"),
      row("a", "2026-12-15T09:00:00", "choice:x", "はい"),
    ]);
    expect(day!.date).toBe("2026-12-15");
    expect(day!.sheets).toHaveLength(1);
    expect(day!.sheets[0]!.lines).toEqual({
      did: "会社へ 行きました。",
      learned: "",
      next: "次は 日報を 書きます。",
    });
    expect(day!.missing.map((m) => m.name)).toEqual(["a"]);
  });

  it("書き直したら 新しい 分だけ（前に 書いて 今は 消した 行は 出さない）", () => {
    const [day] = nippoDays([
      row("a", "2026-12-15T10:00:00", `${D}did`, "まえ"),
      row("a", "2026-12-15T10:00:00", `${D}learned`, "消した 行"),
      row("a", "2026-12-15T10:20:00", `${D}did`, "あと"),
    ]);
    expect(day!.sheets[0]!.lines).toEqual({ did: "あと", learned: "", next: "" });
  });

  it("新しい 日が 先。日報が 1つも 無い 日は 出さない", () => {
    const days = nippoDays([
      row("a", "2026-12-14T10:00:00", `${D}did`, "1"),
      row("a", "2026-12-16T10:00:00", `${D}did`, "2"),
      row("a", "2026-12-15T10:00:00", "choice:x", "はい"),
    ]);
    expect(days.map((d) => d.date)).toEqual(["2026-12-16", "2026-12-14"]);
  });
});
