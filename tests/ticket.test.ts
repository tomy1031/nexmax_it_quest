import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/ticket.json";
import talksJson from "../content/talks.json";
import ticketsJson from "../content/tickets.json";
import { kanbanView } from "@/stages/stage2/kanban";
import {
  calcExpr,
  hasBetsuCard,
  judgeTsutaeru,
  judgeWakeru,
  judgeYomu,
  TICKET,
  ticketBaseOf,
  ticketColumn,
  TICKET_SECTIONS,
  tidy,
  wrongRowIds,
} from "@/lib/ticket";
import { judgeTicketComment } from "@/lib/tickets";

/** はじめての チケット（docs/design/20_はじめてのチケット.md）の 判定。画面に よらない 形。 */

describe("チケットから 3つを 書く（judgeYomu）", () => {
  it("チケットの 言葉が 3つとも 入って いれば 合格（かなでも よい）", () => {
    expect(
      judgeYomu({
        nani: "合計の 金額を 直します。",
        doko: "注文の 画面です。",
        itsu: "金曜日まで です。",
      }).ok,
    ).toBe(true);
    expect(judgeYomu({ nani: "ごうけい", doko: "ちゅうもん", itsu: "きんようび" }).ok).toBe(true);
  });
  it("欄が ちがう・空の ときは、その 欄だけ ✕ で、次に 見る 所が 1つ 付く", () => {
    const r = judgeYomu({ nani: "ボタンを 直します。", doko: "注文の 画面", itsu: "" });
    expect(r.ok).toBe(false);
    expect(r.misses.map((m) => m.field)).toEqual(["nani", "itsu"]);
    expect(r.misses[0]!.text).toContain("ちがう");
    // 欄を 入れちがえても ✕
    expect(judgeYomu({ nani: "金曜日", doko: "合計", itsu: "注文" }).misses).toHaveLength(3);
  });
});

describe("原因を さがす（画面と 正しい 結果・電卓）", () => {
  it("ちがう 行は 合計だけ。差は 110円", () => {
    expect(wrongRowIds()).toEqual(["gokei"]);
    const g = TICKET.shop.rows.find((r) => r.id === "gokei")!;
    expect(g.shown - g.right).toBe(110);
    const s = TICKET.shop;
    expect(s.price * s.qty).toBe(s.rows.find((r) => r.id === "shokei")!.right);
  });
  it("電卓の 式を 計算すると、データの result と 同じ。正解の 式だけが 画面の 合計に なる", () => {
    for (const c of TICKET.genin.calcs) expect(calcExpr(c.expr)).toBe(c.result);
    const right = TICKET.genin.calcs.filter((c) => c.result === 1210);
    expect(right).toHaveLength(1);
    expect(right[0]!.correct).toBe(true);
  });
});

describe("見た ことと 考えた ことを 分ける（judgeWakeru）", () => {
  const all = Object.fromEntries(TICKET.wakeru.chips.map((c) => [c.id, c.kind]));
  it("全部 合って いれば 合格。置いて いない 札が あれば まだ", () => {
    expect(judgeWakeru(all).ok).toBe(true);
    expect(judgeWakeru({ c1: "mita" }).ok).toBe(false);
  });
  it("まちがえた 札に 理由が 付く", () => {
    const r = judgeWakeru({ ...all, c2: "mita" });
    expect(r.ok).toBe(false);
    expect(r.misses).toEqual([{ id: "c2", text: TICKET.wakeru.missKangaeta }]);
  });
});

describe("伝える 文（judgeTsutaeru）", () => {
  const MITA = "合計が 1,210円に なります。正しくは 1,100円です。";
  const KANGAETA = "消費税を 2回 計算して いると 思います。";
  it("見た こと（数字 2つ）と 考えた こと（〜と 思います）で 合格", () => {
    expect(judgeTsutaeru(MITA, KANGAETA)).toEqual({ ok: true, mita: null, kangaeta: null });
    // 全角の 数字・読点なし・かな でも よい
    expect(
      judgeTsutaeru(
        "合計が １２１０円です。正しくは 1100円です。",
        "しょうひぜいを 二回 けいさんしていると おもいます。",
      ).ok,
    ).toBe(true);
    expect(judgeTsutaeru(MITA, "消費税を 2回 計算して いるかも しれません。").ok).toBe(true);
  });
  it("見た ことに 数字が 無い・考えが まざる・ていねいで ない ときは ✕（直す ことを 1つ）", () => {
    const T = TICKET.tsutaeru;
    expect(judgeTsutaeru("合計が ちがいます。", KANGAETA).mita).toBe(T.mita.missNumber);
    expect(judgeTsutaeru("合計が 1,210円です。", KANGAETA).mita).toBe(T.mita.missNumber);
    expect(
      judgeTsutaeru("合計が 1,210円です。正しくは 1,100円だと 思います。", KANGAETA).mita,
    ).toBe(T.mita.missOmoi);
    expect(judgeTsutaeru("合計が 1,210円。正しくは 1,100円", KANGAETA).mita).toBe(
      T.mita.missPolite,
    );
  });
  it("考えた ことに 原因が 無い・「思います」で 終わらない ときは ✕", () => {
    const T = TICKET.tsutaeru;
    expect(judgeTsutaeru(MITA, "バグだと 思います。").kangaeta).toBe(T.kangaeta.missCause);
    expect(judgeTsutaeru(MITA, "消費税を 2回 計算して います。").kangaeta).toBe(
      T.kangaeta.missOmoi,
    );
  });
  it("tidy は 全角の 数字と 読点・空白を そろえる", () => {
    expect(tidy("１，２１０ 円")).toBe("1210円");
  });
});

