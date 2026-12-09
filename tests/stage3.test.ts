import { describe, expect, it } from "vitest";
import stage3Json from "../content/stages/stage3.json";
import talksJson from "../content/talks.json";
import chatJson from "../content/nmchat.json";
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
  it("4つの 章と 場面（配属・準備・聞く・質問）", () => {
    expect(stage.sections.map((s) => s.id)).toEqual([
      "s01-haizoku",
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
      "chorei",
      "chorei-standup",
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

  it("朝礼の 報告は、朝礼の 声の 会話の あと・「朝礼は ここまでです。」の 前", () => {
    const talk = beats.findIndex((b) => b.t === "panel" && b.id === "talk" && b.mode === "chorei");
    const report = beats.findIndex(
      (b) => b.t === "panel" && b.id === "wrap-report" && b.mode === "chorei-standup",
    );
    const end = beats.findIndex((b) => b.t === "say" && b.text === "朝礼は ここまでです。");
    expect(talk).toBeGreaterThan(-1);
    expect(report).toBeGreaterThan(talk);
    expect(end).toBeGreaterThan(report);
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
