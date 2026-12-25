import { describe, expect, it } from "vitest";
import cardJson from "../content/stages/card.json";
import nmchatJson from "../content/nmchat.json";
import {
  CARD_REPORT_FORM,
  checkDoko,
  checkItsu,
  checkNani,
  checkShita,
  checkTsugi,
} from "@/lib/card";
import { formOf } from "@/lib/forms";
import { allPassed, checkFields } from "@/lib/paper-form";
import { judgeRenrakuRule, judgeSpokenRule, renrakuFixOne, renrakuItem } from "@/lib/renraku";

/** 「SES：カードが ない！」（docs/design/19_案件の構成.md §13）の 判定。 */
const item = renrakuItem("card");

describe("奥田さんに 報告する（伝える 部品の card）", () => {
  const good = {
    yobikake: "奥田さん、すみません。",
    nani: "入館証が ありません。",
    itsu: "12時55分に 気づきました。",
  };

  it("中身は card で、相手は 奥田さん。見本の 文は 全部 合格", () => {
    expect(item.id).toBe("card");
    expect(item.tell.to).toBe("okuda");
    const model = Object.fromEntries(item.tell.fields.map((f, i) => [f.id, item.tell.model[i]!]));
    expect(judgeRenrakuRule(model, item.tell.fields).passed).toBe(true);
  });

  it("3つ 書けば 合格（かな書きでも よい）", () => {
    expect(judgeRenrakuRule(good, item.tell.fields).passed).toBe(true);
    const kana = {
      ...good,
      nani: "にゅうかんしょうを なくしました。",
    };
    expect(judgeRenrakuRule(kana, item.tell.fields).passed).toBe(true);
  });

  it("気づいた 時間が 無いと 不合格で、直す ことは それ 1つ", () => {
    const r = judgeRenrakuRule({ ...good, itsu: "気づきました。" }, item.tell.fields);
    expect(r.passed).toBe(false);
    expect(r.items.itsu!.status).toBe("missing");
    expect(renrakuFixOne(r, item.tell.fields)?.item.fix).toContain("12時55分");
  });

  it("最後に 使った 所は 聞かない（あとで、記録を 見て 自分で 考える）", () => {
    expect(item.tell.fields.map((f) => f.id)).toEqual(["yobikake", "nani", "itsu"]);
  });

  it("声で 言った 1つの 文でも 見られる", () => {
    const heard = "奥田さん すみません 入館証が ありません 12時55分に 気づきました";
    expect(judgeSpokenRule(heard, item.tell.fields).passed).toBe(true);
    expect(judgeSpokenRule("奥田さん 入館証が ありません", item.tell.fields).passed).toBe(false);
  });
});

describe("りささんと ヘンディさんに 連絡する（NMチャットの post:card）", () => {
  const good = {
    dare: "りささん、ヘンディさん、",
    nani: "12時55分に、入館証が なく なりました。",
    ima: "木村さんに 止めて もらいました。もう 見つかりました。",
  };

  it("チャンネル ses-neon が NMChat に あり、返事に りささんが いる", () => {
    expect(nmchatJson.channels.map((c) => c.id)).toContain(item.post.channel);
    expect(item.post.channel).toBe("ses-neon");
    expect(item.post.replies.map((r) => r.who)).toContain("risa");
  });

  it("3つ 書けば 送れる", () => {
    expect(judgeRenrakuRule(good, item.post.fields).passed).toBe(true);
  });

  it("今 どう なって いるか（止めた・見つかった）が 無いと 送れない", () => {
    const r = judgeRenrakuRule(
      { ...good, ima: "木村さんに 止めて もらいました。" },
      item.post.fields,
    );
    expect(r.passed).toBe(false);
    expect(r.items.ima!.status).toBe("missing");
  });

  it("いつ が 無いと 送れない", () => {
    const r = judgeRenrakuRule({ ...good, nani: "入館証が なく なりました。" }, item.post.fields);
    expect(r.items.nani!.status).toBe("missing");
  });
});

describe("報告書（申込書の 画面の card-report）", () => {
  it("panel form の mode card-report で 出る", () => {
    expect(formOf("card-report")).toBe(CARD_REPORT_FORM);
    expect(CARD_REPORT_FORM.fields.map((f) => f.id)).toEqual([
      "itsu",
      "doko",
      "nani",
      "shita",
      "tsugi",
    ]);
  });

  it("5つ 書けば 合格", () => {
    const r = checkFields(CARD_REPORT_FORM, {
      itsu: "12時55分",
      doko: "30階の ドアの 前で 気づきました。",
      nani: "入館証が なく なりました。",
      shita: "すぐ 奥田さんに 言いました。",
      tsugi: "毎朝 金具を 確かめます。",
    });
    expect(allPassed(r)).toBe(true);
  });

  it("欄ごとに 足りない ことを 1つ 返す", () => {
    expect(checkItsu("")).toEqual({ ok: false, fix: "yform.e.empty" });
    expect(checkItsu("さっき")).toEqual({ ok: false, fix: "card.form.e.itsu" });
    expect(checkItsu("12:55")).toEqual({ ok: true });
    expect(checkDoko("どこか")).toEqual({ ok: false, fix: "card.form.e.doko" });
    expect(checkNani("なく なりました。")).toEqual({ ok: false, fix: "card.form.e.naniCard" });
    expect(checkNani("入館証です。")).toEqual({ ok: false, fix: "card.form.e.naniLost" });
    expect(checkShita("すぐ 言いました。")).toEqual({ ok: false, fix: "card.form.e.shitaWho" });
    expect(checkShita("奥田さんです。")).toEqual({ ok: false, fix: "card.form.e.shitaDo" });
    // した こと・次から 気を つける ことは「です・ます」で
    expect(checkShita("すぐ 奥田さんに 言った")).toEqual({ ok: false, fix: "card.form.e.polite" });
    expect(checkTsugi("がんばります。")).toEqual({ ok: false, fix: "card.form.e.tsugi" });
    expect(checkTsugi("これから 気を つけます。")).toEqual({ ok: false, fix: "card.form.e.tsugi" });
    expect(checkTsugi("毎朝 金具を 見る")).toEqual({ ok: false, fix: "card.form.e.polite" });
    // 自分の 案なら、金具の ことで なくても よい
    expect(checkTsugi("カードに 鈴を 付けます。")).toEqual({ ok: true });
    expect(checkTsugi("席を 立つ 前に、首を 見ます。")).toEqual({ ok: true });
  });
});

describe("台本", () => {
  type B = {
    t: string;
    options?: { text: string; correct?: boolean; then?: B[] }[];
    id?: string;
    mode?: string;
    text?: string;
    ok?: boolean;
  };
  const beats = (cardJson.sections as { id: string; beats: B[] }[]).flatMap((s) => s.beats);

  it("何から するかは 自分で 決める（○✕は 付けない。選ぶ 問題は 無い）", () => {
    expect(beats.some((b) => b.t === "choice")).toBe(false);
  });

  it("言う 順番: 奥田さん（伝える）→ りささん（チャット）→ 報告書", () => {
    const panels = beats.filter((b) => b.t === "panel").map((b) => `${b.id}:${b.mode ?? ""}`);
    expect(panels).toEqual([
      "neon:tokei",
      "tsutaeru:card",
      "neon:tomatta",
      "nmchat:post:card",
      "form:card-report",
      "manga:renraku",
      "certificate:",
    ]);
  });
});
