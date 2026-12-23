import { describe, expect, it } from "vitest";
import kurashiJson from "@content/kurashi.json";
import talksJson from "@content/talks.json";
import emsKiku from "@content/listenings/ems-madoguchi.json";
import taifuKiku from "@content/listenings/taifu-news.json";
import shuchoKiku from "@content/listenings/shucho-hoso.json";
import nenmatsuKiku from "@content/listenings/nenmatsu-setsumei.json";
import ems from "@content/stages/ems.json";
import nenmatsu from "@content/stages/nenmatsu.json";
import shucho from "@content/stages/shucho.json";
import taifu from "@content/stages/taifu.json";
import { kurashiFile, listeningFile, stageFile, talksFile } from "@/content/schema";
import { judgeField, judgeSeat, KURASHI, type SeatStep } from "@/lib/kurashi";
import {
  canOpenPicture,
  lineFull,
  linePercent,
  startLine,
  submitHeard,
} from "@/lib/listening/lines";
import { judgeMarineWrite, judgeSort, sortModel } from "@/lib/marine";

/** 生活の ステージの 後半（国際郵便・台風・出張・年末調整。docs/design/25_生活のステージ2.md §4）。 */
const KIKU = [emsKiku, taifuKiku, shuchoKiku, nenmatsuKiku].map((x) => listeningFile.parse(x));
const STAGES = [ems, taifu, shucho, nenmatsu].map((x) => stageFile.parse(x));
const talks = talksFile.parse(talksJson).talks;

describe("content/kurashi.json", () => {
  const steps = kurashiFile
    .parse(kurashiJson)
    .works.flatMap((w) => w.steps.map((s) => [`${w.id}:${s.id}`, s] as const));
  it.each(steps)("%s: 見本は 自分の 判定を 通り、空は 通らない", (_, s) => {
    if (s.kind === "form")
      for (const f of s.fields) {
        expect(judgeField(f, f.model), f.id).toEqual({ ok: true, fix: "" });
        expect(judgeField(f, "").ok).toBe(false);
        expect(judgeField(f, "あ").ok).toBe(false);
      }
    if (s.kind === "write") {
      expect(judgeMarineWrite(s.rule, s.model)).toEqual({ ok: true, fix: "" });
      expect(judgeMarineWrite(s.rule, "あ").ok).toBe(false);
    }
    if (s.kind === "sort") {
      expect(judgeSort(s, sortModel(s)).ok).toBe(true);
      for (const col of s.columns)
        expect(judgeSort(s, Object.fromEntries(s.cards.map((c) => [c.id, col.id]))).ok).toBe(false);
    }
    if (s.kind === "seat") {
      expect(judgeSeat(s as SeatStep, s.col).ok).toBe(true);
      expect(judgeSeat(s as SeatStep, "C").ok).toBe(false);
      expect(s.rows.some((r) => !s.taken.includes(`${r}${s.col}`))).toBe(true);
    }
    if (s.kind === "quiz") {
      expect(s.options.length).toBeGreaterThanOrEqual(3);
      expect(s.options[s.answer]!.fix).toBeUndefined();
    }
  });
  it("使って いない 資料が 無い", () => {
    // 3D の 中だけで 読む 資料（駅の 案内の 板）
    const used = new Set([...steps.map(([, s]) => s.doc), "shucho-hassha"]);
    expect(KURASHI.docs.map((d) => d.id).filter((id) => !used.has(id))).toEqual([]);
  });
});

describe("中身を 英語で 書く（国際郵便）", () => {
  const work = KURASHI.works.find((w) => w.id === "ems-naiyo")!;
  const form = work.steps.find((s) => s.kind === "form")!;
  const field = (id: string) => form.fields.find((f) => f.id === id)!;
  it.each([
    ["doll", "Toy", false],
    ["doll", "gift", false],
    ["doll", "stuffed toy", true],
    ["doll", "Ｓｔｕｆｆｅｄ Doll", true],
    ["doll", "ぬいぐるみ", false],
    ["shirt", "T-shirts", true],
    ["shirt", "clothes", false],
    ["kazu", "２", true],
    ["kazu", "3", false],
    ["yen", "4,100円", true],
  ])("%s「%s」→ %s", (id, text, ok) => {
    expect(judgeField(field(id), text).ok).toBe(ok);
  });
});

