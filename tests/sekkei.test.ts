import { describe, expect, it } from "vitest";
import {
  codeSummary,
  initialCode,
  judgeAwanai,
  judgeCode,
  judgeYomu,
  parseCount,
  pullKinds,
  renderLine,
  SEKKEI,
  sekkeiItems,
  sekkeiLines,
  splitLine,
  type CodeValues,
} from "@/lib/sekkei";
import { judgeShitsumonRule } from "@/lib/shitsumon";
import { judgeTicketComment, TICKET_BOARDS } from "@/lib/tickets";

/** 設計書を 読む（docs/design/19_案件の構成.md §16）の 判定。 */

const q = (id: string) => SEKKEI.yomu.find((x) => x.id === id)!;

/** 正しい 値（新しい 設計書）。 */
function fixedCode(): CodeValues {
  const v: CodeValues = {};
  for (const l of sekkeiLines("nini")) if (l.want) v[l.no] = { ...l.want };
  return v;
}

describe("設計書の データ", () => {
  it("必須の 項目は 5つ・名前は 20文字・メモは 任意・人数は 1〜8人", () => {
    const items = SEKKEI.shiryo.items;
    expect(items.filter((i) => i.hissu)).toHaveLength(5);
    expect(items.find((i) => i.id === "memo")?.hissu).toBe(false);
    expect(q("hissu-count").answer).toBe(5);
    expect(q("name-max").answer).toBe(20);
    expect(q("memo").answer).toBe("nini");
  });

  it("チケットの 板 aoba-30 は 設計書と 同じ 番号と 文", () => {
    const board = TICKET_BOARDS.find((b) => b.id === "aoba-30")!;
    expect(board.goal).toBe(SEKKEI.ticket.no);
    const texts = board.issues.find((i) => i.no === board.goal)!.comments.map((c) => c.text);
    // 人数（直す 前の 10人）と しめきりの 文は、チケットの 板と 同じ
    for (const id of ["people", "date"])
      expect(texts).toContain(SEKKEI.ticket.lines.find((l) => l.id === id)!.text);
  });
});

describe("読む 確認", () => {
  it("数字は 全角・単位つきでも ○", () => {
    expect(parseCount("４つ")).toBe(4);
    expect(judgeYomu(q("hissu-count"), "5")).toBe(true);
    expect(judgeYomu(q("hissu-count"), "４")).toBe(false);
    expect(judgeYomu(q("name-max"), "２０文字")).toBe(true);
    expect(judgeYomu(q("name-max"), "30")).toBe(false);
    expect(judgeYomu(q("name-max"), "")).toBe(false);
  });
  it("メモは 任意", () => {
    expect(judgeYomu(q("memo"), "nini")).toBe(true);
    expect(judgeYomu(q("memo"), "hissu")).toBe(false);
  });
});

describe("合わない 所", () => {
  it("人数の 2つの どちらを 押しても ○、ほかは ✕", () => {
    expect(judgeAwanai({ side: "ticket", id: "people" })).toBe(true);
    expect(judgeAwanai({ side: "doc", id: "people" })).toBe(true);
    expect(judgeAwanai({ side: "ticket", id: "doc" })).toBe(false);
    expect(judgeAwanai({ side: "doc", id: "name" })).toBe(false);
  });
});

describe("質問（決まりの 判定）", () => {
  const fields = SEKKEI.shitsumon.fields;
  it("番号・何と 何が ちがう・聞きたい こと が あれば 合格", () => {
    const res = judgeShitsumonRule(
      {
        bango: "チケット 30と 設計書 2.1の ことです。",
        chigai: "チケットは 人数が 10人、設計書は 8人です。",
        kikitai: "どちらが 正しいですか。",
      },
      fields,
    );
    expect(res.passed).toBe(true);
  });
  it("数字が 片方 だけ・自分で 決めた 文は 不合格", () => {
    const res = judgeShitsumonRule(
      {
        bango: "チケット 30の ことです。",
        chigai: "人数が 10人です。",
        kikitai: "8人で 作ります。",
      },
      fields,
    );
    expect(res.passed).toBe(false);
    expect(res.items.chigai?.status).toBe("missing");
    expect(res.items.kikitai?.status).toBe("missing");
  });
});

