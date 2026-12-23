/** ページを 見せる（docs/design/26_ページを見せる.md）の 計算。 */
import { describe, expect, it } from "vitest";
import {
  answerOf,
  answerOubo,
  applyOp,
  applyOps,
  askedBy,
  asksWhy,
  closeOf,
  depthOf,
  editReaction,
  emptyPage,
  giveZairyo,
  hasReason,
  kufuOf,
  mane,
  maneable,
  MISERU,
  parseEdit,
  reactionOf,
  remaining,
  sectionAsked,
  SECTIONS,
  storyStep,
  toldIn,
  topTextIn,
  withTold,
  type Depth,
  type MiseruPage,
  type PageOp,
} from "@/lib/miseru";

const give = (ids: string[], page: MiseruPage = emptyPage()) => ids.reduce(giveZairyo, page);
const HEARD_ALL = ["job1", "job2", "pay", "cond", "start", "apply", "design", "heart", "why"];
const ALL_SHOWN = [...SECTIONS];

// ── 聞き方の 見分け（同じ 意味の いろいろな 言い方・打ちまちがい・短い 文） ──
const WAYS: Record<Exclude<Depth, "kikoenai">, string[]> = {
  bonyari: [
    "どうですか。",
    "どう ですか",
    "いいですか。",
    "いかがですか",
    "いかがでしょうか。",
    "この ページは どうですか。",
    "ページ、どうですか？",
    "どう 思いますか。",
    "どうおもいますか",
    "きれいですか。",
    "好きですか",
    "だいじょうぶですか",
    "大丈夫ですか。",
    "感想は どうですか。",
    "いいと 思いますか。",
    "分かりやすいですか。",
    "どう？",
  ],
  kini: [
    "どこが 気に なりますか。",
    "どこが きに なりますか",
    "なにが きになる？",
    "何が 気になりますか",
    "気になる ところは ありますか。",
    "気に なる 所を 教えて ください。",
    "きになるところ、ありますか",
    "どこが 木に なりますか",
    "どこが 機になりますか。",
    "ドコガ キニ ナリマスカ",
    "気に なりますか、どこが",
    "足りない ものは 何ですか。",
    "たりないところは どこですか",
    "どこを 直しますか。",
    "どこを なおしたいですか",
    "どこを 変えたいですか。",
    "よくない 所は どこですか。",
    "悪い ところを 教えて ください",
    "なにか 問題が ありますか。",
    "ご意見は ありますか。",
    "何か ありますか",
    "どこを 見て いますか。",
    "何を 直したら いいですか。",
    "どこが 心配ですか。",
  ],
  riyu: [
    "どうして 気に なりますか。",
    "どうしてですか",
    "なぜですか。",
    "なんで？",
    "理由を 教えて ください。",
    "りゆうは なんですか",
    "何を 伝えたいですか。",
    "なにを つたえたいですか",
    "いちばん 伝えたい ことは 何ですか。",
    "社長の 気持ちを 聞きたいです。何ですか",
    "きもちを おしえてください",
    "どんな 思いが ありますか。",
    "会社の 思いは 何ですか。",
    "大切な ことは 何ですか。",
    "いちばん たいせつなのは なんですか",
    "どうして カンボジアに 店を 作りますか。",
    "なぜ プノンペンですか。",
    "今、何を 考えて いますか。",
    "何が 言いたいですか。",
  ],
  motto: [
    "だれの 笑顔ですか。",
    "だれの えがおですか",
    "誰ですか",
    "その 日の ことを 教えて ください。",
    "その日のこと、おしえてください",
    "もっと 聞きたいです。教えて ください",
    "もっと 教えて ください。",
    "もっと くわしく",
    "その 話を 聞かせて ください。",
    "どんな 人でしたか。",
    "学生さんは 何と 言いましたか。",
    "それは いつの 話ですか。",
    "それから、どう なりましたか。",
  ],
  fact: [
    "給料は いくらですか。",
    "きゅうりょうは いくらですか",
    "お金は いくら？",
    "店長は どんな 仕事を しますか。",
    "茶道の 先生の 仕事は 何ですか。",
    "応募の 条件は 何ですか。",
    "いつから 働きますか。",
    "どんな 人が ほしいですか。",
    "写真は ありますか。",
    "しゃしん、ありますか",
    "どんな 色が いいですか。",
  ],
  shime: [
    "これで よろしいですか。",
    "これで いいですか。",
    "これで だいじょうぶですか",
    "これで お願いします。",
    "これで 決まりですか。",
    "この ページで いいですか。",
    "これで 進めて いいですか。",
  ],
  setsumei: [
    "ここは、仕事の 紹介です。",
    "いちばん 上に、名前を 書きました。",
    "給料と 条件を まとめました。",
    "こんにちは。よろしくお願いします。",
  ],
  hatena: ["英語の ページは 要りますか。", "店は 何階ですか。"],
  wakaranai: ["分かりません。", "わかりません", "知りません"],
};

