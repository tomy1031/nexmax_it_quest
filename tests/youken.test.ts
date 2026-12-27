import { describe, expect, it } from "vitest";
import {
  answerOf,
  judgeAsk,
  judgeKomaru,
  judgeMemoLine,
  payOf,
  readHm,
  readNumber,
  YOUKEN,
} from "@/lib/youken";
import { CLIENT_NAME, withClient } from "@/lib/clients";
import { fill, t } from "@/lib/t";

const K = YOUKEN.keisan;
const person = (id: string) => K.people.find((p) => p.id === id)!;
type Shifts = [string, string][];
/** 教材に 無い 人（計算の 決まりを 確かめる ため）。 */
const card = (
  days: { shifts: Shifts; breaks: Shifts }[],
  weekly = false,
): Parameters<typeof payOf>[0] => ({
  weekly,
  days: days.map((d) => ({ label: "月", ...d })),
});
const HIRU: { shifts: Shifts; breaks: Shifts } = {
  shifts: [["9:00", "18:00"]],
  breaks: [["12:00", "13:00"]],
};
const OKURETA = card([{ ...HIRU, shifts: [["9:05", "18:00"]] }]);

describe("受託：要件定義の 計算（docs/design/19_案件の構成.md §18-2）", () => {
  it("台本の 答えは、1分ずつ 数える 計算と 同じ", () => {
    for (const p of K.people)
      for (const f of p.fields)
        expect([p.id, f.id, answerOf(p, f.id, K.jikyu)]).toEqual([p.id, f.id, f.answer]);
  });

  it("例の 人の 数字（設計の 表と 同じ）", () => {
    expect(K.people.map((p) => p.id)).toEqual(["b", "d"]);
    expect(payOf(card([HIRU]), 1200)).toMatchObject({
      work: 480,
      futsu: 480,
      shinya: 0,
      yen: 9600,
    });
    expect(payOf(person("b"), 1200)).toMatchObject({
      work: 480,
      futsu: 120,
      shinya: 360,
      zangyo: 0,
      yen: 11400,
    });
    expect(payOf(OKURETA, 1200)).toMatchObject({ work: 475, yen: 9500 });
    expect(payOf(person("d"), 1200)).toMatchObject({ work: 490, zangyo: 10, yen: 9850 });
    const futatsu: Shifts = [
      ["8:00", "12:00"],
      ["13:00", "18:00"],
    ];
    expect(payOf(card([{ shifts: futatsu, breaks: [] }]), 1200)).toMatchObject({
      work: 540,
      zangyo: 60,
      yen: 11100,
    });
    expect(payOf(card([HIRU, HIRU, HIRU, HIRU, HIRU, HIRU], true), 1200)).toMatchObject({
      work: 2880,
      zangyo: 480,
      yen: 60000,
    });
  });

  it("15分ごとに まとめると、5分 おくれた 人は 9,300円・D は 9,600円（10分 働いたのに 0分）", () => {
    expect(payOf(OKURETA, 1200, "15")).toMatchObject({ work: 465, yen: 9300 });
    expect(payOf(person("d"), 1200, "15")).toMatchObject({ work: 480, zangyo: 0, yen: 9600 });
  });

  it("残業で 深夜は 1.5倍", () => {
    const p = {
      days: [
        {
          label: "x",
          shifts: [["13:00", "23:00"]] as [string, string][],
          breaks: [["17:00", "18:00"]] as [string, string][],
        },
      ],
    };
    // 13〜17（4時間）＋18〜22（4時間）＝8時間 ふつう、22〜23 は 残業で 深夜
    expect(payOf(p, 1200)).toMatchObject({ work: 540, both: 60, yen: 9600 + 1800 });
  });
});

describe("数字を 読む", () => {
  it("全角・「,」・「円」を 読む", () => {
    expect(readNumber("９,６００円")).toBe(9600);
    expect(readNumber(" 11400 ")).toBe(11400);
    expect(readNumber("abc")).toBeNull();
    expect(readHm("7", "55")).toBe(475);
    expect(readHm("８", "")).toBe(480);
    expect(readHm("8", "70")).toBeNull();
  });
});

describe("書く 所の 判定", () => {
  it.each([
    "同じ 数字を 何回も 入れます。",
    "月末が 大変です。",
    "集計の まちがい",
    "Ｅｘｃｅｌが 4つ あります。",
    "手間が かかる",
  ])("困って いる こと ○: %s", (s) => expect(judgeKomaru(s, YOUKEN.komaru.keys)).toBe(true));
  it.each(["", "月末", "お金が ありません。", "8月 26日に 会います。"])(
    "困って いる こと ✕: %s",
    (s) => expect(judgeKomaru(s, YOUKEN.komaru.keys)).toBe(false),
  );
  it("確かめる 質問", () => {
    const keys = K.shitsumon.keys;
    expect(judgeAsk("働いた 分は、1分ずつ 数えますか。", keys).status).toBe("ok");
    expect(judgeAsk("分を 数えます。", keys).fix).toBe("form");
    expect(judgeAsk("お金は いつ 払いますか。", keys).fix).toBe("key");
  });
  it("準備の 質問", () => {
    expect(judgeMemoLine("だれが 入れますか。", [], 6).status).toBe("ok");
    expect(judgeMemoLine("いつ", [], 6).fix).toBe("short");
    expect(judgeMemoLine("シフトは Excelです。", [], 6).fix).toBe("ask");
    expect(judgeMemoLine("だれが 入れますか。", ["だれが 入れますか。"], 6).fix).toBe("same");
  });
});

describe("お客さまの 名前は 1か所（content/clients.json）", () => {
  it("%client% を 置きかえる", () => {
    expect(fill("%client%の 森本です。", {})).toBe(`${CLIENT_NAME}の 森本です。`);
    expect(t("select.areaMarineSub")).toContain(CLIENT_NAME);
    expect(withClient({ a: ["%client%"] })).toEqual({ a: [CLIENT_NAME] });
    expect(JSON.stringify(YOUKEN)).not.toContain("%client%");
  });
});
