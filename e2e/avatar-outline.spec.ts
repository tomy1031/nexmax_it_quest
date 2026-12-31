import { expect, test } from "@playwright/test";

test("今までの顔を残し、輪郭を変更・元に戻す・保存できる。おすすめの男女切替は試着前の顔と体を変えない", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "テスト", nickname: "テスト", hasPhoto: false },
          avatar: {
            outfit: "casual",
            casualStyle: "cardigan",
            figure: "f",
            skin: "#f5d5b8",
            hair: "#2e211b",
            hairStyle: "longwave",
            glasses: false,
            height: 165,
            eyes: "jewel",
            eyeColor: "#9b5a26",
            hat: "flowerCrown",
            blush: true,
            bag: false,
            suit: "#2f3a5e",
            shirt: "#f4f6f8",
            tie: "#1f3f7a",
            coat: "#e7d7c3",
            pants: "#3a3d44",
          },
        },
        version: 6,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "normal", textScale: 1 },
        version: 1,
      }),
    );
  });
  const saved = () =>
    page.evaluate(() => {
      const slot = localStorage.getItem("nexmax-it-quest:game");
      return JSON.parse(slot ?? "{}").state.avatar;
    });
  await page.goto("/stages");
  const open = async () => {
    await page.getByTestId("select-avatar").click();
    await expect(page.getByTestId("avatar-editor")).toBeVisible();
  };
  const face = async () => {
    await page.getByTestId("avatar-cat-face").click();
    await page.getByTestId("avatar-tab-faceShape").click();
  };
  const shape = (id: string) => page.getByTestId("avatar-face-shape-" + id);
  await open();
  const before = await saved();
  // 女性を 選ぶと 女性の おすすめだけ。見た目が もう 合って いれば、何も 変えない
  await page.getByTestId("avatar-who-f").click();
  await expect(page.getByTestId("avatar-preset-krama")).toBeVisible();
  await expect(page.getByTestId("avatar-preset-campus")).toHaveCount(0);
  await expect(page.getByTestId("avatar-preset-frog")).toBeVisible();
  expect(await saved()).toEqual(before);
  await page.getByTestId("avatar-who").click();
  await expect(page.getByTestId("avatar-who-f")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("avatar-who-m").click();
  await expect(page.getByTestId("avatar-preset-campus")).toBeVisible();
  await expect(page.getByTestId("avatar-preset-krama")).toHaveCount(0);
  // 男性に すると、体の 形と 髪だけ 変わる。「もどす」で 前の 見た目に もどる
  expect(await saved()).toMatchObject({ figure: "m", hairStyle: "model", eyes: before.eyes });
  await page.getByTestId("avatar-undo").click();
  expect(await saved()).toMatchObject({ figure: before.figure, hairStyle: before.hairStyle });
  await page.screenshot({ path: testInfo.outputPath("male-presets.png") });

  await face();
  await expect(shape("classic")).toHaveAttribute("aria-pressed", "true");
  await shape("oval").click();
  await expect(shape("oval")).toHaveAttribute("aria-pressed", "true");
  expect(await saved()).toMatchObject({
    faceShape: "oval",
    eyes: before.eyes,
    hairStyle: before.hairStyle,
  });
  await page.getByTestId("avatar-undo").click();
  await expect(shape("classic")).toHaveAttribute("aria-pressed", "true");
  await shape("softTaper").click();
  await expect(shape("softTaper")).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: testInfo.outputPath("outline-wide.png") });
  await page.setViewportSize({ width: 1024, height: 650 });
  await expect(shape("softTaper")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath("outline-narrow.png") });
  await page.getByTestId("avatar-done").click();

  await page.reload();
  await open();
  await face();
  await expect(shape("softTaper")).toHaveAttribute("aria-pressed", "true");
  expect(await saved()).toMatchObject({
    faceShape: "softTaper",
    eyes: before.eyes,
    hairStyle: before.hairStyle,
  });
  await page.getByTestId("avatar-cat-presets").click();
  await page.getByTestId("avatar-preset-campus").click();
  expect(await saved()).toMatchObject({ figure: "m", faceShape: "softTaper" });
  await page.getByTestId("avatar-undo").click();
  expect(await saved()).toMatchObject({ figure: "f", faceShape: "softTaper" });
  await page.getByTestId("avatar-done").click();
  // 編集プレビューだけでなく、実際のステージの Player でも同じ顔を使う。
  await page.goto("/stage/stage2?from=s01-tester-start&fast=1");
  await page.waitForFunction(
    () => {
      const face = (window as unknown as { __face?: { three: string; shape: string } }).__face;
      return face?.three === "avatar" && face.shape === "softTaper";
    },
    null,
    { timeout: 120_000 },
  );
  expect(await saved()).toMatchObject({ figure: "f", faceShape: "softTaper" });
  expect(errors).toEqual([]);
});
