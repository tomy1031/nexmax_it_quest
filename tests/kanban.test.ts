import { describe, expect, it } from "vitest";
import stage2Json from "../content/stages/stage2.json";
import stage3Json from "../content/stages/stage3.json";
import { kanbanView, useKanbanSeen } from "../src/stages/stage2/kanban";
import { usePlay } from "../src/stages/play-store";

/** 台本の 中の 画面（panel の id:mode）。カンバンが 見張る 画面が 台本に あるかを 確かめる。 */
function panelsOf(stage: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (o.t === "panel" && typeof o.id === "string")
        out.push(`${o.id}:${(o.mode as string) ?? ""}`);
      Object.values(o).forEach(walk);
    }
  };
  walk(stage);
  return out;
}

describe("オフィスの カンバン（学生の 付せんが 動く）", () => {
  it("見張る 画面は 台本に ある", () => {
    const p2 = panelsOf(stage2Json);
    for (const k of ["tester:", "pullreq:stage2-fix", "tickets:stage2-bug"])
      expect(p2).toContain(k);
    const p3 = panelsOf(stage3Json);
    for (const k of ["tickets:aoba-take", "tickets:aoba-done"]) expect(p3).toContain(k);
  });

  it("ステージ2: テストの 後に 出て、To Do → Doing → Done", () => {
    expect(kanbanView("stage2", "s01-tester-start", [])!.mine).toBeNull();
    expect(kanbanView("stage2", "s02-bug-work", ["tester:"])!.mine!.col).toBe(0);
    expect(kanbanView("stage2", "s02-bug-work", ["tester:", "pullreq:stage2-fix"])!.mine!.col).toBe(
      1,
    );
    const done = kanbanView("stage2", "s02-bug-work", [
      "tester:",
      "pullreq:stage2-fix",
      "tickets:stage2-bug",
    ])!;
    expect(done.mine!.col).toBe(2);
    // ほかの 人の チケット: 閉じた ものは Done、開いて いる ものは Doing
    expect(done.others.map((o) => [o.no, o.col])).toEqual([
      [10, 2],
      [11, 1],
    ]);
  });

  it("ステージ3: To Do → チケットを 受けると Doing → 下調べの 報告で Done", () => {
    expect(kanbanView("stage3", "s01-haizoku", [])!.mine!.col).toBe(0);
    expect(kanbanView("stage3", "s01-haizoku", ["tickets:aoba-take"])!.mine!.col).toBe(1);
    expect(
      kanbanView("stage3", "s01-haizoku", ["tickets:aoba-take", "tickets:aoba-done"])!.mine!.col,
    ).toBe(2);
    // 会議室より 後の 場面から 始めても Done
    expect(kanbanView("stage3", "s03-listen", [])!.mine!.col).toBe(2);
  });

  it("ほかの ステージには 出ない", () => {
    expect(kanbanView("stage1", "s15-hall", [])).toBeNull();
  });

  it("画面を 閉じた ことを 覚え、ステージが かわると 消す", () => {
    usePlay.setState({ stageId: "stage3", panel: { id: "tickets", mode: "aoba-take" } });
    usePlay.setState({ panel: null });
    expect(useKanbanSeen.getState().closed).toContain("tickets:aoba-take");
    usePlay.setState({ stageId: "stage2" });
    expect(useKanbanSeen.getState().closed).toEqual([]);
  });
});
