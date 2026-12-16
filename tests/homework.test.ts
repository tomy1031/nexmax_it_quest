import { describe, expect, it } from "vitest";
import {
  buildSummaryTest,
  codeMatches,
  countSkit,
  DICTATIONS,
  drawPairs,
  localDay,
  setSkitStatus,
  SKITS,
  skitsUpTo,
  skitText,
  SUMMARIES,
  summarySet,
  testCode,
} from "@/lib/homework";
import { cleanSkitRecords } from "@/lib/homework-records";
import { seeded } from "@/lib/jiko/rules";
import { buildWordTest, readingOf, scoreOf, WORD_SETS } from "@/lib/word-sets";
import { wordById } from "@/lib/words";

/** 宿題の 材料（docs/design/04_ことばと読む補助.md §13）。 */

describe("単語 セット 第3週〜第6週", () => {
  it("6週 そろって いて、どの 週も 20語・週を またいで ことばが 重ならない", () => {
    expect(WORD_SETS.map((s) => s.id).slice(0, 6)).toEqual(["w1", "w2", "w3", "w4", "w5", "w6"]);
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

  it("くじの スキットは その 週までに 配った もの", () => {
    expect(skitsUpTo(4).map((s) => s.id)).toEqual(["shiraseru"]);
    expect(skitsUpTo(8)).toHaveLength(4);
  });
});

describe("スキット", () => {
  it("4本。10行まで・a と b の 役が ある・第4週までの 物に 報告・連絡・相談が 出ない", () => {
    expect(SKITS.map((s) => s.id)).toEqual(["shiraseru", "nyukan", "kiku", "kisha"]);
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
  it("第3週と 第6週。3文ずつ・30字まで", () => {
    expect(DICTATIONS.map((d) => d.week)).toEqual([3, 6]);
    for (const d of DICTATIONS)
      for (const l of d.lines) expect([...l].length).toBeLessThanOrEqual(30);
  });
});
