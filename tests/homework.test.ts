import { describe, expect, it } from "vitest";
import {
  buildSummaryTest,
  CLIENT_NAME,
  codeMatches,
  countSkit,
  DICTATIONS,
  drawPairs,
  localDay,
  setSkitStatus,
  shiftWeek,
  SKITS,
  skitsUpTo,
  skitText,
  SPEAKS,
  SUMMARIES,
  summarySet,
  summarySets,
  testCode,
  withClient,
} from "@/lib/homework";
import { cleanSkitRecords } from "@/lib/homework-records";
import { seeded } from "@/lib/jiko/rules";
import { buildWordTest, readingOf, scoreOf, WORD_SETS } from "@/lib/word-sets";
import { wordById } from "@/lib/words";

/** 宿題の 材料（docs/design/04_ことばと読む補助.md §13）。 */

describe("単語 セット 第3週〜第16週", () => {
  it("今ある 週が そろって いて、どの 週も 20語・週を またいで ことばが 重ならない", () => {
    expect(WORD_SETS.map((s) => s.id)).toEqual(
      expect.arrayContaining([
        "w1",
        "w2",
        "w3",
        "w4",
        "w5",
        "w6",
        "w10",
        "w11",
        "w12",
        "w14",
        "w16",
        "w17",
        "w21",
      ]),
    );
    const all = WORD_SETS.flatMap((s) => s.words.map((w) => w.id));
    expect(new Set(all).size).toBe(all.length);
    for (const s of WORD_SETS) expect(s.words).toHaveLength(20);
  });

  it("「報告・連絡・相談」は 第4週の 単語にだけ ある", () => {
    for (const s of WORD_SETS) {
      const words = s.words.map((w) => wordById(w.id)?.word ?? "");
      const has = words.some((w) => /^(報告|連絡|相談)$/.test(w));
      expect(has).toBe(s.id === "w4");
    }
  });

  it("どの 週の テストも 5語 作れる（読みを 打てる ことばが 5つ 以上）", () => {
    for (const s of WORD_SETS.slice(2)) {
      const q = buildWordTest(s, readingOf, seeded(s.id));
      expect(q).toHaveLength(5);
      for (const x of q) expect(x.reading).toMatch(/^[ぁ-ゖー]+$/);
    }
  });

  it("学生ごとに 問題の ことばや 順番が 変わる", () => {
    const w3 = WORD_SETS.find((s) => s.id === "w3")!;
    const a = buildWordTest(w3, readingOf, seeded("a")).map((q) => q.id);
    const b = buildWordTest(w3, readingOf, seeded("b")).map((q) => q.id);
    expect(a).not.toEqual(b);
  });
});

