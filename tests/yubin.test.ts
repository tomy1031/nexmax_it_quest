import { describe, expect, it } from "vitest";
import yubinJson from "@content/stages/yubin.json";
import talksJson from "@content/talks.json";
import uiJson from "@content/ui.json";
import type { StageFile, Talk } from "@/content/schema";
import { judgeRenrakuRule, tellItem } from "@/lib/renraku";
import { repeatOk } from "@/lib/voice-check";
import {
  checkRedeliver,
  digitsOf,
  groupDigits,
  REDELIVER_DATES,
  signOk,
  SLOTS,
  TRACKING_DIGITS,
} from "@/lib/yubin";
import { ROOMS, MY_ROOM } from "@/stages/life/yubin-parts";
import {
  applyHonninFx,
  applyOkihaiFx,
  applyYubinFx,
  BOX_NO,
  BOX_PIN,
  initialHonnin,
  initialOkihai,
  initialPad,
  initialYubin,
  pressPad,
  YUBIN_DONE_AT,
  YUBIN_FX,
} from "@/stages/life/yubin-state";

type Beat = { t: string; id?: string; event?: string; else?: Record<string, unknown> };
const stage = yubinJson as unknown as StageFile;
const ui = (uiJson as { text: Record<string, string> }).text;

describe("不在票と 再配達（docs/design/08_ランチと飲み会.md §5-7）", () => {
  it("不在票の 3D の 番号と、再配達の 判定の 番号が 同じ", () => {
    expect(digitsOf(ui["yubin.slip.number"]!)).toBe(TRACKING_DIGITS);
    expect(groupDigits(TRACKING_DIGITS)).toBe(ui["yubin.slip.number"]);
  });

  it("再配達の 判定: 番号（ハイフン・全角も よい）・明日・19時〜21時 だけ ○", () => {
    const ok = checkRedeliver({ number: "4108-2763-5519", date: 0, slot: "19" });
    expect(Object.values(ok).every((r) => r.ok)).toBe(true);
    expect(
      checkRedeliver({ number: "４１０８ ２７６３ ５５１９", date: 0, slot: "19" }).number.ok,
    ).toBe(true);
    const fix = (input: Parameters<typeof checkRedeliver>[0]) => {
      const r = checkRedeliver(input);
      return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.ok ? "ok" : v.fix]));
    };
    expect(fix({ number: "", date: null, slot: null })).toEqual({
      number: "yubin.e.empty",
      date: "yubin.e.pick",
      slot: "yubin.e.pick",
    });
    // けたが 足りない／1つ ちがう
    expect(fix({ number: "4108-2763-551", date: 0, slot: "19" }).number).toBe("yubin.e.numLen");
    expect(fix({ number: "4108-2763-5518", date: 0, slot: "19" }).number).toBe("yubin.e.numDiff");
    // 明日 以外の 日
    expect(fix({ number: TRACKING_DIGITS, date: 2, slot: "19" }).date).toBe("yubin.e.date");
    // 18時〜20時 は 会社・電車。昼の 時間帯は 会社
    expect(fix({ number: TRACKING_DIGITS, date: 0, slot: "18" }).slot).toBe("yubin.e.slot18");
    for (const s of ["am", "12", "14", "16"] as const)
      expect(fix({ number: TRACKING_DIGITS, date: 0, slot: s }).slot).toBe("yubin.e.slotWork");
  });

  it("時間帯は 郵便物の 再配達と 同じ 6つ・日は 明日から 保管期限まで 7日。どれも 画面の 字が ある", () => {
    expect(SLOTS).toHaveLength(6);
    for (const s of SLOTS) expect(ui[`rd.slot.${s}`], s).toBeTruthy();
    expect(REDELIVER_DATES).toHaveLength(7);
    for (const k of REDELIVER_DATES) expect(ui[k], k).toBeTruthy();
    // 最後の 日 = 保管期限
    expect(ui["yubin.slip.kigenValue"]).toContain(ui[REDELIVER_DATES.at(-1)!]!);
  });

  it("サイン: 点だけ・小さい 線は ✕、名前くらいの 線は ○", () => {
    expect(signOk([], 520)).toBe(false);
    expect(signOk([[[10, 10]]], 520)).toBe(false);
    expect(
      signOk(
        [
          [
            [10, 50],
            [60, 52],
          ],
        ],
        520,
      ),
    ).toBe(false);
    const wave = Array.from({ length: 40 }, (_, i) => [40 + i * 8, 80 + Math.sin(i) * 30] as const);
    expect(signOk([wave], 520)).toBe(true);
  });

  it("郵便受け: 自分の 部屋で 進み、ほかの 8部屋は「不正解」", () => {
    const beats = stage.sections.flatMap((s) => s.beats as unknown as Beat[]);
    const w = beats.find((b) => b.t === "wait" && b.event?.startsWith("click:posuto-"))!;
    expect(w.event).toBe(`click:posuto-${MY_ROOM}`);
    expect(Object.keys(w.else ?? {}).sort()).toEqual(
      ROOMS.filter((r) => r !== MY_ROOM)
        .map((r) => `click:posuto-${r}`)
        .sort(),
    );
  });

  it("台本の fx は 全部 見た目の 状態が 知って いて、最後は カードが 出る", () => {
    const fx = stage.sections
      .flatMap((s) => s.beats as unknown as Beat[])
      .filter((b) => b.t === "fx")
      .map((b) => b.id!);
    for (const id of fx) expect(YUBIN_FX as readonly string[], id).toContain(id);
    const end = fx.reduce(applyYubinFx, initialYubin());
    expect(end).toMatchObject({ slip: "float", phone: true, door: "closed", envelope: "open" });
  });

  it("復習で とちゅうから 始める ときの 見た目は、同じ 場面（郵便受け）の 前までの fx と 同じ", () => {
    for (const [i, sec] of stage.sections.entries()) {
      if (i === 0 || sec.scene !== "yubin") continue;
      if (sec.id === "s06-okihai") {
        // 別の 週の 夜。郵便受けは しまって いる
        expect(YUBIN_DONE_AT[sec.id]).toEqual([]);
        continue;
      }
      const before = stage.sections
        .slice(0, i)
        .flatMap((s) => s.beats as unknown as Beat[])
        .filter((b) => b.t === "fx")
        .map((b) => b.id!);
      expect(YUBIN_DONE_AT[sec.id], sec.id).toEqual(before);
    }
  });

  it("キーが 無い ときの「書いて 伝える」は、見本の 文なら 伝わり、ちがう 文は 伝わらない", () => {
    const talks = (talksJson as unknown as { talks: Talk[] }).talks;
    for (const id of ["yubin-intercom", "yubin-genkan"]) {
      const talk = talks.find((x) => x.id === id)!;
      expect(talk.optional, id).toBe(true);
      const w = talk.write!;
      expect(repeatOk(w.hint.replace(/[「」]/g, ""), w.check, w.need), id).toBe(true);
      expect(repeatOk("こんばんは", w.check, w.need), id).toBe(false);
      // 声の 会話の 見本も 伝わる
      for (const s of talk.steps)
        if (s.kind === "answer")
          expect(repeatOk(s.hint!.replace(/[「」]/g, ""), s.check!, s.need!)).toBe(true);
    }
    const genkan = talks.find((x) => x.id === "yubin-genkan")!.write!;
    // 「サイン」だけ では 聞いた ことに ならない
    expect(repeatOk("サイン", genkan.check, genkan.need)).toBe(false);
    expect(repeatOk("サインでも だいじょうぶですか", genkan.check, genkan.need)).toBe(true);
    const intercom = talks.find((x) => x.id === "yubin-intercom")!.write!;
    expect(repeatOk("はい", intercom.check, intercom.need)).toBe(false);
    expect(repeatOk("すぐ 行きます", intercom.check, intercom.need)).toBe(true);
  });
});

