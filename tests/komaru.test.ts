import { describe, expect, it } from "vitest";
import marineJson from "@content/marine.json";
import meeting from "@content/meetings/mg-kickoff.json";
import researchJson from "@content/research.json";
import idoCompe from "@content/stages/ido-compe.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import skillsheet from "@content/stages/skillsheet.json";
import youken from "@content/stages/youken.json";
import talksJson from "@content/talks.json";
import { researchFile, stageFile, talksFile } from "@/content/schema";
import { clearedStageIds } from "@/lib/class-answers";
import { judgeShitsumon } from "@/lib/ido-happyo";
import { judgeSort, marineWork, sortModel, withMine, type SortStep } from "@/lib/marine";
import { meetingContent, replyLines } from "@/lib/meeting";
import { withSplitSections } from "@/lib/section-splits";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";

/** 練習の 相手が 困らせる 3つ（docs/design/24_レクチャーの時間.md §11）。 */
const talks = new Map(talksFile.parse(talksJson).talks.map((x) => [x.id, x] as const));
const judge = (id: string, step: number, text: string) =>
  !conflictsWithTask(id, step, text) &&
  judgeWorkplaceReply(id, step, text, "ソク ピセット", true, "ソク") === true;

type Beat = { t: string; id?: string; mode?: string; text?: string };
const beats = (stage: unknown, id: string) =>
  stageFile.parse(stage).sections.find((s) => s.id === id)!.beats as unknown as Beat[];
const panels = (stage: unknown, id: string) =>
  beats(stage, id).flatMap((b) => (b.t === "panel" ? [`${b.id}:${b.mode ?? ""}`] : []));

describe("困る → 手がかり 1枚 → もう 1回 → 本番 の 順", () => {
  it("面接: 練習で 聞かれ、サイトを 見て、もう 1回。同じ 質問が 本番に 出る", () => {
    expect(panels(skillsheet, "s04-renshu").slice(-3)).toEqual([
      "talk:mensetsu-renshu-kaisha",
      "research:neon",
      "talk:mensetsu-renshu-mou",
    ]);
    expect(panels(skillsheet, "s06-mensetsu").slice(0, 3)).toEqual([
      "talk:mensetsu-honban",
      "talk:mensetsu-komatta",
      "talk:mensetsu-kaisha",
    ]);
    const ask = (id: string) => (talks.get(id)!.steps[0] as { ask: string }).ask;
    expect(ask("mensetsu-renshu-mou")).toBe(ask("mensetsu-renshu-kaisha"));
    expect(ask("mensetsu-kaisha")).toBe(ask("mensetsu-renshu-kaisha"));
  });
  it("ミーティング・社内コンペ", () => {
    expect(panels(youken, "s04b-renshu")).toEqual([
      "talk:mtg-renshu",
      "marine:dare",
      "talk:mtg-renshu-mou",
    ]);
    expect(panels(idoKikaku, "s04-renshu")).toEqual([
      "talk:compe-renshu",
      "marine:shirabeta",
      "talk:compe-renshu-mou",
      "certificate:",
    ]);
    const last = talks.get("ido-compe-shitsumon")!.steps;
    expect(last).toHaveLength(4);
    expect(last[3]).toMatchObject({ ask: "それは 本当ですか。どこで 調べましたか。" });
    expect(beats(idoCompe, "s04-shitsumon").some((b) => b.text?.startsWith("4つ、質問"))).toBe(
      true,
    );
  });
  it("はじめに 困る 所は 判定しない（どんな 答えでも 進む）", () => {
    expect(talks.get("mensetsu-renshu-kaisha")!.write!.check).toEqual([]);
    for (const s of [
      ...talks.get("mensetsu-renshu-kaisha")!.steps,
      ...talks.get("compe-renshu")!.steps,
    ])
      expect(s.check).toBeUndefined();
  });
  it("見本は、どれも 自分の 判定に 通る", () => {
    for (const id of [
      "mensetsu-renshu-mou",
      "mensetsu-kaisha",
      "mtg-renshu",
      "mtg-renshu-mou",
      "compe-renshu-mou",
    ])
      talks.get(id)!.steps.forEach((s, i) => {
        if (s.kind !== "answer") throw new Error(id);
        for (const h of [s.hint, ...(s.moreHints ?? [])]) expect(judge(id, i, h), h).toBe(true);
      });
  });
});

