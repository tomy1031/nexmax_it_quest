import { describe, expect, it } from "vitest";
import kurashiJson from "@content/kurashi.json";
import talksJson from "@content/talks.json";
import ems from "@content/stages/ems.json";
import nenmatsu from "@content/stages/nenmatsu.json";
import shucho from "@content/stages/shucho.json";
import taifu from "@content/stages/taifu.json";
import { kurashiFile, stageFile, talksFile } from "@/content/schema";
import { judgeField, judgeSeat, KURASHI, type SeatStep } from "@/lib/kurashi";
import { judgeMarineWrite, judgeSort, sortModel } from "@/lib/marine";

/** 生活の ステージの 後半（国際郵便・台風・出張・年末調整。docs/design/25_生活のステージ2.md §4）。 */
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
    // 3D の 中だけで 読む 資料（駅の 案内の 板・机の 上の 予定）
    const used = new Set([...steps.map(([, s]) => s.doc), "shucho-hassha", "shucho-yotei"]);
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
    const works = KURASHI.works.filter((w) => w.id.startsWith("nenmatsu"));
    const text = JSON.stringify([nenmatsu, works]);
    expect(text).toContain("もどる ことが あります");
    expect(text).not.toMatch(/もどる 人が 多い/);
  });
});

describe.each(STAGES.map((s) => [s.id, s] as const))("台本 %s", (_, stage) => {
  const beats = stage.sections.flatMap((s) => s.beats);
  it("打つ 聞く 練習は 入れない（日常の 話。tomy さん 2026-12-23）・話すか 書く 所が ある・修了証で 終わる", () => {
    const panels = beats.flatMap((b) => (b.t === "panel" ? [b] : []));
    expect(panels.filter((p) => p.id === "listening-lines")).toHaveLength(0);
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
