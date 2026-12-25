import { describe, expect, it } from "vitest";
import skillsheetStage from "@content/stages/skillsheet.json";
import talksJson from "@content/talks.json";
import tipsJson from "@content/tips.json";
import { skillsheetFile, stageFile, talksFile, type Talk } from "@/content/schema";
import { repeatOk } from "@/lib/voice-check";
import { judgePr, judgeTokui } from "@/lib/ai/skillsheet-decision";
import {
  addCustom,
  addGenba,
  availableKeiken,
  canAddCustom,
  CUSTOM_KIND,
  defaultSheet,
  EMPTY_SHEET,
  firstKeiken,
  genbaLines,
  genbaOf,
  judgePrRule,
  judgeTokuiRule,
  keikenOk,
  keikenTexts,
  migrateSkillSheet,
  nextLevel,
  sheetForReading,
  SKILLSHEET,
  skillCount,
  skillRows,
  skillsOk,
  toggleCustom,
  toggleKeiken,
  toggleSkill,
  type CustomSkill,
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
  it("種類は 言語・ツール・ことば・仕事（＋ 自分で 足す）。札の id は 種類の 中で 1つずつ", () => {
    const { kinds, custom } = SKILLSHEET.skills;
    expect(kinds.map((k) => k.name)).toEqual(["言語", "ツール", "ことば", "仕事"]);
    expect(kinds.some((k) => k.id === CUSTOM_KIND)).toBe(false);
    for (const k of kinds) expect(new Set(k.items.map((i) => i.id)).size).toBe(k.items.length);
    expect(kinds.map((k) => k.items.map((i) => i.name))).toEqual([
      ["Java", "Python", "JavaScript", "TypeScript", "PHP", "C#", "HTML/CSS", "SQL"],
      ["Git", "GitHub", "VS Code", "Excel", "Figma", "Linux"],
      ["日本語", "英語", "クメール語", "中国語"],
      ["プログラミング", "テスト", "レビュー", "設計", "資料を 作る"],
    ]);
    expect(custom.lead).toContain(`${custom.max}つまで`);
    expect([custom.name, custom.max, custom.maxLength]).toEqual(["自分で 足す", 5, 20]);
  });
  it("見本・仮の 中身の スキルと カードが データに ある", () => {
    const ids = new Set(
      SKILLSHEET.skills.kinds.flatMap((k) => k.items.map((i) => `${k.id}/${i.id}`)),
    );
    for (const l of SKILLSHEET.example.skills) expect(ids.has(`${l.kind}/${l.id}`)).toBe(true);
    for (const l of SKILLSHEET.defaults.skills) expect(ids.has(`${l.kind}/${l.id}`)).toBe(true);
    const cards = new Set(SKILLSHEET.keiken.cards.map((c) => c.id));
    for (const id of SKILLSHEET.defaults.keiken) expect(cards.has(id)).toBe(true);
  });
  it("仮の 中身は 決まりの 判定に 合格する", () => {
    expect(judgeTokuiRule(SKILLSHEET.defaults.tokui)).toBe(true);
    const d = defaultSheet();
    expect(judgePrRule(d.pr, d.prMode)).toBe(true);
  });
});

