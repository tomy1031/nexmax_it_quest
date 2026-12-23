import { describe, expect, it } from "vitest";
import nmchatJson from "../content/nmchat.json";
import {
  hasAny,
  judgeRenraku,
  judgeRenrakuRule,
  judgeSpokenRule,
  kanaKey,
  postIdOf,
  postLines,
  renrakuFixOne,
  renrakuItem,
  RENRAKU_ITEMS,
  waysOf,
} from "@/lib/renraku";

/** 先輩に 伝える ＋ NMチャットで 知らせる（docs/design/19_案件の構成.md §3）。 */
const item = renrakuItem("ayashii-mail");
const tell = item.tell.fields;
const post = item.post.fields;

const goodTell: Record<string, string> = {
  yobikake: "ヘンディさん、今 いいですか。",
  nani: "みんなに 怪しい メールが 来て います。",
  shita: "リンクは 押して いません。",
};
const goodPost: Record<string, string> = {
  dare: "みなさん、",
  nani: "怪しい メールが 来て います。",
  onegai: "リンクを 押さないで ください。",
};

describe("中身の データ", () => {
  it("ayashii-mail が ある・id が 重ならない", () => {
    expect(item.id).toBe("ayashii-mail");
    const ids = RENRAKU_ITEMS.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("知らせる チャンネルは NMChat に ある", () => {
    const channels = nmchatJson.channels.map((c) => c.id);
    for (const x of RENRAKU_ITEMS) expect(channels).toContain(x.post.channel);
  });
  it("見本の 文は、声の 判定で 合格する", () => {
    expect(judgeSpokenRule(item.tell.model.join(""), tell).passed).toBe(true);
  });
  it("伝え方は ways が 無ければ 3つ（声・型・書く の 順）", () => {
    expect(waysOf(item)).toEqual(["voice", "kata", "write"]);
    expect(waysOf({ ...item, tell: { ...item.tell, ways: ["write", "voice"] } })).toEqual([
      "voice",
      "write",
    ]);
  });
  it("mode の post:<id>", () => {
    expect(postIdOf("post:ayashii-mail")).toBe("ayashii-mail");
    expect(postIdOf("general")).toBeNull();
    expect(postIdOf(undefined)).toBeNull();
  });
});

describe("書いて 伝える（部分ごと）", () => {
  it("全部 ある ときは 合格", () => {
    const r = judgeRenrakuRule(goodTell, tell);
    expect(r.passed).toBe(true);
    expect(Object.values(r.items).map((i) => i.status)).toEqual(["ok", "ok", "ok"]);
    expect(renrakuFixOne(r, tell)).toBeNull();
  });
  it("足りない ときは 不合格で、最初の ✕を 1つだけ 伝える", () => {
    const r = judgeRenrakuRule({ ...goodTell, shita: "" }, tell);
    expect(r.passed).toBe(false);
    const fix = renrakuFixOne(r, tell);
    expect(fix?.field.id).toBe("shita");
    expect(fix?.item.fix).toContain("押して いません");
  });
  it("2つ 足りない ときも、上の 1つだけ", () => {
    const r = judgeRenrakuRule({ yobikake: "ヘンディさん、", nani: "", shita: "" }, tell);
    expect(renrakuFixOne(r, tell)?.field.id).toBe("nani");
  });
  it("「メール」が 無い ときは メールの 直し方", () => {
    const r = judgeRenrakuRule({ ...goodTell, nani: "怪しい ものを 見つけました。" }, tell);
    expect(renrakuFixOne(r, tell)?.item.fix).toContain("メール");
  });
  it("です・ます で ない ときは ✕（直す 文は 決まりの 文）", () => {
    const r = judgeRenrakuRule({ ...goodTell, nani: "怪しい メールを 見つけた" }, tell);
    expect(r.items.nani).toEqual({ status: "missing", fix: null, impolite: true });
  });
  it("あると よい 言葉が 無い ときは △で、合格は する", () => {
    const r = judgeRenrakuRule({ ...goodTell, yobikake: "ヘンディさん、" }, tell);
    expect(r.items.yobikake!.status).toBe("partial");
    expect(r.passed).toBe(true);
  });
});

describe("かな書き・漢字の ゆれ", () => {
  it("ひらがなで 書いても 同じ", () => {
    const r = judgeRenrakuRule(
      {
        yobikake: "へんでぃさん、いま いいですか。",
        nani: "あやしい めーるを みつけました。",
        shita: "りんくは おして いません。",
      },
      tell,
    );
    expect(r.passed).toBe(true);
  });
  it("カタカナ・漢字・全角の 空白が まざっても 同じ", () => {
    expect(hasAny("アヤシイ　メール", ["怪しい"])).toBe(true);
    expect(hasAny("おさないで ください", ["押さないで"])).toBe(true);
    expect(hasAny("皆さん、", ["みなさん"])).toBe(true);
    expect(kanaKey("押して いません")).toBe(kanaKey("おしていません"));
  });
  it("ちがう 言葉は 入らない", () => {
    expect(hasAny("リンクを 押して ください", ["押さないで"])).toBe(false);
  });
});

describe("声で 言う（1つの 文）", () => {
  it("区切りが 無くても、全部 入って いれば 合格（です・ます は 見ない）", () => {
    const r = judgeSpokenRule(
      "ヘンディさん今いいですか怪しいメールを見つけましたリンクは押していません",
      tell,
    );
    expect(r.passed).toBe(true);
  });
  it("足りない 部分を 1つ 伝える", () => {
    const r = judgeSpokenRule("ヘンディさん、怪しい メールが 来ました。", tell);
    expect(r.passed).toBe(false);
    expect(renrakuFixOne(r, tell)?.field.id).toBe("shita");
  });
  it("何も 聞こえない ときは 1つ目の 部分から", () => {
    expect(renrakuFixOne(judgeSpokenRule("", tell), tell)?.field.id).toBe("yobikake");
  });
});

describe("NMチャットで 知らせる", () => {
  it("3つの 部分が あれば 合格・送る 行は 空を 出さない", () => {
    expect(judgeRenrakuRule(goodPost, post).passed).toBe(true);
    expect(postLines({ ...goodPost, dare: " " }, post)).toEqual([
      "怪しい メールが 来て います。",
      "リンクを 押さないで ください。",
    ]);
  });
  it("「押さないで」が 無い ときは 不合格", () => {
    const r = judgeRenrakuRule({ ...goodPost, onegai: "気を つけて ください。" }, post);
    expect(r.passed).toBe(false);
    expect(renrakuFixOne(r, post)?.field.id).toBe("onegai");
  });
  it("「みなさん」が 無い ときは だれに の 直し方", () => {
    const r = judgeRenrakuRule({ ...goodPost, dare: "ヘンディさん、" }, post);
    expect(renrakuFixOne(r, post)?.item.fix).toContain("みなさん");
  });
});

describe("AI でも 見る（キーが ある とき）", () => {
  const fakeFetch =
    (answers: Record<string, string>): typeof fetch =>
    async () =>
      new Response(
        JSON.stringify({
          answers: Object.fromEntries(
            Object.entries(answers).map(([k, c]) => [
              k,
              { type: "choice", choice: c, probabilities: {}, confidence: 0.9 },
            ]),
          ),
        }),
        { status: 200 },
      );
  it("キーが 無い ときは 決まりの まま", async () => {
    const r = await judgeRenraku("", item.post.context, post, goodPost);
    expect(r.source).toBe("rule");
    expect(r.passed).toBe(true);
  });
  it("AI が 足りないと 言えば ✕", async () => {
    const r = await judgeRenraku(
      "k",
      item.post.context,
      post,
      goodPost,
      {},
      fakeFetch({ dare: "clear", nani: "missing", onegai: "clear" }),
    );
    expect(r.source).toBe("ai");
    expect(r.items.nani!.status).toBe("missing");
    expect(r.passed).toBe(false);
  });
  it("決まりの ✕は、AI が よいと 言っても ✕の まま", async () => {
    const r = await judgeRenraku(
      "k",
      item.post.context,
      post,
      { ...goodPost, onegai: "" },
      {},
      fakeFetch({ dare: "clear", nani: "clear", onegai: "clear" }),
    );
    expect(r.items.onegai!.status).toBe("missing");
  });
  it("つながらない ときは 決まりの まま", async () => {
    const r = await judgeRenraku("k", item.post.context, post, goodPost, {}, async () => {
      throw new Error("x");
    });
    expect(r.source).toBe("rule");
  });
});

/** 点検の 直し: 宛先の 報告で「同じ 名前」と 書いても よい（山本と 山元は 読み方が 同じ）。 */
describe("宛先に 似た 名前（atesaki）の 報告", () => {
  const at = renrakuItem("atesaki");
  const tellF = at.tell.fields;
  const base = {
    yobikake: "ヘンディさん、今 いいですか。",
    nani: "宛先に 似た 名前が あります。",
    shita: "山本社長を 選んで 送りました。",
  };
  const status = (nani: string) =>
    judgeRenrakuRule({ ...base, nani }, tellF).items.nani!.status;

  it("学生が 書きそうな 言い方は 合格", () => {
    for (const nani of [
      "宛先に 似た 名前が あります。",
      "宛先に 同じ 名前の 人が います。",
      "宛先に 同じ 名前が あります。",
      "宛先に 同じ 読みの 名前が あります。",
      "メールの 宛先に 同じ 名前の 人が います。",
      "宛先に 山元さんが います。",
      "宛先の 名前が 似て います。",
      "宛先に そっくりな 名前が あります。",
      "宛先に まぎらわしい 名前が あります。",
      "宛先に おなじ なまえの 人が います。",
    ])
      expect(status(nani), nani).not.toBe("missing");
  });
  it("似た 名前が あると 言って いない 文は ✕", () => {
    for (const nani of ["宛先を 見ました。", "メールを 送ります。", "名前が あります。"])
      expect(status(nani), nani).toBe("missing");
  });
});
