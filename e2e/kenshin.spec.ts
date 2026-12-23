import { expect, test } from "@playwright/test";
import { runLife, startStage, stuckTell, voiceTell } from "./life-common";

/** 健康診断（docs/design/25_生活のステージ2.md。content/stages/kenshin.json）を 通す。 */

test("健康診断を 最初から 最後まで（キーが 無い 人の 道・1回ずつ まちがえる）", async ({
  page,
}) => {
  test.setTimeout(33 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/kenshin?fast=1");
  const r = await runLife(page, {
    id: "kenshin",
    tell: {
      ng: {
        yobikake: "すみません。",
        shita: "朝ごはんを 食べて しまいました。",
        itsu: "パンです。",
        dou: "わかりません。",
      },
      ok: { itsu: "7時に パンを 食べました。", dou: "どう したら いいですか。" },
    },
    extra: {
      "click:oshirase": ["word-kenkoushindan"],
      "click:st-1": ["why-kenshin-jun", "why-kenshin-asa", "word-shincho", "word-kensa"],
      "click:kekka": ["word-ketsuatsu"],
    },
    // 番号の 順を まちがえると「不正解」と、次に する ことが 出て、また 選べる
    wrong: { "click:st-3": "click:st-2", "click:st-2": "click:st-4" },
    lines: {
      "この 紙を、よく": "risa",
      "カレーと 水": "fridge",
      "回る 順番": "reception",
      "体重を はかりました": "st1",
      "大きく 息を": "st3",
      "うでを 出して": "st2",
      "体の 悪い 所": "st4",
    },
  });
  expect(r.panels).toEqual([
    "seikatsu:kenshin:oshirase",
    "seikatsu:kenshin:yoru",
    "tsutaeru:kenshin-asagohan",
    "listening-lines:kenshin-annai",
    "seikatsu:kenshin:kekka",
    "certificate",
  ]);
  expect(r.tips).toEqual(["kenshin-kaisha", "kenshin-shojiki", "kekka-kimari"]);
  expect(r.verdicts.filter((v) => v.includes("3番の あと"))).toHaveLength(1);
  expect(r.choices).toBe(1);
  expect(errors).toEqual([]);
});

test("受付で 言う ことを 声で 言う・3回 伝わらない ときは 見本を 見て 進める", async ({ page }) => {
  await startStage(page, "/stage/kenshin?fast=1");
  await voiceTell(page, "kenshin-asagohan", {
    ng: "すみません。朝ごはんを食べてしまいました。",
    ok: "すみません。朝ごはんを食べてしまいました。7時にパンを食べました。どうしたらいいですか。",
  });
  await stuckTell(page, "kenshin-asagohan", {
    yobikake: "はい",
    shita: "はい",
    itsu: "はい",
    dou: "はい",
  });
});