describe("テストの 番号（先生が 開いた 時だけ）", () => {
  it("4けたで、テストと 日で 変わり、同じ 日・同じ テストなら 同じ", () => {
    const c = testCode("w3", "2027-01-25");
    expect(c).toMatch(/^[1-9]\d{3}$/);
    expect(testCode("w3", "2027-01-25")).toBe(c);
    expect(testCode("w3", "2027-01-26")).not.toBe(c);
    expect(testCode("w4", "2027-01-25")).not.toBe(c);
  });

  it("全角の 数字・空白も 当たる。ちがう 番号は 当たらない", () => {
    const c = testCode("m1", "2027-01-29");
    const wide = c.replace(/\d/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
    expect(codeMatches(` ${wide} `, "m1", "2027-01-29")).toBe(true);
    expect(codeMatches(c, "m1", "2027-01-30")).toBe(c === testCode("m1", "2027-01-30"));
    expect(codeMatches("", "m1", "2027-01-29")).toBe(false);
  });

  it("日付は 端末の 日（YYYY-MM-DD）", () => {
    expect(localDay(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
});

describe("まとめの テスト", () => {
  const m1 = SUMMARIES.find((m) => m.id === "m1")!;

  it("第4週の まとめは 第1〜3週の 60語から 10語（20問）", () => {
    expect(m1.week).toBe(4);
    expect(summarySet(m1).words).toHaveLength(60);
    const q = buildSummaryTest(m1, readingOf, seeded("x"));
    expect(q).toHaveLength(10);
    expect(new Set(q.map((x) => x.id)).size).toBe(10);
    for (const x of q) {
      expect(x.choices).toHaveLength(4);
      expect(x.choices).toContain(x.id);
    }
  });

  it("どの 週からも 3語 以上 出る", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const q = buildSummaryTest(m1, readingOf, seeded(seed)).map((x) => x.id);
      for (const id of m1.sets) {
        const set = WORD_SETS.find((s) => s.id === id)!;
        const n = q.filter((w) => set.words.some((x) => x.id === w)).length;
        expect(n).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("点は 100点 まん点（20問なら 1問 5点）。単語 テストは 今までどおり 1問 10点", () => {
    const ans = (n: number, ok: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `w${i}`,
        readOk: i < ok,
        typed: null,
        picked: i < ok ? `w${i}` : null,
      }));
    expect(scoreOf(ans(10, 10))).toBe(100);
    expect(scoreOf(ans(10, 3))).toBe(30);
    expect(scoreOf(ans(5, 3))).toBe(60);
  });

  it("くじの スキットは その 週までに 発表が 済んだ もの（配った ばかりの 物は 出さない）", () => {
    expect(skitsUpTo(4).map((s) => s.id)).toEqual(["shiraseru"]);
    expect(skitsUpTo(8).map((s) => s.id)).toEqual(["shiraseru", "nyukan", "kiku"]);
    expect(skitsUpTo(12).map((s) => s.id)).toContain("toritsugi");
    expect(skitsUpTo(16).map((s) => s.id)).not.toContain("kiku-genba");
    expect(skitsUpTo(16)).toHaveLength(7);
  });

  it("まとめの テスト 2〜4（第8・12・16週）は、その 前の 週までに 入って いる セット 全部から 20問", () => {
    for (const [id, week] of [
      ["m2", 8],
      ["m3", 12],
      ["m4", 16],
    ] as const) {
      const m = SUMMARIES.find((x) => x.id === id)!;
      expect(m.week).toBe(week);
      expect(m.sets.length).toBeGreaterThan(0);
      for (const sid of m.sets) {
        const set = WORD_SETS.find((s) => s.id === sid)!;
        expect(set.test).toBeLessThan(week);
      }
      const q = buildSummaryTest(m, readingOf, seeded(id));
      expect(q).toHaveLength(10);
      expect(new Set(q.map((x) => x.id)).size).toBe(10);
    }
    // 第16週の まとめには、第10・11・14週の ことばも 入る
    expect(SUMMARIES.find((x) => x.id === "m4")!.sets).toEqual(
      expect.arrayContaining(["w10", "w11", "w14"]),
    );
  });

  it("単語 セットが 足りない 週が あっても、ある セットだけで 作る", () => {
    const few = WORD_SETS.filter((s) => s.id === "w1" || s.id === "w10");
    expect(
      summarySets({ id: "x", label: "", title: "", week: 12, test: 9, upTo: 11, words: 10 }, few),
    ).toEqual(["w1", "w10"]);
    // sets を 書いた ときは そのまま
    expect(
      summarySets({ id: "x", label: "", title: "", week: 4, test: 1, sets: ["w2"], words: 10 }),
    ).toEqual(["w2"]);
    // 1つも 無い ときは 空（問題は 0）
    expect(
      summarySets({ id: "x", label: "", title: "", week: 2, test: 9, upTo: 1, words: 10 }, []),
    ).toEqual([]);
  });
});

describe("スキット", () => {
  it("9本。10行まで・a と b の 役が ある・第4週までの 物に 報告・連絡・相談が 出ない", () => {
    expect(SKITS.map((s) => s.id)).toEqual([
      "shiraseru",
      "nyukan",
      "kiku",
      "kisha",
      "toritsugi",
      "sekkei",
      "kekka",
      "kiku-genba",
      "mitsumori-setsumei",
    ]);
    for (const s of SKITS) {
      expect(s.lines.length).toBeLessThanOrEqual(10);
      expect(s.roles.some((r) => r.part === "a")).toBe(true);
      expect(s.roles.some((r) => r.part === "b")).toBe(true);
      if (s.week <= 4) for (const l of s.lines) expect(l.text).not.toMatch(/報告|連絡|相談/);
    }
  });

  it("新入社員の 名前を 入れる", () => {
    expect(skitText("%nickname%さん、おはよう。", "ソク")).toBe("ソクさん、おはよう。");
  });

  it("お客さまの 会社の 名前は content/clients.json から 入る（台本に %client% が 残らない）", () => {
    expect(withClient("%client%の 担当", "テスト会社")).toBe("テスト会社の 担当");
    const s = SKITS.find((x) => x.id === "kiku-genba")!;
    const all = [s.scene, ...s.roles.map((r) => r.name), ...s.lines.map((l) => l.text)].join("");
    expect(all).not.toContain("%client%");
    expect(s.roles.find((r) => r.id === "client")!.name).toMatch(/の 担当の 人$/);
  });

  it("電話の 取り次ぎは 背中を 合わせて 言う（先生の メモ）・決まった 言い方が ある", () => {
    const s = SKITS.find((x) => x.id === "toritsugi")!;
    expect(s.teacherNote).toContain("背中");
    const text = s.lines.map((l) => l.text).join("");
    for (const p of ["少々 お待ち ください", "席を 外して おります", "ネクストメイクの"])
      expect(text).toContain(p);
  });

  it("相手の 役（名前の ある 人）は 失敗しない: 「不正解」「間違い」を 言わない", () => {
    for (const s of SKITS)
      for (const l of s.lines) if (l.role !== "me") expect(l.text).not.toMatch(/不正解|間違/);
  });

  it("くじ: 全員が 1回ずつ 入り、奇数なら 最後の 1人は 先生と", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const pairs = drawPairs(ids, seeded("k"));
    expect(pairs).toHaveLength(3);
    const used = pairs.flatMap((p) => [p.a, p.b]).filter((x): x is string => x !== null);
    expect(used.sort()).toEqual(ids);
    expect(pairs.flatMap((p) => [p.a, p.b]).filter((x) => x === null)).toHaveLength(1);
    expect(drawPairs([], seeded("k"))).toEqual([]);
  });

  it("発表の 記録: 言えた・もう1回を 付け、まだに もどすと 消える", () => {
    const now = new Date("2027-01-29T03:00:00Z");
    let r = setSkitStatus({}, "p1", "ok", now);
    r = setSkitStatus(r, "p2", "again", now);
    expect(countSkit(r, ["p1", "p2", "p3"])).toEqual({ ok: 1, again: 1, todo: 1 });
    r = setSkitStatus(r, "p1", "todo", now);
    expect(r.p1).toBeUndefined();
    expect(cleanSkitRecords({ x: { status: "ok", at: "t" }, y: { status: "?", at: "t" } })).toEqual(
      {
        x: { status: "ok", at: "t" },
      },
    );
  });
});

describe("書き取り", () => {
  it("第3・6・8・11・14・18週。3文ずつ・30字まで", () => {
    expect(DICTATIONS.map((d) => d.week)).toEqual([3, 6, 8, 11, 14, 18]);
    for (const d of DICTATIONS)
      for (const l of d.lines) expect([...l].length).toBeLessThanOrEqual(30);
  });
});

describe("声で 言う（1分）の 質問", () => {
  it("第9・16・24週。3つずつ・30字まで・ヒントは 文の 形だけ（＿＿ が ある）", () => {
    expect(SPEAKS.map((k) => k.week)).toEqual([9, 16, 24]);
    for (const k of SPEAKS) {
      expect(k.questions).toHaveLength(3);
      for (const q of k.questions) {
        expect([...q.ask].length).toBeLessThanOrEqual(30);
        expect(q.hint).toContain("＿＿");
      }
    }
    expect(SPEAKS[0]!.questions[0]!.ask).toBe("ネオンモールで 何を しましたか。");
    expect(SPEAKS[1]!.questions[0]!.ask).toBe("エラーが 起きた とき、最初に 何を しますか。");
  });

  it("第24週は 最後の 3つ（できる ように なった こと・働き方・日本で したい こと）", () => {
    expect(SPEAKS[2]!.questions.map((q) => q.ask)).toEqual([
      "半年で、できる ように なった ことは 何ですか。",
      "どの 働き方が 好きですか。なぜですか。",
      "日本で、何を したいですか。",
    ]);
  });

  it("「半年」と 言うのは 最後の 週の 声で 言うだけ（スキット・書き取り・ほかの 週には 出ない）", () => {
    const last = Math.max(...SPEAKS.map((k) => k.week));
    const other = [
      ...SKITS.flatMap((s) => [s.title, s.scene, ...s.lines.map((l) => l.text)]),
      ...DICTATIONS.flatMap((d) => d.lines),
      ...SPEAKS.filter((k) => k.week !== last).flatMap((k) => k.questions.map((q) => q.ask)),
    ];
    for (const x of other) expect(x).not.toContain("半年");
  });
});

describe("宿題の 材料3（第17〜24週）", () => {
  it("スキット「見積もりの 説明」: 第18週に 配り 第20週に 発表・お客さまの 名前が 入る・決まった 4つの 文", () => {
    const s = SKITS.find((x) => x.id === "mitsumori-setsumei")!;
    expect([s.week, s.present]).toEqual([18, 20]);
    const text = s.lines.map((l) => l.text).join("");
    for (const p of [
      "全部で 93日 かかります。",
      "予算を こえます。",
      "案を 3つ 作りました。",
      "どれが よいですか。",
    ])
      expect(text).toContain(p);
    expect(s.roles.find((r) => r.id === "client")!.name).toBe(`${CLIENT_NAME}の 担当の 人`);
    expect(JSON.stringify(s)).not.toContain("%client%");
  });

  it("まとめの テスト5（第20週）は 第19週までの セットから 20問", () => {
    const m5 = SUMMARIES.find((x) => x.id === "m5")!;
    expect([m5.week, m5.test, m5.words]).toEqual([20, 5, 10]);
    for (const sid of m5.sets) expect(WORD_SETS.find((s) => s.id === sid)!.test).toBeLessThan(20);
    const q = buildSummaryTest(m5, readingOf, seeded("m5"));
    expect(q).toHaveLength(10);
  });

  it("まとめの テスト6（第24週）は 全部の 単語 セットから 30問（15語 × 読みと 意味）", () => {
    const m6 = SUMMARIES.find((x) => x.id === "m6")!;
    expect([m6.week, m6.test, m6.words]).toEqual([24, 6, 15]);
    // 今 入って いる セットが 全部 入る（あとから 第17〜23週の セットが 入れば、それも 入る）
    expect([...m6.sets].sort()).toEqual(
      WORD_SETS.filter((s) => s.test <= 23)
        .map((s) => s.id)
        .sort(),
    );
    for (const seed of ["a", "b", "c"]) {
      const q = buildSummaryTest(m6, readingOf, seeded(seed));
      expect(q).toHaveLength(15);
      expect(new Set(q.map((x) => x.id)).size).toBe(15);
      for (const x of q) {
        expect(x.choices).toHaveLength(4);
        expect(x.choices).toContain(x.id);
        expect(x.reading).toMatch(/^[ぁ-ゖー]+$/);
      }
      // 1週ずつ 順に 取るので、セットが 15より 多い ときは 15の ちがう セットから 1語ずつ 出る
      const hit = m6.sets.filter((sid) => {
        const set = WORD_SETS.find((s) => s.id === sid)!;
        return q.some((x) => set.words.some((w) => w.id === x.id));
      });
      expect(hit).toHaveLength(Math.min(m6.sets.length, 15));
    }
    // 30問の 点も 100点 まん点
    const all = Array.from({ length: 15 }, (_, i) => ({
      id: `w${i}`,
      readOk: true,
      typed: null,
      picked: `w${i}`,
    }));
    expect(scoreOf(all)).toBe(100);
  });

  it("まとめの テスト6の くじは、第24週までに 発表した スキット 全部（見積もりの 説明も 入る）", () => {
    const list = skitsUpTo(24).map((s) => s.id);
    expect(list).toHaveLength(SKITS.length);
    expect(list).toContain("mitsumori-setsumei");
    expect(skitsUpTo(19).map((s) => s.id)).not.toContain("mitsumori-setsumei");
  });

  it("書き取り6（第18週）は 3文・30字まで", () => {
    const d = DICTATIONS.find((x) => x.id === "d18")!;
    expect(d.week).toBe(18);
    expect(d.lines).toHaveLength(3);
  });

  it("休みの 週から あとを 1週 ずらす（null は ずらさない）", () => {
    expect(shiftWeek(14, 15)).toBe(14);
    expect(shiftWeek(15, 15)).toBe(16);
    expect(shiftWeek(24, 15)).toBe(25);
    expect(shiftWeek(20, null)).toBe(20);
  });
});
