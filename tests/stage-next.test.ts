import { describe, expect, it } from "vitest";
import { nextRequiredStage } from "@/app/stage-next";
import { STAGE_ORDER } from "@/app/stage-order";
import { t } from "@/lib/t";

const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };
const afterStage1 = { afterStageId: "stage1" };

describe("修了証と地図の次の仕事", () => {
  it("入社→バグ→チケット→2つ目の チケット→セキュリティ。ランチとコンビニは完了していなくてよい", () => {
    const saved = { stage1: done };
    const link = nextRequiredStage(saved, null, afterStage1);
    expect(link).toMatchObject({
      stageId: "stage2",
      href: "/stage/stage2",
      actionKey: "cert.nextRequiredStart",
    });
    expect(nextRequiredStage(saved, null)).toEqual(link);
    expect(link && t(link.actionKey, { stage: t(link.titleKey) })).toContain("はじめる");
    expect(
      nextRequiredStage({ ...saved, stage2: done }, null, { afterStageId: "stage2" })?.href,
    ).toBe("/stage/ticket");
    expect(
      nextRequiredStage({ ...saved, stage2: done, ticket: done }, null, { afterStageId: "ticket" })
        ?.href,
    ).toBe("/stage/ticket2");
    expect(
      nextRequiredStage({ ...saved, stage2: done, ticket: done, ticket2: done }, null, {
        afterStageId: "ticket2",
      })?.href,
    ).toBe("/stage/security");
  });

  it("保存した場面から再開。無効になった古い場面IDは最初から", () => {
    const good = { stage1: done, stage2: { section: "s02-bug-work" } };
    expect(nextRequiredStage(good, null, afterStage1)).toMatchObject({
      href: "/stage/stage2?from=s02-bug-work",
      sectionId: "s02-bug-work",
      actionKey: "cert.nextRequiredResume",
    });
    expect(
      nextRequiredStage({ ...good, stage2: { section: "old-section" } }, null, afterStage1)?.href,
    ).toBe("/stage/stage2");
  });

  it("先生が止めた保存場面は開かない。別の仕事にも飛ばさない", () => {
    const saved = { stage1: done, stage2: { section: "s02-bug-work" } };
    const openUntil = { stage2: "s01-tester-start", "area-aoba": "open" };
    expect(nextRequiredStage(saved, openUntil, afterStage1)).toBeNull();
    expect(nextRequiredStage(saved, { stage2: "s02-bug-work" }, afterStage1)?.sectionId).toBe(
      "s02-bug-work",
    );
  });

  it("地図では先生が開けた仕事のエリアを優先する", () => {
    expect(nextRequiredStage({}, { "area-protect": "open" })?.stageId).toBe("security");
    // 何も 始めて いない 人は、前の 日の 準備から（docs/design/36_パソコンの準備.md §9）
    expect(nextRequiredStage({}, {})?.stageId).toBe("junbi");
    expect(nextRequiredStage({ junbi: done }, {})?.stageId).toBe("stage1");
    expect(nextRequiredStage({ junbi: done }, {}, { afterStageId: "junbi" })?.stageId).toBe(
      "stage1",
    );
  });

  it("まだ終わっていないステージの修了証や仕事をすべて終えた場合は直行を出さない", () => {
    const full = Object.fromEntries(
      STAGE_ORDER.filter((s) => s.road === "work" && !s.optionalExperience).map((s) => [
        s.save,
        done,
      ]),
    );
    expect(nextRequiredStage({}, null, afterStage1)).toBeNull();
    expect(nextRequiredStage(full, null, { afterStageId: "shogai" })).toBeNull();
    expect(nextRequiredStage(full, null)).toBeNull();
  });
});
