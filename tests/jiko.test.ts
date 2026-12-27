import { describe, expect, it } from "vitest";
import jikoJson from "../content/jiko.json";
import { jikoFile, type JikoData } from "../src/content/schema";
import {
  allSettled,
  buildIntro,
  countStatus,
  dedupeReply,
  emptyPrep,
  isFiller,
  isClassRunning,
  isReleased,
  listenQuiz,
  mergeRoster,
  newRecord,
  nextSpeaker,
  prepCards,
  prepDone,
  releaseAll,
  setStatus,
  type JikoLive,
  type JikoPrep,
  type JikoRecord,
} from "../src/lib/jiko/rules";
import { cardsLine, prepFromAnswers, syncFreeCards } from "../src/lib/jiko/data";
import type { ClassAnswerRow } from "../src/lib/answers-rules";

const DATA = jikoJson as JikoData;
const NOW = new Date("2027-04-01T01:00:00Z");

const filled: JikoPrep = {
  mode: "template",
  answers: {
    name: { a: "ソク" },
    major: { a: "IT" },
    food: { a: "すし", aCard: "sushi" },
    like: { a: "アニメ", aCard: "anime", b: "ドラえもん" },
    place: { a: "京都", aCard: "kyoto", b: "花見", bCard: "hanami" },
  },
  free: {},
};

describe("教材の 形", () => {
  it("content/jiko.json は スキーマに 合う。質問は 5つで「どこから 来ましたか」は 無い", () => {
    expect(jikoFile.safeParse(jikoJson).success).toBe(true);
    expect(DATA.questions.map((q) => q.id)).toEqual(["name", "major", "food", "like", "place"]);
    expect(DATA.questions.some((q) => q.ask.includes("来ました"))).toBe(false);
  });
  it("カードの 組は 質問から 引ける", () => {
    for (const q of DATA.questions)
      for (const f of [q.a, q.b])
        if (f?.kind === "card") expect(DATA.cards[f.cards ?? ""]?.length).toBeGreaterThan(2);
  });
});