describe("家族の 紙（年末調整）", () => {
  const form = KURASHI.works
    .find((w) => w.id === "nenmatsu-kazoku")!
    .steps.find((s) => s.kind === "form")!;
  it.each([
    ["kankei", "母", true],
    ["kankei", "はは", true],
    ["kankei", "お母さん", false],
    ["kankei", "父", false],
    ["namae", "Sok Sophea", true],
    ["okane", "４００，０００円", true],
    ["okane", "40000", false],
  ])("%s「%s」→ %s", (id, text, ok) => {
    expect(
      judgeField(
        form.fields.find((f) => f.id === id)!,
        text,
      ).ok,
    ).toBe(ok);
  });
  it("「もどる 人が 多い」と 書かない", () => {
    // 学生が 読む 文だけ（説明の $comment は 見ない）
    const { script, lines, memo } = listeningFile.parse(nenmatsuKiku);
    const works = KURASHI.works.filter((w) => w.id.startsWith("nenmatsu"));
    const text = JSON.stringify([nenmatsu, script, lines, memo, works]);
    expect(text).toContain("もどる ことが あります");
    expect(text).not.toMatch(/もどる 人が 多い/);
  });
});

describe.each(KIKU.map((f) => [f.id, f] as const))("聞く 練習 %s", (_, file) => {
  const lines = file.lines!;
  it("6〜8文・1文 30字まで・「どう しますか」は 2問まで", () => {
    expect(file.script.length).toBeGreaterThanOrEqual(6);
    expect(file.script.length).toBeLessThanOrEqual(8);
    for (const s of file.script) expect([...s.text].length).toBeLessThanOrEqual(30);
    expect(lines.works).toHaveLength(file.script.length);
    expect(lines.works.filter((w) => w.action).length).toBeLessThanOrEqual(2);
  });
  it.each(file.script.map((s, i) => [i, s.text] as const))(
    "%i「%s」: 打つ 前は 絵へ 進めない・全部 打つと 100％",
    (i, text) => {
      const s = startLine(file, i);
      expect(canOpenPicture(linePercent(s), lines.unlockRate, false)).toBe(false);
      expect(lineFull(submitHeard(s, text).state)).toBe(true);
    },
  );
  it("正しい 絵が、いつも 同じ 場所に ならない", () => {
    const at = lines.works.map((w) =>
      w.picture.options.findIndex((o) => o.id === w.picture.answer),
    );
    expect(new Set(at).size).toBe(3);
  });
});

describe.each(STAGES.map((s) => [s.id, s] as const))("台本 %s", (_, stage) => {
  const beats = stage.sections.flatMap((s) => s.beats);
  it("聞く 練習は 1本・話すか 書く 所が ある・修了証で 終わる", () => {
    const panels = beats.flatMap((b) => (b.t === "panel" ? [b] : []));
    expect(panels.filter((p) => p.id === "listening-lines")).toHaveLength(1);
    expect(panels.some((p) => p.id === "talk" || p.id === "nmchat")).toBe(true);
    expect(panels.at(-1)?.id).toBe("certificate");
    expect(stage.chapters!.length).toBeLessThanOrEqual(4);
    expect(stage.sections.length).toBeLessThanOrEqual(6);
  });
  it("話す 練習には、キーの 無い 人の 書く 形が ある", () => {
    for (const b of beats)
      if (b.t === "panel" && b.id === "talk")
        expect(talks.find((x) => x.id === b.mode)?.write, b.mode).toBeDefined();
  });
});

describe("聞く 練習: ひらがなで 打っても 絵へ 進める", () => {
  it.each([
    ["ems-madoguchi", 2, "すぷれー でんち はいって"],
    ["ems-madoguchi", 3, "はこ おもさ はかります"],
    ["ems-madoguchi", 5, "はやい やすい どちら"],
    ["taifu-news", 1, "つよい たいふう ちかづいて います"],
    ["taifu-news", 4, "そと もの へや いれて"],
    ["nenmatsu-setsumei", 1, "ねんまつちょうせい 1ねん ぜいきん"],
    ["nenmatsu-setsumei", 5, "おくった きろく かいしゃ だして"],
    ["shucho-hoso", 0, "でんしゃ のぞみ とうきょうゆき"],
    ["shucho-hoso", 2, "じゆうせき いちごうしゃ にごうしゃ"],
    ["shucho-hoso", 5, "とうきょう 11じ57ふん つきます"],
  ] as const)("%s %#", (id, i, heard) => {
    const file = KIKU.find((f) => f.id === id)!;
    expect(linePercent(submitHeard(startLine(file, i), heard).state)).toBeGreaterThan(50);
  });
});
