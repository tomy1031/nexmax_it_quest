import { beforeEach, describe, expect, it } from "vitest";
import {
  askById,
  asksKokai,
  askOf,
  askOk,
  cardReady,
  channelReply,
  chatAnswer,
  geninState,
  haiIie,
  hitotsuLabelOf,
  HYO_ROWS,
  judgeKekkaSay,
  judgePeople,
  judgeSaitest,
  KAETA_ON,
  kangaeOf,
  kataOf,
  KOKAI,
  kyuninOk,
  memoRow,
  okuruFix,
  pageOf,
  pressKekka,
  readyForIken,
  respond,
  ruleOk,
  GENIN,
  SEKKEISHO,
  tsugiReply,
  UCHIAWASE,
  volunteered,
  yomuOk,
  type TalkState,
} from "@/lib/yoyaku";
import {
  addAsked,
  addGiven,
  hitotsuSaved,
  kataSaved,
  knownOf,
  myYoyaku,
  restartYoyaku,
  riyuSaved,
  savedText,
  saveYoyaku,
  setYoyakuVar,
  useYoyaku,
  yoyakuVar,
} from "@/lib/yoyaku-store";

const st = (over: Partial<TalkState> = {}): TalkState => ({
  asked: [],
  last: null,
  before: [],
  misses: 0,
  ...over,
});

describe("打ち合わせ: 学生の 質問が どの 話か", () => {
  it("例の 言い方は、全部 その 話に 当たる（ひらがなの スペースや 句読点は 見ない）", () => {
    const bad = UCHIAWASE.asks.flatMap((a) =>
      a.iikata.filter((x) => askOf(x)?.id !== a.id).map((x) => `${a.id}: ${x} → ${askOf(x)?.id}`),
    );
    expect(bad).toEqual([]);
  });
  it("order に 全部の 質問が 1回ずつ ある", () => {
    expect([...UCHIAWASE.order].sort()).toEqual(UCHIAWASE.asks.map((a) => a.id).sort());
  });
  it("短い N5の 言い方でも 当たる", () => {
    expect(askOf("人数は？")?.id).toBe("ninzu");
    expect(askOf("何人まで")?.id).toBe("ninzu");
    expect(askOf("いつですか。公開は")?.id).toBe("itsu");
    expect(askOf("何を書きますか")?.id).toBe("nani");
  });
  it("答えの すぐ あとの「どうしてですか」は、その 答えの 理由", () => {
    expect(respond("どうしてですか。", st({ last: "ninzu", asked: ["ninzu"] }))).toMatchObject({
      id: "naze:ninzu",
      asked: ["table"],
    });
    // 理由が 無い 答え
    expect(respond("どうしてですか。", st({ last: "gamen", asked: ["gamen"] })).id).toBe(
      "naze:nashi",
    );
    // はじめから「どうして 作りますか」は 1つの 質問
    expect(respond("どうして 予約の ページを 作りますか。", st({ last: "ninzu" })).id).toBe("naze");
  });
  it("同じ ことを もう 一度 聞くと、短い 答え", () => {
    expect(respond("何人までですか。", st({ asked: ["ninzu"] })).say).toEqual(
      askById("ninzu")!.again,
    );
  });
  it("分からない 言葉は 聞きかえす。2回 続くと、どの 所かを 聞く", () => {
    const a = respond("ぬぬぬ", st());
    expect(a).toMatchObject({ miss: true, say: UCHIAWASE.hoka.kikoenai });
    expect(respond("ぬぬぬ", st({ misses: 1 })).say).toEqual(UCHIAWASE.hoka.kikoenai2);
  });
  it("言葉で 当たらない ときだけ、声の AI が 知らせた 話を 使う", () => {
    expect(respond("ぬぬぬ", st(), ["dare"]).id).toBe("dare");
    expect(respond("何人までですか。", st(), ["dare"]).id).toBe("ninzu");
  });
  it("希望を 聞くと、2人の 意見に 進む", () => {
    expect(respond("お客さまの 希望も 聞きますか。", st()).iken).toBe(true);
    expect(readyForIken(["nani", "ninzu"])).toBe(false);
    expect(readyForIken(["nani", "ninzu", "jikan"])).toBe(true);
    // 答えで 分かった 印は 質問の 数に 入れない
    expect(readyForIken(["nani", "ninzu", "table"])).toBe(false);
  });
  it("聞いて いない ことは、おわりに 相手から 言って くれる", () => {
    expect(volunteered([]).gives).toEqual(["nani", "ninzu", "kakunin"]);
    expect(volunteered(["nani", "ninzu", "kakunin"]).say).toEqual([]);
  });
  it("ページを 読む: 2つ 以上 言えば よい", () => {
    for (const r of UCHIAWASE.owari.yomu.rei) expect(yomuOk(r)).toBe(true);
    expect(yomuOk("名前です。")).toBe(false);
    expect(yomuOk("名前と人数")).toBe(true);
  });
});

