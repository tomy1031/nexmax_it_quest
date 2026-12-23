import { useCallback, useRef, useState } from "react";
import type { MiseruPage, MiseruSection } from "@/content/schema";
import { planEdit } from "@/lib/ai/page-editor";
import { logInput } from "@/lib/answers";
import { applyOp, applyOps, MISERU, zairyoById, type EditMiss, type PageOp } from "@/lib/miseru";
import { useMiseru } from "@/lib/miseru-store";
import { useSettings } from "@/lib/store";

const AI = MISERU.ai;

export interface EditDone {
  before: MiseruPage;
  after: MiseruPage;
  section: MiseruSection;
}

/** 直した 所（画面で そこを 見せる）。 */
function sectionOf(op: PageOp, page: MiseruPage): MiseruSection {
  if (op.op === "top-text") return "top";
  if (op.op === "color") return "look";
  if (op.op === "add") {
    const z = zairyoById(op.ids[0]!);
    return !z ? "top" : z.story ? page.storyAt : z.section;
  }
  if (op.target === "top-text") return "top";
  if (op.target === "story") return page.storyAt;
  if (op.target === "photo") return page.photoAt ?? "look";
  return op.target;
}

/** AI に 頼んで ページを 直す。ページは 端末の 保存に すぐ 入る（閉じても 残る）。 */
export function usePageEdit(onDone?: (d: EditDone) => void) {
  const [lines, setLines] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [undoable, setUndoable] = useState(false);
  const past = useRef<MiseruPage[]>([]);
  const done = useRef(onDone);
  done.current = onDone;

  const commit = useCallback((before: MiseruPage, after: MiseruPage, section: MiseruSection) => {
    past.current = [...past.current.slice(-19), before];
    setUndoable(true);
    useMiseru.setState({ page: after });
    done.current?.({ before, after, section });
  }, []);

  /** 決まった 操作を する（メモを 押す・いちばん 上の 言葉を 書く）。 */
  const run = useCallback(
    (op: PageOp, said: readonly string[]) => {
      const { page, heard } = useMiseru.getState();
      const r = applyOp(page, op, heard);
      setLines(r.changed ? said : [AI[r.miss ?? "same"]]);
      if (r.changed) commit(page, r.page, sectionOf(op, r.page));
    },
    [commit],
  );

  const give = useCallback(
    (id: string) => {
      const z = zairyoById(id)!;
      const { page } = useMiseru.getState();
      const low =
        z.story && page.storyAt !== "top" && !page.given.some((g) => zairyoById(g)?.story);
      run({ op: "add", ids: [id] }, [
        AI.put.replace("%label%", z.label),
        ...(low ? [AI.storyBottom] : []),
      ]);
    },
    [run],
  );

  const ask = useCallback(
    async (text: string, current: MiseruSection | null, kind: "write" | "speak" = "write") => {
      setBusy(true);
      setLines([AI.thinking]);
      const { page, heard } = useMiseru.getState();
      const plan = await planEdit(useSettings.getState().geminiKey, text, { current, page, heard });
      // 待って いる 間に 変わった ページの 上に 直す
      const now = useMiseru.getState();
      const r = applyOps(now.page, plan.ops, now.heard);
      const miss: EditMiss | null = plan.ask ?? (r.changed ? null : (r.miss ?? "askTarget"));
      logInput({
        kind,
        itemId: `miseru:edit:${miss ?? plan.ops.map((o) => o.op).join("-")}`,
        label: MISERU.ui.askAi,
        answer: text,
      });
      setBusy(false);
      if (miss) {
        setLines([AI[miss]]);
        return;
      }
      setLines(r.also ? [AI.done, AI[r.also]] : [AI.done]);
      commit(now.page, r.page, sectionOf(plan.ops[0]!, r.page));
    },
    [commit],
  );

  const undo = useCallback(() => {
    const back = past.current.pop();
    if (!back) return;
    setUndoable(past.current.length > 0);
    useMiseru.setState({ page: back });
    setLines([AI.back]);
  }, []);

  return { lines, setLines, busy, undoable, run, give, ask, undo };
}
