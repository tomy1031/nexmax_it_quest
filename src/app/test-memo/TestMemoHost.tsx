import { lazy, Suspense } from "react";
import { useAuth } from "@/lib/auth";
import { useMemoMode } from "@/app/test-memo/mode";

const TestMemoTool = lazy(() =>
  import("@/app/test-memo/TestMemoTool").then((m) => ({ default: m.TestMemoTool })),
);

/**
 * 遊びながら 取る メモの 入口。管理者が デバッグモードを 入れた 端末でだけ 出る。
 * 学生の 端末では、中身（プログラム）も 読みこまない（docs/design/35_オフラインの確認.md §4）。
 */
export function TestMemoHost() {
  const show = useAuth((s) => s.isAdmin && Boolean(s.session));
  const on = useMemoMode((s) => s.on);
  if (!show || !on) return null;
  return (
    <Suspense fallback={null}>
      <TestMemoTool />
    </Suspense>
  );
}