describe("文の 組み立て", () => {
  it("テンプレート: 最初は おはようございます、最後は どうぞ よろしく おねがいします", () => {
    const lines = buildIntro(DATA, filled);
    expect(lines).toEqual([
      "おはようございます。",
      "ソクと もうします。",
      "ITを 勉強して います。",
      "日本の 食べ物では、すしが 好きです。",
      "日本の アニメが 好きです。とくに ドラえもんが 好きです。",
      "日本で 京都に 行きたいです。花見を したいです。",
      "どうぞ よろしく おねがいします。",
    ]);
    expect(prepDone(DATA, filled)).toBe(true);
  });
  it("足りない 答えが あると 終われない（とくに〜 の 名前も 要る）", () => {
    const p: JikoPrep = {
      ...filled,
      answers: { ...filled.answers, like: { a: "アニメ", aCard: "anime" } },
    };
    expect(prepDone(DATA, p)).toBe(false);
    // 答えが 無い 文は 出さない（最初と 最後は いつも 出る）
    expect(buildIntro(DATA, emptyPrep())).toEqual([
      "おはようございます。",
      "どうぞ よろしく おねがいします。",
    ]);
  });
  it("自分で 書く: 書いた 文を そのまま 使い、「。」が 無ければ 付ける。日本語で ない 文は 終われない", () => {
    const free: JikoPrep = {
      mode: "free",
      answers: {},
      free: {
        name: "ソクです",
        major: "ITを 勉強して います。",
        food: "ラーメンが 大好きです！",
        like: "ゲームが 好きです",
        place: "北海道で スキーを したいです",
      },
    };
    const ja = (s: string) => /[ぁ-んァ-ヶ一-龯]/.test(s);
    expect(buildIntro(DATA, free)[1]).toBe("ソクです。");
    expect(buildIntro(DATA, free)[3]).toBe("ラーメンが 大好きです！");
    expect(prepDone(DATA, free, ja)).toBe(true);
    expect(prepDone(DATA, { ...free, free: { ...free.free, name: "Sok" } }, ja)).toBe(false);
  });
  it("聞いて いる 学生の 問題に 使う カードと、答えの 記録に 送る カードの 行", () => {
    expect(prepCards(filled)).toEqual({ food: "sushi", place: "kyoto", like: "anime" });
    // 自分で 書く 形でも、ヒントの 絵で 入れた カードは 使う（文から 消えた カードは 準備の 画面が 外す）
    expect(prepCards({ ...filled, mode: "free" })).toEqual({
      food: "sushi",
      place: "kyoto",
      like: "anime",
    });
    expect(prepCards({ mode: "free", answers: {}, free: { food: "すしが 好きです" } })).toEqual({
      food: null,
      place: null,
      like: null,
    });
    expect(cardsLine(filled)).toBe("food=sushi like=anime place=kyoto place.b=hanami");
  });
  it("自分で 書く: ヒントの 絵で 入れた 言葉が 文から 消えたら、カードも 外す", () => {
    const p: JikoPrep = {
      mode: "free",
      answers: {
        food: { a: "", aCard: "sushi" },
        place: { a: "", aCard: "kyoto", bCard: "hanami" },
      },
      free: { food: "日本の すしが 好きです", place: "京都に 行きたいです" },
    };
    const got = syncFreeCards(p);
    expect(got.answers.food?.aCard).toBe("sushi");
    expect(got.answers.place?.aCard).toBe("kyoto");
    expect(got.answers.place?.bCard).toBeUndefined();
    // テンプレートの ときは そのまま
    expect(syncFreeCards({ ...p, mode: "template" })).toEqual({ ...p, mode: "template" });
    // 文を 書きかえたら 外れる
    expect(
      syncFreeCards({ ...p, free: { ...p.free, food: "ラーメンが 好きです" } }).answers.food?.aCard,
    ).toBeUndefined();
  });
  it("答えの 記録から いちばん 新しい 準備を 読む", () => {
    const row = (id: number, item: string, answer: string, sec: number): ClassAnswerRow => ({
      id,
      profile_id: "s1",
      display_name: "ソク",
      stage_id: "stage1",
      section_id: "s15-jiko",
      kind: "write",
      item_id: item,
      label: "",
      answer,
      result: "ok",
      try: 1,
      judge: "rule",
      created_at: new Date(NOW.getTime() + sec * 1000).toISOString(),
    });
    const got = prepFromAnswers(
      [
        row(1, "free:jiko:prep:food", "日本の 食べ物では、すしが 好きです。", 0),
        row(2, "free:jiko:prep:food", "日本の 食べ物では、ラーメンが 好きです。", 10),
        row(3, "free:jiko:prep:cards", "food=ramen place=kyoto", 10),
        row(4, "free:other", "x", 20),
      ],
      "s1",
    );
    expect(got?.lines.food).toBe("日本の 食べ物では、ラーメンが 好きです。");
    expect(got?.cards).toEqual({ food: "ramen", place: "kyoto" });
    expect(prepFromAnswers([], "s1")).toBeNull();
  });
});