const fxOf = (id: string) =>
  (stage.sections.find((s) => s.id === id)!.beats as unknown as Beat[])
    .filter((b) => b.t === "fx")
    .map((b) => b.id!);
const waitOf = (id: string, event: string) =>
  (stage.sections.find((s) => s.id === id)!.beats as unknown as Beat[]).find(
    (b) => b.t === "wait" && b.event === event,
  )!;

describe("本人限定受取と 置き配（§5-7）", () => {
  it("窓口: 正しい 窓口・正しい カードだけ 進み、ほかは 全部 不正解の 言葉が ある", () => {
    expect(Object.keys(waitOf("s05-honnin", "click:madoguchi-2").else!)).toEqual([
      "click:madoguchi-1",
      "click:madoguchi-3",
    ]);
    expect(Object.keys(waitOf("s05-honnin", "click:card-zairyu").else!)).toEqual([
      "click:card-cash",
      "click:card-teiki",
    ]);
    expect(fxOf("s05-honnin").reduce(applyHonninFx, initialHonnin())).toEqual({
      paper: false,
      cards: "none",
      envelope: true,
    });
  });

  it("置き配: 最後は とびらが 開いて 荷物を 取る。不在票の 見た目は 変えない", () => {
    expect(fxOf("s06-okihai").reduce(applyOkihaiFx, initialOkihai())).toMatchObject({
      phone: false,
      paper: false,
      door: "open",
      taken: true,
    });
    expect(fxOf("s06-okihai").reduce(applyYubinFx, initialYubin())).toEqual(initialYubin());
    expect(Object.keys(waitOf("s06-okihai", "click:oki-box").else!)).toHaveLength(3);
  });

  it("宅配ボックス: ボックス番号 → 暗証番号の 順。まちがいは どちらか 分かる", () => {
    const type = (keys: string) => {
      let pad = initialPad();
      const events: string[] = [];
      for (const k of keys.split(" ")) {
        const r = pressPad(pad, k);
        pad = r.pad;
        if (r.event) events.push(r.event);
      }
      return { pad, events };
    };
    const pin = BOX_PIN.split("").join(" ");
    expect(type(`${BOX_NO} ok ${pin} ok`).events).toEqual(["box-ok"]);
    expect(type("5 ok").events).toEqual(["box-ng-no"]);
    expect(type(`${BOX_NO} ok 1 2 3 4 ok ${pin} ok`).events).toEqual(["box-ng-pin", "box-ok"]);
    // 消す: 打った 数字 → もう 一度で ボックス番号から
    expect(type(`${BOX_NO} ok 1 clear`).pad).toEqual({ step: "pin", input: "" });
    expect(type(`${BOX_NO} ok clear`).pad).toEqual(initialPad());
    // 空の まま OK・けたを こえる 数字は 何も 起きない
    expect(type("ok").events).toEqual([]);
    expect(type("1 2").pad.input).toBe("1");
    // 台本は 2つの まちがいに 答える
    expect(Object.keys(waitOf("s06-okihai", "box-ok").else!)).toEqual(["box-ng-no", "box-ng-pin"]);
  });

  it("配達の 人への メモ: いっぱいの ときの 考えは 自分で 決めて よい。お願いの 形が 要る", () => {
    const { fields, model } = tellItem("yubin-okihai").tell;
    const ok = (riyu: string, doko: string, ippai: string) =>
      judgeRenrakuRule({ riyu, doko, ippai }, fields).passed;
    expect(ok(model[0]!, model[1]!, model[2]!)).toBe(true);
    const box = "宅配ボックスに 入れて ください。";
    expect(ok("昼は るすです。", box, "いっぱいの ときは、再配達を たのみます。")).toBe(true);
    expect(ok("昼は 会社です。", box, "いっぱいの ときは、電話を お願いします。")).toBe(true);
    expect(ok("昼は 会社です。", "宅配ボックスです。", model[2]!)).toBe(false);
    expect(ok("はい", "はい", "はい")).toBe(false);
  });
});
