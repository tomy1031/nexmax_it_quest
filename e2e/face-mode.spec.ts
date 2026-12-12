import { expect, test, type Page } from "@playwright/test";

/**
 * 自分の 顔（tomy さん 2026-12-10「自分のキャラクターの顔はデフォルトはアバターの顔、設定で写真の顔にもできます。」）。
 * 写真は テストの 中で キャンバスに 描いた 絵（実在の 人の 写真は 使わない）を、端末の 保存（IndexedDB）に 入れる。
 * 前から 写真が ある 人も はじめは アバターの 顔 → 設定で 写真の 顔 → 3D・修了証が 写真 → 写真を 消すと アバターに もどる。
 */

const SHOTS = "e2e-screens";

async function setup(page: Page, quality: "normal" | "low", shot: "big" | "body" = "big") {
  await page.goto("/");
  await page.evaluate(
    async ([quality, shot]) => {
      const at = "2027-04-01T09:00:00.000Z";
      // 版5 の 保存（顔の 選び方が まだ 無い）。写真は もう ある
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: true },
            stages: { stage1: { cleared: true, clearedAt: at } },
            words: {},
            whys: [],
            inventory: [],
            icocaBalance: 0,
            memo: "",
            tipsSeen: [],
            reportText: "",
          },
          version: 5,
        }),
      );
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          state: {
            sound: false,
            furigana: true,
            quality,
            textScale: 1,
            geminiKey: "",
            geminiOk: false,
          },
          version: 1,
        }),
      );
      // にせの 顔写真（キャンバスに 描いた 絵）
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const g = c.getContext("2d")!;
      const bg = g.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0, "#9fd3f2");
      bg.addColorStop(1, "#d8efe0");
      g.fillStyle = bg;
      g.fillRect(0, 0, 512, 512);
      // big = 顔が 大きく 写った 写真、body = 上半身まで 写った 写真（顔は 上の 方に 小さく）
      const [hx, hy, k] = shot === "big" ? [256, 250, 1] : [256, 175, 0.5];
      const E = (x: number, y: number, rx: number, ry: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(hx + x * k, hy + y * k, rx * k, ry * k, 0, 0, Math.PI * 2);
        g.fill();
      };
      if (shot === "body") {
        E(0, 520, 330, 300, "#3f6fc4"); // 上着
        E(0, 330, 70, 80, "#f2f2f2"); // シャツ
        E(0, 200, 55, 70, "#d9a37c"); // 首
      } else {
        g.fillStyle = "#f2f2f2"; // 服
        g.fillRect(96, 440, 320, 80);
      }
      E(0, -20, 170, 175, "#2b2220"); // 髪
      E(0, 30, 135, 160, "#d9a37c"); // 顔
      E(0, -100, 150, 70, "#2b2220"); // 前髪
      E(-51, 12, 12, 16, "#2a1c18"); // 目
      E(51, 12, 12, 16, "#2a1c18");
      E(-80, 60, 22, 12, "rgba(240,120,120,0.35)"); // ほお
      E(80, 60, 22, 12, "rgba(240,120,120,0.35)");
      g.strokeStyle = "#a2504a"; // 口
      g.lineWidth = 8 * k;
      g.lineCap = "round";
      g.beginPath();
      g.arc(hx, hy + 80 * k, 40 * k, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("nexmax-it-quest", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("blobs");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction("blobs", "readwrite");
          tx.objectStore("blobs").put(blob, "face-photo");
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    [quality, shot] as const,
  );
}

const threeFace = (page: Page) =>
  page.evaluate(() => (window as unknown as { __face?: { three?: string } }).__face?.three ?? null);

async function townFace(page: Page, want: "photo" | "avatar") {
  await page.goto("/stages");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));
  // はじめは 大阪の 球体マップ。3D アバターは エリアに 入った ステージ選択画面の 左下に 立つ
  await page.getByTestId("area-tab-onboarding").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await expect.poll(() => threeFace(page), { timeout: 20000 }).toBe(want);
  await page.waitForTimeout(1500);
}

