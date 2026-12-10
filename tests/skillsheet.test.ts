import { describe, expect, it } from "vitest";
import skillsheetStage from "@content/stages/skillsheet.json";
import talksJson from "@content/talks.json";
import tipsJson from "@content/tips.json";
import { skillsheetFile, stageFile, talksFile, type Talk } from "@/content/schema";
import { repeatOk } from "@/lib/voice-check";
import { judgePr, judgeTokui } from "@/lib/ai/skillsheet-decision";
import {
  availableKeiken,
  defaultSheet,
  EMPTY_SHEET,
  firstKeiken,
  judgePrRule,
  judgeTokuiRule,
  keikenOk,
  keikenTexts,
  langRows,
  langsOk,
  nextLevel,
  sheetForReading,
  SKILLSHEET,
  toggleKeiken,
  toggleLang,
} from "@/lib/skillsheet";

/** Decisions API の 代わり（noul の 値だけ 返す）。呼ばれた 回数も 数える。 */
function fakeFetch(noul: number) {
  const calls: unknown[] = [];
  const impl = (async (_url: unknown, init?: { body?: string }) => {
    calls.push(JSON.parse(init?.body ?? "{}"));
    return new Response(
      JSON.stringify({ answers: { fits: { type: "noul", noul, confidence: 0.9 } } }),
      { status: 200 },
    );
  }) as typeof fetch;
  return { impl, calls };
}

describe("スキルシートの データ", () => {
  it("content/skillsheet.json が 形に 合う", () => {
    expect(skillsheetFile.safeParse(SKILLSHEET).success).toBe(true);
  });
  it("見本・仮の 中身の 言語と カードが データに ある", () => {
    const ids = new Set(SKILLSHEET.langs.map((l) => l.id));
    for (const l of SKILLSHEET.example.langs) expect(ids.has(l.id)).toBe(true);
    for (const l of SKILLSHEET.defaults.langs) expect(ids.has(l.id)).toBe(true);
    const cards = new Set(SKILLSHEET.keiken.cards.map((c) => c.id));
    for (const id of SKILLSHEET.defaults.keiken) expect(cards.has(id)).toBe(true);
  });
  it("仮の 中身は 決まりの 判定に 合格する", () => {
    expect(judgeTokuiRule(SKILLSHEET.defaults.tokui)).toBe(true);
    const d = defaultSheet();
    expect(judgePrRule(d.pr, d.prMode)).toBe(true);
  });
});

describe("言語の 札", () => {
  it("押す たびに 無し → ★ → ★★★ → 無し", () => {
    expect(nextLevel(undefined)).toBe(1);
    expect(nextLevel(1)).toBe(3);
    expect(nextLevel(3)).toBeUndefined();
    let langs = toggleLang({}, "java");
    expect(langs).toEqual({ java: 1 });
    langs = toggleLang(langs, "java");
    expect(langs).toEqual({ java: 3 });
    langs = toggleLang(langs, "java");
    expect(langs).toEqual({});
  });
  it("1つ 以上で 次へ。並びは データの 順", () => {
    expect(langsOk({})).toBe(false);
    expect(langsOk({ sql: 1 })).toBe(true);
    expect(langRows({ sql: 1, java: 3 }).map((r) => r.id)).toEqual(["java", "sql"]);
  });
});

describe("経験の カード", () => {
  const cards = SKILLSHEET.keiken.cards;
  it("終えた ステージの カードと、だれにでも 出る カード", () => {
    const got = availableKeiken(cards, (id) => id === "stage2").map((c) => c.id);
    expect(got).toEqual(["test-bug", "school-app"]);
    const review = availableKeiken(cards, (id) => id === "shogai").map((c) => c.id);
    expect(review).toContain("code-fix");
    expect(review).not.toContain("test-bug");
  });
  it("当てはまる ステージが 1つも 無い 人には 全部 出す", () => {
    expect(availableKeiken(cards, () => false)).toHaveLength(cards.length);
  });
  it("1〜3枚。選んだ 順を 残し、4枚目は 入らない", () => {
    let c = toggleKeiken([], "school-app", 3);
    c = toggleKeiken(c, "test-bug", 3);
    expect(c).toEqual(["school-app", "test-bug"]);
    c = toggleKeiken(c, "code-fix", 3);
    c = toggleKeiken(c, "kyaku-shitsumon", 3);
    expect(c).toHaveLength(3);
    expect(keikenOk(c)).toBe(true);
    expect(keikenOk([])).toBe(false);
    expect(toggleKeiken(c, "school-app", 3)).toEqual(["test-bug", "code-fix"]);
  });
});

