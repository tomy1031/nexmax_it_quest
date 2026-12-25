import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/denwa-adv.json";
import {
  callOfMode,
  DENGON_CALLS,
  dialOk,
  judgeCallTurn,
  OUT_CALL,
  saysOwnName,
} from "@/lib/denwa-call";
import { DENGON_MEMOS, dengonFixOne, judgeDengonRule, type DengonTexts } from "@/lib/dengon";
import { digitsOf } from "@/lib/text/digits";
import { fill } from "@/lib/t";

/** 電話の 上級（docs/design/09_チケットと朝礼.md §11-7）。 */
const call = DENGON_CALLS.find((c) => c.id === "umeda-tencho")!;
const you = (i: number) => call.turns[i]!.you!;

describe("数字を 取り出す（復唱）", () => {
  it("ハイフン・全角・漢字の 数字も つなげる", () => {
    expect(digitsOf("090-0246-1357ですね")).toBe("09002461357");
    expect(digitsOf("０９０－０２４６－１３７５")).toBe("09002461375");
    expect(digitsOf("〇九〇 〇二四六 一三五七")).toBe("09002461357");
  });
  it("数字が 無い ときだけ、かなの 読みを 数字に する", () => {
    expect(digitsOf("ぜろきゅうぜろ")).toBe("090");
    expect(digitsOf("いちさんななご")).toBe("1375");
  });
});

describe("電話の 答え（umeda-tencho）", () => {
  it("mode「call:id」で 電話が 決まる。ほかの mode は 電話では ない", () => {
    expect(callOfMode("call:umeda-tencho")?.id).toBe("umeda-tencho");
    expect(callOfMode("umeda-tencho")).toBeNull();
  });

  it("はじめの ことば: 会社の 名前が 要る", () => {
    expect(judgeCallTurn("もしもし", you(0)).ok).toBe(false);
    expect(judgeCallTurn("はい、ネクストメイクで ございます。", you(0)).ok).toBe(true);
  });

  it("いない ことを 伝える: さんを 付けると 不正解・会議中は 不正解・外出なら 合格", () => {
    const san = judgeCallTurn("ヘンディさんは 外出して おります。", you(1));
    expect(san.ok).toBe(false);
    expect(san.fix).toContain("不正解");
    expect(judgeCallTurn("ヘンディは 会議中です。", you(1)).fix).toContain("会議");
    expect(judgeCallTurn("あいにく ヘンディは 外出して おります。", you(1)).ok).toBe(true);
    // 声の 聞きとりの 言い換え（ヘンリー）も 名前として 当たる
    expect(judgeCallTurn("あいにく ヘンリーは 外出中です。", you(1)).ok).toBe(true);
  });

  it("復唱: 聞いた 番号（まちがえた 番号でも 直った 番号でも）を くり返して 確かめる", () => {
    expect(judgeCallTurn("番号は 分かりました。", you(2)).ok).toBe(false);
    expect(judgeCallTurn("090-0246-1357", you(2)).ok).toBe(false);
    expect(judgeCallTurn("090-0246-1357ですね。", you(2)).ok).toBe(true);
    expect(judgeCallTurn("090-0246-1537ですね。", you(2)).ok).toBe(false);
  });

  it("直った 4つの 数字を くり返す", () => {
    expect(judgeCallTurn("はい。", you(3)).ok).toBe(false);
    expect(judgeCallTurn("1375ですね。", you(3)).ok).toBe(true);
  });

  it("おわり: かしこまりました ＋ 伝えます。ヘンディさん は 不正解", () => {
    expect(judgeCallTurn("かしこまりました。ヘンディさんに 伝えます。", you(4)).ok).toBe(false);
    expect(judgeCallTurn("かしこまりました。ヘンディに 申し伝えます。", you(4)).ok).toBe(true);
  });

  it("さいごの 番は 相手の 文だけ（電話が 切れる）", () => {
    expect(call.turns.at(-1)!.you).toBeUndefined();
  });

  it("台本の 電話と メモが データに ある", () => {
    const modes = stageJson.sections
      .flatMap((s) => s.beats as { t: string; id?: string; mode?: string }[])
      .filter((b) => b.t === "panel" && "id" in b && b.id === "dengon")
      .map((b) => (b as { mode: string }).mode);
    expect(modes).toEqual(["call:umeda-tencho", "umeda-tencho", "call:aoyama-orikaeshi"]);
  });
});

