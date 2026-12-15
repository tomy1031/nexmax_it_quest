import { supabaseClient, useAuth } from "@/lib/auth";
import { FAKE_PROFILE_ID, fakeProgress } from "@/lib/progress-fake";

/**
 * 顔写真を 先生に 見せる（docs/design/05_先生の画面.md §12。tomy さん 2026-12-15「この置き場を作ってよい」）。
 *
 * - 置く 所: Supabase Storage の 非公開の バケット itquest-photos。生徒 1人 1枚、パスは <uid>/face.webp。
 * - 送る のは、ログインして いる 生徒が 設定で 写真を 撮った とき・選んだ ときだけ（前から 端末に ある 写真を 勝手に 送らない）。
 *   端末で 長い 辺 256px の webp（20KB ほど）に 小さく して から 送る。
 * - 見られる のは 本人と 先生（管理者）だけ（storage.objects の RLS。supabase/migrations/20261215120000_itquest_photos.sql）。
 *   先生の 画面は 署名付き URL（期限 SIGNED_SECONDS）で 読む。
 * - 「写真を 消す」で サーバーからも 消す。Gemini には 送らない。
 * - にせの DB（window.__fakeProgress）が ある ときは、それに 書く（e2e の テスト）。
 */

export const PHOTO_BUCKET = "itquest-photos";
/** 先生に 送る 写真の 長い 辺（px）。 */
export const TEACHER_PHOTO_SIDE = 256;
/** バケットの 大きさの 上限（file_size_limit と 同じ 100KB）。 */
export const PHOTO_MAX_BYTES = 100 * 1024;
/** 署名付き URL の 期限（秒）。先生の 画面は これより 早く 読み直す。 */
export const SIGNED_SECONDS = 600;

export function photoPath(uid: string): string {
  return `${uid}/face.webp`;
}

/** 長い 辺を side に そろえた 大きさ（小さい 画像は 大きく しない）。 */
export function fitSize(w: number, h: number, side = TEACHER_PHOTO_SIDE): { w: number; h: number } {
  const long = Math.max(w, h, 1);
  const k = Math.min(1, side / long);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** 写真を 送れる 人の id（ログインして いる 人。にせの DB の ときは にせの id）。送れない ときは null。 */
export function photoUploaderId(): string | null {
  if (fakeProgress()) return FAKE_PROFILE_ID;
  return useAuth.getState().session?.user.id ?? null;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** 端末の 写真を 先生に 送る 大きさに する（webp。作れない ブラウザは jpeg）。 */
export async function shrinkForTeacher(src: Blob): Promise<{ blob: Blob; width: number }> {
  const img = await createImageBitmap(src);
  const { w, h } = fitSize(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.drawImage(img, 0, 0, w, h);
  img.close();
  for (const q of [0.8, 0.6, 0.4]) {
    let blob = await toBlob(canvas, "image/webp", q);
    // Safari などは webp を 作れず png を 返す → jpeg に する
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return { blob, width: w };
  }
  throw new Error("photo too large");
}

/** 写真を 先生に 送る。送れたら true（ログインして いない・DB が 止まって いる ときは false。写真は 端末に 残る）。 */
export async function uploadTeacherPhoto(local: Blob): Promise<boolean> {
  const uid = photoUploaderId();
  if (!uid) return false;
  try {
    const { blob, width } = await shrinkForTeacher(local);
    const path = photoPath(uid);
    const fake = fakeProgress();
    if (fake) {
      (fake.photoUploads ??= []).push({ path, type: blob.type, size: blob.size, width });
      return true;
    }
    const supabase = await supabaseClient();
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, {
      upsert: true,
      contentType: blob.type,
      cacheControl: "60",
    });
    return !error;
  } catch {
    return false;
  }
}

/** サーバーの 写真を 消す。消せたら true（ログインして いない ときは false）。 */
export async function deleteTeacherPhoto(): Promise<boolean> {
  const uid = photoUploaderId();
  if (!uid) return false;
  const path = photoPath(uid);
  const fake = fakeProgress();
  if (fake) {
    (fake.photoDeletes ??= []).push(path);
    return true;
  }
  try {
    const supabase = await supabaseClient();
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    return !error;
  } catch {
    return false;
  }
}

/**
 * 先生の 画面: 学生の 顔写真の 署名付き URL（学生の id → URL）。写真が 無い 学生は 入らない。
 * 読めない（管理者で ない・DB が 止まって いる・バケットが まだ 無い）ときは 空。
 */
export async function fetchClassPhotos(ids: readonly string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const fake = fakeProgress();
  if (fake) {
    const out: Record<string, string> = {};
    for (const id of ids) {
      const url = fake.classPhotos?.[id];
      if (url) out[id] = url;
    }
    return out;
  }
  if (!useAuth.getState().session) return {};
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(ids.map(photoPath), SIGNED_SECONDS);
    if (error || !data) return {};
    return pickSigned(ids, data);
  } catch {
    return {};
  }
}

/** createSignedUrls の 答えを 学生の id → URL に する（写真が 無い 行は error が 入って いて URL が 無い）。 */
export function pickSigned(
  ids: readonly string[],
  data: readonly { path: string | null; signedUrl: string | null; error: string | null }[],
): Record<string, string> {
  const byPath = new Map(ids.map((id) => [photoPath(id), id]));
  const out: Record<string, string> = {};
  for (const d of data) {
    const id = d.path ? byPath.get(d.path) : undefined;
    if (id && d.signedUrl && !d.error) out[id] = d.signedUrl;
  }
  return out;
}