describe("仮の ページ", () => {
  it("聞けた 分だけ 欄が 出る", () => {
    expect(pageOf([]).fields).toEqual([]);
    expect(pageOf(["nani"]).fields.map((f) => f.id)).toEqual(["name", "date", "people", "phone"]);
    const v = pageOf(["nani", "ninzu", "jikan", "itsumade", "nanide", "iro", "ato-page"]);
    expect(v.fields.find((f) => f.id === "people")?.limit).toBe("10人まで");
    expect(v.fields.map((f) => f.id)).toEqual(["name", "date", "time", "people", "phone"]);
    expect(v).toMatchObject({ phone: true, green: true, kakunin: true });
  });
  it("決めた 形で メモの 欄が 変わる", () => {
    const f = (kata: "nini" | "hitotsu" | "ato") =>
      pageOf(["nani"], { kata, label: "アレルギー" }).fields.find((x) => x.id === "memo")?.label;
    expect(f("nini")).toContain("メモ");
    expect(f("hitotsu")).toBe("アレルギー");
    expect(f("ato")).toBeUndefined();
  });
});

describe("2人の 意見", () => {
  it("例の 言い方が その 形に なる", () => {
    for (const k of UCHIAWASE.iken.kangae)
      for (const x of k.iikata) expect(`${x}:${kangaeOf(x)}`).toBe(`${x}:${k.id}`);
    expect(kangaeOf("はい")).toBeNull();
  });
  it("自分の 考えは、書かなくても 予約できるかで 形が 決まる", () => {
    expect(haiIie("はい、できます。")).toBe("hai");
    expect(haiIie("いいえ。")).toBe("iie");
    expect(kataOf("jibun", "hai")).toBe("nini");
    expect(kataOf("jibun", "iie")).toBe("hitotsu");
    expect(kataOf("jibun", "nashi")).toBe("nini");
    expect(kataOf("ato")).toBe("ato");
  });
  it("1つだけの 欄の 名前を 取り出す", () => {
    expect(hitotsuLabelOf("アレルギーを 聞きます。")).toBe("アレルギー");
    expect(hitotsuLabelOf("席の 希望です。")).toBe("席の 希望");
    expect(hitotsuLabelOf("。")).toBe("席の 希望");
  });
});

describe("設計書", () => {
  it("時間の カードは、聞いた ときだけ ある", () => {
    const time = HYO_ROWS.find((r) => r.id === "time")!;
    expect(cardReady(time, [])).toBe(false);
    expect(cardReady(time, ["jikan"])).toBe(true);
  });
  it("人数は 8。10は 前の 数", () => {
    expect(judgePeople("8")).toBe("ok");
    expect(judgePeople("８人")).toBe("ok");
    expect(judgePeople("10")).toBe("old");
    expect(judgePeople("7")).toBe("fix");
  });
  it("小川店長に チャットで 聞ける（電話の あとなので 8人）", () => {
    expect(chatAnswer("人数は 何人までですか。")?.lines.join()).toContain("8人");
    expect(chatAnswer("何時からですか。")?.id).toBe("jikan");
    expect(chatAnswer("9人の 時は、どう しますか。")?.id).toBe("kyunin");
    expect(chatAnswer("ぬぬぬ")).toBeNull();
  });
  it("はっきりした OKの 聞き方と、「どうですか」を 分ける", () => {
    for (const x of SEKKEISHO.kakunin.kiku.iikata) expect(askOk(x)).toBe("ok");
    expect(askOk("この 形で 始めても いいですか。")).toBe("ok");
    expect(askOk("どうですか。")).toBe("bonyari");
    expect(askOk("ありがとう ございます。")).toBeNull();
    expect(okuruFix(SEKKEISHO.kakunin.okuru.model)).toBeNull();
    expect(okuruFix("お願いします。")).toBe(SEKKEISHO.kakunin.okuru.need[0]!.fix);
  });
  it("メモの 行は 学生が 決めた 形", () => {
    expect(memoRow("hitotsu", "アレルギー").item).toBe("アレルギー");
    expect(memoRow("ato", "").need).toBe("作らない");
  });
});

describe("見せる・公開", () => {
  it("テストの 結果: 数を 言えば よい。「合格です」だけなら 聞きかえす", () => {
    for (const x of KOKAI.yoyaku.miseru.kekka.iikata) expect(judgeKekkaSay(x)).toBe("ok");
    expect(judgeKekkaSay("全部 合格です。")).toBe("oksugi");
    expect(judgeKekkaSay("こんにちは。")).toBe("fix");
  });
  it("公開の 聞き方・9人の 言葉・何を 使って 見るか", () => {
    for (const x of KOKAI.yoyaku.miseru.ok.iikata) expect(asksKokai(x)).toBe(true);
    expect(asksKokai("どうですか。")).toBe(false);
    for (const x of KOKAI.yoyaku.miseru.yoyaku.kyunin.kikanai.tasu.rei)
      expect(kyuninOk(x)).toBe(true);
    expect(kyuninOk("だめです。")).toBe(false);
    expect(channelReply("Facebookです。").join()).toContain("スマホ");
    expect(channelReply("ぬぬぬ")).toEqual(KOKAI.saiyo.miru.kiku.hoka);
  });
});

