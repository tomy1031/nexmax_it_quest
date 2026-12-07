import { beforeEach, describe, expect, it } from "vitest";
import { canBack, shownLine, stepBack, stepForward, useDialogueBack } from "@/lib/dialogue-back";
import type { Line } from "@/stages/play-store";

const L = (text: string): Line => ({ who: "me", text });

describe("dialogue-back", () => {
  beforeEach(() => useDialogueBack.getState().reset());

  it("前の セリフが ない ときは 戻れない", () => {
    expect(canBack([], 0)).toBe(false);
    expect(canBack([L("a")], 0)).toBe(false);
    expect(stepBack([L("a")], 0)).toBe(0);
  });

  it("2回 戻って 2回 進むと 今の セリフに 戻る", () => {
    const log = [L("a"), L("b"), L("c")];
    let b = 0;
    b = stepBack(log, b);
    b = stepBack(log, b);
    expect(shownLine(log, b)?.text).toBe("a");
    b = stepForward(b);
    expect(shownLine(log, b)?.text).toBe("b");
    b = stepForward(b);
    expect(shownLine(log, b)?.text).toBe("c");
    expect(b).toBe(0);
  });

  it("いちばん 前で 止まり、今の セリフより 先へは 進まない", () => {
    const log = [L("a"), L("b")];
    let b = stepBack(log, 0);
    expect(canBack(log, b)).toBe(false);
    expect(stepBack(log, b)).toBe(b);
    b = stepForward(stepForward(b));
    expect(b).toBe(0);
  });

  it("reset で 0 に 戻る", () => {
    useDialogueBack.setState({ back: 3 });
    useDialogueBack.getState().reset();
    expect(useDialogueBack.getState().back).toBe(0);
  });
});