describe("コード", () => {
  it("はじめは 3つの 種類が 全部 合わない", () => {
    const j = judgeCode(initialCode());
    expect(j.ok).toBe(false);
    expect(j.wrongKinds).toEqual(["hissu", "mojisu", "ninzu"]);
  });
  it("3か所を 直すと ○。1つ 残ると その 種類だけ ✕", () => {
    expect(judgeCode(fixedCode()).ok).toBe(true);
    const v = fixedCode();
    v[5] = { ...v[5], max: "10" };
    expect(judgeCode(v)).toMatchObject({ ok: false, wrongKinds: ["ninzu"] });
  });
  it("直さなくて いい 所を 変えると ✕（電話の 文字数）", () => {
    const v = fixedCode();
    v[6] = { ...v[6], maxLength: "20" };
    expect(judgeCode(v)).toMatchObject({ ok: false, wrongKinds: ["mojisu"] });
  });
  it("大文字・全角・空白は そろえて 見る", () => {
    const v = fixedCode();
    v[7] = { required: " False ", maxLength: "１００" };
    expect(judgeCode(v).ok).toBe(true);
  });
  it("行の 字と 値を 分けて、値を 入れて 作る", () => {
    const line = sekkeiLines("nini").find((l) => l.field === "people")!;
    expect(splitLine(line.code).filter((p) => "key" in p)).toEqual([
      { key: "required" },
      { key: "min" },
      { key: "max" },
    ]);
    expect(renderLine(line, fixedCode())).toBe("  people: { required: true, min: 1, max: 8 },");
    expect(codeSummary(fixedCode())).toContain("memo: required=false, maxLength=100");
  });
});

describe("チケットの コメントと レビューの お願い", () => {
  it("チケットの 3つの こと", () => {
    const board = TICKET_BOARDS.find((b) => b.id === "aoba-30")!;
    const kw = board.comment.keywords;
    expect(judgeTicketComment(board.comment.model!, kw)).toBe(true);
    expect(judgeTicketComment("人数を 8人に しました。", kw)).toBe(true);
    expect(judgeTicketComment("人数を 直します。", kw)).toBe(false);
    expect(judgeTicketComment("予約の フォームを 作ります。", kw)).toBe(false);
  });
  it("直した ことと お願い", () => {
    const kw = SEKKEI.pull.review.keywords;
    expect(
      judgeTicketComment("設計書の とおりに 3か所を 直しました。レビューを お願いします。", kw),
    ).toBe(true);
    expect(judgeTicketComment("お願いします。", kw)).toBe(false);
  });
});