describe("原因さがし・次からの こと・もう 一度 テスト", () => {
  it("スマホの 幅では、クーポンを 消した ときだけ 押せる", () => {
    expect(pressKekka(KAETA_ON, "sp").ok).toBe(false);
    expect(pressKekka(KAETA_ON, "pc").ok).toBe(true);
    expect(pressKekka({ ...KAETA_ON, shashin: false }, "sp").ok).toBe(false);
    expect(pressKekka({ ...KAETA_ON, coupon: false }, "sp").ok).toBe(true);
    expect(pressKekka({ ...KAETA_ON, kokai: false }, "sp").ok).toBe(false);
  });
  it("1つだけ 消した ときに、原因が 決まる", () => {
    expect(geninState({ ...KAETA_ON, coupon: false })).toBe("done");
    expect(geninState({ kokai: true, shashin: false, coupon: false })).toBe("mada");
    expect(geninState(KAETA_ON)).toBeNull();
  });
  it("足す 1行と、もう 一度 テストする 行", () => {
    for (const x of GENIN.tasu.rei) expect(ruleOk(x)).toBe(true);
    expect(ruleOk("がんばる。")).toBe(false);
    expect(judgeSaitest([1, 2])).toBe("nai");
    expect(judgeSaitest([5, 7])).toBe("dake");
    expect(judgeSaitest([1, 5, 7])).toBe("nokori");
    expect(judgeSaitest([1, 2, 3, 4, 5, 6, 7])).toBe("ok");
  });
  it("山本社長の おわりの 言葉は、いつも「いいですね」で 終わる", () => {
    const last = (x: string, k: "nini" | "ato") => tsugiReply(x, k);
    expect(last("希望の 欄を 足します。", "ato")).toHaveLength(2);
    expect(last("希望の 欄を 足します。", "nini")).toHaveLength(1);
    expect(last("ぬぬぬ", "nini").join()).toContain("いいですね");
  });
});

describe("保存", () => {
  beforeEach(() => restartYoyaku());
  it("聞いた ことだけ、あとの 場面の 印に なる（相手から 言って くれた ことは 入れない）", () => {
    addAsked(["ninzu", "table"]);
    addGiven(["nani"]);
    expect(yoyakuVar("kiita-table")).toBe(true);
    expect(yoyakuVar("kiita-nani")).toBe(false);
    expect(yoyakuVar("kiita-dare")).toBe(false);
    expect(knownOf(myYoyaku())).toEqual(["ninzu", "table", "nani"]);
  });
  it("打ち合わせを して いなくても、あとの 場面が 進む", () => {
    expect(kataSaved()).toBe("nini");
    expect(hitotsuSaved()).toBe("席の 希望");
    expect(riyuSaved()).toContain("やめるから");
    expect(savedText("team-rule")).toBe("");
  });
  it("電話の 返事の 印・自分の 言葉", () => {
    setYoyakuVar("kyunin");
    saveYoyaku({ riyu: "すぐ 書けるから。", rule: "スマホでも 見る。" });
    expect(yoyakuVar("kyunin")).toBe(true);
    expect(riyuSaved()).toBe("すぐ 書けるから。");
    expect(savedText("team-rule")).toBe("スマホでも 見る。");
  });
  it("ほかの 人の 保存は 見えない", () => {
    addAsked(["dare"]);
    useYoyaku.setState({ owner: "hoka-no-hito" });
    expect(yoyakuVar("kiita-dare")).toBe(false);
    addAsked(["naze"]);
    expect(myYoyaku().asked).toEqual(["naze"]);
  });
});

describe("学生が 自然に 言う 言葉（まちがった 答えを 返さない）", () => {
  const st = { asked: [], last: null, before: [], misses: 0 };
  it.each([
    ["どうしてですか。", "naze"],
    ["何が 大変ですか。", "naze"],
    ["問題は 何ですか。", "naze"],
    ["電話は 多いですか。", "naze"],
    ["名前だけですか。", "nani"],
    ["なんで よやくしますか。", "nanide"],
    ["人数は？", "ninzu"],
    ["ページは いいですか。", "bonyari"],
    ["ペットは 大丈夫ですか。", "mitei"],
    // 質問では ない 文を、理由の 質問に しない
    ["大変 ありがとう ございます。", "orei"],
    ["大変ですね。", "kikoenai"],
    ["問題 ありません。", "kikoenai"],
    ["電話が 多いですね。", "kikoenai"],
    ["1日に 何人まで 予約できますか。", "ninzu"],
    ["ほかは 大丈夫ですか。", "bonyari"],
  ])("%s → %s", (text, id) => {
    expect(respond(text, st).id).toBe(id);
  });

  it("1日の お客さまの 数に、予約の 人数を 答えない", () => {
    expect(respond("1日 何人 来ますか。", st).id).not.toBe("ninzu");
  });

  it("「分かりません」を、考えとして ほめない", () => {
    expect(kangaeOf("分かりません。")).toBeNull();
    expect(kangaeOf("すみません、わかりません")).toBeNull();
    expect(kangaeOf("写真を 見て、席を 選びます。")).toBe("jibun");
  });
});
