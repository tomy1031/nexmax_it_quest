import { describe, expect, it } from "vitest";
import bosaiJson from "@content/stages/bosai.json";
import type { StageFile } from "@/content/schema";
import { anpiMiss } from "@/lib/anpi";
import { applyBosaiFx, BOSAI_DONE_AT, initialBosai, shakeAmp } from "@/stages/life/bosai-state";

type Beat = {
  t: string;
  id?: string;
  event?: string;
  who?: string;
  text?: string;
  else?: Record<string, unknown>;
  options?: { text: string; correct?: boolean }[];
};
const stage = bosaiJson as unknown as StageFile;
const beatsOf = (id: string) => stage.sections.find((s) => s.id === id)!.beats as unknown as Beat[];

describe("地震の そなえ（docs/design/08_ランチと飲み会.md §5-6）", () => {
  it("安否の 返事は、無事・いる 所・います が そろうと 伝わる", () => {
    expect(anpiMiss("無事です。いま ひかり公園に います。")).toBeNull();
    expect(anpiMiss("ぶじ です。こうえん に います")).toBeNull();
    expect(anpiMiss("いま 公園に います。")).toBe("safe");
    expect(anpiMiss("無事です。")).toBe("place");
    expect(anpiMiss("無事です。公園")).toBe("iru");
    expect(anpiMiss("")).toBe("safe");
  });

  it("3D を 軽く した 人・動きを へらす 人は ゆれない", () => {
    expect(shakeAmp({ quality: "low", reducedMotion: false })).toBe(0);
    expect(shakeAmp({ quality: "normal", reducedMotion: true })).toBe(0);
    const amp = shakeAmp({ quality: "normal", reducedMotion: false });
    expect(amp).toBeGreaterThan(0);
    // 酔わない 小ささ（5cm より 小さい）
    expect(amp).toBeLessThan(0.05);
  });

  it("とちゅうから 始めた ときの 様子が、前の 場面の fx を 当てた 結果と 同じ", () => {
    const s01 = beatsOf("s01-yure")
      .filter((b) => b.t === "fx")
      .map((b) => b.id!);
    const after = s01.reduce(applyBosaiFx, initialBosai());
    const jump = BOSAI_DONE_AT["s02-ato"]!.reduce(applyBosaiFx, initialBosai());
    expect(jump.phone).toBe(after.phone);
    expect(jump.fallen).toBe(after.fallen);
    expect(after.shaking).toBe(false);
    for (const id of stage.sections.map((s) => s.id)) expect(BOSAI_DONE_AT[id]).toBeDefined();
  });

  it("エレベーターを 押すと 不正解、階段で 正解（ヘンディさんは まちがえない）", () => {
    const beats = beatsOf("s02-ato");
    const wait = beats.find((b) => b.t === "wait" && b.event === "click:kaidan")!;
    expect(Object.keys(wait.else ?? {})).toEqual(["click:elevator"]);
    for (const s of stage.sections)
      for (const b of s.beats as unknown as Beat[]) {
        if (b.t === "say" && b.who === "hendy") expect(b.text).not.toMatch(/エレベーターで/);
      }
  });

  it("選ぶ 問題は どれも 正解が 1つ", () => {
    for (const s of stage.sections)
      for (const b of s.beats as unknown as Beat[])
        if (b.t === "choice") expect(b.options!.filter((o) => o.correct).length, `${s.id}`).toBe(1);
  });
});
