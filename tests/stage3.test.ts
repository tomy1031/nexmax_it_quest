import { describe, expect, it } from "vitest";
import stage3Json from "../content/stages/stage3.json";
import talksJson from "../content/talks.json";
import chatJson from "../content/nmchat.json";
import ticketsJson from "../content/tickets.json";
import tipsJson from "../content/tips.json";
import charactersJson from "../content/characters.json";
import { stageFile, type Beat } from "../src/content/schema";
import { meetingContent } from "../src/lib/meeting";
import { isStage2Scene } from "../src/stages/stage2/scene-ids";
import { SEATS, speakerSeat } from "../src/stages/stage2/meeting-seats";

/** ステージ3の 台本が 指す もの（声の 会話・NMChat・豆知識・質問の 時間・人）が そろって いるか。 */
const stage = stageFile.parse(stage3Json);
const beats: Beat[] = stage.sections.flatMap((s) => s.beats);
type PanelBeat = Extract<Beat, { t: "panel" }>;
const panels: PanelBeat[] = beats.filter((b): b is PanelBeat => b.t === "panel");

describe("ステージ3の 台本", () => {
  it("4つの 章と 場面（配属・ゲームの 世界・滝の 地図・準備・聞く・質問）", () => {
    expect(stage.sections.map((s) => s.id)).toEqual([
      "s01-haizoku",
      "s01-taki",
      "s01-chizu",
      "s01-shirabe",
      "s02-team",
      "s03-listen",
      "s04-question",
    ]);
    expect(stage.sections.every((s) => isStage2Scene(s.scene))).toBe(true);
  });

  it("声の 会話の 相手が content/talks.json に ある", () => {
    const ids = new Set(talksJson.talks.map((x) => x.id));
    const modes = panels.filter((b) => b.id === "talk").map((b) => b.mode);
    expect(modes).toEqual([
      "morning",
      "chorei-standup",
      // 朝礼の 終わりの あいさつは、報告（書く → 声で言う）の あと
      "chorei",
      // 見本なしを えらんだ 人だけ（ifVar "deep"。docs/design/09_チケットと朝礼.md §7）
      "aoba-soudan",
      "yamamoto-greet",
      "yamamoto-close",
    ]);
    for (const m of modes) expect(ids.has(m!)).toBe(true);
    // 見本なしの 場面は、見本なしを えらんだ 人だけに 出る（初級の 流れは 変えない）
    const soudan = panels.find((b) => b.mode === "aoba-soudan") as { ifVar?: string };
    expect(soudan.ifVar).toBe("deep");
  });

  it("NMChat の #aoba-project と 豆知識が ある", () => {
    expect(chatJson.channels.some((c) => c.id === "aoba-project")).toBe(true);
    const tips = new Set(tipsJson.tips.map((x) => x.id));
    const used = beats.filter((b) => b.t === "tip").map((b) => (b as { id: string }).id);
    expect(used).toEqual([
      "jutaku-kaihatsu",
      "chorei",
      "chorei-standup",
      "aoba",
      "okure-hayaku",
      "kikanai-to",
      "business-mail",
    ]);
    for (const id of used) expect(tips.has(id)).toBe(true);
  });

  it("質問の 時間の 中身が ある・リスニングは 別の 画面", () => {
    const list = panels.map((b) => `${b.id}:${b.mode ?? ""}`);
    expect(list).toContain("meeting:aoba-kickoff");
    expect(list).toContain("listening:aoba-kickoff");
    expect(list).toContain("team:");
    expect(meetingContent("aoba-kickoff")).toBeDefined();
  });

  it("朝礼は「書く → 声で 言う → 終わりの あいさつ」の 順（今日の 仕事の 質問は しない）", () => {
    const at = (f: (b: Beat) => boolean) => beats.findIndex(f);
    const report = at(
      (b) => b.t === "panel" && b.id === "wrap-report" && b.mode === "chorei-standup",
    );
    const voice = at((b) => b.t === "panel" && b.id === "talk" && b.mode === "chorei-standup");
    const bye = at((b) => b.t === "panel" && b.id === "talk" && b.mode === "chorei");
    const end = at((b) => b.t === "say" && b.text === "朝礼は ここまでです。");
    expect(report).toBeGreaterThan(-1);
    expect(voice).toBe(report + 1);
    expect(bye).toBe(voice + 1);
    expect(end).toBeGreaterThan(bye);
    // 「今日は 何を しますか」と 聞く 前に、先輩が 今日の 仕事を 言う
    const chorei = talksJson.talks.find((x) => x.id === "chorei")!;
    expect(chorei.steps).toHaveLength(1);
    expect((chorei.steps[0] as { say?: string }).say).toBe("今日も 1日、よろしく お願いします。");
    const told = at((b) => b.t === "say" && /Aobaの サイトを 調べて ください/.test(b.text ?? ""));
    expect(told).toBeGreaterThan(-1);
    expect(told).toBeLessThan(report);
  });

  it("始まりの 文は 今の 並び（SES の あと）に 合う・前半と 後半の 区切りが ある", () => {
    const texts = beats.map((b) => (b as { text?: string }).text ?? "");
    expect(texts).toContain("ネオンモールの 仕事が 終わりました。");
    expect(texts.join("")).not.toContain("テスター");
    expect(texts).toContain("ここから 後半です。会議室へ 行きます。");
    // 朝礼の 報告の 見本も 直前の 仕事に 合わせる
    for (const t of talksJson.talks.filter((x) => x.id.startsWith("chorei-standup")))
      expect(JSON.stringify(t)).not.toContain("テストで バグを");
  });

  it("おくれそうな ときに 書く 時間（30分・14時）を 先に 教える", () => {
    const texts = beats.map((b) => (b as { text?: string }).text ?? "");
    const i = texts.indexOf("アップデートは、30分で 終わります。");
    expect(i).toBeGreaterThan(-1);
    expect(texts[i + 1]).toBe("ミーティングは 14時です。");
    const late = ticketsJson.boards.find((x) => x.id === "aoba-late")!;
    expect(late.comment!.ask).toContain("30分");
    expect(late.comment!.ask).toContain("14時");
    const take = ticketsJson.boards.find((x) => x.id === "aoba-take")!;
    expect(take.estimate!.frame).toBe("〜ので、時間が かかります。");
    expect(take.estimate!.ask).toContain("ページが 多いので");
  });

  it("朝礼の 報告を 声で 言うのは、書いて 合格した すぐ あと（キーが 無いときは 出ない 会話）", () => {
    const report = beats.findIndex(
      (b) => b.t === "panel" && b.id === "wrap-report" && b.mode === "chorei-standup",
    );
    const say = beats.findIndex(
      (b) => b.t === "panel" && b.id === "talk" && b.mode === "chorei-standup",
    );
    const end = beats.findIndex((b) => b.t === "say" && b.text === "朝礼は ここまでです。");
    expect(say).toBe(report + 1);
    expect(end).toBeGreaterThan(say);
    const talk = talksJson.talks.find((x) => x.id === "chorei-standup")!;
    expect(talk.optional).toBe(true);
  });

  it("見積もり → おくれそうな 出来事 → 早く 伝える → 下調べ の 順", () => {
    const at = (pred: (b: Beat) => boolean) => beats.findIndex(pred);
    const take = at((b) => b.t === "panel" && b.id === "tickets" && b.mode === "aoba-take");
    const tip = at((b) => b.t === "tip" && b.id === "okure-hayaku");
    const late = at((b) => b.t === "panel" && b.id === "tickets" && b.mode === "aoba-late");
    const research = at((b) => b.t === "panel" && b.id === "research");
    const order = [take, tip, late, research];
    expect(take).toBeGreaterThan(-1);
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it("「聞いた こと」の メモは 質問の 時間の あとで 書く", () => {
    const i = beats.findIndex((b) => b.t === "memo-add" && b.id === "aoba-heard");
    const j = beats.findIndex((b) => b.t === "panel" && b.id === "meeting");
    expect(i).toBeGreaterThan(j);
  });

  it("山本社長の 見た目が ある", () => {
    expect(charactersJson.characters.some((c) => c.id === "yamamoto")).toBe(true);
  });
});

describe("会議室の 席", () => {
  it("リスニングの 話す 人を 席の 人に つなぐ", () => {
    expect(speakerSeat("hendy")).toBe(SEATS.hendy);
    expect(speakerSeat("yamamoto")).toBe(SEATS.yamamoto);
    expect(speakerSeat("nexmax")).toBeNull();
  });
  it("山本社長と ヘンディさんは 向かい合う", () => {
    expect(SEATS.yamamoto!.pos[2]).toBe(SEATS.hendy!.pos[2]);
    expect(Math.sign(SEATS.yamamoto!.yaw)).toBe(-Math.sign(SEATS.hendy!.yaw));
  });

  it("お客さまへの メールは、チームへの 報告の あと・修了証の 前（docs/design/09_チケットと朝礼.md §6）", () => {
    const at = (f: (b: Beat) => boolean) => beats.findIndex(f);
    const report = at(
      (b) => b.t === "panel" && b.id === "wrap-report" && b.mode === "stage3-meeting",
    );
    const mail = at((b) => b.t === "panel" && b.id === "mail" && b.mode === "yamamoto-thanks");
    const cert = at((b) => b.t === "panel" && b.id === "certificate");
    expect(report).toBeGreaterThan(0);
    expect(mail).toBeGreaterThan(report);
    expect(cert).toBeGreaterThan(mail);
  });
});