describe("状態の 切りかえ", () => {
  const roster = [
    { id: "a", name: "ソク" },
    { id: "b", name: "ピア" },
    { id: "c", name: "ダラ" },
  ];
  const base = () => mergeRoster(roster, []);

  it("はじめは 全員 まだ。順番どおりなら 名簿の 順", () => {
    const recs = base();
    expect(recs.map((r) => r.status)).toEqual(["todo", "todo", "todo"]);
    expect(nextSpeaker(recs, "order")?.id).toBe("a");
    expect(nextSpeaker(recs, "random", () => 0.99)?.id).toBe("c");
  });
  it("状態を かえると 日時が 残る。終わったら 話した 日時", () => {
    const r = setStatus(newRecord("a", "ソク"), "done", NOW);
    expect(r.status).toBe("done");
    expect(r.spokeAt).toBe(NOW.toISOString());
    expect(r.history).toEqual([{ at: NOW.toISOString(), status: "done" }]);
    // 同じ 状態は 何も 足さない
    expect(setStatus(r, "done", NOW)).toBe(r);
  });
  it("スキップは 後ろに 回る（まだの 人が 終わってから、スキップした 順に もう一度 出る）", () => {
    let recs = base();
    recs = recs.map((r) => (r.id === "a" ? setStatus(r, "skip", NOW, 1) : r));
    recs = recs.map((r) => (r.id === "b" ? setStatus(r, "skip", NOW, 2) : r));
    expect(nextSpeaker(recs, "order")?.id).toBe("c");
    recs = recs.map((r) => (r.id === "c" ? setStatus(r, "done", NOW) : r));
    expect(nextSpeaker(recs, "order")?.id).toBe("a");
    expect(nextSpeaker(recs, "order", Math.random, "a")?.id).toBe("b");
  });
  it("後日・欠席・終わった 人は 次の 人に 出ない", () => {
    const recs = base().map((r, i) =>
      setStatus(r, (["done", "later", "absent"] as const)[i]!, NOW),
    );
    expect(nextSpeaker(recs, "order")).toBeNull();
  });
  it("全員が 終わった・後日・欠席なら「次へ 進む」が 出る", () => {
    const recs = base();
    expect(allSettled(recs)).toBe(false);
    expect(allSettled([])).toBe(false);
    const settled = recs.map((r, i) =>
      setStatus(r, (["done", "later", "absent"] as const)[i]!, NOW),
    );
    expect(allSettled(settled)).toBe(true);
    // スキップが 残って いる 間は 出ない
    expect(allSettled([...settled, setStatus(newRecord("d", "ナリン"), "skip", NOW)])).toBe(false);
  });
  it("途中で「次へ 進む」を 押すと、残って いる 人（まだ・スキップ）は 後日に なる", () => {
    const recs: JikoRecord[] = base().map((r, i) =>
      i === 0 ? setStatus(r, "done", NOW) : i === 1 ? setStatus(r, "skip", NOW) : r,
    );
    const after = releaseAll(recs, NOW);
    expect(after.map((r) => r.status)).toEqual(["done", "later", "later"]);
    expect(allSettled(after)).toBe(true);
    expect(countStatus(after)).toEqual({ todo: 0, done: 1, skip: 0, later: 2, absent: 0 });
    // 終わった 人の 記録は そのまま
    expect(after[0]).toBe(recs[0]);
  });
  it("名簿に いない 人の 記録も 消さない。名簿の 名前を 使う", () => {
    const recs = mergeRoster(
      [{ id: "a", name: "ソク2" }],
      [setStatus(newRecord("a", "ソク"), "later", NOW), newRecord("z", "ほか")],
    );
    expect(recs.map((r) => [r.id, r.name, r.status])).toEqual([
      ["a", "ソク2", "later"],
      ["z", "ほか", "todo"],
    ]);
  });
});

