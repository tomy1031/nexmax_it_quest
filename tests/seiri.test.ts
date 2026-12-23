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

  it("色・笑顔の 話を「必ず」に しても 不正解に しない（山本社長に 見せて 確かめる）", () => {
    const p = right();
    p.why = "must";
    p.design = "must";
    const j = judgeBoard(p);
    expect(j.ok).toBe(true);
    expect(j.kakunin.map((c) => c.id)).toEqual(["design", "why"]);
    expect(judgeBoard(right()).kakunin).toEqual([]);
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

  it("選んだ カードの 理由が 入って いれば ○（学生が 書きそうな 答え）", () => {
    const ok: Record<string, string[]> = {
      form: [
        "応募フォームが ないと、応募が できないから、必ず 要ります。",
        "フォームが ないと 応募が できないから。",
        "応募が できないので、必ず です。",
        "応募する 人が 困るから、必ず 要ります。",
        "フォームが ないと、申し込みが できません。",
        "応募の ために 要るから、必ず です。",
        "ないと 応募できないから、必ず 要ります。",
        "フォームが ないと 困るので、必ず 要ります。",
        "応募フォームが ないと、人が 応募できないから。",
        "応募が できる ために、必ず 要ります。",
      ],
      jobs: [
        "仕事が 分からないと 応募できないから、必ず 要ります。",
        "どんな 仕事か 分からないと、困るから。",
        "仕事の 紹介が ないと、何を するか 分からないので、必ず です。",
        "応募する 人が 仕事を 知りたいから、必ず 要ります。",
        "仕事が 分からないと 応募が できないので。",
        "どんな 仕事か 知らないと 困るから、必ず です。",
        "仕事を 知る ために 要るから、必ず 要ります。",
        "応募の 前に 仕事を 知りたいから。",
        "何を する 仕事か 分からないと、困るので。",
        "仕事の 紹介が ないと 困るから、必ず です。",
      ],
      cond: [
        "条件が 分からないと、応募できるか 分からないから。",
        "応募の 条件が ないと 困るので、必ず 要ります。",
        "資格が 要るか 分からないと 困るから、必ず です。",
        "条件を 見て、応募するか 決めるから。",
        "条件が 分からないので、必ず 要ります。",
        "応募できるか 分からないと 困るから。",
        "条件が ないと、応募が できないので。",
        "英語が できるか 分からないと 困るから、条件は 必ず 要ります。",
        "応募する 人が 条件を 知りたいから、必ず 要ります。",
        "条件を 知らないと 応募できないから。",
      ],
      pay: [
        "給料が 分からないと 応募を 決められないから、必ず 要ります。",
        "給料が ないと 応募しないので、必ず です。",
        "給料が 分からないと 困るから。",
        "お金が 分からないと、応募を 決められないので。",
        "給料は 応募の 大切な ことだから、必ず 要ります。",
        "給料を 見て 応募を 決めるから、必ず 要ります。",
        "応募する 人は 給料が 知りたいから。",
        "給料が 分からないと 応募できないので、必ず 要ります。",
        "給料が ないと、困るから。",
        "いくら もらえるか 分からないと 困るから、お金の 話は 必ず 要ります。",
      ],
    };
    for (const [id, list] of Object.entries(ok))
      for (const t of list) expect(judgeReason(t, id), `${id}: ${t}`).toBe(true);
  });

  it("関係の ない 理由・反対の 意味・短すぎる 文は ✕", () => {
    expect(judgeReason("8月から 働きます。", "pay")).toBe(false);
    expect(judgeReason("あとで いいから、必ずです。", "form")).toBe(false);
    expect(judgeReason("きれいだから、必ず 要ります。", "jobs")).toBe(false);
    expect(judgeReason("フォームは なくても いいから。", "form")).toBe(false);
    expect(judgeReason("給料は 要らないから、必ずです。", "pay")).toBe(false);
    expect(judgeReason("条件は 関係ないから。", "cond")).toBe(false);
    expect(judgeReason("必ずです", "form")).toBe(false);
    // カードを 選ぶ 前（cardId なし）は 今までの 見かた
    expect(judgeReason("8月から 働きます。")).toBe(true);
  });

  it("理由の 型と 合格の 文は 自然な 日本語", () => {
    expect(SEIRI.board.reason.frame).toBe("〜から、必ず 要ります。");
    expect(SEIRI.board.reason.ok).not.toContain("金曜日");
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
    // だれも 聞いて いない 物は、だれかが 聞いた ことに しない
    expect(h.pay).toBeNull();
    expect(h.why).toBeNull();
    expect(h.form).toEqual({ name: "ヘンディさん", mine: false });
  });

  it("保存が 無ければ「まだ 聞いて いません」。はじめの 聞く 練習で 聞いた 話だけ 自分", () => {
    const h = heardByOf(null, members, "me", "ヘンディさん", "さん");
    for (const id of ["jobs", "cond", "pay", "why", "photo"]) expect(h[id], id).toBeNull();
    for (const id of ["design", "english"]) expect(h[id]?.mine, id).toBe(true);
    expect(h.form?.name).toBe("ヘンディさん");
    expect(SEIRI_CARDS.every((c) => c.id in h)).toBe(true);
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

describe("3回 続けて 合格できない ときの 見本（理由）", () => {
  it("見本は どの カードでも 合格する", () => {
    const model = SEIRI.board.reason.model!;
    for (const c of SEIRI_CARDS.filter((x) => x.must)) {
      expect(model[c.id], c.id).toBeTruthy();
      expect(judgeReason(model[c.id]!, c.id), c.id).toBe(true);
    }
  });
});
