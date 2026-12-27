import { REMOVED_SECTIONS } from "@/lib/section-removed";
import { describe, expect, it } from "vitest";
import bosai from "@content/stages/bosai.json";
import denwa from "@content/stages/denwa.json";
import mail from "@content/stages/mail.json";
import review from "@content/stages/review.json";
import sekkei from "@content/stages/sekkei.json";
import shogai from "@content/stages/shogai.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import stage1 from "@content/stages/stage1.json";
import yubin from "@content/stages/yubin.json";
import { stageFile } from "@/content/schema";
import { clearedStageIds } from "@/lib/class-answers";
import { buildClassTable, isLocked, type ClassRow } from "@/lib/progress-rules";
import {
  ADDED_LATER,
  clearSections,
  renamedSection,
  withSplitSections,
} from "@/lib/section-splits";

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
    expect(ids.slice(at, at + 4)).toEqual(["s15-hall", "s15-shacho", "s15-jiko", "s17-fukuso"]);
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
    expect(lockedAt("s15-jiko")[0]).toBe("s17-fukuso");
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

    // 前の 台本の 記録（s16-jugyo は 2026-12-27 に 無くしたが、前の 人の 記録には 残って いる）
    const old = [...ids.filter((id) => id !== "s15-shacho" && id !== "s15-jiko"), "s16-jugyo"];
    const cleared = [{ id: "stage1", sections: stage.sections }];
    expect(
      clearedStageIds(
        old.map((id) => row(id)),
        cleared,
      ),
    ).toEqual(["stage1"]);
    expect(
      clearedStageIds(
        old.filter((x) => x !== "s17-fukuso").map((id) => row(id)),
        cleared,
      ),
    ).toEqual([]);
    // 先生の 表: 会場の 次へ 進んだ 人は、分けた 場面は「終わり」
    const cells = buildClassTable(
      [row("s15-hall"), row("s16-jugyo"), row("s17-fukuso", false)],
      "stage1",
      ids,
    )[0]!.cells;
    expect([cells["s15-shacho"]!.state, cells["s15-jiko"]!.state]).toEqual(["done", "done"]);
    expect(cells["s17-fukuso"]!.state).toBe("doing");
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

describe("台本を 作り直して 場面が 変わった ステージ（電話・設計書・レビュー・メール・エラー）", () => {
  it.each([
    [denwa, ["s01-denwa", "s02-memo", "s03-modoru"]],
    [sekkei, ["s01-ticket", "s02-yomu", "s03-awanai", "s04-naosu"]],
    [review, ["r01-read", "r02-fix", "r03-reply", "r04-merge"]],
    [mail, ["s01-yotei", "s02-katachi", "s03-kaku", "s04-kimaru"]],
    [shogai, ["s01-renraku", "s02-saigen", "s03-issue", "s04-fix", "s05-owabi"]],
  ] as const)("$0.id: 前の 台本を 終えた 人は、クリアの まま", (raw, old) => {
    const st = stageFile.parse(raw);
    const cleared = (done: readonly string[]) =>
      clearedStageIds(
        done.map((x) => ({ ...row(x), stage_id: st.id })),
        [{ id: st.id, sections: st.sections }],
      );
    expect(cleared(old)).toEqual([st.id]);
    expect(cleared(old.slice(0, -1))).toEqual([]);
    // 「つづきから」の 場所は、今の 台本に ある
    const ids = st.sections.map((s) => s.id);
    for (const id of old) expect(ids).toContain(renamedSection(st.id, id));
  });
});

describe("2026-12-27 の 見直しで 無くした 場面", () => {
  const stages = import.meta.glob<{ id: string; sections: { id: string }[] }>(
    "../content/stages/*.json",
    { eager: true, import: "default" },
  );
  const idsOf = new Map(Object.values(stages).map((s) => [s.id, s.sections.map((x) => x.id)]));
  it("無くした id は 今の 台本に 無く、つづきの 場面は 今の 台本に ある", () => {
    for (const [stage, map] of Object.entries(REMOVED_SECTIONS)) {
      const ids = idsOf.get(stage);
      for (const [gone, resume] of Object.entries(map)) {
        expect(ids, stage).toBeDefined();
        expect(ids, `${stage} ${gone}`).not.toContain(gone);
        expect(ids, `${stage} ${resume}`).toContain(renamedSection(stage, gone));
        expect(resume).toBe(renamedSection(stage, resume));
      }
    }
  });
});