describe("聞いて いる 学生", () => {
  const live: JikoLive = {
    speakerId: "a",
    speakerName: "ソク",
    food: "sushi",
    place: "kyoto",
    like: null,
    startedAt: "2027-04-01T00:00:00Z",
    releasedAt: null,
  };
  it("食べ物の 絵 3枚（正解は 話して いる 人の カード）。同じ 人なら 同じ 問題", () => {
    const q = listenQuiz(live, DATA.cards)!;
    expect(q.kind).toBe("food");
    expect(q.options).toHaveLength(3);
    expect(q.options.filter((o) => o.id === "sushi")).toHaveLength(1);
    expect(new Set(q.options.map((o) => o.id)).size).toBe(3);
    expect(listenQuiz(live, DATA.cards)!.options.map((o) => o.id)).toEqual(
      q.options.map((o) => o.id),
    );
  });
  it("食べ物の カードが 無ければ 行きたい 所。どれも 無ければ 書く 問題（null）", () => {
    expect(listenQuiz({ ...live, food: null }, DATA.cards)?.kind).toBe("place");
    expect(listenQuiz({ ...live, food: null, place: null }, DATA.cards)).toBeNull();
  });
  it("「次へ 進む」の 合図は 始めた あと・6時間 以内だけ 効く", () => {
    const now = Date.parse("2027-04-01T01:00:00Z");
    expect(isReleased(null, now)).toBe(false);
    expect(isReleased(live, now)).toBe(false);
    expect(isReleased({ ...live, releasedAt: "2027-04-01T00:30:00Z" }, now)).toBe(true);
    expect(isReleased({ ...live, releasedAt: "2027-03-31T23:00:00Z" }, now)).toBe(false);
    expect(isReleased({ ...live, releasedAt: "2027-03-31T12:00:00Z", startedAt: null }, now)).toBe(
      false,
    );
  });

  it("教室で 自己紹介タイムを して いるか（1人で 遊ぶ 人・前の 授業の 記録では、待たせない）", () => {
    const now = Date.parse("2027-04-01T01:00:00Z");
    expect(isClassRunning(live, now)).toBe(true);
    expect(isClassRunning(null, now)).toBe(false);
    expect(isClassRunning({ ...live, startedAt: "2027-03-25T01:00:00Z" }, now)).toBe(false);
    expect(isClassRunning({ ...live, speakerName: "", startedAt: null }, now)).toBe(false);
  });

  it("先生の 端末の 時計が 少し 進んで いても、学生の 画面は 進む（30分 まで）", () => {
    const now = Date.parse("2027-04-01T01:00:00Z");
    const ahead = { ...live, startedAt: "2027-04-01T00:50:00Z" };
    expect(isReleased({ ...ahead, releasedAt: "2027-04-01T01:05:00Z" }, now)).toBe(true);
    expect(isReleased({ ...ahead, releasedAt: "2027-04-01T02:00:00Z" }, now)).toBe(false);
  });
});

describe("isFiller（「えーと」だけの 答え）", () => {
  it("えーと・あの・うーん・無音は 答えに ならない", () => {
    for (const s of ["えーと", "ええと……", "えっと", "あのー", "うーん", "", " 。"])
      expect(isFiller(s)).toBe(true);
  });
  it("短くても 答えは 答え", () => {
    for (const s of ["タンです。", "IT", "すし", "ソック", "大阪", "はい", "えび"])
      expect(isFiller(s)).toBe(false);
  });
});

describe("ヘンディさんの 指示文", () => {
  it("save_answer は 1回だけ・名前には よろしく・えーとには 聞きなおし", async () => {
    const { hendySystem } = await import("../src/lib/jiko/hendy");
    for (const fixed of [true, false]) {
      const s = hendySystem(fixed);
      expect(s).toMatch(/only one time for each answer/);
      expect(s).toMatch(/よろしく/);
      expect(s).toMatch(/filler/);
    }
  });
  it("5つの 質問・入社式・点を 付けない", async () => {
    const { hendySystem, SAVE_ANSWER_FN } = await import("../src/lib/jiko/hendy");
    expect(SAVE_ANSWER_FN.parameters.properties.question.description).toBe(
      "The question number, 1 to 5.",
    );
    expect(SAVE_ANSWER_FN.description).toContain("self-introduction");
    expect(hendySystem(false)).toContain("self-introductions of new employees");
    expect(hendySystem(true)).toContain("never give a score");
  });
});

describe("dedupeReply（反応の くり返し）", () => {
  it("続けて 同じ 文は 1つに する", () => {
    expect(dedupeReply("いいですね。いいですね。")).toBe("いいですね。");
    expect(dedupeReply("そうですか。美味しいですね。")).toBe("そうですか。美味しいですね。");
    expect(dedupeReply("いいですね")).toBe("いいですね");
  });
});