describe("答えの 見かた", () => {
  it.each([
    ["大きい ショッピングモールの 会社です。", true],
    ["はい。大阪に 本社が あります。", true],
    ["アプリで ポイントが たまります", true],
    ["カンボジアにも みせが あります。", true],
    ["買い物を する 所です。", true],
    ["サイトを 見ました。プノンペンにも 店が あります。", true],
    ["よく 知りませんが、店が たくさん あります。", true],
    ["いいえ、知りません。", false],
    ["ネオンモールです。", false],
    ["はい、知って います。", false],
    ["ネオンモールの 店は 知りません。", false],
    ["プノンペンに 店は ありません。", false],
    ["店は どこですか。", false],
    ["サイトを 見て いません。", false],
  ])("当社の ことを 知って いますか: %s → %s", (text, ok) => {
    for (const id of ["mensetsu-renshu-mou", "mensetsu-kaisha"])
      expect(judge(id, 0, text), text).toBe(ok);
  });
  it.each([
    [0, "だれが シフトを Excelに 入れますか。", true],
    [0, "困って いる ことを 教えて ください。", true],
    [0, "シフト表に ついて 聞きたいです。", true],
    [0, "シフト表は 大変です。", false],
    [0, "ですか。", false],
    [1, "予算は？", true],
    [1, "お金は どのくらい かかりますか。", true],
    [1, "いくらまで 使えますか。", true],
    [1, "予算を 教えて ください。", true],
    [1, "予算は 300万円です。", false],
    [1, "だれが 使いますか。", false],
  ])("森本さんの 役に 聞く %i: %s → %s", (step, text, ok) => {
    expect(judge("mtg-renshu", step, text)).toBe(ok);
  });
  it.each([
    ["沢田部長、予算は いくらですか。", true],
    ["部長に お聞きします。お金は いくらまでですか。", true],
    ["さわだぶちょう、よさんを おしえて ください。", true],
    ["予算は いくらですか。", false],
    ["森本さん、予算は いくらですか。", false],
    ["沢田部長、こんにちは。", false],
    ["沢田部長、だれが 使いますか。", false],
  ])("名前を 呼んで 聞く: %s → %s", (text, ok) => {
    expect(judge("mtg-renshu-mou", 0, text)).toBe(ok);
  });
  it.each([
    ["事実の カードで 調べました。", true],
    ["大阪城の サイトを 見ました。", true],
    ["本で 読みました。", true],
    ["はい、本当です。看板に 書いて ありました。", true],
    ["ヘンディさんに 聞きました。", true],
    ["インターネットです。", true],
    ["図書館で しらべました。", true],
    ["はい、本当です。", false],
    ["分かりません。", false],
    ["どこで 調べたか、忘れました。", false],
    ["調べて いません。", false],
    ["サイトは 見て いません。", false],
    ["自分で 考えました。", false],
  ])("どこで 調べましたか: %s → %s", (text, ok) => {
    expect(judge("compe-renshu-mou", 0, text)).toBe(ok);
    expect(judgeShitsumon(3, text)).toBe(ok);
  });
  it.each([
    ["とても おもしろいと 思います。", true],
    ["わたしは 天守閣が 好きです。", true],
    ["たくさんの 人に 見て ほしいです。", true],
    ["高いとは 思いません。", true],
    ["すごい 城だと おもいました。", true],
    ["分かりません。", false],
    ["何も 思いません。", false],
    ["思います。", false],
    ["どう 思いますか。", false],
    ["1583年です。", false],
  ])("あなたは どう 思いますか: %s → %s", (text, ok) => {
    expect(judge("compe-renshu-mou", 1, text)).toBe(ok);
  });
});

