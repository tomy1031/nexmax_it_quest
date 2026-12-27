import { describe, expect, it } from "vitest";
import talksJson from "../content/talks.json";
import { talksFile } from "../src/content/schema";
import {
  looksJapanese,
  normalizeJa,
  repeatOk,
  writtenGroups,
  writtenOk,
} from "../src/lib/voice-check";
import { FURIGANA } from "../src/lib/furigana-index";
import { judgeWorkplaceReply } from "../src/lib/workplace-replies";
import { validateAppSettings } from "../src/lib/app-settings-rules";

const talks = talksFile.parse(talksJson).talks;
const greet = talks.find((x) => x.id === "hendy")!.steps[0]!;

/** 見本の「〜」に 入れる 言葉（話の id ごと）。 */
const BLANKS: Record<string, string> = { "test-nanide": "スマホ" };

describe("声の 見かた", () => {
  it("カタカナと 記号を そろえる", () => {
    expect(normalizeJa("ソク、ピセット。")).toBe("そくぴせっと");
  });

  it("受付の あいさつ: 漢字でも かなでも 合格", () => {
    const kanji = "私、本日入社するソクピセットと申します。よろしくお願いいたします。";
    const kana = "わたくし ほんじつ にゅうしゃする ソクと もうします よろしく おねがいいたします";
    expect(judgeWorkplaceReply("reception", 0, kanji, "ソク ピセット")).toBe(true);
    expect(judgeWorkplaceReply("reception", 0, kana, "ソク")).toBe(true);
  });

  it("受付の あいさつ: 名前や用件が足りないともう一度", () => {
    expect(judgeWorkplaceReply("reception", 0, "よろしくお願いします", "ソク")).toBe(false);
    expect(judgeWorkplaceReply("reception", 0, "本日入社します。", "ソク")).toBe(false);
    expect(judgeWorkplaceReply("reception", 0, "ソクです。", "ソク")).toBe(false);
  });

  it("おはようございます", () => {
    if (greet.kind !== "repeat") throw new Error("repeat のはず");
    expect(repeatOk("おはようございます！", greet.check, greet.need)).toBe(true);
    expect(repeatOk("こんにちは", greet.check, greet.need)).toBe(false);
  });

  it("見本の 文（hint）を そのまま 言えば 合格（見本に 分かち書きの 空白を 入れても 変わらない）", () => {
    for (const talk of talks) {
      for (const step of talk.steps) {
        if (step.kind !== "answer" || !step.check || /[%（]/.test(step.hint)) continue;
        // 見本が「〜」の 空いた 形の ときは、空いた 所に 言葉を 入れて 言う
        const said = step.hint
          .replace(/[「」]/g, "")
          .replace("〜", BLANKS[talk.id] ?? "〜")
          .replace("〇曜日", "木曜日")
          .replace("〇曜日", "金曜日");
        expect(repeatOk(said, step.check, step.need ?? 1), `${talk.id}: ${step.hint}`).toBe(true);
        expect(repeatOk(said.replace(/\s/g, ""), step.check, step.need ?? 1)).toBe(true);
      }
    }
  });

  it("日本語で 答えているか", () => {
    expect(looksJapanese("ソクです")).toBe(true);
    expect(looksJapanese("hello")).toBe(false);
    expect(looksJapanese("")).toBe(false);
  });
});

describe("管理者の 設定の 決まり", () => {
  it("名前と ひらがなの 読み", () => {
    expect(validateAppSettings({ teacherName: "冨永", teacherReading: "とみなが" })).toBeNull();
    expect(validateAppSettings({ teacherName: "", teacherReading: "とみなが" })).toBe(
      "teacherName",
    );
    expect(validateAppSettings({ teacherName: "冨永", teacherReading: "トミナガ" })).toBe(
      "teacherReading",
    );
    expect(validateAppSettings({ teacherName: "<b>", teacherReading: "とみなが" })).toBe(
      "teacherName",
    );
  });
});

describe("書いた 文を 声で 言う（朝礼の 報告）", () => {
  const must = [["昨日", "きのう"]];
  const written = writtenGroups("昨日は テストで バグを 見つけました。", FURIGANA);

  it("書いた 文から、漢字は 読みも 入れた ことばの 組を 作る", () => {
    expect(written).toContainEqual(["昨日", "きのう"]);
    expect(written).toContainEqual(["テスト"]);
    expect(written).toContainEqual(["バグ"]);
  });

  it("漢字でも かなでも、書いた とおりに 言えば 合格", () => {
    expect(writtenOk("昨日はテストでバグを見つけました", written, must)).toBe(true);
    expect(writtenOk("きのうは てすとで ばぐを みつけました", written, must)).toBe(true);
  });

  it("一字一句 同じで なくても、半分 言えれば 合格", () => {
    expect(writtenOk("昨日はテストをしました", written, must)).toBe(true);
  });

  it("「昨日」が 無い・ちがう 文を 言うと 不合格", () => {
    expect(writtenOk("今日はAobaのサイトを調べます", written, must)).toBe(false);
    expect(writtenOk("昨日は", written, must)).toBe(false);
  });

  it("書いた 文の「ヘンディ」が「ヘンリー」と 聞きとられても 合格", () => {
    const withHendy = writtenGroups("昨日は ヘンディさんと 話しました。", FURIGANA);
    expect(writtenOk("きのうは ヘンリーさんと", withHendy, must)).toBe(true);
  });
});

describe("「ヘンディ」の 聞きとり 揺れ（ヘンリーなど）", () => {
  const byId = (id: string) => talks.find((x) => x.id === id)!;

  it("先輩と ランチ（lunch-eat）: ヘンリー・Henry 等でも 合格し、語が 足りないと 不合格", () => {
    const step = byId("lunch-eat").steps[3]!;
    if (step.kind !== "repeat") throw new Error("repeat のはず");
    for (const heard of [
      "ヘンディさんの料理はおいしいですか",
      "ヘンリーさんの料理はおいしいですか",
      "ヘンリさんの料理はおいしいですか",
      "Henryさんの料理はおいしいですか",
      "ヘンデさんの料理は美味しいですか",
      "ハンディさんの料理はおいしいですか",
      "エンディさんの料理はおいしいですか",
    ]) {
      expect(repeatOk(heard, step.check, step.need), heard).toBe(true);
    }
    expect(repeatOk("おいしいですか", step.check, step.need)).toBe(false);
    expect(repeatOk("ヘンリーさん", step.check, step.need)).toBe(false);
  });

  it("先輩と ランチ（上級）・飲み会（lunch-adv-eat / nomikai-chat）: ヘンリー等でも 合格", () => {
    for (const id of ["lunch-adv-eat", "nomikai-chat"]) {
      const step = byId(id).steps[2]!;
      if (step.kind !== "repeat") throw new Error("repeat のはず");
      for (const heard of [
        "ヘンディさんは何が好きですか",
        "ヘンリーさんは何が好きですか",
        "ヘンリさんは何がすきですか",
        "Henryさんは何が好きですか",
        "ヘンティさんは何が好きですか",
      ]) {
        expect(repeatOk(heard, step.check, step.need), `${id}: ${heard}`).toBe(true);
      }
      expect(repeatOk("何が好きですか", step.check, step.need)).toBe(false);
      expect(repeatOk("ヘンリーさん", step.check, step.need)).toBe(false);
    }
  });
});
