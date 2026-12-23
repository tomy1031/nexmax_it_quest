import { describe, expect, it } from "vitest";
import talksJson from "@content/talks.json";
import type { IdoPlan, Talk } from "@/content/schema";
import { cleanPlan, clockText, happyoSlides } from "@/lib/happyo";
import {
  HAPPYO_STEPS,
  judgeHappyo,
  judgeReason,
  judgeShitsumon,
  judgeWho,
  planForHappyo,
  pricesIn,
} from "@/lib/ido-happyo";
import { emptyIdoPlan, planToFile } from "@/lib/ido-plan";

const PLAN: IdoPlan = {
  placeId: "osaka-castle",
  teamName: "",
  spots: [
    { id: "tenshu", name: "天守閣", story: ["1583年、豊臣秀吉が 城を 作り始めました。"], qr: null },
    { id: "sakura", name: "公園の 桜", story: ["春、たくさんの 人が 桜を 見ます。"], qr: null },
  ],
  reason: "",
  freeSpotId: "sakura",
  price: 1000,
  shops: ["takoyaki", "omiyage"],
  reward: "全部 回った 人に、桜の お菓子を あげます。",
  who: "家族に 来て ほしいです。",
  priceReason: "多くの 人が 買えるからです。",
};
const talks = (talksJson as unknown as { talks: Talk[] }).talks;

describe("だれに 来て ほしいか", () => {
  it.each([
    "日本人に 来て ほしいです。",
    "歴史が 好きな 人に 来て ほしいです。",
    "外国の 観光客に 来てほしいです",
    "家族に来てほしいです。",
    "子どもと お母さんに 来て ほしい。",
    "大学生に 見て ほしいです。",
    "カンボジア人の 友だちです。",
    "お年寄りの 人が いいです。",
    "アニメの ファンに 来て ほしいです。",
    "日本へ まだ 来て いない 人に 来て ほしいです。",
    "かぞくで きた ひとに きて ほしいです。",
  ])("%s は よい", (x) => expect(judgeWho(x)).toBeNull());
  it.each([
    ["大阪城に 来て ほしいです。", "who"],
    ["1000円です。", "who"],
    ["人気が あります。", "who"],
    ["子どもに 来て ほしくないです。", "flip"],
    ["だれも 来ません。", "flip"],
    ["family", "empty"],
  ])("%s は 止める（%s）", (x, m) => expect(judgeWho(x)).toBe(m));
});

describe("値段の 理由", () => {
  it.each([
    [1000, "多くの 人が 買えるからです。"],
    [1000, "お金の 合計が いちばん 多いからです。"],
    [1000, "高くないので、買いやすいです。"],
    [500, "安いと、たくさんの 人が 買います。"],
    [500, "学生も 買える ように したいです。"],
    [500, "1500円は 高いから、500円に しました。"],
    [500, "高いと、買う 人が 少ないからです。"],
    [1500, "お金が たくさん 入るからです。"],
    [1500, "物語が 5つも あるからです。"],
    [1500, "安いと、お金が 少ないからです。"],
    [1000, "ちょうど いいと 思うからです。"],
    [1000, "値段は 1,000円です。みんなが 買えるからです。"],
  ])("%i円「%s」は よい", (p, x) => expect(judgeReason(x, p)).toBeNull());
  it.each([
    [500, "高いからです。", "flip"],
    [1500, "安いからです。", "flip"],
    [1500, "安いと、買う 人が 多いからです。", "flip"],
    [1000, "買う 人が 少ないからです。", "flip"],
    [1000, "値段は 500円です。安いからです。", "price"],
    [1000, "いい 値段です。", "reason"],
    [1000, "1000", "empty"],
  ])("%i円「%s」は 止める", (p, x, m) => expect(judgeReason(x, p)).toBe(m));
  it("値段の 数を 読む", () => {
    expect(pricesIn("値段は 1,000円です。")).toEqual([1000]);
    expect(pricesIn("千五百円に しました")).toEqual([1500]);
    expect(pricesIn("ごひゃくえんです")).toEqual([500]);
    expect(pricesIn("千円です")).toEqual([1000]);
  });
});

const step = (id: (typeof HAPPYO_STEPS)[number]) => HAPPYO_STEPS.indexOf(id);

