import { describe, expect, it } from "vitest";
import {
  amountOf,
  daysOf,
  formatYen,
  heardByOf,
  judgeBoard,
  judgeReason,
  parseNumber,
  SEIRI,
  SEIRI_CARDS,
  SEIRI_PAGES,
  totalDays,
  type Placed,
} from "@/lib/seiri";

/** 正しい 分け方（必ずの カードは must。ほかは できれば）。 */
const right = (): Placed =>
  Object.fromEntries(SEIRI_CARDS.map((c) => [c.id, c.must ? "must" : "nice"]));

describe("整理（3つに 分ける）", () => {
  it("必ずの カードが 全部「必ず」なら 正解。できれば・あとでは どちらでも よい", () => {
    expect(judgeBoard(right()).ok).toBe(true);
    const later = right();
    for (const c of SEIRI_CARDS) if (!c.must) later[c.id] = "later";
    expect(judgeBoard(later).ok).toBe(true);
  });

  it("必ずの カードを「あとで」に 置くと 不正解で、その カードが first に 出る", () => {
    const p = right();
    p.form = "later";
    const j = judgeBoard(p);
    expect(j.ok).toBe(false);
    expect(j.first?.id).toBe("form");
    expect(j.marks.form).toBe("ng");
  });

  it("必ずで ない カードを「必ず」に 置くと 不正解", () => {
    const p = right();
    p.photo = "must";
    const j = judgeBoard(p);
    expect(j.ok).toBe(false);
    expect(j.first?.id).toBe("photo");
  });

  it("置いて いない カードが あると missing", () => {
    const p = right();
    delete p.pay;
    const j = judgeBoard(p);
    expect(j.ok).toBe(false);
    expect(j.missing).toBe(true);
  });

  it("理由の 文は「から・ので・ため・ないと」の どれかが あって 6字 以上なら よい", () => {
    expect(judgeReason("応募が できないから、必ずです。")).toBe(true);
    expect(judgeReason("ないと 困るので")).toBe(true);
    expect(judgeReason("必ずです")).toBe(false);
    expect(judgeReason("から")).toBe(false);
    expect(judgeReason("")).toBe(false);
  });
});

describe("だれが 聞いたか（ステージ3の 保存から）", () => {
  const members = [
    { id: "me", name: "ソピア" },
    { id: "a", name: "ダラ" },
    { id: "b", name: "ビチカ" },
  ];

  it("保存が あれば、開いた 人の 名前。自分なら mine", () => {
    const h = heardByOf(
      { opened: { job1: { by: "me", q: "q1" }, cond: { by: "a", q: "q2" } }, undecided: ["photo"] },
      members,
      "me",
      "ヘンディさん",
      "さん",
    );
    expect(h.jobs).toEqual({ name: "ソピア", mine: true });
    expect(h.cond).toEqual({ name: "ダラさん", mine: false });
    expect(h.photo?.mine).toBe(true);
    expect(h.form).toEqual({ name: "ヘンディさん", mine: false });
  });

  it("保存が 無くても、全部の カードに 名前が 付く（自分 以外の チームの 人か ヘンディさん）", () => {
    const h = heardByOf(null, members, "me", "ヘンディさん", "さん");
    for (const c of SEIRI_CARDS) {
      expect(h[c.id], c.id).toBeDefined();
      expect(h[c.id]!.mine).toBe(false);
      expect(h[c.id]!.name.length).toBeGreaterThan(0);
    }
    const alone = heardByOf(null, [members[0]!], "me", "ヘンディさん", "さん");
    expect(alone.cond).toEqual({ name: "ヘンディさん", mine: false });
  });
});

describe("見積もり（日数と 金額）", () => {
  it("大きい 3日・同じ 2日・小さい 1日。同じは 基準の ページと 同じ 日数", () => {
    expect(daysOf("big")).toBe(3);
    expect(daysOf("same")).toBe(2);
    expect(daysOf("small")).toBe(1);
    expect(daysOf("same")).toBe(SEIRI.estimate.base.days);
  });

  it("4枚で 合計 8日・400,000円", () => {
    expect(SEIRI_PAGES).toHaveLength(4);
    expect(totalDays()).toBe(8);
    expect(amountOf(totalDays())).toBe(400000);
    expect(formatYen(amountOf(totalDays()))).toBe("400,000");
  });

  it("ページが 1枚 増えると、日数も 金額も 増える", () => {
    const more = [...SEIRI_PAGES, { ...SEIRI_PAGES[3]!, id: "extra" }];
    expect(totalDays(more)).toBeGreaterThan(totalDays());
    expect(amountOf(totalDays(more))).toBeGreaterThan(amountOf(totalDays()));
  });

  it("桁区切りの 書き方", () => {
    expect(formatYen(50000)).toBe("50,000");
    expect(formatYen(1234567)).toBe("1,234,567");
    expect(formatYen(999)).toBe("999");
  });

  it("学生が 書いた 数を 読む（全角・桁区切り・円・日は 取る。万は man。読めなければ null）", () => {
    expect(parseNumber("400,000")).toBe(400000);
    expect(parseNumber("４００，０００円")).toBe(400000);
    expect(parseNumber("8日")).toBe(8);
    expect(parseNumber(" 8 ")).toBe(8);
    expect(parseNumber("40万")).toBe("man");
    expect(parseNumber("40万円")).toBe("man");
    expect(parseNumber("はち")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });
});