describe("コードと レビュー", () => {
  it("いらない 行は 同じ 計算の 2行。レビューの コメントは コードに ある 行", () => {
    const extra = TICKET.naosu.lines.filter((l) => l.extra);
    expect(extra).toHaveLength(2);
    expect(extra[0]!.code).toBe(extra[1]!.code);
    const nos = TICKET.naosu.lines.map((l) => l.no);
    for (const c of TICKET.review.comments) expect(nos).toContain(c.line);
  });
});

describe("カンバンの 付せん（#31 と、別の バグの #32）", () => {
  it("朝礼の 間は 無い → 受けると To Do → チケットに 書くと Doing → レビューの 返事で Done", () => {
    expect(ticketColumn("t01-chorei", [])).toBeNull();
    expect(ticketColumn("t02-yomu", [])).toBe(0);
    expect(ticketColumn("t03-tashikameru", ["talk:ticket-kakunin"])).toBe(0);
    expect(ticketColumn("t03-tashikameru", ["tickets:ticket"])).toBe(1);
    expect(ticketColumn("t05-betsu", [])).toBe(1);
    expect(ticketColumn("t07-review", ["ticket:review"])).toBe(1);
    expect(ticketColumn("t07-review", ["talk:ticket-rei"])).toBe(2);
  });
  it("別の バグを すぐ 言うと、新しい 付せん #32 が To Do に 足される", () => {
    expect(hasBetsuCard("t05-betsu", [])).toBe(false);
    expect(hasBetsuCard("t05-betsu", ["talk:ticket-betsu"])).toBe(true);
    expect(hasBetsuCard("t06-tsutaeru", [])).toBe(true);
    const v = kanbanView("ticket", "t06-tsutaeru", [])!;
    expect(v.mine).toMatchObject({ no: 31, col: 1 });
    expect(v.more).toEqual([expect.objectContaining({ no: 32, col: 0, label: "bug" })]);
    expect(kanbanView("ticket", "t01-chorei", [])!.mine).toBeNull();
  });
  it("場面から 始めた ときは、その 場面の 前までを 終わった ことに する", () => {
    expect(ticketBaseOf("t01-chorei")).toEqual({
      read: false,
      genin: false,
      betsu: false,
      told: false,
    });
    expect(ticketBaseOf("t05-betsu")).toEqual({
      read: true,
      genin: true,
      betsu: false,
      told: false,
    });
    expect(ticketBaseOf("t07-review").told).toBe(true);
  });
});

describe("台本と データの つながり", () => {
  type B = {
    t: string;
    id?: string;
    mode?: string;
    text?: string;
    options?: { text: string; correct?: boolean; then?: B[] }[];
  };
  const sections = stageJson.sections as { id: string; beats: B[] }[];
  const flat = (beats: B[]): B[] =>
    beats.flatMap((b) => [b, ...(b.options ?? []).flatMap((o) => flat(o.then ?? []))]);
  const all = sections.flatMap((s) => flat(s.beats));

  it("場面の 順は TICKET_SECTIONS と 同じ", () => {
    expect(sections.map((s) => s.id)).toEqual([...TICKET_SECTIONS]);
  });
  it("声の 会話 4つは 全部 ある。キーが 無い ときは 書いて 伝える（選択式に しない）", () => {
    const modes = all.filter((b) => b.t === "panel" && b.id === "talk").map((b) => b.mode);
    expect(modes).toEqual(["ticket-chorei", "ticket-kakunin", "ticket-betsu", "ticket-rei"]);
    for (const id of modes) {
      const talk = talksJson.talks.find((x) => x.id === id) as {
        optional?: boolean;
        write?: unknown;
      };
      expect(talk?.optional).toBe(true);
      expect(talk?.write).toBeTruthy();
    }
  });
  it("チケットの 画面（tickets:ticket）の コメントは、聞いた こと（確認の 画面・金曜日）で 合格", () => {
    const board = ticketsJson.boards.find((b) => b.id === "ticket")!;
    expect(board.goal).toBe(TICKET.issue.no);
    const kw = board.comment!.keywords;
    expect(judgeTicketComment("画面は「注文の 確認」です。金曜日まで です。", kw)).toBe(true);
    expect(judgeTicketComment("分かりました。", kw)).toBe(false);
  });
  it("選ぶ 問題は 3つ（確かめる・別の バグ・レビューの 返事）＋朝礼。まちがいの 選択肢には、はっきりした 判定と 次に する ことが ある", () => {
    const choices = all.filter((b) => b.t === "choice");
    expect(choices).toHaveLength(4);
    for (const c of choices) {
      expect(c.options!.filter((o) => o.correct)).toHaveLength(1);
      for (const o of c.options!.filter((x) => !x.correct)) {
        const v = (o.then ?? []).find((b) => b.t === "verdict");
        expect(v?.text).toMatch(/不正解です。|長いです。/);
        expect(v?.text).toMatch(/しょう。|言います。/);
      }
    }
  });
  it("「報告」「報連相」「タイ」を 学生に 見せない（第4週まで）", () => {
    const text = JSON.stringify([
      stageJson,
      TICKET,
      ticketsJson.boards.find((b) => b.id === "ticket"),
    ]);
    expect(text).not.toMatch(/報告|報連相|ほうこく|ほうれんそう/);
    for (const id of ["ticket-tashikameru", "ticket-sugu"]) expect(id).toBeTruthy();
  });
});