describe("発表の 6つの 所", () => {
  it.each([
    ["open", "大阪城の IDOを 発表します。"],
    ["open", "これから 大阪城の 企画を 話します。"],
    ["open", "おおさかじょうの はっぴょうを はじめます"],
    ["open", "わたしの 企画は 大阪城です。"],
    ["who", "家族に 来て ほしいです。"],
    ["story", "公園の 桜の 物語です。春、たくさんの 人が 桜を 見ます。"],
    ["story", "天守閣は、1583年に 秀吉が 作り始めました。"],
    ["story", "てんしゅかくの ものがたりです。"],
    ["story", "1583年、豊臣秀吉が 城を 作りました。"],
    ["price", "値段は 1,000円です。多くの 人が 買えるからです。"],
    ["price", "千円です。みんなが 買えるので。"],
    ["price", "チケットは 1000円に します。安いと 買いやすいからです。"],
    ["reward", "全部 回った 人に、桜の お菓子を あげます。"],
    ["reward", "ごほうびは 桜の お菓子です。"],
    ["reward", "全部 見た 人は、お菓子が もらえます。"],
    ["close", "以上です。ありがとう ございました。"],
    ["close", "これで 発表を 終わります。"],
    ["close", "ありがとうございました"],
  ] as const)("%s「%s」は よい", (k, x) => expect(judgeHappyo(PLAN, step(k), x)).toBe(true));
  it.each([
    ["open", "発表します。"],
    ["open", "大阪城の 発表は しません。"],
    ["who", "家族に 来て ほしくないです。"],
    ["story", "物語は ありません。"],
    ["story", "おもしろいです。"],
    ["price", "値段は 500円です。安いからです。"],
    ["price", "値段は 1,000円です。"],
    ["price", "1,000円では ありません。高いからです。"],
    ["reward", "ごほうびは ありません。"],
    ["reward", "お菓子は あげません。"],
    ["close", "まだ 終わりません。"],
  ] as const)("%s「%s」は 止める", (k, x) => expect(judgeHappyo(PLAN, step(k), x)).toBe(false));
  it("自分の 企画シートの 文（見本）は 全部 通る", () => {
    for (const price of [500, 1000, 1500]) {
      const { plan } = planForHappyo({ ...emptyIdoPlan("osaka-castle"), price });
      expect(judgeHappyo(plan, step("reward"), plan.reward)).toBe(true);
      expect(judgeHappyo(plan, step("story"), plan.spots[0]!.story.join(" "))).toBe(true);
    }
  });
  it("会話の 順番と 数は、紙の 順番と 同じ", () => {
    expect(talks.find((x) => x.id === "ido-compe-happyo")!.steps).toHaveLength(HAPPYO_STEPS.length);
  });
});

describe("社長の 質問", () => {
  it.each([
    [0, "日本人の 観光客が 買います。"],
    [0, "家族で 来た 人です。"],
    [0, "歴史が 好きな 学生が 買うと 思います。"],
    [1, "観光客が 多いからです。"],
    [1, "長い 歴史が あるからです。"],
    [1, "桜が きれいです。"],
    [1, "まだ 物語を 知らない 人が 多いので、伝えたいです。"],
    [1, "わたしが 好きな 場所ですから。"],
    [1, "有名な 場所だからです。"],
    [2, "数字を 見て、企画を 直します。"],
    [2, "値段を 安く します。"],
    [2, "ポスターを 増やします。"],
    [2, "SNSで 写真を 出します。"],
    [2, "観光客に 話を 聞きます。"],
    [2, "ヘンディさんに 相談します。"],
    [2, "立て札の 場所を 変えます。"],
  ])("%i「%s」は よい", (i, x) => expect(judgeShitsumon(i, x)).toBe(true));
  it.each([
    [0, "だれも 買いません。"],
    [0, "1000円です。"],
    [1, "人が 少ないからです。"],
    [1, "有名では ないからです。"],
    [1, "はい。"],
    [2, "何も しません。"],
    [2, "値段を 高く します。"],
    [2, "分かりません。"],
    [2, "数字は 見ません。"],
  ])("%i「%s」は 止める", (i, x) => expect(judgeShitsumon(i, x)).toBe(false));
  it("会話の 見本（ヒント）は 全部 通る", () => {
    talks
      .find((x) => x.id === "ido-compe-shitsumon")!
      .steps.forEach((s, i) => {
        if (s.kind !== "answer") throw new Error("answer だけ");
        for (const h of [s.hint, ...(s.moreHints ?? [])])
          expect(judgeShitsumon(i, h), h).toBe(true);
      });
  });
});

describe("企画シートの 空の 所", () => {
  it("空の 企画シートは 見本で 補い、書いた 物は 変えない", () => {
    const empty = planForHappyo(emptyIdoPlan("osaka-castle"));
    expect(empty.sampled).toBe(true);
    expect(empty.plan.price).toBe(1000);
    expect(empty.plan.spots.some((s) => s.story.length > 0)).toBe(true);
    const mine = planForHappyo(PLAN);
    expect(mine).toEqual({ plan: PLAN, sampled: false });
  });
});

describe("チームの 発表の スライド", () => {
  it("書き出した ファイルから、決まった 順で 作る。店は 名前だけに する", () => {
    const team: IdoPlan = {
      ...PLAN,
      placeId: "phnom-penh",
      teamName: "さくら",
      shops: ["eat:クメールの 店", "stay:川の ホテル"],
    };
    const plan = cleanPlan(JSON.parse(planToFile(team, "2027-06-09T00:00:00.000Z")))!;
    expect(plan.shops).toEqual(["クメールの 店", "川の ホテル"]);
    const slides = happyoSlides(plan);
    expect(slides.map((s) => s.id)).toEqual([
      "open",
      "who",
      "map",
      "spot:tenshu",
      "spot:sakura",
      "free",
      "price",
      "shop",
      "reward",
      "close",
    ]);
    expect(slides.find((s) => s.id === "map")!.pins).toEqual(["天守閣", "公園の 桜"]);
    expect(slides.find((s) => s.id === "price")!.lines.at(-1)).toBe(PLAN.priceReason);
  });
  it("大阪城の 店の id は 名前に 直す。時計は 3:00 から", () => {
    expect(cleanPlan(PLAN)!.shops).toEqual(["たこやき まる", "おみやげの 店"]);
    expect(clockText(180)).toBe("3:00");
    expect(clockText(9)).toBe("0:09");
    expect(clockText(-1)).toBe("0:00");
  });
});