describe("聞き方の 見分け", () => {
  it("言い方の 例が 50より 多い", () => {
    expect(Object.values(WAYS).flat().length).toBeGreaterThan(50);
  });
  for (const [depth, list] of Object.entries(WAYS))
    it.each(list)(`${depth}: %s`, (text) => {
      expect(depthOf(text)).toBe(depth);
    });
  it.each(["", "あ", "…", "??", "123"])("読めない: 「%s」", (text) => {
    expect(depthOf(text)).toBe("kikoenai");
  });
  it("ページの 説明は、応募の 答えに しない", () => {
    expect(answerOubo("ここは、応募の 所です。")).toBeNull();
  });
  it("とても 長い 文でも 止まらない", () => {
    expect(depthOf("どこが 気に なりますか。".repeat(200))).toBe("kini");
  });
});

describe("ぼんやり → 気に なる 所 → 理由 → もっと で、出る 話が 深く なる", () => {
  const page = give(["pay", "cond", "start", "job1", "job2", "design"]);
  const heard = ["pay", "cond", "start", "job1", "job2", "design"];
  it("「どうですか」では 新しい 話は 出ない。目は いちばん 上へ 行く", () => {
    const r = answerOf("どうですか。", "top", page, heard).reaction;
    expect(r.lines).toEqual(["はい。いいと 思います。"]);
    expect(r.face).toBe("thinking");
    expect(r.gaze).toBe("top");
    expect(r.tell).toEqual([]);
  });
  it("「どこが 気に なりますか」", () => {
    const r = answerOf("どこが 気に なりますか。", "top", page, heard).reaction;
    expect(r.lines).toEqual(["仕事の 条件だけに 見えます。"]);
    expect(r.tell).toEqual([]);
  });
  it("「どうして」で、思いと 笑顔の 話が 出る", () => {
    const r = answerOf("どうしてですか。", "top", page, heard).reaction;
    expect(r.tell).toEqual(["heart", "why"]);
    expect(r.face).toBe("natsukashii");
    expect(r.mata).toBeUndefined();
  });
  it("笑顔の 話の あとで もっと 聞くと、その 日の 話に なる", () => {
    const r = answerOf("だれの 笑顔ですか。", "top", page, [...heard, "heart", "why"]).reaction;
    expect(r.mata).toBe(true);
  });
  it("stage3 で 笑顔を 聞けた 学生は、はじめから その 日の 話に なる", () => {
    expect(answerOf("どうしてですか。", "top", page, HEARD_ALL).reaction.mata).toBe(true);
    expect(storyStep([...HEARD_ALL, "mata"]).key).toBe("zenbu");
  });
  it("空いて いる 所で 聞くと、何が 空いて いるかが 出る。給料を 聞くと 話が 出る", () => {
    const p = give(["cond", "start"]);
    expect(answerOf("どこが 気に なりますか。", "cond", p, []).reaction.lines[0]).toBe(
      "「給料」が、まだ 空いて います。",
    );
    const r = answerOf("給料は いくらですか。", "cond", p, []).reaction;
    expect(r.tell).toEqual(["pay"]);
    expect(r.lines).toHaveLength(2);
  });
  it("「どんな 仕事ですか」は 2つの 仕事の 話に なる", () => {
    expect(answerOf("どんな 仕事を しますか。", "jobs", emptyPage(), []).reaction.tell).toEqual([
      "job1",
      "job2",
    ]);
  });
  it("写真は 笑顔の 話の あとで 出る", () => {
    expect(answerOf("写真は ありますか。", "look", page, heard).reaction.tell).toEqual([]);
    expect(answerOf("写真は ありますか。", "look", page, HEARD_ALL).reaction.tell).toEqual([
      "photo",
    ]);
  });
  it("この 所が 大丈夫なら、ほかの 気に なる 所を 見る", () => {
    const r = answerOf("どこが 気に なりますか。", "cond", page, heard).reaction;
    expect(r.gaze).toBe("top");
    expect(r.lines[1]).toBe("「いちばん 上」が、気に なります。");
  });
  it("台本に 無い ことは「まだ 決まって いません」", () => {
    expect(answerOf("店は 何階ですか。", "top", page, heard).reaction.key).toBe("mitei");
  });
});