describe("得意な こと（決まり）", () => {
  it("型の ことばが 入って、4字より 長い", () => {
    expect(judgeTokuiRule("テストが 得意です。")).toBe(true);
    expect(judgeTokuiRule("調べる ことが 好きです。")).toBe(true);
    expect(judgeTokuiRule("デザインが できます。")).toBe(true);
  });
  it("短い・型の ことばが 無い 文は ✕", () => {
    expect(judgeTokuiRule("得意です")).toBe(false);
    expect(judgeTokuiRule("")).toBe(false);
    expect(judgeTokuiRule("私は プログラマーです。")).toBe(false);
  });
});

describe("自己PR（決まり）", () => {
  it("1文: です・ます で 終わり、型の ことばが ある", () => {
    expect(judgePrRule(["私は 分からない ことを すぐ 聞きます。"], "one")).toBe(true);
    expect(judgePrRule(["私は 毎日 勉強します"], "one")).toBe(true);
    expect(judgePrRule(["私は 学生です。"], "one")).toBe(false);
    expect(judgePrRule(["毎日 勉強する"], "one")).toBe(false);
    expect(judgePrRule([], "one")).toBe(false);
  });
  it("3文: 3つの 欄が どれも です・ます で 終わる", () => {
    const ok = [
      "私は テストが 得意です。",
      "分からない ことは 先輩に 聞きます。",
      "日本語を がんばります。",
    ];
    expect(judgePrRule(ok, "three")).toBe(true);
    expect(judgePrRule([ok[0]!, "先輩に 聞く", ok[2]!], "three")).toBe(false);
    expect(judgePrRule(ok.slice(0, 2), "three")).toBe(false);
  });
});

describe("読む ための スキルシート", () => {
  it("書いて いない ときは 仮の 中身。経験の 1つ目の 文が 面接の 見本", () => {
    expect(sheetForReading(EMPTY_SHEET).done).toBe(true);
    expect(firstKeiken(EMPTY_SHEET)).toBe("学校で アプリを 作りました。");
  });
  it("書いた ときは 自分の 中身（選んだ 順）", () => {
    const mine = { ...EMPTY_SHEET, keiken: ["test-bug", "school-app"], done: true };
    expect(keikenTexts(mine)).toEqual([
      "テストを して、バグを 報告しました。",
      "学校で アプリを 作りました。",
    ]);
    expect(firstKeiken(mine)).toBe("テストを して、バグを 報告しました。");
  });
});

describe("AI の 判定（Gemini Decision）", () => {
  it("キーが 無い ときは 決まりの まま（API を 呼ばない）", async () => {
    const f = fakeFetch(0);
    expect(await judgeTokui("", "テストが 得意です。", undefined, f.impl)).toEqual({
      ok: true,
      source: "rule",
    });
    expect(f.calls).toHaveLength(0);
  });
  it("決まりで ✕なら AI に 聞かない", async () => {
    const f = fakeFetch(1);
    expect((await judgeTokui("key", "はい", undefined, f.impl)).ok).toBe(false);
    expect((await judgePr("key", ["学生です。"], "one", undefined, f.impl)).ok).toBe(false);
    expect(f.calls).toHaveLength(0);
  });
  it("決まりで ○の 文は AI の 答えに したがう", async () => {
    const yes = fakeFetch(0.9);
    expect(await judgeTokui("key", "テストが 得意です。", undefined, yes.impl)).toEqual({
      ok: true,
      source: "ai",
    });
    const no = fakeFetch(0.1);
    expect(
      (await judgePr("key", ["私の 友だちは 勉強します。"], "one", undefined, no.impl)).ok,
    ).toBe(false);
    expect(no.calls).toHaveLength(1);
  });
  it("AI が 失敗したら 決まりの 判定", async () => {
    const broken = (async () => new Response("", { status: 500 })) as typeof fetch;
    expect(await judgeTokui("key", "テストが 得意です。", undefined, broken)).toEqual({
      ok: true,
      source: "rule",
    });
  });
});