describe("上級の 伝言メモ（umeda-tencho。左に 見本を 出さない）", () => {
  const memo = DENGON_MEMOS.find((m) => m.id === "umeda-tencho")!;
  const good: DengonTexts = {
    dare: "Aoba 青山店の 店長",
    ken: "新しい メニューの 写真の 件",
    bango: "携帯 090-0246-1375",
    jikan: "6時までに",
    kawari: "",
  };

  it("見本を 出さない 形で、失敗の 例も 無い", () => {
    expect(memo.noCrib).toBe(true);
    expect(memo.draft).toBeUndefined();
  });

  it("最後の 形（直った 番号・変わった 時間）で 書けば 合格", () => {
    const r = judgeDengonRule(good, memo);
    expect(r.items).toEqual({ dare: "ok", ken: "ok", bango: "ok", jikan: "ok", kawari: "ok" });
    expect(r.passed).toBe(true);
  });

  it("はじめに 聞いた 番号・時間の まま だと 不合格。直す ことは 番号から", () => {
    const r = judgeDengonRule({ ...good, bango: "090-0246-1357", jikan: "5時までに" }, memo);
    expect(r.items.bango).toBe("missing");
    expect(r.items.jikan).toBe("missing");
    expect(r.passed).toBe(false);
    expect(dengonFixOne(r, memo)?.id).toBe("bango");
  });

  it("店の 電話の 番号（画面の 番号）では 不合格", () => {
    const r = judgeDengonRule({ ...good, bango: call.callerNo }, memo);
    expect(r.items.bango).toBe("missing");
  });

  it("携帯 と 書かないと △（合格は する）。会社の 名前が 無いと △", () => {
    const r = judgeDengonRule({ ...good, bango: "09002461375", dare: "青山店の 店長" }, memo);
    expect(r.items.bango).toBe("partial");
    expect(r.items.dare).toBe("partial");
    expect(r.passed).toBe(true);
  });

  it("18時 でも よい", () => {
    expect(judgeDengonRule({ ...good, jikan: "18:00まで" }, memo).items.jikan).toBe("ok");
  });
});

describe("聞いた番号・事実と逆の意味を区別する", () => {
  it("確認の番号は余分な桁・違う番号を含めない", () => {
    expect(judgeCallTurn("090024613571ですね。", you(2)).ok).toBe(false);
    expect(judgeCallTurn("09002461375ですね。", you(2)).ok).toBe(true);
    expect(judgeCallTurn("09011111375ですね。", you(3)).ok).toBe(false);
    expect(judgeCallTurn("13750ですね。", you(3)).ok).toBe(false);
    expect(judgeCallTurn("下４桁は1375ですね。", you(3)).ok).toBe(true);
    expect(judgeCallTurn("最後の4つは一三七五ですね。", you(3)).ok).toBe(true);
    expect(judgeCallTurn("090-0246-1375ですね。", you(3)).ok).toBe(true);
  });
  it("外出中を否定したり、伝言を渡さないと答えたりしたら、確かめ直す", () => {
    expect(judgeCallTurn("ヘンディは外出していません。", you(1)).ok).toBe(false);
    expect(judgeCallTurn("ヘンディは外出しております。", you(1)).ok).toBe(true);
    expect(judgeCallTurn("承知しました。ヘンディには伝えません。", you(4)).ok).toBe(false);
    expect(judgeCallTurn("承知しました。ヘンディに伝えます。", you(4)).ok).toBe(true);
  });
});