describe("ページの 中身で 反応が 変わる", () => {
  it("いちばん 上: 募集だけ → 考える顔。「うーん、分かりました」", () => {
    const r = reactionOf(emptyPage(), "top", []);
    expect(r.face).toBe("thinking");
    expect(r.lines[1]).toBe("…うーん、分かりました。");
  });
  it("いちばん 上: 笑顔の 話 → おどろく → 新しい 話へ", () => {
    const { page } = applyOps(give(["why"]), [{ op: "move", target: "story", to: "top" }], ["why"]);
    const r = reactionOf(page, "top", ["why"]);
    expect(r.face).toBe("surprised");
    expect(r.lines[0]).toBe("覚えて いて くれたんですね。");
    expect(r.mata).toBe(true);
    expect(reactionOf(page, "top", ["why", "mata"]).key).toBe("top-ok");
  });
  it("いちばん 上: 自分の 言葉は、そのまま 言って くれる。笑顔に つながる 言葉なら 伝わる", () => {
    const own = { ...emptyPage(), top: "いっしょに 店を 作ろう" };
    expect(reactionOf(own, "top", []).lines[0]).toBe("「いっしょに 店を 作ろう」…。");
    expect(remaining(own, [])).toContain("top");
    const egao = { ...emptyPage(), top: "もう 一度、あの えがおを 見たい" };
    expect(remaining(egao, [])).toContain("top");
    expect(remaining(egao, ["why"])).not.toContain("top");
  });
  it("仕事・給料: 空き → 困る。そろう → うなずく", () => {
    expect(reactionOf(give(["job1"]), "jobs", []).face).toBe("troubled");
    const ok = reactionOf(give(["job1", "job2"]), "jobs", []);
    expect([ok.face, ok.nod]).toEqual(["happy", true]);
    expect(reactionOf(give(["pay", "cond"]), "cond", []).key).toBe("aki");
  });
  it("色: 灰色 → 考える。緑 → 笑う。ほかの 色 → 考える", () => {
    expect(reactionOf(emptyPage(), "look", []).face).toBe("thinking");
    expect(reactionOf(give(["design"]), "look", []).face).toBe("happy");
    expect(reactionOf({ ...give(["design"]), color: "aka" }, "look", []).face).toBe("thinking");
  });
  it("見せながら 直す: 上 →「これです」・下 →「下まで 見て もらえるでしょうか」", () => {
    const heard = ["heart", "why"];
    const before = emptyPage();
    const low = give(heard, before);
    expect(editReaction(before, low, heard).key).toBe("shita");
    const top = applyOp(low, { op: "move", target: "story", to: "top" }, heard).page;
    const r = editReaction(low, top, heard);
    expect(r.lines[0]).toBe("これです。");
    expect(r.face).toBe("surprised");
    expect(r.mata).toBe(true);
  });
  it("空いて いる 所を うめると、顔が 変わる", () => {
    const a = give(["pay", "cond"]);
    expect(editReaction(a, give(["start"], a), []).key).toBe("sorotta");
    expect(editReaction(emptyPage(), a, []).key).toBe("aki");
  });
  it("AI の 社長が 言う 文に、ほかの 文は 入らない（%の 印が 残らない）", () => {
    for (const s of SECTIONS)
      for (const l of reactionOf({ ...emptyPage(), top: "あ" }, s, []).lines)
        expect(l).not.toMatch(/%(words|label)%/);
  });
});