/** 点検の 直し: 質問の 数字の 向き・番号・合わない 所を 押した ときの 文・しめきり。 */
describe("質問の 判定（数字の 向き・番号）", () => {
  const fields = SEKKEI.shitsumon.fields;
  const ok = (texts: Record<string, string>) => judgeShitsumonRule(texts, fields);
  const base = {
    bango: "チケット 30と 設計書 2.1の ことです。",
    chigai: "チケットは 10人、設計書は 8人です。",
    kikitai: "どちらが 正しいですか。",
  };

  it("正しい 質問は 合格（数字の 書き方が ちがっても）", () => {
    for (const chigai of [
      "チケットは 10人、設計書は 8人です。",
      "チケットは 10人で、設計書は 8人です。",
      "設計書は 8人で、チケットは 10人です。",
      "人数が ちがいます。チケットは 10人、設計書は 8人です。",
      "人数が ちがいます。チケットは １０人、設計書は ８人です。",
      "人数の 数字が ちがいます。チケットの 10人と 設計書の 8人です。",
      "チケットでは 人数が 10人、設計書では 8人です。",
      "チケットの 人数は 10人です。設計書の 人数は 8人です。",
      "人数が チケットは 10人で、設計書は 8人で ちがいます。",
      "チケットは 1〜10人、設計書は 1〜8人です。",
      "チケットには 10人と あります。設計書には 8人と あります。",
    ])
      expect(ok({ ...base, chigai }).items.chigai!.status, chigai).toBe("ok");
  });

  it("数字が 反対・両方 同じ は ✕（直す ことを 出す）", () => {
    for (const chigai of [
      "チケットは 8人、設計書は 10人です。",
      "設計書は 10人で、チケットは 8人です。",
      "チケットの 8人と 設計書の 10人が ちがいます。",
      "チケットは 1〜8人、設計書は 1〜10人です。",
    ]) {
      const r = ok({ ...base, chigai }).items.chigai!;
      expect(r.status, chigai).toBe("missing");
      expect(r.fix, chigai).toContain("反対");
    }
    // 両方 同じ 数字・数字が 足りない 文も ✕
    for (const chigai of [
      "チケットは 10人、設計書は 10人です。",
      "チケットは 8人、設計書は 8人です。",
    ])
      expect(ok({ ...base, chigai }).items.chigai!.status, chigai).toBe("missing");
  });

  it("① は チケットの 番号と 設計書の 番号の 両方が 要る", () => {
    for (const bango of [
      "チケット 30と 設計書 2.1の ことです。",
      "チケット30と設計書2.1です。",
      "チケット ３０と 設計書 ２．１の ことです。",
      "AOBA-30と 設計書 2.1の ことです。",
      "チケット #30と 設計書 2-1の ことです。",
    ])
      expect(ok({ ...base, bango }).items.bango!.status, bango).toBe("ok");
    const a = ok({ ...base, bango: "チケット 30の ことです。" }).items.bango!;
    expect(a.status).toBe("missing");
    expect(a.fix).toContain("設計書");
    const b = ok({ ...base, bango: "設計書 2.1の ことです。" }).items.bango!;
    expect(b.status).toBe("missing");
    expect(b.fix).toContain("チケット");
  });

  it("合わない 所を 押した ときは「ちがう 数字は ありません」", () => {
    expect(SEKKEI.awanai.missTicket).toContain("ちがう 数字は ありません");
    expect(SEKKEI.awanai.missDoc).toContain("ちがう 数字は ありません");
    expect(SEKKEI.awanai.missTicket).not.toContain("合って います");
    expect(SEKKEI.awanai.missDoc).not.toContain("合って います");
  });

  it("しめきりは 7月 15日（木）で、チケットの 板と 同じ 文", () => {
    const board = TICKET_BOARDS.find((b) => b.id === "aoba-30")!;
    const date = SEKKEI.ticket.lines.find((l) => l.id === "date")!.text;
    expect(date).toContain("7月 15日（木）");
    const texts = board.issues.find((i) => i.no === board.goal)!.comments.map((c) => c.text);
    expect(texts).toContain(date);
  });
});

/** 打ち合わせで 決めた「希望の 欄」の 形で、コードの 1行と 表の メモの 行が 変わる。 */
describe("決めた 形ごとの コードと 表", () => {
  const fixed = (kata: "nini" | "hitotsu" | "ato") => {
    const v = initialCode(sekkeiLines(kata));
    for (const l of sekkeiLines(kata)) if (l.want) v[l.no] = { ...l.want };
    return v;
  };

  it("表の メモの 行は、決めた 形", () => {
    const memo = (kata: "nini" | "hitotsu" | "ato") =>
      sekkeiItems(kata, "アレルギー").find((i) => i.id === "memo")!;
    expect(memo("nini")).toMatchObject({ label: "メモ", hissu: false, limit: "100文字まで" });
    expect(memo("hitotsu")).toMatchObject({ label: "アレルギー", limit: "20文字まで" });
    expect(memo("ato")).toMatchObject({ label: "希望の 欄", need: "作らない" });
    expect(sekkeiItems("nini", "")).toHaveLength(SEKKEI.shiryo.items.length);
  });

  it("どの 形も、はじめは 合わず、表の とおりに 直すと ○", () => {
    for (const kata of ["nini", "hitotsu", "ato"] as const) {
      const lines = sekkeiLines(kata);
      expect(judgeCode(initialCode(lines), lines).ok, kata).toBe(false);
      expect(judgeCode(fixed(kata), lines).ok, kata).toBe(true);
    }
  });

  it("「作らない」は show を false に しないと ✕（出す 印）", () => {
    const lines = sekkeiLines("ato");
    expect(pullKinds(lines).map((k) => k.id)).toContain("show");
    expect(pullKinds(sekkeiLines("nini")).map((k) => k.id)).not.toContain("show");
    const v = fixed("ato");
    v[7] = { ...v[7]!, show: "true" };
    expect(judgeCode(v, lines)).toMatchObject({ ok: false, wrongKinds: ["show"] });
    expect(
      renderLine(
        lines.find((l) => l.no === 7)!,
        fixed("ato"),
      ),
    ).toContain("show: false");
  });
});
