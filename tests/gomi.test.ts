import { describe, expect, it } from "vitest";
import gomiJson from "@content/stages/gomi.json";
import talksJson from "@content/talks.json";
import type { StageFile, Talk } from "@/content/schema";
import {
  applyGomiFx,
  GOMI_DONE_AT,
  initialGomi,
  ITEM_BIN,
  type ItemId,
} from "@/stages/life/gomi-state";
import { repeatOk } from "@/lib/voice-check";

/** 台本を 上から 読んだ ときの 出来事（choice の then や wait の else には 入らない）。 */
type Beat = { t: string; id?: string; event?: string; else?: Record<string, unknown> };
const stage = gomiJson as unknown as StageFile;
const beats = stage.sections.flatMap((s) => s.beats as unknown as Beat[]);

describe("ごみの ステージ（docs/design/08_ランチと飲み会.md §5-4）", () => {
  it("自分で かごに 入れる 4つは、台本の 正しい かごが 大阪市の 分け方と 同じ。残りは 自動で 入る", () => {
    let held: ItemId | null = null;
    const seen: string[] = [];
    for (const b of beats) {
      if (b.t === "fx" && b.id?.startsWith("hold-") && b.id !== "hold-bag")
        held = b.id.slice(5) as ItemId;
      if (b.t === "fx" && b.id === "pocket-denchi") held = null;
      // 電池は どの かごでも ない。かごを 押すと 4つとも「不正解」、管理人さんに 聞くと 進む
      if (b.t === "wait" && held === "denchi") {
        expect(b.event).toBe("click:kanrinin");
        expect(Object.keys(b.else ?? {}).sort()).toEqual(
          ["futsu", "koshi", "pura", "shigen"].map((x) => `click:bin-${x}`),
        );
      }
      if (b.t === "wait" && b.event?.startsWith("click:bin-") && held && held !== "pet") {
        // s04 の「袋を 普通ごみの 所に 置く」は 物を 持って いない
        expect(b.event, held).toBe(`click:bin-${ITEM_BIN[held]}`);
        // まちがいの かごは 3つとも「不正解」を 出す
        expect(Object.keys(b.else ?? {})).toHaveLength(3);
        seen.push(held);
        held = null;
      }
    }
    expect(seen).toEqual(["cap", "bottle", "bento", "pack"]);
    // 残り（ラベル・缶・びん・生ごみ）は、同じ かごだと 聞いてから 自動で 入る
    const drops = beats.filter((b) => b.t === "fx" && b.id?.startsWith("drop-"));
    expect(drops.map((b) => b.id!.slice(5)).sort()).toEqual(Object.keys(ITEM_BIN).sort());
  });

  it("台本の fx を 全部 当てると、物は 全部 正しい かごに 入り、電池は かばんに 入る", () => {
    const end = beats
      .filter((b) => b.t === "fx")
      .reduce((s, b) => applyGomiFx(s, b.id!), initialGomi());
    for (const [id, bin] of Object.entries(ITEM_BIN)) expect(end.items[id as ItemId], id).toBe(bin);
    expect(end.items.denchi).toBe("hidden");
    expect(end.items.pet).toBe("hidden");
    expect(end.bag).toBe("okiba");
    expect(end.net).toBe(true);
    expect(end.crow).toBe(true);
  });

  it("復習で とちゅうから 始める ときの 見た目は、その 場面の 前までの fx と 同じ", () => {
    for (const [i, sec] of stage.sections.entries()) {
      if (i === 0) continue;
      const before = stage.sections
        .slice(0, i)
        .flatMap((s) => s.beats as unknown as Beat[])
        .filter(
          (b) => b.t === "fx" && !["phone", "phone-off", "crow", "net", "done"].includes(b.id!),
        )
        .filter((b) => !b.id!.startsWith("hold-") || b.id === "hold-bag")
        .map((b) => b.id!);
      expect(GOMI_DONE_AT[sec.id], sec.id).toEqual(before);
    }
  });

  it("キーが 無い ときの「書いて 伝える」は、見本の 文なら 伝わり、ちがう 文は 伝わらない", () => {
    const talks = (talksJson as unknown as { talks: Talk[] }).talks;
    for (const id of ["gomi-aisatsu", "gomi-denchi"]) {
      const w = talks.find((x) => x.id === id)?.write;
      expect(w, id).toBeTruthy();
      expect(talks.find((x) => x.id === id)?.optional).toBe(true);
      const sample = w!.hint.replace(/[「」]/g, "");
      expect(repeatOk(sample, w!.check, w!.need), sample).toBe(true);
      expect(repeatOk("こんにちは", w!.check, w!.need)).toBe(false);
    }
    const denchi = talks.find((x) => x.id === "gomi-denchi")!.write!;
    // 「電池」だけ・「どこ」だけ では 伝わらない（2つ 要る）
    expect(repeatOk("電池です", denchi.check, denchi.need)).toBe(false);
    expect(repeatOk("でんちは どこに すてますか", denchi.check, denchi.need)).toBe(true);
  });
});