describe("応募の 所（学生が 先生に なる）", () => {
  it.each([
    ["Facebookで さがします。", ["facebook"]],
    ["フェイスブックです", ["facebook"]],
    ["テレグラムと ともだち", ["telegram", "tomodachi"]],
    ["友達に 聞きます。", ["tomodachi"]],
    ["だいがくの せんせいに 聞きます", ["daigaku"]],
  ])("%s", (text, ids) => {
    expect(answerOubo(text)!.send.map((s) => s.id)).toEqual(ids);
  });
  it("知らない 名前は、学生の 言葉の まま 足す", () => {
    expect(answerOubo("カフェの 紙で 見ます。")!.send).toEqual([
      { id: null, text: "カフェの 紙で 見ます" },
    ]);
  });
  it("「分かりません」でも 止まらない。質問は 質問として 答える", () => {
    const r = answerOubo("分かりません。")!;
    expect(r.send).toEqual([]);
    expect(r.reaction.key).toBe("oubo-wakaranai");
    expect(answerOubo("どこが 気に なりますか。")).toBeNull();
  });
});

describe("AI に 頼む", () => {
  const ops = (text: string) => parseEdit(text, "top").ops;
  const cases: [string, PageOp[]][] = [
    ["仕事の 紹介を 上に して ください", [{ op: "move", target: "jobs", to: "top" }]],
    ["しごとの しょうかいを うえに して", [{ op: "move", target: "jobs", to: "top" }]],
    ["笑顔の 話を いちばん 上に して ください。", [{ op: "move", target: "story", to: "top" }]],
    ["えがおのはなし 上", [{ op: "move", target: "story", to: "top" }]],
    ["いちばん上を 笑顔の話に してください", [{ op: "move", target: "story", to: "top" }]],
    ["思いの 話を はじめに 見せたいです", [{ op: "move", target: "story", to: "top" }]],
    ["給料は 下に 置いて ください", [{ op: "move", target: "cond", to: "bottom" }]],
    ["写真を 上に 入れて ください", [{ op: "move", target: "photo", to: "top" }]],
    ["色を 緑に して ください", [{ op: "color", color: "midori" }]],
    ["店と 同じ 色に して", [{ op: "color", color: "midori" }]],
    ["あかい 色が いいです", [{ op: "color", color: "aka" }]],
    ["笑顔の 話を 大きく して 下さい", [{ op: "size", target: "story", to: "big" }]],
    ["給料を 入れて ください", [{ op: "add", ids: ["pay"] }]],
    ["きゅうりょうを たして", [{ op: "add", ids: ["pay"] }]],
    ["写真を 消して ください", [{ op: "remove", target: "photo" }]],
    ["「また 会いましょう」と 書いて ください", [{ op: "top-text", text: "また 会いましょう" }]],
    [
      "いちばん 上の 言葉を プノンペンで 働こう に して",
      [{ op: "top-text", text: "プノンペンで 働こう" }],
    ],
  ];
  it.each(cases)("%s", (text, want) => {
    expect(ops(text)).toEqual(want);
  });
  it("2つに 取れる・足りない ときは 聞き返す", () => {
    expect(parseEdit("もっと 大きく して ください", null).ask).toBe("askTarget");
    expect(parseEdit("いい 感じに して", null).ask).toBe("askTarget");
    expect(parseEdit("ここを 大きく して", "cond").ops).toEqual([
      { op: "size", target: "cond", to: "big" },
    ]);
  });
  it("自分の 言葉は 字を 変えない", () => {
    expect(topTextIn("いちばん 上に「みんなの Cafe♪」と 書いて")).toBe("みんなの Cafe♪");
    expect(topTextIn("給料を 上に して")).toBeNull();
  });

  it("聞いて いない 話は 入らない", () => {
    const r = applyOp(emptyPage(), { op: "add", ids: ["pay"] }, []);
    expect([r.changed, r.miss]).toEqual([false, "mada"]);
    expect(applyOp(emptyPage(), { op: "move", target: "story", to: "top" }, []).miss).toBe("mada");
    expect(applyOp(emptyPage(), { op: "color", color: "midori" }, []).miss).toBe("mada");
  });
  it("2つ 頼んで 片方だけ 聞いて いない ときは、できた 物を 直して、できなかった 訳も 言う", () => {
    const ops: PageOp[] = [
      { op: "move", target: "jobs", to: "bottom" },
      { op: "add", ids: ["pay"] },
    ];
    const r = applyOps(emptyPage(), ops, []);
    expect([r.changed, r.miss, r.also]).toEqual([true, null, "mada"]);
  });
  it("思いの 話は、はじめは 下に 小さく 入る。上に すると 大きく なる", () => {
    const p = give(["why"]);
    expect([p.storyAt, p.storySize]).toEqual(["apply", "small"]);
    const up = applyOp(p, { op: "move", target: "story", to: "top" }, ["why"]).page;
    expect([up.storyAt, up.storySize]).toEqual(["top", "big"]);
  });
  it("まだ 渡して いない 話も「上に して」で 入る", () => {
    const r = applyOp(emptyPage(), { op: "move", target: "story", to: "top" }, ["heart", "why"]);
    expect(r.page.given).toEqual(["heart", "why"]);
  });
  it("所を 動かしても、5つの 所は そろって いる", () => {
    let p = emptyPage();
    for (const target of ["apply", "look", "cond", "jobs"] as const)
      for (const to of ["top", "bottom"] as const) {
        p = applyOp(p, { op: "move", target, to }, []).page;
        expect([...p.order].sort()).toEqual([...SECTIONS].sort());
        expect(p.order[0]).toBe("top");
      }
  });
  it("消すと、その 所は また 空く。色を 消すと 灰色に もどる", () => {
    const p = give(["pay", "cond", "design"]);
    expect(applyOp(p, { op: "remove", target: "cond" }, []).page.given).toEqual(["design"]);
    expect(applyOp(p, { op: "remove", target: "look" }, []).page.color).toBe("hai");
  });
  it("長い 言葉は 切る", () => {
    const r = applyOp(emptyPage(), { op: "top-text", text: "あ".repeat(100) }, []);
    expect([...r.page.top].length).toBeLessThanOrEqual(25);
  });
});