describe("手がかりの 1枚", () => {
  it("ネオンモールの サイトの 答えは、質問で 言った ページに ある", () => {
    const site = researchFile.parse(researchJson).sites.find((s) => s.id === "neon")!;
    for (const q of site.questions) {
      const page = site.pages.find((p) => p.blocks.some((b) => b.id === q.answer))!;
      expect(q.ask).toContain(`「${page.label}」`);
    }
  });
  it.each(["dare", "shirabeta"])("%s: 見本の 置き方は 正しい。直す ことが 出る", (id) => {
    const step = marineWork(id).steps[0] as SortStep;
    expect(marineWork(id).id).toBe(id);
    expect(judgeSort(step, sortModel(step)).ok).toBe(true);
    expect(new Set(step.cards.flatMap((c) => c.to)).size).toBe(2);
    expect(marineJson.docs.some((d) => d.id === step.doc)).toBe(true);
    const wrong = Object.fromEntries(
      step.cards.map((c) => [c.id, step.columns.find((x) => !c.to.includes(x.id))!.id]),
    );
    expect(judgeSort(step, wrong).fix).toBe(step.cards[0]!.fix);
  });
  it("「だれに 聞くか」は、本番で 答える 人と 同じ。カードは 自分の 質問に なる", () => {
    const step = marineWork("dare").steps[0] as SortStep;
    for (const c of step.cards.filter((x) => x.mine))
      expect(c.to[0], c.id).toBe(meeting.cards.find((x) => x.id === c.mine)!.by ?? "morimoto");
    const own = withMine(step, { nagare: "Excelに だれが 入れますか。", komaru: "  " });
    const text = (id: string) => own.cards.find((c) => c.id === id)!.text;
    expect(text("nagare")).toBe("Excelに だれが 入れますか。");
    expect(text("komaru")).toBe("いちばん 困って いる ことは 何ですか。");
  });
});

describe("本番の ミーティング: 予算は 沢田部長が 答える", () => {
  const m = meetingContent("mg-kickoff")!;
  const yosan = m.cards.find((c) => c.id === "yosan")!;
  it("名前を 呼ぶと すぐ 答え、呼ばないと 森本さんが つなぐ", () => {
    const j = { result: "new", cardId: "yosan" } as const;
    const called = replyLines(m, j, "沢田部長に お聞きします。予算は いくらですか。", yosan.secret);
    expect(called.lines).toEqual([{ by: "sawada", text: yosan.secret }]);
    expect(called.praise).toBeTruthy();
    const plain = replyLines(m, j, "予算は いくらですか。", yosan.secret);
    expect(plain.lines.map((x) => x.by)).toEqual(["morimoto", "sawada"]);
    expect(plain.praise).toBeNull();
  });
  it("ほかの カードは、いつもの とおり 森本さん", () => {
    const j = { result: "new", cardId: "nagare" } as const;
    expect(replyLines(m, j, "だれが 作りますか", "はい。").lines).toEqual([
      { by: "morimoto", text: "はい。" },
    ]);
  });
});

describe("前に 進んだ 学生の つづき", () => {
  it("要件定義: ミーティングに 入って いた 人は、練習も 終わりに 見える。準備の 途中の 人は まだ", () => {
    expect(withSplitSections("youken", ["s04-research"], ["s04-research", "s05-meeting"])).toEqual([
      "s04-research",
      "s04b-renshu",
    ]);
    expect(withSplitSections("youken", ["s04-research"])).toEqual(["s04-research"]);
    // はじめに 足した パン屋: 前に メールの 場面まで 終えた 人は、もう 一度 出ない
    expect(withSplitSections("youken", ["s01-mail", "s02-rule"])).toContain("s00-panya");
    expect(withSplitSections("youken", ["s00-panya"])).toEqual(["s00-panya"]);
    const ids = stageFile.parse(youken).sections.map((s) => s.id);
    expect(ids.slice(4, 7)).toEqual(["s04-research", "s04b-renshu", "s05-meeting"]);
  });
  it("物語と 売り方: 足す 前に 終えた 人は、クリアの まま", () => {
    const st = stageFile.parse(idoKikaku);
    const row = (section_id: string) => ({
      profile_id: "u1",
      display_name: "ソピア",
      stage_id: "ido-kikaku",
      section_id,
      started_at: "2026-12-01T01:00:00Z",
      finished_at: "2026-12-01T01:10:00Z",
      hint_level: 0,
      wrong: 0,
      words: {},
      check_ok: null,
      check_total: null,
      updated_at: "2026-12-01T01:10:00Z",
    });
    const old = ["s01-monogatari", "s02-urikata", "s03-gohoubi"];
    expect(st.sections.map((s) => s.id)).toEqual([...old, "s04-renshu"]);
    expect(clearedStageIds(old.map(row), [{ id: "ido-kikaku", sections: st.sections }])).toEqual([
      "ido-kikaku",
    ]);
  });
});
