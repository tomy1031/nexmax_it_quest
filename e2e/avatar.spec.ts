import { expect, test } from "@playwright/test";

test("ステージ選択からアバターづくりスタジオを開き、おすすめ・顔・髪・服・小物を変えて保存できる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          avatar: {
            outfit: "pajama",
            pajama: "#a9cdeb",
            figure: "m",
            skin: "#c68e64",
            hair: "#4a3326",
            hairStyle: "model",
            glasses: false,
            height: 168,
            eyes: "round",
            blush: true,
            accessory: "none",
            bag: true,
            suit: "#2f3a5e",
            shirt: "#f4f6f8",
            tie: "#1f3f7a",
            coat: "#8a8f98",
            pants: "#3a3d44",
          },
          stages: {},
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 3,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: "normal",
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  });

  await page.goto("/stages");
  await page.getByTestId("select-avatar").click();
  await expect(page.getByTestId("avatar-editor")).toBeVisible();

  // いちばん はじめに 男性・女性・どちらもを 選ぶ。選ぶまで ほかの 物は 出ない
  await expect(page.getByTestId("avatar-who-picker")).toBeVisible();
  await expect(page.getByTestId("avatar-done")).toBeHidden();
  await page.screenshot({ path: "e2e-screens/avatar-who.png" });
  await page.getByTestId("avatar-who-m").click();
  await page.getByTestId("avatar-cat-hair").click();
  await expect(page.getByTestId("avatar-hair-buzz")).toBeVisible();
  await expect(page.getByTestId("avatar-hair-twin")).toHaveCount(0);
  await page.getByTestId("avatar-who").click();
  await page.getByTestId("avatar-who-f").click();
  await page.getByTestId("avatar-cat-hair").click();
  await expect(page.getByTestId("avatar-hair-twin")).toBeAttached();
  await expect(page.getByTestId("avatar-hair-buzz")).toHaveCount(0);
  await page.getByTestId("avatar-cat-face").click();
  await expect(page.getByTestId("avatar-tab-beard")).toHaveCount(0);
  await page.getByTestId("avatar-who").click();
  await page.getByTestId("avatar-who-any").click();
  await page.getByTestId("avatar-cat-hair").click();
  await expect(page.getByTestId("avatar-hair-buzz")).toBeAttached();
  await expect(page.getByTestId("avatar-hair-twin")).toBeAttached();
  // 選んだ 物は この 端末の 設定にだけ 置く（アバターの データには 入れない）
  const stored = await page.evaluate(() => ({
    parts: JSON.parse(localStorage.getItem("nexmax-it-quest:settings")!).state.avatarParts,
    game: localStorage.getItem("nexmax-it-quest:game")!.includes("avatarParts"),
  }));
  expect(stored).toEqual({ parts: "any", game: false });
  await page.getByTestId("avatar-cat-presets").click();

  // おすすめコーデ（クロマー風・ITエンジニア・パステル・かえる・パンダ・しば犬）を試して写真に残す
  await page.getByTestId("avatar-preset-krama").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-krama.png" });

  await page.getByTestId("avatar-preset-engineer").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-engineer.png" });

  await page.getByTestId("avatar-preset-pastel").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-pastel.png" });

  await page.getByTestId("avatar-preset-campus").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-campus.png" });

  await page.getByTestId("avatar-preset-frog").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-frog.png" });

  await page.getByTestId("avatar-preset-panda").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-panda.png" });

  await page.getByTestId("avatar-preset-shiba").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "e2e-screens/avatar-preset-shiba.png" });

  await page.getByTestId("avatar-undo").click();

  // 顔タブ: 目・まゆ・鼻・口・ほっぺ・ワンポイント
  await page.getByTestId("avatar-cat-face").click();
  await page.getByTestId("avatar-tab-eyes").click();
  await page.getByTestId("avatar-eyes-sparkle").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/avatar-tab-eyes.png" });
  await page.getByTestId("avatar-tab-eyebrow").click();
  await page.getByTestId("avatar-brow-arch").click();
  await page.getByTestId("avatar-tab-nose").click();
  await page.getByTestId("avatar-nose-triangle").click();
  await page.getByTestId("avatar-tab-mouth").click();
  await page.getByTestId("avatar-mouth-cat").click();
  await page.getByTestId("avatar-tab-cheek").click();
  await page.getByTestId("avatar-cheek-heart").click();
  await page.getByTestId("avatar-tab-faceMark").click();
  await page.getByTestId("avatar-mark-bandaid").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/avatar-tab-face-done.png" });

  // 着ぐるみには 付けられない 小物が あるので、ふだんの 服に 着がえる
  await page.getByTestId("avatar-cat-items").click();
  await expect(page.getByTestId("avatar-tab-neckwear")).toHaveCount(0);
  await page.getByTestId("avatar-cat-outfit").click();
  await page.getByTestId("avatar-outfit-casual").click();

  // 小物タブ: ぼうし・めがね・首もと（クロマー）・かざり
  await page.getByTestId("avatar-cat-items").click();
  await page.getByTestId("avatar-tab-hat").click();
  await page.getByTestId("avatar-hat-beret").click();
  await page.getByTestId("avatar-tab-glasses").click();
  await page.getByTestId("avatar-glasses-visor").click();
  await page.getByTestId("avatar-tab-neckwear").click();
  await page.getByTestId("avatar-neck-krama").click();
  await page.getByTestId("avatar-tab-accessory").click();
  await page.getByTestId("avatar-acc-sprout").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/avatar-tab-items.png" });

  // 決定して保存されることを確かめる
  await page.getByTestId("avatar-done").click();
  await expect(page.getByTestId("avatar-editor")).toBeHidden();

  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem("nexmax-it-quest:game");
    return raw ? JSON.parse(raw).state.avatar : null;
  });
  expect(saved.eyes).toBe("sparkle");
  expect(saved.eyebrow).toBe("arch");
  expect(saved.nose).toBe("triangle");
  expect(saved.mouth).toBe("cat");
  expect(saved.cheek).toBe("heart");
  expect(saved.faceMark).toBe("bandaid");
  expect(saved.hat).toBe("beret");
  expect(saved.glassesStyle).toBe("visor");
  expect(saved.neckwear).toBe("krama");
  expect(saved.accessory).toBe("sprout");
  expect(errors).toEqual([]);
});