describe("自分から 電話を かける（aoyama-orikaeshi。§11-8）", () => {
  const out = OUT_CALL!;
  const turn = (i: number) => out.turns[i]!.you!;

  it("番号: ハイフン・全角の ちがいは 見ない。携帯や まちがいの 番号は つながらない", () => {
    expect(out.id).toBe("aoyama-orikaeshi");
    for (const n of ["03-6345-0123", "0363450123", "０３ー６３４５ー０１２３", "03 6345 0123"])
      expect(dialOk(n, out), n).toBe(true);
    for (const n of ["03-6345-0132", "090-0246-1375", "6345-0123", ""])
      expect(dialOk(n, out), n).toBe(false);
  });

  it("メモに、かける 番号・相手・答えが ある（3D の 札と 画面で 同じ）", () => {
    const memo = out.prep!.lines.join(" ");
    expect(memo).toContain(out.callerNo);
    expect(memo).toContain("店長");
    expect(memo).toContain("5枚");
  });

  it("名乗る: 会社だけ・名前だけは だめ。どんな 名前でも よい", () => {
    for (const ok of [
      "ネクストメイクの ソクです。",
      "お世話に なって おります。ネクストメイクの ピセットと 申します。",
      "ネクストメイクの そく と もうします",
    ])
      expect(judgeCallTurn(ok, turn(0)).ok, ok).toBe(true);
    for (const ng of ["もしもし、ソクです。", "ネクストメイクです。", "ネクストメイクの 者です。"])
      expect(judgeCallTurn(ng, turn(0)).ok, ng).toBe(false);
    expect(saysOwnName("ネクストメイクで ございます")).toBe(false);
  });

  it("呼んで もらう: だれと、の 両方が 要る", () => {
    expect(judgeCallTurn("店長は いらっしゃいますか。", turn(1)).ok).toBe(true);
    expect(judgeCallTurn("店長を お願いします。", turn(1)).ok).toBe(true);
    expect(judgeCallTurn("店長。", turn(1)).ok).toBe(false);
    expect(judgeCallTurn("写真の 件です。お願いします。", turn(1)).ok).toBe(false);
  });

  it("人が 代わったら、もう 一度 名乗って 用件を 言う", () => {
    expect(judgeCallTurn("写真の 件です。", turn(3)).fix).toContain("もう 一度");
    expect(judgeCallTurn("ネクストメイクの ソクです。", turn(3)).fix).toContain("何の 話");
    expect(judgeCallTurn("ネクストメイクの ソクです。写真の 件です。", turn(3)).ok).toBe(true);
  });

  it("枚数: 書き方（5・五・ご）は どれでも よい。ほかの 数は だめ", () => {
    for (const ok of [
      "写真は 5枚 お願いします。",
      "五枚です。よろしく お願いします。",
      "しゃしんは ごまいです。よろしく おねがいします。",
      "５枚 お願いします。10時までに ください。",
    ])
      expect(judgeCallTurn(ok, turn(4)).ok, ok).toBe(true);
    for (const ng of [
      "15枚 お願いします。",
      "十五枚です。",
      "じゅうごまいです。",
      "3枚です。",
      "お願いします。",
    ])
      expect(judgeCallTurn(ng, turn(4)).ok, ng).toBe(false);
  });

  it("おわり: お礼と「失礼します」の 両方", () => {
    expect(judgeCallTurn("失礼します。", turn(5)).fix).toContain("お礼");
    expect(judgeCallTurn("ありがとうございます。", turn(5)).fix).toContain("失礼します");
    expect(judgeCallTurn("ありがとうございました。失礼いたします。", turn(5)).ok).toBe(true);
  });
});

describe("3回 だめな ときの 見本", () => {
  it("どの 電話の、どの 番の 見本も、自分の 判定に 合格する", () => {
    for (const c of DENGON_CALLS)
      for (const x of c.turns)
        if (x.you) {
          const model = fill(x.you.model, { nickname: "ソク" });
          expect(judgeCallTurn(model, x.you), model).toEqual({ ok: true, fix: null });
        }
  });
});
