import { describe, expect, it } from "vitest";
import bosai from "@content/stages/bosai.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import stage1 from "@content/stages/stage1.json";
import yubin from "@content/stages/yubin.json";
import { stageFile } from "@/content/schema";
import { clearedStageIds } from "@/lib/class-answers";
import { buildClassTable, isLocked, type ClassRow } from "@/lib/progress-rules";
import { ADDED_LATER, clearSections, withSplitSections } from "@/lib/section-splits";

const stage = stageFile.parse(stage1);
const ids = stage.sections.map((s) => s.id);
const row = (section_id: string, finished = true): ClassRow => ({
  profile_id: "u1",
  display_name: "ソピア",
  stage_id: "stage1",
  section_id,
  started_at: "2026-12-01T01:00:00Z",
  finished_at: finished ? "2026-12-01T01:10:00Z" : null,
  hint_level: 0,
  wrong: 0,
  words: {},
  check_ok: null,
  check_total: null,
  updated_at: "2026-12-01T01:10:00Z",
});

describe("入社式の 会場を 3つの 場面に 分けた（docs/design/01_ステージ1.md）", () => {
  it("あいさつ・席 → 社長の 話 → 自己紹介 の 順。後ろの 2つは 席に 座った ところから 始まる", () => {
    const at = ids.indexOf("s15-hall");
    expect(ids.slice(at, at + 4)).toEqual(["s15-hall", "s15-shacho", "s15-jiko", "s16-jugyo"]);
    for (const id of ["s15-shacho", "s15-jiko"]) {
      const s = stage.sections.find((x) => x.id === id)!;
      expect([s.scene, s.spawn, s.chapter]).toEqual(["office-hall", "door", 2]);
      expect(s.beats[0]).toMatchObject({ t: "pose", pose: "sit", anchor: "seat-front" });
      expect(s.beats[1]).toMatchObject({ t: "fx", id: "hendy-front" });
    }
    const panels = (id: string) =>
      stage.sections
        .find((x) => x.id === id)!
        .beats.flatMap((b) => (b.t === "panel" ? [`${b.id}:${b.mode ?? ""}`] : []));
    expect(panels("s15-hall")).toEqual(["talk:hendy"]);
    expect(panels("s15-shacho")).toEqual(["listening-lines:shacho-speech", "talk:shacho-check"]);
    expect(panels("s15-jiko")).toEqual(["jiko-prep:", "jiko-listen:"]);
  });

  it("先生は、社長の 話の 前と 後ろで 止められる", () => {
    const lockedAt = (until: string) =>
      ids.filter((id) => isLocked(ids, "stage1", id, { stage1: until }));
    expect(lockedAt("s15-hall")[0]).toBe("s15-shacho");
    expect(lockedAt("s15-shacho")[0]).toBe("s15-jiko");
    expect(lockedAt("s15-jiko")[0]).toBe("s16-jugyo");
  });

  it("分ける 前に 先へ 進んだ 人は、新しい 場面も 終わりに 見える。会場の 途中の 人は まだ", () => {
    expect(withSplitSections("stage1", ["s15-hall", "s16-jugyo"])).toEqual([
      "s15-hall",
      "s16-jugyo",
      "s15-shacho",
      "s15-jiko",
    ]);
    expect(withSplitSections("stage1", ["s15-hall"])).toEqual(["s15-hall"]);
    expect(withSplitSections("stage2", ["s15-hall", "s16-jugyo"])).toHaveLength(2);

    const old = ids.filter((id) => id !== "s15-shacho" && id !== "s15-jiko");
    const cleared = [{ id: "stage1", sections: stage.sections }];
    expect(
      clearedStageIds(
        old.map((id) => row(id)),
        cleared,
      ),
    ).toEqual(["stage1"]);
    expect(
      clearedStageIds(
        old.filter((x) => x !== "s16-jugyo").map((id) => row(id)),
        cleared,
      ),
    ).toEqual([]);
    // 先生の 表: s16 に 入った ところでも、分けた 場面は「終わり」
    const cells = buildClassTable([row("s15-hall"), row("s16-jugyo", false)], "stage1", ids)[0]!
      .cells;
    expect([cells["s15-shacho"]!.state, cells["s15-jiko"]!.state]).toEqual(["done", "done"]);
    expect(cells["s16-jugyo"]!.state).toBe("doing");
    const now = buildClassTable([row("s15-hall"), row("s15-shacho", false)], "stage1", ids)[0]!
      .cells;
    expect([now["s15-shacho"]!.state, now["s15-jiko"]!.state]).toEqual(["doing", "none"]);
  });
});

describe("最後の 後ろに あとから 足した 場面（地震の そなえ・不在票・社内コンペの 練習）", () => {
  it.each([bosai, yubin, idoKikaku].map((x) => [x.id, stageFile.parse(x)] as const))(
    "%s: 足す 前に 終えた 人は、クリアの まま。前の 場面が 足りない 人は まだ",
    (id, st) => {
      const all = st.sections.map((s) => s.id);
      const before = clearSections(id, all);
      // 足した 場面は 台本に あり、最後に まとまって いる
      expect(all).toEqual([...before, ...ADDED_LATER[id]!]);
      const cleared = (done: string[]) =>
        clearedStageIds(
          done.map((x) => ({ ...row(x), stage_id: id })),
          [{ id, sections: st.sections }],
        );
      expect(cleared(before)).toEqual([id]);
      expect(cleared(all)).toEqual([id]);
      expect(cleared(before.slice(0, -1))).toEqual([]);
    },
  );
});
