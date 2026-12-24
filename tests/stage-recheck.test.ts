import { describe, expect, it } from "vitest";
import mails from "@content/mails.json";
import reports from "@content/reports.json";
import security from "@content/security.json";
import talks from "@content/talks.json";
import type { MailField, ShitsumonField, Talk } from "@/content/schema";
import { DENGON_CALLS, judgeCallTurn } from "@/lib/denwa-call";
import { idoUnsure } from "@/lib/ido";
import { judgeMailField } from "@/lib/mail";
import { MY_PULLS, judgeReply } from "@/lib/my-pulls";
import { judgeRenrakuField, renrakuItem } from "@/lib/renraku";
import { delayReportCheck, sickReportCheck } from "@/lib/report-check";
import { judgeReason } from "@/lib/seiri";
import { boundWrong, judgeShitsumonField } from "@/lib/shitsumon";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { judgeTicketComment, TICKET_BOARDS } from "@/lib/tickets";
import { repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";
import { judgeWrapOne } from "@/lib/wrap-report";

/**
 * 点検の 指摘を もう一度 確かめて 直した 判定（2026-12-23）。正しい 言いかえを 通し、
 * 意味が 反対の 文を 止める（docs/design/22_会話の判定と任意練習.md）。
 */
const talkOf = (id: string) => (talks.talks as Talk[]).find((x) => x.id === id)!;
function said(id: string, step: number, text: string): boolean {
  const s = talkOf(id).steps[step]!;
  const v = judgeWorkplaceReply(id, step, text, "ソピア");
  if (v !== true && conflictsWithTask(id, step, text)) return false;
  return v ?? repeatOk(text, s.check!, s.need ?? s.check!.length);
}
function wrote(id: string, text: string): boolean {
  const w = talkOf(id).write!;
  if (conflictsWithTask(id, 0, text)) return false;
  return judgeWorkplaceReply(id, 0, text, "ソピア", true) ?? repeatOk(text, w.check, w.need);
}

describe("話す・書く 答え", () => {
  it.each<[string, number, string]>([
    ["yukyu-sodan", 0, "来月、休んでも いいですか。"],
    ["yukyu-sodan", 1, "木曜日と 金曜日です。2日です。"],
    ["gomi-denchi", 0, "電池を ここに 捨てても いいですか。"],
    ["gomi-denchi", 0, "電池を 捨てたいです。"],
    ["kusuri-ask", 0, "風邪だと 思います。"],
    ["byoin-shinsatsu", 0, "熱です。"],
    ["byoin-shinsatsu", 1, "月曜日からです。"],
    ["super-register", 1, "エコバッグが あります。"],
    ["nomikai-okane", 0, "いくらですか。"],
    ["nomikai-adv-lastorder", 0, "いりません。"],
    ["toritsugi-shosho", 0, "ヘンディですね。少々 お待ち ください。"],
    ["shiryo-kiku", 0, "どこを 見れば いいですか。"],
    ["kyoto-shumatsu", 0, "京都へ 行きました。また 行きたいです。"],
  ])("通る: %s %i %s", (id, step, text) => expect(said(id, step, text)).toBe(true));

  it.each<[string, number, string]>([
    ["yukyu-sodan", 0, "来月は 休みません。"],
    ["yukyu-sodan", 1, "木曜日と 金曜日です。3日です。"],
    ["gomi-denchi", 0, "電池は もう 捨てました。"],
    ["kusuri-ask", 0, "風邪じゃ ないです。"],
    ["toritsugi-shosho", 0, "ヘンディさんですね。少々 お待ちください。"],
    ["toritsugi-shosho", 0, "待ちません。"],
    ["shiryo-kiku", 0, "どこも 読んで いません。"],
    ["kyoto-shumatsu", 0, "京都へ 行きたいです。"],
    ["gate-kotowaru", 0, "受付で 聞かないで ください。"],
    ["sec-hokoku", 0, "怪しい メールは 来て いません。"],
    ["ginko-ask", 0, "口座を 解約したいです。"],
    ["super-ask", 0, "卵を 探して いません。"],
    ["yakusho-ask", 0, "住民票を ください。"],
  ])("通らない: %s %i %s", (id, step, text) => expect(said(id, step, text)).toBe(false));

  it("書いて 伝える: 「。」が 無くても、言い方が ちがっても 通る", () => {
    expect(wrote("ginko-ask", "口座を作りたいです サインでもいいですか")).toBe(true);
    expect(wrote("ginko-ask", "口座を作りたいです サインはしません")).toBe(false);
    expect(wrote("toritsugi-seki", "ヘンディは今いませんから、あとで電話します。")).toBe(true);
    expect(wrote("toritsugi-seki", "ヘンディさんは今いませんから、あとで電話します。")).toBe(false);
    const day = "来月の 木曜日と 金曜日、休みたいです。";
    expect(wrote("yukyu-sodan", `${day}仕事は ヘンディさんに 頼みます。`)).toBe(true);
    expect(wrote("yukyu-sodan", `わたしは ${day}`)).toBe(false);
  });
});

describe("報告・コメント・メール", () => {
  it("本番の コメント: まだ 押せない 文は 通さない", () => {
    const c = TICKET_BOARDS.find((b) => b.id === "shogai")!.comment!;
    const ok = (x: string) => judgeTicketComment(x, c.keywords, c.reject);
    expect(ok("本番で 確認しました。押せない 問題は 直って います。")).toBe(true);
    expect(ok("本番で 確認しました。押せました。")).toBe(true);
    expect(ok("本番で 確認しました。押せません。")).toBe(false);
    expect(ok("本番で 確認しました。押せないです。")).toBe(false);
    expect(ok("本番で 確認しました。大丈夫では ありません。")).toBe(false);
  });
  it("依頼の コメント: 時間が ちがう 文は 通さない", () => {
    const c = TICKET_BOARDS.find((b) => b.id === "irai")!.comment!;
    const at = (x: string) =>
      judgeTicketComment(
        `右上に、ボタンを 足します。明日の ${x}までです。これで よろしいですか。`,
        c.keywords,
        c.reject,
      );
    for (const x of ["3時", "三時", "15時"]) expect(at(x), x).toBe(true);
    for (const x of ["13時", "午前3時", "5時"]) expect(at(x), x).toBe(false);
  });
  it("レビューの 理由: 決めた 理由は「〜から」「〜ので」「〜ため」の 形なら 理由", () => {
    const checks = MY_PULLS[0]!.comments[1]!.checks;
    expect(judgeReply("長いと、お客さまが 途中で やめるからです。", checks).passed).toBe(true);
    expect(judgeReply("お客さまが 困るので、任意です。", checks).passed).toBe(true);
    expect(judgeReply("お客さまの ためです。", checks).passed).toBe(true);
    // 理由の 形に なって いない 文は 通さない
    expect(judgeReply("長いと、お客さまが やめます。", checks).passed).toBe(false);
  });
  it("会社の 電話の 終わり: 「ヘンディに 伝えます」だけでも よい", () => {
    const you = DENGON_CALLS[0]!.turns.filter((x) => x.you).at(-1)!.you!;
    expect(judgeCallTurn("はい、ヘンディに 伝えます。", you).ok).toBe(true);
    expect(judgeCallTurn("はい、ヘンディさんに 伝えます。", you).ok).toBe(false);
    expect(judgeCallTurn("伝えません。", you).ok).toBe(false);
  });
  it("おわびの メール: まだ 直して いない 文は 通さない", () => {
    const f = mails.mails
      .find((m) => m.id === "shogai-owabi")!
      .fields.find((x) => x.id === "hokoku") as unknown as MailField;
    expect(judgeMailField("予約の ボタンを 直しました。", f)).toBe("ok");
    expect(judgeMailField("予約の ボタンは 明日 直します。", f)).toBe("missing");
  });
  it("ミーティングの 報告: しなかった 文は 通さない", () => {
    const one = reports.reports.find((x) => x.id === "stage3-meeting")!.one!;
    const ok = (x: string) => judgeWrapOne(x, one.keywords, one.need);
    expect(ok("山本社長と ミーティングを しました。")).toBe(true);
    expect(ok("山本社長と ミーティングを しませんでした。")).toBe(false);
  });
  it("おくれる 連絡・休む 連絡", () => {
    expect(delayReportCheck("すみません、9時15分に 行きます。")).toBe("ok");
    expect(delayReportCheck("すみません、15分 おそく なりません。")).toBe("late");
    expect(sickReportCheck("すみません。熱が あるので、休みを ください。")).toBe("ok");
  });
});

describe("理由・約束・知らせる 文", () => {
  it("設計書の 数字: 数字が 先でも 向きを 見る", () => {
    const b = [
      { label: ["チケット"], wrong: ["8"], fix: "反対" },
      { label: ["設計書"], wrong: ["10"], fix: "反対" },
    ];
    expect(boundWrong("10人は チケット、8人は 設計書です。", b)).toBeNull();
    expect(boundWrong("8人は チケット、10人は 設計書です。", b)).not.toBeNull();
    expect(boundWrong("チケットは 8人、設計書は 10人です。", b)).not.toBeNull();
    expect(boundWrong("チケットの 人数は 10人で、設計書は 8人です。", b)).toBeNull();
  });
  it("必ず 要る 理由: 「8月から」の「から」は 理由では ない", () => {
    expect(judgeReason("仕事は 8月から 働きます。", "jobs")).toBe(false);
    expect(judgeReason("だれでも 応募できるから、条件は 要りません。", "cond")).toBe(false);
    expect(judgeReason("条件が 分からないと、応募できるか 分からないから。", "cond")).toBe(true);
  });
  it("安全の 約束: 反対の 約束は 通さない", () => {
    const one = security.promise.field as ShitsumonField;
    const two = security.security2.promise.field as ShitsumonField;
    const st = (x: string, f: ShitsumonField) => judgeShitsumonField(x, f).status;
    expect(st("怪しい リンクは 押しません。", one)).toBe("ok");
    expect(st("紙は 机の 上に 置きません。", one)).toBe("ok");
    expect(st("怪しい メールの リンクを 押します。", one)).toBe("missing");
    expect(st("ロックを しません。", one)).toBe("missing");
    expect(st("怪しい メールを 見つけたら、すぐ 報告します。", two)).toBe("ok");
    expect(st("先輩に 話しません。", two)).toBe("missing");
  });
  it("みんなに 知らせる 文・宛先の 報告", () => {
    const f = renrakuItem("ayashii-mail").post!.fields[2]!;
    expect(judgeRenrakuField("パスワードを 入れないで ください。", f).status).toBe("ok");
    expect(judgeRenrakuField("気を つけて ください。", f).status).toBe("missing");
    const nani = renrakuItem("atesaki").tell.fields.find((x) => x.id === "nani")!;
    expect(judgeRenrakuField("読み方が 同じ 人が います。", nani).status).not.toBe("missing");
    expect(judgeRenrakuField("同じ 名前の 人は いません。", nani).status).toBe("missing");
  });
  it("「どこが いいか 分かりません」は、場所を 出して もう一度 選んで もらう", () => {
    expect(idoUnsure("どこが いいか 分かりません。")).toBe(true);
    expect(idoUnsure("天守閣が 見たいです。")).toBe(false);
  });
});
