import { describe, expect, it } from "vitest";
import toritsugiStage from "@content/stages/toritsugi.json";
import talksJson from "@content/talks.json";
import type { StageFile, Talk } from "@/content/schema";
import { DENGON_MEMOS, judgeDengonRule, EMPTY_DENGON } from "@/lib/dengon";
import { repeatOk } from "@/lib/voice-check";
import {
  applyToritsugiFx,
  initialToritsugi,
  TORITSUGI_DONE_AT,
  toritsugiAt,
} from "@/stages/stage2/toritsugi-state";

const stage = toritsugiStage as unknown as StageFile;
const talks = (talksJson as unknown as { talks: Talk[] }).talks;
const talk = (id: string) => talks.find((x) => x.id === id)!;

describe("電話の 取り次ぎ（docs/design/12_1日目の流れ.md §1-10-1）", () => {
  it("fx で ヘンディさんが 出て いく・もどる、保留が つく・消える", () => {
    let s = initialToritsugi();
    expect(s).toEqual({ hendyOut: false, hold: false });
    s = applyToritsugiFx(s, "hendy-out");
    s = applyToritsugiFx(s, "hold-on");
    expect(s).toEqual({ hendyOut: true, hold: true });
    s = applyToritsugiFx(s, "hold-off");
    s = applyToritsugiFx(s, "hendy-back");
    expect(s).toEqual({ hendyOut: false, hold: false });
    expect(applyToritsugiFx(s, "unknown")).toBe(s);
  });

  it("とちゅうの 場面から 始めても、ヘンディさんは 席に いない（電話の 場面・メモの 場面）", () => {
    for (const sec of stage.sections) expect(TORITSUGI_DONE_AT[sec.id]).toBeDefined();
    expect(toritsugiAt("s01-orei").hendyOut).toBe(false);
    expect(toritsugiAt("s02-denwa").hendyOut).toBe(true);
    expect(toritsugiAt("s03-tsutaeru").hendyOut).toBe(true);
  });

  it("電話は 3回 押す（出る・保留・もどる）。保留の fx は その あと", () => {
    const beats = stage.sections.find((s) => s.id === "s02-denwa")!.beats;
    const i = beats.map((b, n) => (b.t === "wait" && b.event === "click:phone" ? n : -1));
    const at = i.filter((n) => n >= 0);
    expect(at).toHaveLength(3);
    expect(beats[at[1]! + 2]).toEqual({ t: "fx", id: "hold-on" });
    expect(beats[at[2]! + 2]).toEqual({ t: "fx", id: "hold-off" });
  });

  it("声の 会話は どれも キーが 無い 人の「書いて 伝える」形が ある（選択式に しない）", () => {
    const modes = stage.sections
      .flatMap((s) => s.beats)
      .flatMap((b) => (b.t === "panel" && b.id === "talk" ? [b.mode!] : []));
    expect(modes).toEqual([
      "morning-thanks",
      "toritsugi-nanori",
      "toritsugi-shosho",
      "toritsugi-seki",
      "toritsugi-tsutaeru",
    ]);
    for (const m of modes) {
      expect(talk(m).optional, m).toBe(true);
      expect(talk(m).write, m).toBeDefined();
    }
  });

  it("書いて 伝える: 決まった 言い方なら 伝わる。足りないと 伝わらない", () => {
    const w = (id: string) => talk(id).write!;
    expect(repeatOk("昨日は ありがとう ございました。", w("morning-thanks").check, 2)).toBe(true);
    expect(repeatOk("ありがとう ございました。", w("morning-thanks").check, 2)).toBe(false);
    const nanori = w("toritsugi-nanori");
    expect(
      repeatOk(
        "お電話 ありがとう ございます。ネクストメイクの ソクです。",
        nanori.check,
        nanori.need,
      ),
    ).toBe(true);
    expect(repeatOk("もしもし、ソクです。", nanori.check, nanori.need)).toBe(false);
    const seki = w("toritsugi-seki");
    expect(
      repeatOk(
        "申し訳 ございません。ヘンディは ただいま 席を 外して おります。折り返し お電話 いたしましょうか。",
        seki.check,
        seki.need,
      ),
    ).toBe(true);
    // 「いません」だけでは 伝わらない
    expect(repeatOk("ヘンディは いません。", seki.check, seki.need)).toBe(false);
  });

  it("メモは だれから・用件の 2つ。田中さんの メモでは 不合格、名前と 用件で 合格", () => {
    const memo = DENGON_MEMOS.find((m) => m.id === "toritsugi-yamamoto")!;
    expect(memo.fields.map((f) => f.id)).toEqual(["dare", "ken"]);
    expect(judgeDengonRule({ ...EMPTY_DENGON, dare: "だれかから 電話。" }, memo).passed).toBe(
      false,
    );
    expect(
      judgeDengonRule(
        { ...EMPTY_DENGON, dare: "Aobaの 山本社長", ken: "ホームページの 地図" },
        memo,
      ).passed,
    ).toBe(true);
  });
});
