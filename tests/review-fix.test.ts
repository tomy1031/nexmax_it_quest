import { describe, expect, it } from "vitest";
import dayClock from "@content/day-clock.json";
import kintai from "@content/kintai.json";
import security from "@content/security.json";
import irai from "@content/stages/irai.json";
import nippo from "@content/stages/nippo.json";
import toritsugi from "@content/stages/toritsugi.json";
import stage1 from "@content/stages/stage1.json";
import talks from "@content/talks.json";
import { findGloss } from "@/lib/gloss";

/** N5 目線の 見直し（2026-12-15）で そろえた 時刻・日付と、足した ことばの 助け。 */
const steps = dayClock.days[0]!.steps;
/**
 * 研修（13:00）と 依頼（15:30）は、ステージの 並びを エリアごとに した 時に
 * 1日目の 時計から はずした（それぞれの エリアの ステージに なった）。時刻は 台本の 方で そろえる。
 */
const SECURITY_TIME = "13:00";
const IRAI_TIME = "15:30";
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};
const texts = (v: unknown): string[] =>
  typeof v === "string"
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(texts)
      : v && typeof v === "object"
        ? Object.values(v).flatMap(texts)
        : [];

describe("1日目の 時刻が そろって いる", () => {
  it("1日の 時計の 朝は、目覚ましの 7時", () => {
    expect(steps.stage1.time).toBe("7:00");
    expect(texts(stage1).some((x) => x.startsWith("7時だ。"))).toBe(true);
  });
  it("勤怠は 第4週の ふつうの 日（入社式の 日の 予定を 出さない）", () => {
    const labels = kintai.today.events.map((e) => e.label);
    expect(labels).toContain("朝礼");
    expect(labels).not.toContain("入社式");
  });
  it("先輩の 依頼の はじめの セリフは 15:30", () => {
    expect(IRAI_TIME).toBe("15:30");
    expect(texts(irai)).toContain("午後 3時30分です。");
    expect(texts(irai)).not.toContain("午後 4時です。");
  });
  it("研修の メールと 報告の 時刻は、研修の 時間（13:00〜14:00）より あとに ならない", () => {
    // 山田さんの 例（前に あった ことの 記録）は 別。受信箱の メールは、研修が おわる 14:00 より 前に 届いて いる
    const { yamada: _yamada, ...rest } = security as Record<string, unknown>;
    const times = [...JSON.stringify(rest).matchAll(/"time":"(\d\d:\d\d)"/g)].map((m) => m[1]!);
    expect(times.length).toBeGreaterThan(3);
    for (const x of times) expect(toMin(x)).toBeLessThan(toMin(steps.stage2.time));
    expect(toMin(security.report.time)).toBeGreaterThanOrEqual(toMin(SECURITY_TIME));
    expect(toMin(security.report.time)).toBeLessThan(toMin(steps.stage2.time));
  });
  it("日報（2日目）の 日付は、2日目の ほかの ステージと 同じ", () => {
    expect(nippo.day).toBe(toritsugi.day);
  });
});

describe("N5 を こえる ことばに 助けが 付く", () => {
  const hit = (text: string) => findGloss(text).map((h) => text.slice(h.start, h.end));
  it.each([
    ["だから、被害は 小さかったです。", "被害"],
    ["さして 見ないで、総務に 届ける。", "総務"],
    ["山田さんの 付せんを 見よう", "付せん"],
    ["紙を 引き出しに しまおう", "引き出し"],
    ["メールの 差出人に 返信して 聞く。", "返信して"],
    ["パスワードは 10文字 以上・使い回さない・付せんに 書かない", "使い回さない"],
    ["右の かべの ポスターが、今日の 約束です。", "約束"],
    ["帰る 前に、勤怠を 入力して ください。", "入力して"],
    ["あれ？ 通路に 何か 落ちて います。", "通路"],
    ["申し訳 ございません。ヘンディは ただいま 席を 外して おります。", "申し訳 ございません"],
    ["申し訳 ございません。ヘンディは ただいま 席を 外して おります。", "席を 外して おります"],
    ["かしこまりました。ヘンディに 伝えます。", "かしこまりました"],
    ["失礼いたします。", "失礼いたします"],
    ["新しい メニューの 写真の 件です。", "件"],
    ["依頼メモの 欄は 4つです。", "欄"],
    ["来た 時間と 帰る 時間の 記録です。", "記録"],
  ])("%s → %s", (text, word) => {
    expect(hit(text)).toContain(word);
  });
  it("「用件」の 中の「件」には 当てない", () => {
    expect(hit("用件を 聞きます。")).not.toContain("件");
  });
});

describe("質問する 練習（irai）は、札と 型で 聞き方が 分かる", () => {
  it("3つの 会話に asking が 付いて いて、型（hint）は「〜か。」で おわる", () => {
    const list = talks.talks.filter((x) => x.id.startsWith("irai-"));
    expect(list).toHaveLength(3);
    for (const x of list) {
      expect((x as { asking?: boolean }).asking).toBe(true);
      expect((x.steps[0] as { hint: string }).hint).toMatch(/か。」$/);
    }
  });
});