describe("スキルの 札", () => {
  it("押す たびに 無し → ★ → ★★★ → 無し", () => {
    expect(nextLevel(undefined)).toBe(1);
    expect(nextLevel(1)).toBe(3);
    expect(nextLevel(3)).toBeUndefined();
    let skills = toggleSkill({}, "gengo", "java");
    expect(skills).toEqual({ gengo: { java: 1 } });
    skills = toggleSkill(skills, "gengo", "java");
    expect(skills).toEqual({ gengo: { java: 3 } });
    skills = toggleSkill(skills, "tool", "git");
    skills = toggleSkill(skills, "gengo", "java");
    // 空に なった 種類は 残さない
    expect(skills).toEqual({ tool: { git: 1 } });
  });
  it("どれかの 種類で 1つ 以上で 次へ", () => {
    expect(skillsOk(EMPTY_SHEET)).toBe(false);
    expect(skillsOk({ skills: { kotoba: { ja: 1 } }, custom: [] })).toBe(true);
    expect(skillsOk({ skills: {}, custom: [{ name: "React", level: 1 }] })).toBe(true);
  });
  it("タブの 数: その 種類で 選んだ 数", () => {
    const sheet = {
      skills: { gengo: { java: 3, sql: 1 } as const, tool: {} },
      custom: [{ name: "React", level: 1 } as const],
    };
    expect(["gengo", "tool", "kotoba", CUSTOM_KIND].map((k) => skillCount(sheet, k))).toEqual([
      2, 0, 0, 1,
    ]);
  });
  it("紙の 行: 種類ごとに 1行。選んで いない 種類は 出さない。並びは データの 順、自分で 足した 札は 最後", () => {
    const rows = skillRows({
      skills: { kotoba: { ja: 1 }, gengo: { sql: 1, java: 3 } },
      custom: [{ name: "タイピング", level: 3 }],
    });
    expect(rows.map((r) => [r.name, r.items.map((i) => `${i.name}${i.level}`)])).toEqual([
      ["言語", ["Java3", "SQL1"]],
      ["ことば", ["日本語1"]],
      ["そのほか", ["タイピング3"]],
    ]);
    expect(skillRows(EMPTY_SHEET)).toEqual([]);
  });
  it("奥田さんの 見本: 言語・ツール・ことばの 3行。Java は ★（勉強して います）", () => {
    const ex = SKILLSHEET.example.skills;
    const rows = skillRows({
      skills: Object.fromEntries(
        ["gengo", "tool", "kotoba"].map((k) => [
          k,
          Object.fromEntries(ex.filter((x) => x.kind === k).map((x) => [x.id, x.level])),
        ]),
      ),
      custom: [],
    });
    expect(rows.map((r) => r.name)).toEqual(["言語", "ツール", "ことば"]);
    expect(rows[0]!.items.find((i) => i.id === "java")!.level).toBe(1);
  });
});

describe("自分で 足す 札", () => {
  it("足すと ★ から。押す たびに ★ → ★★★ → 消える", () => {
    let c = addCustom([], "  React ");
    expect(c).toEqual([{ name: "React", level: 1 }]);
    c = toggleCustom(c, "React");
    expect(c).toEqual([{ name: "React", level: 3 }]);
    expect(toggleCustom(c, "React")).toEqual([]);
  });
  it("空・同じ 名前・6つ目は 足せない。名前は 20字まで", () => {
    expect(canAddCustom([], "\u3000 ")).toBe(false);
    expect(canAddCustom([{ name: "React", level: 1 }], "React")).toBe(false);
    const five: CustomSkill[] = ["a", "b", "c", "d", "e"].map((name) => ({ name, level: 1 }));
    expect(canAddCustom(five, "f")).toBe(false);
    expect(addCustom(five, "f")).toHaveLength(5);
    expect(addCustom([], "あ".repeat(25))[0]!.name).toHaveLength(20);
  });
});

describe("前の 形の 保存を 移す（version 1 → 2）", () => {
  it("langs は 言語の 種類に 入り、ほかの 欄は そのまま", () => {
    const old = {
      sheet: {
        langs: { java: 3, python: 1 },
        keiken: ["test-bug"],
        tokui: "テストが 得意です。",
        prMode: "one",
        pr: ["私は すぐ 聞きます。"],
        done: true,
      },
    };
    const { sheet } = migrateSkillSheet(old, 1);
    expect(sheet).toEqual({
      skills: { gengo: { java: 3, python: 1 } },
      custom: [],
      keiken: ["test-bug"],
      tokui: "テストが 得意です。",
      prMode: "one",
      pr: ["私は すぐ 聞きます。"],
      done: true,
    });
    expect(skillRows(sheet)[0]!.items.map((i) => i.name)).toEqual(["Java", "Python"]);
  });
  it("空の 保存・壊れた 保存でも 落ちない。新しい 形は そのまま", () => {
    expect(migrateSkillSheet(undefined, 1).sheet).toEqual(EMPTY_SHEET);
    expect(migrateSkillSheet({ sheet: { langs: {} } }, 1).sheet).toEqual(EMPTY_SHEET);
    const now = { ...EMPTY_SHEET, skills: { tool: { git: 3 as const } }, done: true };
    expect(migrateSkillSheet({ sheet: now }, 2).sheet).toEqual(now);
  });
});

