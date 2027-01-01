import { lazy, Suspense } from "react";
import { useAuth } from "@/lib/auth";

const PrepareChip = lazy(() =>
  import("@/app/test-memo/PrepareChip").then((m) => ({ default: m.PrepareChip })),
);

/**
 * オフラインの 準備の 進み具合（管理者だけ）。準備を 続けながら、ほかの 画面へ 進める ように する。
 * 学生の 端末では、中身（プログラム）も 読みこまない（docs/design/35_オフラインの確認.md §2）。
 */
export function PrepareHost() {
  const show = useAuth((s) => s.isAdmin && Boolean(s.session));
  if (!show) return null;
  return (
    <Suspense fallback={null}>
      <PrepareChip />
    </Suspense>
  );
}