describe("終わりの OK", () => {
  const heard = [...HEARD_ALL, "mata"];
  const good = applyOp(give(heard), { op: "move", target: "story", to: "top" }, heard).page;
  it("見せて いない 所が あれば、そこを 見せて ほしいと 言う", () => {
    const c = closeOf(good, heard, ["top", "jobs"]);
    expect(c.kind === "hokamo" && c.section).toBe("cond");
  });
  it("気に なる 所が 残って いれば 帰る。無ければ OK", () => {
    const c = closeOf(give(heard), heard, ALL_SHOWN);
    expect(c.kind === "kaeru" && c.section).toBe("top");
    expect(c.reaction.lines[0]).toBe("…はい。会社で 考えます。");
    expect(closeOf(good, heard, ALL_SHOWN).kind).toBe("ok");
  });
  it("何も 聞けて いない 学生も、聞いて 直せば OK まで 行ける", () => {
    let page = give(["design"]);
    let h = ["design"];
    const learn = (q: string, s: (typeof SECTIONS)[number]) => {
      const r = answerOf(q, s, page, h).reaction;
      h = [...new Set([...h, ...r.tell])];
    };
    learn("どうしてですか。", "top");
    learn("どんな 仕事ですか。", "jobs");
    learn("給料は いくらですか。", "cond");
    learn("条件は 何ですか。", "cond");
    learn("いつから 働きますか。", "cond");
    page = give(h, page);
    page = applyOps(page, parseEdit("笑顔の 話を 上に して", "top").ops, h).page;
    // 笑顔の 話の つづき（聞く 練習）は 全員が 聞く → そのあとで OK
    expect(closeOf(page, h, ALL_SHOWN).kind).toBe("mata");
    expect(closeOf(page, [...h, "mata"], ALL_SHOWN).kind).toBe("ok");
  });
});

