import { fetchOpenUntil } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";
import { fakeProgress } from "@/lib/progress-fake";
import { isLocked } from "@/lib/progress-rules";

/**
 * 「今日は ここまで」の 入口の 確認（docs/design/05_先生の画面.md §4）。
 * 止めない 人: 管理者（先生）・ログインして いない 人。設定が 読めない ときも 止めない（遊べなく なるのを さける）。
 */
export function lockExempt(): boolean {
  const fake = fakeProgress();
  if (fake) return Boolean(fake.admin);
  const auth = useAuth.getState();
  return auth.isAdmin || !auth.session;
}

/** その 場面に 入るのを 止めるか（場面に 入る たびに 設定を 読み直す。2秒で あきらめる）。 */
export async function mustStopAt(
  stageId: string,
  sectionIds: readonly string[],
  sectionId: string,
): Promise<boolean> {
  if (lockExempt()) return false;
  const openUntil = await fetchOpenUntil(2000);
  if (lockExempt()) return false;
  return isLocked(sectionIds, stageId, sectionId, openUntil);
}
