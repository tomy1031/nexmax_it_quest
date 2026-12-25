import { FURIGANA } from "@/lib/furigana-index";
import { LISTENINGS } from "@/lib/listening/content";
import { canOpenQuestions, linePercent, startLine } from "@/lib/listening/lines";
import { annotateRuby } from "@/lib/text/furigana";
import { describe, expect, it } from "vitest";
import { initMeeting, judgeQuestion, meetingContent } from "../src/lib/meeting";
import {
  judgeMinutesRule,
  minutesOf,
  type MinutesNotes,
  type MinutesTexts,
} from "../src/lib/meeting/minutes";
import {
  EMPTY_MARINE,
  gamenList,
  judgeMarineWrite,
  judgeSort,
  MARINE,
  readMarineNumber,
  sortModel,
  sortStep,
  yokenDoc,
} from "../src/lib/marine";
import type { MarineRule } from "../src/content/schema";
import { submitHeard } from "./listening-one";

/** 受託：要件定義の 後半（docs/design/19_案件の構成.md §19）。 */

export function ruleOf(work: string, step: string): MarineRule {
  const s = MARINE.works.find((w) => w.id === work)!.steps.find((x) => x.id === step)!;
  if (s.kind !== "write") throw new Error("write では ない");
  return s.rule;
}

describe("ミーティング（mg-kickoff）", () => {
  const m = meetingContent("mg-kickoff")!;
  it("カードと 助けが そろう", () => {
    expect(m.cards).toHaveLength(5);
    expect(m.bonus).toHaveLength(4);
    expect(m.helper?.memo).toBe(true);
    expect(initMeeting("mg-kickoff", [{ id: "a", name: "ソク" }])).toBeTruthy();
    // 会社の 名前は clients.json だけ（表示の ときに 置きかわって いる）
    expect(JSON.stringify(m)).not.toContain("%client%");
  });
  for (const t of m.tests) {
    it(`${t.say} → ${t.card ?? t.result}`, () => {
      const j = judgeQuestion(m, t.say, { opened: [] });
      if (t.card) expect(j.cardId).toBe(t.card);
      else expect(j.result).toBe(t.result);
    });
  }
});

describe("議事録（mg-kickoff）", () => {
  const m = meetingContent("mg-kickoff")!;
  const notes: MinutesNotes = {
    opened: m.cards.map((c) => c.id),
    half: [],
    undecided: ["fun"],
  };
  const model = minutesOf(m)!.model! as MinutesTexts;
  const judge = (x: Partial<MinutesTexts>) => judgeMinutesRule(m, { ...model, ...x }, notes);

  it("見本は 合格する", () => expect(judge({}).passed).toBe(true));
  it.each([
    "予算は 300万円までです。スタッフと リーダーが 使います。",
    "予算は3,000,000円までです。スタッフが使います。",
    "シフトと実績を1つのシステムにします。予算は3000000円です。",
    "月末に 集計します。手で Excelに 写して います。",
    "使う人は、スタッフとリーダーと管理部です。集計は自動にします。",
    "予算は 3,000,000円までで、スタッフが 使います。",
  ])("決まった こと ○: %s", (s) => expect(judge({ decided: s }).items.decided).toBe("ok"));
  it.each([
    "分の 数え方は、まだ 決まって いません。",
    "14分を どう 数えるか、まだ 決まって いません。",
    "分の数え方は、社内で確認中です。",
    "使う 人の 数は、まだ 分かりません。",
    "分の 数え方は、あとで 返事を もらいます。",
    "15分の 数え方は 未定です。",
    "何分から 数えるか、相談中です。",
  ])("まだ 決まって いない こと ○: %s", (s) => expect(judge({ open: s }).items.open).toBe("ok"));
  it.each([
    "今日 議事録を 送ります。来週 森本さんの 返事を 待ちます。",
    "私は 今日、議事録を 書きます。森本さんは 来週までに 返事を します。",
    "議事録をメールで送ります。分の数え方をもう一度聞きます。",
    "要件定義書を作ります。金曜日までに送ります。",
  ])("次に する こと ○: %s", (s) => expect(judge({ next: s }).items.next).toBe("ok"));
  it("次に する ことが 1つ だけは △", () =>
    expect(judge({ next: "今日 議事録を 送ります。" }).items.next).toBe("partial"));
  it("関係の ない 文・反対の 意味は 通らない", () => {
    expect(judge({ open: "全部 決まりました。" }).items.open).not.toBe("ok");
    expect(judge({ decided: "今日は いい 天気です。" }).items.decided).toBe("missing");
    expect(judge({ next: "議事録は 送りません。メールも 送りません。" }).items.next).not.toBe("ok");
  });
});

describe("要求を 要件に（〜できる 機能）", () => {
  const rule = ruleOf("youken", "shukei");
  it.each([
    "自動で 集計できる 機能",
    "働いた 時間を、自動で 集計できる 機能",
    "月末の 集計を 速く できる 機能",
    "時間を 自動で 計算する 機能",
    "すぐに 合計を 出す ことが できる 機能",
    "月末の集計が自動でできる機能です。",
    "ボタンを 押すと 集計できる 機能",
    "出勤簿の 時間を 自動で 足す 機能",
    "集計を 自動に する 機能",
    "一か月の 時間を まとめる ことが できる 機能",
    "勤務時間を自動で計算できるきのう",
  ])("○: %s", (s) => expect(judgeMarineWrite(rule, s)).toEqual({ ok: true, fix: "" }));
  it.each([
    "月末の 集計を 速く したい",
    "集計を 速く したい 機能",
    "シフト表を 見る ことが できる 機能",
    "集計できない 機能",
    "機能",
    "集計",
  ])("✕: %s", (s) => {
    const r = judgeMarineWrite(rule, s);
    expect(r.ok).toBe(false);
    expect(r.fix).toMatch(/^不正解です。/);
  });
});

