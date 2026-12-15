import { expect, test, type Page } from "@playwright/test";

/**
 * 自分の 顔（tomy さん 2026-12-15「アバターはアバターの顔だけを出すようにしてください。」）。
 * 写真は テストの 中で キャンバスに 描いた 絵（実在の 人の 写真は 使わない）を、端末の 保存（IndexedDB）に 入れる。
 * 写真が あり、版6 で「写真の 顔」を 選んで いた 人も、3D・修了証は アバターの 顔。設定に 顔を 選ぶ 所は 無い。
 */

const SHOTS = "e2e-screens";

async function setup(page: Page, quality: "normal" | "low") {
  await page.goto("/");
  await page.evaluate(
    async ([quality]) => {
      const at = "2027-04-01T09:00:00.000Z";
      // 版6 の 保存（設定で「写真の 顔」を 選んで いた）。写真も ある
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: {
              name: "ソク ピセット",
              nickname: "ソク",
              hasPhoto: true,
              faceMode: "photo",
            },
            stages: { stage1: { cleared: true, clearedAt: at } },
            words: {},
            whys: [],
            inventory: [],
            icocaBalance: 0,
            memo: "",
            tipsSeen: [],
            reportText: "",
          },
          version: 6,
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
      const [hx, hy, k] = [256, 250, 1];
      const E = (x: number, y: number, rx: number, ry: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(hx + x * k, hy + y * k, rx * k, ry * k, 0, 0, Math.PI * 2);
        g.fill();
      };
      g.fillStyle = "#f2f2f2"; // 服
      g.fillRect(96, 440, 320, 80);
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
    [quality] as const,
  );
}

const threeFace = (page: Page) =>
  page.evaluate(() => (window as unknown as { __face?: { three?: string } }).__face?.three ?? null);

async function townFace(page: Page, want: "avatar") {
  // ステージ選択は 大阪の 星から 始まる。自分の アバターは エリアの 画面に 出るので、直接 開く
  await page.goto("/stages?view=area");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));
  await expect.poll(() => threeFace(page), { timeout: 20000 }).toBe(want);
  await page.waitForTimeout(1500);
}

/** 町の 手前の 自分（アバター）の まわりを 大きく 写す。 */
async function shootMe(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.screenshot({
    path: `${SHOTS}/${name}-up.png`,
    clip: { x: 40, y: 450, width: 220, height: 180 },
  });
}

test("写真が あっても、キャラクターの 顔は アバター。設定に 顔を 選ぶ 所は 無い", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 設定: 写真は 残る（先生が 学生を 覚える ため）。「自分の 顔」を 選ぶ 所は 無い
  await page.goto("/settings");
  await expect(page.getByTestId("settings-photo-delete")).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("settings-face")).toHaveCount(0);
  await expect(page.getByTestId("settings-face-photo")).toHaveCount(0);
  await expect(page.getByTestId("settings-face-avatar")).toHaveCount(0);
  await page.getByTestId("settings-photo-delete").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/face-mode-settings.png` });

  // 版6 で「写真の 顔」を 選んで いた 保存も、版7 に なって 顔の 選び方が 消える。写真が ある ことは 残る
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("nexmax-it-quest:game")!),
  );
  expect(saved.version).toBe(7);
  expect(saved.state.profile).not.toHaveProperty("faceMode");
  expect(saved.state.profile.hasPhoto).toBe(true);

  // 3D の 自分は アバターの 顔
  await townFace(page, "avatar");
  await shootMe(page, "face-mode-3d-avatar");

  // 修了証も アバターの 顔の 絵（3D から 写した PNG）
  await page.goto("/certificate/stage1");
  await expect(page.getByTestId("cert-face")).toHaveAttribute("src", /^data:image\/png/, {
    timeout: 20000,
  });
  await page.screenshot({ path: `${SHOTS}/face-mode-cert-avatar.png` });

  expect(errors).toEqual([]);
});

test("軽い 画面（quality low）でも キャラクターの 顔は アバター", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "low");
  await townFace(page, "avatar");
  await shootMe(page, "face-mode-3d-avatar-low");
  expect(errors).toEqual([]);
});