describe("経験の カード", () => {
  const cards = SKILLSHEET.keiken.cards;
  it("終えた ステージの カードと、だれにでも 出る カード", () => {
    const got = availableKeiken(cards, (id) => id === "stage2").map((c) => c.id);
    expect(got).toEqual(["test-bug", "school-app", "no-work-yet"]);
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
    expect(judgePrRule(["分からない ときは 先輩に 質問します。"], "one")).toBe(true);
    expect(judgePrRule(["分からない ときは 先輩に 質問しません。"], "one")).toBe(false);
    expect(judgePrRule(["先生に 質問が あります。"], "one")).toBe(false);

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
    expect(firstKeiken(EMPTY_SHEET)).toBe("今、ITを 勉強して います。");
  });
  it("書いた ときは 自分の 中身（選んだ 順）", () => {
    const mine = { ...EMPTY_SHEET, keiken: ["test-bug", "school-app"], done: true };
    expect(keikenTexts(mine)).toEqual([
      "IT Questで テストを して、バグを 報告する 練習を しました。",
      "学校で アプリを 作りました。",
    ]);
    expect(firstKeiken(mine)).toBe("IT Questで テストを して、バグを 報告する 練習を しました。");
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
      "ses-doushite",
      "ses-dore",
      "ses-risa-greet",
      "mensetsu-renshu",
      "mensetsu-renshu-keiken",
      "mensetsu-renshu-komatta",
      "mensetsu-renshu-shitsumon",
      "mensetsu-renshu-kaisha",
      "mensetsu-renshu-mou",
      "jikan-kakunin",
      "mensetsu-honban",
      "mensetsu-komatta",
      "mensetsu-kaisha",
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
    for (const id of ["mensetsu-renshu-shitsumon", "mensetsu-shitsumon"]) {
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

describe("音声サービスなしの面接", () => {
  it("練習は自己紹介と、経験または今の勉強を筆記できる。本番は自己紹介（経験は自分のスキルシートから聞かれる）", () => {
    const talks = new Map(talksFile.parse(talksJson).talks.map((x) => [x.id, x] as const));
    const intro = talks.get("mensetsu-renshu")!.write!;
    const exp = talks.get("mensetsu-renshu-keiken")!.write!;
    const honban = talks.get("mensetsu-honban")!.write!;
    expect(repeatOk("アキと 申します。よろしく お願いします。", honban.check, honban.need)).toBe(
      true,
    );
    expect(repeatOk("アキと 申します。よろしく お願いします。", intro.check, intro.need)).toBe(
      true,
    );
    expect(repeatOk("よろしく。", intro.check, intro.need)).toBe(false);
    for (const s of [
      "テストを しました。",
      "学校で アプリを 作りました。",
      "今、ITを 勉強して います。",
    ])
      expect(repeatOk(s, exp.check, exp.need), s).toBe(true);
    for (const s of ["ました。", "お願いします。", "テスト"])
      expect(repeatOk(s, exp.check, exp.need), s).toBe(false);
    const raw = JSON.stringify(skillsheetStage);
    expect(raw).not.toContain("全部 言えました");
    expect(raw).not.toContain("大きい 声で、はっきり 言えました");
    expect(raw).toContain("次は、ネオンモールへ");
    expect(raw).toContain("まだ すわりません");
  });
});

describe("現場の 行（帰社日 §14）", () => {
  const id = SKILLSHEET.genba.lines[0]!.id;

  it("前の 保存（genba が 無い）は 空", () => {
    expect(genbaOf(EMPTY_SHEET)).toEqual([]);
    expect(genbaLines(EMPTY_SHEET)).toEqual([]);
  });

  it("行を 足すと 紙に 出る。もう一度 足しても 1行の まま（一言だけ 書きかえ）", () => {
    let sheet = addGenba(EMPTY_SHEET, id, "  がんばりました  ");
    expect(genbaOf(sheet)).toEqual([{ id, note: "がんばりました" }]);
    sheet = addGenba(sheet, id, "テストが 大事");
    expect(genbaOf(sheet)).toHaveLength(1);
    const lines = genbaLines(sheet);
    expect(lines[0]!.text).toBe(SKILLSHEET.genba.lines[0]!.text);
    expect(lines[0]!.note).toBe("テストが 大事");
  });

  it("知らない id は 足さない。一言は maxLength 字まで", () => {
    expect(addGenba(EMPTY_SHEET, "nai", "x")).toBe(EMPTY_SHEET);
    const long = addGenba(EMPTY_SHEET, id, "あ".repeat(80));
    expect([...genbaOf(long)[0]!.note]).toHaveLength(SKILLSHEET.genba.maxLength);
  });

  it("仮の 中身で 読む ときも、増えた 行は 残る", () => {
    const sheet = addGenba(EMPTY_SHEET, id, "");
    expect(genbaOf(sheetForReading(sheet))).toEqual([{ id, note: "" }]);
  });
});