/** ステージ選択画面の 左下に 立つ 自分（アバター）の まわりを 大きく 写す。 */
async function shootMe(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.screenshot({
    path: `${SHOTS}/${name}-up.png`,
    clip: { x: 0, y: 400, width: 230, height: 260 },
  });
}

test("自分の 顔は はじめ アバター。設定で 写真の 顔に でき、写真を 消すと アバターに もどる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 前から 写真が ある 人も、はじめは アバターの 顔
  await page.goto("/settings");
  const avatarBtn = page.getByTestId("settings-face-avatar");
  const photoBtn = page.getByTestId("settings-face-photo");
  await expect(avatarBtn).toHaveAttribute("aria-checked", "true");
  await expect(photoBtn).toBeEnabled();
  await expect(avatarBtn.locator("img")).toHaveAttribute("src", /^data:image\/png/, {
    timeout: 20000,
  });
  await page.getByTestId("settings-face").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/face-mode-settings-avatar.png` });

  await townFace(page, "avatar");
  await shootMe(page, "face-mode-3d-avatar");
  await page.goto("/certificate/stage1");
  await expect(page.getByTestId("cert-face")).toHaveAttribute("data-face", "avatar", {
    timeout: 20000,
  });
  await expect(page.getByTestId("cert-face")).toHaveAttribute("src", /^data:image\/png/);
  await page.screenshot({ path: `${SHOTS}/face-mode-cert-avatar.png` });

  // 写真の 顔に する
  await page.goto("/settings");
  await photoBtn.click();
  await expect(photoBtn).toHaveAttribute("aria-checked", "true");
  for (const b of [avatarBtn, photoBtn])
    await expect(b.locator("img")).toHaveAttribute("src", /^data:image\/png/, { timeout: 20000 });
  await page.getByTestId("settings-face").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/face-mode-settings-photo.png` });
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game")!).state.profile.faceMode,
  );
  expect(saved).toBe("photo");

  await townFace(page, "photo");
  await shootMe(page, "face-mode-3d-photo");
  await page.goto("/certificate/stage1");
  await expect(page.getByTestId("cert-face")).toHaveAttribute("data-face", "photo", {
    timeout: 20000,
  });
  // 2D も 3D と 同じ 見え方（ちびキャラの 顔に 写真を はめた 絵）
  await expect(page.getByTestId("cert-face")).toHaveAttribute("src", /^data:image\/png/);
  await page.screenshot({ path: `${SHOTS}/face-mode-cert-photo.png` });

  // 写真を 消すと アバターの 顔に もどる（写真の 顔は 選べなく なる）
  await page.goto("/settings");
  await page.getByTestId("settings-photo-delete").click();
  await expect(avatarBtn).toHaveAttribute("aria-checked", "true");
  await expect(photoBtn).toBeDisabled();
  await expect(page.getByTestId("settings-face-hint")).toBeVisible();
  await townFace(page, "avatar");
  await page.goto("/certificate/stage1");
  await expect(page.getByTestId("cert-face")).toHaveAttribute("data-face", "avatar", {
    timeout: 20000,
  });

  expect(errors).toEqual([]);
});

test("軽い 画面（quality low）でも 写真の 顔が 出る", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "low");
  await page.goto("/settings");
  await page.getByTestId("settings-face-photo").click();
  await townFace(page, "photo");
  await shootMe(page, "face-mode-3d-photo-low");
  expect(errors).toEqual([]);
});

test("上半身まで 写った 写真でも 顔が 真ん中に 来る（上寄りの 中央を 切る）", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal", "body");
  await page.goto("/settings");
  await page.getByTestId("settings-face-photo").click();
  await expect(page.getByTestId("settings-face-photo").locator("img")).toHaveAttribute(
    "src",
    /^data:image\/png/,
    { timeout: 20000 },
  );
  await page.getByTestId("settings-face").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/face-mode-settings-photo-body.png` });
  await townFace(page, "photo");
  await shootMe(page, "face-mode-3d-photo-body");
  expect(errors).toEqual([]);
});
