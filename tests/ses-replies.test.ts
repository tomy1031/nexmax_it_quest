import { describe, expect, it } from "vitest";
import talksJson from "@content/talks.json";
import { talksFile } from "@/content/schema";
import { sesReplyCue, talkReply } from "@/lib/ses-replies";
import { judgePrRule, judgeTokuiRule } from "@/lib/skillsheet";
import { conflictsWithTask, lacksTalkDetail } from "@/lib/talk-feedback";
import { repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";

/** SES の 2つの ステージの 会話の 判定（点検 A058〜A081）。画面（TalkPanel・TalkWrite）と 同じ 順に 見る。 */
const talks = new Map(talksFile.parse(talksJson).talks.map((x) => [x.id, x] as const));
const NAME = "ソク ピセット";

function judge(id: string, step: number, text: string, write = false, name = NAME, nick = "ピセ") {
  const talk = talks.get(id)!;
  const at = write ? (talk.write!.step ?? 0) : step;
  const src = write ? talk.write! : talk.steps[step]!;
  const exact = judgeWorkplaceReply(id, at, text, name, write, nick);
  if (write)
    return !conflictsWithTask(id, at, text) && (exact ?? repeatOk(text, src.check!, src.need ?? 1));
  if (lacksTalkDetail(id, step, text, false, "")) return false;
  if (exact !== true && conflictsWithTask(id, step, text)) return false;
  return exact ?? repeatOk(text, src.check!, src.need ?? 1);
}

function table(
  cases: { id: string; step: number; write?: boolean }[],
  good: string[],
  bad: string[],
) {
  for (const c of cases) {
    for (const s of good) expect(judge(c.id, c.step, s, c.write), `${c.id} ○ ${s}`).toBe(true);
    for (const s of bad) expect(judge(c.id, c.step, s, c.write), `${c.id} ✕ ${s}`).toBe(false);
  }
}

describe("スキルシートと 面接", () => {
  it("毎日、9時に 来られますか", () => {
    table(
      [{ id: "mensetsu-jikan", step: 0 }],
      [
        "はい。",
        "はい、行けます。",
        "はい、もちろんです。",
        "はい、問題 ありません。",
        "はい、大丈夫です。",
        "はい。毎日、9時の 前に 来ます。",
        "8時45分に 来ます。",
        "はい、来られます。",
        "9時には 来られません。",
        "9時は 難しいです。",
        "いいえ、来られません。",
      ],
      ["わかりません。", "はい、10時に 来ます。", "午後 9時に 来ます。", "ありがとうございます。"],
    );
  });

  it("経験: 作った 物・勉強した ことを「〜ました」「〜て います」で 言う", () => {
    table(
      [
        { id: "mensetsu-renshu-keiken", step: 0 },
        { id: "mensetsu-renshu-keiken", step: 0, write: true },
        { id: "mensetsu-honban", step: 1 },
        { id: "mensetsu-honban", step: 0, write: true },
      ],
      [
        "ホームページを 作りました。",
        "ソフトウェアを 作りました。",
        "大学で 勉強しました。",
        "プロジェクトを しました。",
        "学校で アプリを 作りました。",
        "今、ITを 勉強して います。",
        "Pythonを 習って います。",
        "テストを しました。",
        "経験は ありません。今、勉強して います。",
        "Webサイトを 作った ことが あります。",
      ],
      [
        "ました。",
        "朝ごはんを 食べました。",
        "朝ごはんを 作りました。",
        "ITです。",
        "勉強を やめました。",
        "アプリを 作りませんでした。",
        "お願いします。",
      ],
    );
  });

  it("困った とき: 先輩に 言う・自分で 探す も よい", () => {
    table(
      [
        { id: "mensetsu-renshu-komatta", step: 0 },
        { id: "mensetsu-renshu-komatta", step: 0, write: true },
        { id: "mensetsu-honban", step: 2 },
      ],
      [
        "先輩に 言います。",
        "奥田さんに 話します。",
        "グーグルで 探します。",
        "インターネットで さがします。",
        "まず 自分で 調べます。",
        "先輩に 聞きます。",
        "先輩に 相談します。",
        "担当者に 確認します。",
        "先輩に 話す。",
        "先輩には 聞かず、担当者に 確認します。",
      ],
      [
        "先輩に 言いません。",
        "奥田さんに 話しません。",
        "だれにも 聞きません。",
        "先輩には 聞かずに 勝手に 進めます。",
        "音楽を 聞きます。",
        "がんばります。",
        "ほかの 仕事を 探します。",
      ],
    );
  });

  it("自己紹介: 自分の 名前（本名・ニックネーム）と「よろしく」", () => {
    const cases = [
      { id: "mensetsu-renshu", step: 0 },
      { id: "mensetsu-renshu", step: 0, write: true },
      { id: "mensetsu-honban", step: 0 },
    ];
    table(
      cases,
      [
        "ソク ピセットと 申します。よろしく お願いします。",
        "ソクと 申します。カンボジアから 来ました。よろしく お願いします。",
        "はじめまして。ピセットです。よろしく お願いします。",
        "私の 名前は ソク ピセットです。よろしく お願いします。",
        "私は ソクです。どうぞ よろしく お願いします。",
        "ピセです。よろしく お願いします。",
        "ソクと 言います。よろしく お願いします。",
        "こんにちは、ソクです。学生です。よろしく お願いします。",
      ],
      [
        "こんにちは。学生です。よろしく お願いします。",
        "です。よろしく。",
        "ソクと 申します。",
        "木村です。よろしく お願いします。",
        "よろしく お願いします。",
      ],
    );
    const talk = talks.get("mensetsu-renshu")!;
    expect(sesReplyCue(talk, 0, "学生です。よろしく お願いします。", [NAME])).toContain("名前も");
    // 名前を 登録して いない・ローマ字だけの 人を 落とさない
    expect(judge("mensetsu-renshu", 0, "ミナです。よろしく お願いします。", false, "", "")).toBe(
      true,
    );
    for (const s of [
      "ソクと 申します。よろしく お願いします。",
      "Sokです。よろしく お願いします。",
    ])
      expect(judge("mensetsu-renshu", 0, s, false, "Sok Piseth", ""), s).toBe(true);
    expect(
      judge("mensetsu-renshu", 0, "学生です。よろしく お願いします。", false, "Sok Piseth", ""),
    ).toBe(false);
  });

  it("キーが 無い 人にも、書く 形が ある（電車が 遅れた とき）", () => {
    for (const id of ["ses-risa-greet", "jikan-kakunin", "mensetsu-jikan", "mensetsu-shitsumon"])
      expect(talks.get(id)!.write, id).toBeTruthy();
    table(
      [
        { id: "jikan-kakunin", step: 1, write: true },
        { id: "mensetsu-jikan", step: 1, write: true },
      ],
      ["すぐ、電話で 連絡します。", "りささんに 電話します。", "れんらくします。"],
      ["連絡しません。", "電話は しません。", "がんばります。", "9時45分です。"],
    );
  });

  it("学生の 質問に、木村さんが 答える", () => {
    const talk = talks.get("mensetsu-shitsumon")!;
    for (const [q, a] of [
      ["どの 言語を 使いますか。", "JavaScript"],
      ["チームは 何人ですか。", "5人"],
      ["どんな 仕事を しますか。", "新しい 機能"],
      ["仕事は 何時からですか。", "9時"],
    ] as const) {
      expect(judge("mensetsu-shitsumon", 0, q), q).toBe(true);
      expect(judge("mensetsu-shitsumon", 0, q, true), q).toBe(true);
      expect(talkReply(talk, q), q).toContain(a);
    }
    expect(talkReply(talk, "休みは いつですか。")).toBe(talk.closing);
    for (const bad of ["ですか。", "質問は ありません。", "教えて ください。"])
      expect(judge("mensetsu-shitsumon", 0, bad, true), bad).toBe(false);
  });

  it("得意な こと: 上手も よい。打ち消しと「〜」の 残りは ✕", () => {
    for (const s of [
      "プログラミングが 上手です。",
      "テストが 得意です。",
      "日本語が じょうずです。",
      "調べる ことが 好きです。",
      "デザインが できます。",
    ])
      expect(judgeTokuiRule(s), s).toBe(true);
    for (const s of [
      "〜が 得意です。",
      "テストは 得意では ありません。",
      "日本語は 上手じゃないです。",
      "料理は 好きでは ありません。",
      "得意です",
    ])
      expect(judgeTokuiRule(s), s).toBe(false);
  });

  it("自己PR: 「私は 〜ます。」の 形なら、決まった ことばが 無くても よい", () => {
    for (const s of [
      "私は 日本語を 話します。",
      "私は 毎日 プログラミングを します。",
      "私は 新しい ことを 覚えます。",
      "私は チームで 働きます。",
      "わたしは 毎日 本を 読みます。",
      "私は まじめです。",
      "私は 遅刻しません。",
      "私は アプリを 作りました。",
      "分からない ことは すぐ 聞きます。",
      "私は テストが 得意です。",
    ])
      expect(judgePrRule([s], "one"), s).toBe(true);
    for (const s of [
      "私は 〜ます。",
      "私は 学生です。",
      "私は 日本語を 話しません。",
      "私は テストが 得意では ありません。",
      "私は 日本語を 話す",
      "先生に 質問が あります。",
      "私は ソクです。",
    ])
      expect(judgePrRule([s], "one"), s).toBe(false);
  });
});

describe("はじめての 日", () => {
  it("受付: 会社の 名前と 自分の 名前", () => {
    table(
      [{ id: "nyukan-uketsuke", step: 0 }],
      [
        "おはよう ございます。ネクストメイクの ソクと 申します。",
        "ネクストメイクの ソクです。",
        "ネクストメイクの ピセットと 言います。",
        "ネクストメイクから 来ました。ソクです。",
        "おはようございます。ネクストメイクの ソク ピセットです。",
        "NextMakeの ソクです。",
        "ピセです。ネクストメイクから 来ました。",
        "ネクストメイクの ソクともうします。よろしく お願いします。",
      ],
      [
        "ネクストメイクです。",
        "ソクと 申します。",
        "ネクストメイクの 木村です。",
        "おはよう ございます。",
        "ネクストメイクでは ありません。ソクです。",
      ],
    );
    const talk = talks.get("nyukan-uketsuke")!;
    expect(sesReplyCue(talk, 0, "ネクストメイクです。", [NAME])).toContain("自分の 名前も");
    expect(sesReplyCue(talk, 0, "ソクです。", [NAME])).toBeNull();
    table(
      [{ id: "nyukan-uketsuke", step: 0, write: true }],
      [
        "ネクストメイクの ソクです。木村さんと 約束が あります。",
        "ネクストメイクの ピセットと 申します。木村さんと お約束です。",
      ],
      [
        "ネクストメイクです。木村さんと 約束が あります。",
        "ネクストメイクの ソクです。",
        "ソクです。",
        "ネクストメイクの ソクです。木村さんと 約束は ありません。",
      ],
    );
    expect(judge("nyukan-uketsuke", 1, "システムの 木村さんです。")).toBe(true);
    expect(judge("nyukan-uketsuke", 1, "木村さんと 約束は ありません。")).toBe(false);
  });

  it("明日 着く 時間: 8時〜8時55分・9時の 前・15分 前", () => {
    table(
      [
        { id: "neon-kaeri", step: 0 },
        { id: "neon-kaeri", step: 0, write: true },
      ],
      [
        "8時45分に 来ます。",
        "8時40分に 来ます。",
        "8時半に 来ます。",
        "8:45です。",
        "八時四十五分に 来ます。",
        "はちじよんじゅうごふんに 来ます。",
        "9時の 前に 来ます。",
        "9時の 15分 前に 来ます。",
        "15分 前に 来ます。",
        "9時からですから、8時50分に 着きます。",
        "今日と 同じ 時間に 来ます。",
        "朝 8時50分ごろ 来ます。",
        "9時までに 来ます。",
      ],
      [
        "9時に 来ます。",
        "10時に 来ます。",
        "9時15分に 来ます。",
        "午後 8時45分に 来ます。",
        "20時45分に 来ます。",
        "8時45分には 来ません。",
        "9時の 前に 来ません。",
        "明日 来ます。",
        "15分 遅れます。",
        "9時の 15分 後に 来ます。",
      ],
    );
    const talk = talks.get("neon-kaeri")!;
    expect(sesReplyCue(talk, 0, "9時に 来ます。", [NAME])).toContain("始まる 時間");
    expect(sesReplyCue(talk, 0, "10時に 来ます。", [NAME])).toBeNull();
    // まちがえても、答え（8時45分）を すぐ 見せない
    expect(talk.steps[0]!.retry).not.toContain("45");
    expect(talk.write!.retry).not.toContain("45");
  });

  it("今日 読む 所を 聞く", () => {
    table(
      [
        { id: "shiryo-kiku", step: 0 },
        { id: "shiryo-kiku", step: 0, write: true },
      ],
      [
        "今日は、どこを 読みますか。",
        "どの ページを 読みますか。",
        "どこから 読めば いいですか。",
        "何ページを 読みますか。",
        "どこを 読むか 教えて ください。",
        "どの 資料を 読めば いいですか。",
        "何を 読みますか。",
      ],
      ["資料が 多いです。", "どこも 読みません。", "どこですか。", "3ページを 読みます。"],
    );
  });
});
