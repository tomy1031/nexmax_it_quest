import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteTeacherPhoto,
  fetchClassPhotos,
  fitSize,
  photoPath,
  photoUploaderId,
  pickSigned,
  TEACHER_PHOTO_SIDE,
} from "@/lib/photo-sync";
import { FAKE_PROFILE_ID, type FakeProgress } from "@/lib/progress-fake";

/**
 * 顔写真を 先生に 見せる（docs/design/05_先生の画面.md §13）。
 * 置き場は 非公開の バケット itquest-photos、パスは <uid>/face.webp、見られる のは 本人と 先生だけ。
 */
describe("顔写真を 先生に 見せる", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("パスは <uid>/face.webp", () => {
    expect(photoPath("abc")).toBe("abc/face.webp");
  });

  it("長い 辺を 256px に そろえ、小さい 画像は 大きく しない", () => {
    expect(TEACHER_PHOTO_SIDE).toBe(256);
    expect(fitSize(512, 512)).toEqual({ w: 256, h: 256 });
    expect(fitSize(960, 720)).toEqual({ w: 256, h: 192 });
    expect(fitSize(720, 960)).toEqual({ w: 192, h: 256 });
    expect(fitSize(100, 80)).toEqual({ w: 100, h: 80 });
  });

  it("署名付き URL は 写真が ある 学生だけ 拾う", () => {
    const got = pickSigned(
      ["p1", "p2", "p3"],
      [
        { path: "p1/face.webp", signedUrl: "https://x/p1", error: null },
        { path: "p2/face.webp", signedUrl: null, error: "Either the object does not exist" },
        { path: "zz/face.webp", signedUrl: "https://x/zz", error: null },
      ],
    );
    expect(got).toEqual({ p1: "https://x/p1" });
  });

  it("ログインして いない（にせの DB も 無い）ときは 送らない・消さない", async () => {
    expect(photoUploaderId()).toBeNull();
    expect(await deleteTeacherPhoto()).toBe(false);
    expect(await fetchClassPhotos(["p1"])).toEqual({});
  });

  it("にせの DB: 消すと パスが 残り、先生は ある 学生の 写真だけ 読む", async () => {
    const fake: FakeProgress = { rows: [], classPhotos: { p1: "data:image/webp;base64,AA" } };
    vi.stubGlobal("window", { __fakeProgress: fake });
    expect(photoUploaderId()).toBe(FAKE_PROFILE_ID);
    expect(await deleteTeacherPhoto()).toBe(true);
    expect(fake.photoDeletes).toEqual([`${FAKE_PROFILE_ID}/face.webp`]);
    expect(await fetchClassPhotos(["p1", "p2"])).toEqual({ p1: "data:image/webp;base64,AA" });
  });

  it("SQL: 非公開の バケット・大きさの 上限・本人の フォルダだけ・管理者は 読む だけ", () => {
    const sql = readFileSync("supabase/migrations/20261215120000_itquest_photos.sql", "utf8");
    expect(sql).toMatch(/'itquest-photos', 'itquest-photos', false, 102400/);
    expect(sql).toMatch(/array\['image\/webp', 'image\/jpeg'\]/);
    for (const op of ["insert", "update", "select", "delete"]) {
      expect(sql).toMatch(new RegExp(`itquest_photos_own_${op} on storage\\.objects\\s+for ${op}`));
    }
    expect(sql).toMatch(/itquest_photos_admin_select on storage\.objects\s+for select/);
    expect(sql).not.toMatch(/admin_(insert|update|delete)/);
    expect(sql).not.toMatch(/\bto (anon|public)\b/);
  });
});