describe("要件定義書の 目的", () => {
  const rule = ruleOf("goui", "mokuteki");
  it.each([
    "写す 手間を なくして、シフトと 実績を 1つに する。",
    "手で 写す 手間を なくす。勤怠を 1つの システムに する。",
    "月末の 集計を 速く する ためです。",
    "まちがいを なくして、給与の 計算を 簡単に するためです。",
    "同じ数字を何回も書く手間をなくします。",
    "出勤簿を写す時間を減らす。",
    "シフトと 実績を 1つの 画面で 見る ことが できる ように する。",
    "管理部の 仕事を 楽に する ために 作ります。",
    "エクセルに 写す 仕事を なくしたいです。",
    "月末の 大変な 集計を、自動に する。",
  ])("○: %s", (s) => expect(judgeMarineWrite(rule, s).ok).toBe(true));
  it.each(["会社を 大きく する ため", "写す 手間を ふやす システム", "シフト", "いい 天気です。"])(
    "✕: %s",
    (s) => expect(judgeMarineWrite(rule, s).ok).toBe(false),
  );
});

describe("カードを 分ける", () => {
  for (const w of MARINE.works)
    for (const s of w.steps)
      if (s.kind === "sort")
        it(`${w.id}:${s.id} の 見本は 正解・まちがいには 直す ことが 出る`, () => {
          expect(judgeSort(s, sortModel(s))).toMatchObject({ ok: true, missing: false, fix: "" });
          expect(judgeSort(s, {}).missing).toBe(true);
          for (const c of s.cards) {
            const bad = s.columns.find((x) => !c.to.includes(x.id));
            if (!bad) continue;
            const r = judgeSort(s, { ...sortModel(s), [c.id]: bad.id });
            expect(r.ok).toBe(false);
            expect(r.fix).toBe(c.fix);
            expect(r.marks[c.id]).toBe("ng");
          }
        });
  it("全部を「必ず」に 入れると、予算の 質問が 出る", () => {
    const s = sortStep("youken", "wakeru")!;
    const r = judgeSort(s, Object.fromEntries(s.cards.map((c) => [c.id, "must"])));
    expect(r.ok).toBe(false);
    expect(r.allIn?.text).toBe("全部 必ずだと、予算に 入りますか。");
  });
});

describe("要件定義書を 組み立てる", () => {
  it("保存が 無い 時は 見本に なる", () => {
    const d = yokenDoc(EMPTY_MARINE);
    expect(d.mine).toBe(false);
    expect(d.kinou.map((c) => c.col)).toEqual(["must", "nice", "later"]);
    expect(d.kinou[0]!.items.length).toBeGreaterThanOrEqual(4);
    expect(d.kimari.join()).toContain("3,000,000円");
  });
  it("書いた 目的と、合意の 印が 入る", () => {
    const d = yokenDoc({
      ...EMPTY_MARINE,
      texts: { "goui:mokuteki": "写す 手間を なくす。" },
      got: ["agreed"],
    });
    expect(d).toMatchObject({ mokuteki: "写す 手間を なくす。", mine: true, agreed: true });
  });
  it("お客さまの 返事の あとは、行と 画面が ふえる", () => {
    const a = yokenDoc(EMPTY_MARINE);
    const b = yokenDoc({ ...EMPTY_MARINE, got: ["hani"] });
    expect(b.shinai.length).toBeGreaterThan(a.shinai.length);
    expect(gamenList({ got: [] })).toHaveLength(7);
    expect(gamenList({ got: ["hani"] })).toHaveLength(9);
  });
});

describe("数字を 読む", () => {
  it.each([
    ["4,650,000円", 4650000],
    ["４６５００００", 4650000],
    ["46.5 日", 46.5],
    ["93", 93],
  ])("%s", (s, n) => expect(readMarineNumber(s)).toBe(n));
  it.each(["", "たくさん", "4.6.5", "-3"])("読めない: %s", (s) =>
    expect(readMarineNumber(s)).toBeNull(),
  );
});

// ── 聞く 練習（全体を 聞いて 書く → 中身の 問題） ──
describe("受託の 聞く 練習", () => {
  const files = Object.values(LISTENINGS).filter((f) => f.id.startsWith("mg-"));
  it("6〜8文で、行動の 問いは 2つまで", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(f.script.length).toBeGreaterThanOrEqual(6);
      expect(f.script.length).toBeLessThanOrEqual(8);
      expect(f.lines!.actions.length).toBeLessThanOrEqual(2);
    }
  });
  it("書かないと 問題は 開かない。文を 書けば 100% に なる（ひらがなでも よい）", () => {
    for (const f of files)
      f.script.forEach((l, i) => {
        const start = startLine(f, i);
        const rate = f.lines!.unlockRate;
        expect(canOpenQuestions(linePercent(start), rate, false), l.text).toBe(false);
        expect(linePercent(submitHeard(start, l.text).state), l.text).toBe(100);
        const kana = annotateRuby(l.text, FURIGANA)
          .map((x) => x.reading ?? x.text)
          .join("");
        expect(
          canOpenQuestions(linePercent(submitHeard(start, kana).state), rate, false),
          kana,
        ).toBe(true);
      });
  });
  it("図・案の 作業の 資料が、聞いた メモに なって いる", () => {
    const step = MARINE.works.find((w) => w.id === "nagare")!.steps[0]!;
    expect(step.listen).toBe("mg-shigoto");
    expect(LISTENINGS[step.listen!]).toBeDefined();
  });
});