describe("声の 社長の 言葉", () => {
  it("関数が 来なくても、言葉の 印で 同じ 話に なる", () => {
    expect(toldIn("みなさんの えがおが わすれられません")).toEqual(["why"]);
    const turn = answerOf("えーと、あの、", "top", emptyPage(), []);
    expect(withTold(turn, ["why"], []).reaction.tell).toEqual(["heart", "why"]);
  });
  it("AI が 作った 話は 入らない。端末で 読めた 質問は 端末の 答えの まま", () => {
    const h = answerOf("店は 何階ですか。", "top", emptyPage(), []);
    expect(withTold(h, ["elevator"], []).reaction.key).toBe("mitei");
    const b = answerOf("どうですか。", "top", emptyPage(), []);
    expect(withTold(b, ["why"], []).reaction.key).toBe("bonyari");
  });
});

describe("奥田さんと 見くらべる", () => {
  it("学生が 足した 所を 聞く。工夫が 無ければ 思いの 話を 置いた 所", () => {
    expect(kufuOf(emptyPage())).toEqual([]);
    expect(askedBy({ ...emptyPage(), storyAt: "top" })).toEqual({ id: "story", section: "top" });
    const p = { ...emptyPage(), send: [{ id: "telegram", text: "x" }] };
    expect(askedBy(p)).toEqual({ id: "send", section: "apply" });
  });
  it("質問の 所と 深さ", () => {
    expect(asksWhy("どうして、笑顔の 話が 一番 上ですか。")).toBe(true);
    expect(asksWhy("これは 何ですか。")).toBe(false);
    expect(sectionAsked("どうして、笑顔の 話が 一番 上ですか。", "cond")).toBe("top");
    expect(sectionAsked("給料は どうして 下ですか。", "top")).toBe("cond");
    expect(sectionAsked("どうしてですか。", "look")).toBe("look");
  });
  it("理由は 短くても よい。「分かりません」だけは もう 1回 聞く", () => {
    expect(hasReason("友だちに 送りたいからです。")).toBe(true);
    expect(hasReason("分かりません")).toBe(false);
  });
  it("まねした 所は 1回だけ", () => {
    const p = mane(emptyPage(), "top");
    expect(maneable(p)).not.toContain("top");
    expect(mane(p, "top").deco).toEqual(["top"]);
  });
  it("奥田さんの ページも、社長が OK に する 中身", () => {
    const h = MISERU.okuda.page.given;
    expect(remaining(MISERU.okuda.page, h)).toEqual([]);
  });
});
