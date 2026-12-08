import { describe, expect, it } from "vitest";
import talksJson from "../content/talks.json";
import { talksFile } from "../src/content/schema";
import {
  looksJapanese,
  matchedGroups,
  normalizeJa,
  repeatOk,
  writtenGroups,
  writtenOk,
} from "../src/lib/voice-check";
import { FURIGANA } from "../src/lib/furigana-index";
import { validateAppSettings } from "../src/lib/app-settings-rules";

const talks = talksFile.parse(talksJson).talks;
const reception = talks.find((x) => x.id === "reception")!.steps[0]!;
const greet = talks.find((x) => x.id === "hendy")!.steps[0]!;

describe("声の 見かた", () => {
  it("カタカナと 記号を そろえる", () => {
    expect(normalizeJa("ソク、ピセット。")).toBe("そくぴせっと");
  });

  it("受付の あいさつ: 漢字でも かなでも 合格", () => {
    if (reception.kind !== "repeat") throw new Error("repeat のはず");
    const kanji = "私、本日入社するソクピセットと申します。よろしくお願いいたします。";
    const kana = "わたくし ほんじつ にゅうしゃする ソクと もうします よろしく おねがいいたします";
    expect(repeatOk(kanji, reception.check, reception.need)).toBe(true);
    expect(repeatOk(kana, reception.check, reception.need)).toBe(true);
  });

  it("受付の あいさつ: 大事な ことばが 足りないと もう一度", () => {
    if (reception.kind !== "repeat") throw new Error("repeat のはず");
    expect(matchedGroups("よろしくお願いします", reception.check)).toBe(2);
    expect(repeatOk("よろしくお願いします", reception.check, reception.need)).toBe(false);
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
        const said = step.hint.replace(/[「」]/g, "");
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
});