describe("台本の 流れ（遅刻を しない を 足した 形）", () => {
  const stage = stageFile.parse(skillsheetStage);
  const talks = new Map(talksFile.parse(talksJson).talks.map((x) => [x.id, x] as const));
  type Beat = { t: string; id?: string; mode?: string; text?: string };
  const beatsOf = (id: string) =>
    (stage.sections.find((x) => x.id === id)?.beats ?? []) as unknown as Beat[];

  it("場面の 順番: 面接の 練習の 次に 遅刻を しない、その 次に 梅田の 本社", () => {
    expect(stage.sections.map((x) => x.id)).toEqual([
      "s01-ticket",
      "s02-ses",
      "s03-kaku",
      "s04-renshu",
      "s04-jikan",
      "s05-honsha",
      "s06-mensetsu",
    ]);
    const jikan = stage.sections.find((x) => x.id === "s04-jikan")!;
    expect(jikan.chapter).toBe(2);
    expect(jikan.scene).toBe("meeting-room");
    expect(jikan.words).toEqual(["chikoku", "renraku", "mamoru"]);
    expect(stage.sections.find((x) => x.id === "s05-honsha")!.words).toContain("maniau");
  });

  it("スーツの やること と 面接の メモは、遅刻を しない の 場面に ある", () => {
    const renshu = beatsOf("s04-renshu");
    expect(renshu.some((b) => b.t === "todo-add" || b.t === "memo-add")).toBe(false);
    const jikan = beatsOf("s04-jikan");
    expect(jikan.find((b) => b.t === "todo-add")?.id).toBe("suit");
    const memo = jikan.find((b) => b.t === "memo-add");
    expect(memo?.id).toBe("mensetsu");
    expect(memo?.text).toContain("9時45分");
    const fx = jikan.filter((b) => b.t === "fx").map((b) => b.id);
    expect(fx).toEqual(["time-monitor-1", "time-monitor-2", "time-monitor-3"]);
    expect(beatsOf("s05-honsha").filter((b) => b.t === "fx")[0]?.id).toBe("plaza-clock");
  });

  it("台本が 使う 声の 会話と 豆知識が ある", () => {
    const modes = stage.sections.flatMap((x) =>
      (x.beats as unknown as Beat[])
        .filter((b) => b.t === "panel" && b.id === "talk")
        .map((b) => b.mode!),
    );
    expect(modes).toEqual([
      "ses-risa-greet",
      "mensetsu-renshu",
      "jikan-kakunin",
      "mensetsu-honban",
      "mensetsu-jikan",
      "mensetsu-shitsumon",
    ]);
    for (const m of modes) expect(talks.has(m)).toBe(true);
    expect(tipsJson.tips.some((x) => x.id === "jikan-mamoru")).toBe(true);
  });

  it("りささんが 相手の 会話は Aoede の 声。時間の 会話には スキルシートを 出さない", () => {
    for (const id of ["ses-risa-greet", "mensetsu-renshu", "jikan-kakunin"])
      expect(talks.get(id)!.voice).toBe("Aoede");
    expect(talks.get("mensetsu-jikan")!.voice).toBe("Charon");
    expect(talks.get("jikan-kakunin")!.sheet).toBeFalsy();
    expect(talks.get("mensetsu-jikan")!.sheet).toBeFalsy();
  });

  it("最後の 質問の ヒントは「どの 言語を 使いますか。」が 1つ目", () => {
    for (const id of ["mensetsu-renshu", "mensetsu-shitsumon"]) {
      const last = talks.get(id)!.steps.at(-1)!;
      expect(last.kind === "answer" && last.hint).toBe("どの 言語を 使いますか。");
    }
  });
});

describe("時間の 声の 確認（jikan-kakunin・mensetsu-jikan）", () => {
  const talks = new Map(talksFile.parse(talksJson).talks.map((x) => [x.id, x] as const));
  const ok = (talk: Talk, i: number, heard: string) => {
    const st = talk.steps[i]!;
    return repeatOk(heard, st.check ?? [], st.need ?? 1);
  };
  const kakunin = talks.get("jikan-kakunin")!;
  const honban = talks.get("mensetsu-jikan")!;

  it("9時45分は、聞きとりの 出し方が ゆれても 合格", () => {
    for (const heard of [
      "9時45分に会います。",
      "9時 45分です",
      "九時四十五分に会います",
      "くじよんじゅうごふんです",
      "9:45に会います",
      "９時４５分",
    ])
      expect(ok(kakunin, 0, heard)).toBe(true);
  });

  it("ちがう 時間は 合格に しない", () => {
    for (const heard of ["10時に会います。", "9時に会います", "10時5分です"])
      expect(ok(kakunin, 0, heard)).toBe(false);
  });

  it("電車が 遅れたら: 電話か 連絡", () => {
    expect(ok(kakunin, 1, "すぐりささんに電話します")).toBe(true);
    expect(ok(kakunin, 1, "れんらくします")).toBe(true);
    expect(ok(kakunin, 1, "がんばります")).toBe(false);
    expect(ok(honban, 1, "すぐ電話で連絡します")).toBe(true);
  });

  it("毎日 9時に 来られますか: 来ます・来られます・大丈夫", () => {
    expect(ok(honban, 0, "はい。毎日、9時の前に来ます。")).toBe(true);
    expect(ok(honban, 0, "はい、大丈夫です")).toBe(true);
    expect(ok(honban, 0, "はい、来られます")).toBe(true);
    expect(ok(honban, 0, "わかりません")).toBe(false);
  });
});
