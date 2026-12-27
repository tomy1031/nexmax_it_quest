import { describe, expect, it } from "vitest";
import bosaiJson from "@content/stages/bosai.json";
import type { StageFile } from "@/content/schema";
import { anpiMiss } from "@/lib/anpi";
import { judgeRenrakuRule, tellItem } from "@/lib/renraku";
import {
  allFound,
  allMat,
  applySonaeFx,
  initialSonae,
  SONAE_FX,
  waterEvent,
  waterL,
} from "@/stages/life/sonae-state";
import { applyBosaiFx, BOSAI_DONE_AT, initialBosai, shakeAmp } from "@/stages/life/bosai-state";

type Beat = {
  t: string;
  id?: string;
  event?: string;
  who?: string;
  text?: string;
  else?: Record<string, unknown>;
  options?: { text: string; correct?: boolean; then?: unknown[] }[];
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

  it("選ぶ 所は、予想を 聞く 形（どれを 選んでも 進み、選んだ 物ごとに 言葉が 返る）", () => {
    for (const s of stage.sections)
      for (const b of s.beats as unknown as Beat[])
        if (b.t === "choice")
          expect(
            b.options!.every((o) => o.correct && o.then?.length),
            s.id,
          ).toBe(true);
  });
});

describe("家での そなえ（§5-6 の s05-ie）", () => {
  const beats = beatsOf("s05-ie");
  const inElse = beats.flatMap((b) => Object.values(b.else ?? {}).flat() as Beat[]);
  const ids = [...beats, ...inElse].filter((b) => b.t === "fx").map((b) => b.id!);

  it("台本の fx は 全部 部屋が 知って いて、部屋の fx は 全部 台本で 使う", () => {
    // ねる・起きる・朝は HomeScene の 演出
    const home = ["go-to-bed", "wake-up", "asa"];
    const mine = [...new Set(ids)].filter((id) => !home.includes(id));
    expect(mine.sort()).toEqual([...SONAE_FX].sort());
  });

  it("3つ 見つけると そろう（同じ 物を 2回 押しても ふえない）", () => {
    const f = (list: string[]) => list.reduce(applySonaeFx, initialSonae());
    expect(allFound(f(["found-tv", "found-tv", "found-renji"]))).toBe(false);
    expect(allFound(f(["found-tv", "found-closet", "found-renji"]))).toBe(true);
    expect(allMat(f(["bou-closet", "mat-tv", "mat-tv"]))).toBe(false);
    expect(allMat(f(["bou-closet", "mat-tv", "mat-renji"]))).toBe(true);
  });

  it("水は 3日分（9リットル）。4本は 足りない、5本と 6本は よい", () => {
    const n = (k: number) =>
      Array.from({ length: k }, () => "mizu").reduce(applySonaeFx, initialSonae());
    expect(waterL(n(5))).toBe(10);
    expect([0, 4, 5, 6].map((k) => waterEvent(n(k)))).toEqual([
      "sonae-mizu-few",
      "sonae-mizu-few",
      "sonae-mizu-ok",
      "sonae-mizu-ok",
    ]);
  });

  it("最後に 自分の 部屋の そなえを 自分の 言葉で 言う（選択式に しない）", () => {
    const at = beats.findIndex((b) => b.t === "panel" && b.id === "tsutaeru");
    expect(beats[at]).toMatchObject({ mode: "sonae-ie" });
    expect(beats.some((b) => b.t === "choice")).toBe(false);
  });

  it("自分の そなえ: どんな 物でも、何を・どこに・いつ が あれば 伝わる", () => {
    const { fields, model } = tellItem("sonae-ie").tell;
    const ok = (nani: string, doko: string, itsu: string) =>
      judgeRenrakuRule({ nani, doko, itsu }, fields).passed;
    expect(ok(model[0]!, model[1]!, model[2]!)).toBe(true);
    expect(ok("くすりを そなえます。", "かばんに 入れます。", "あした します。")).toBe(true);
    expect(ok("テレビを 止めます。", "マットで 止めます。", "給料日に 買います。")).toBe(true);
    expect(ok("水を そなえます。", "台所に 置きます。", "します。")).toBe(false);
    expect(ok("はい", "はい", "はい")).toBe(false);
  });
});
