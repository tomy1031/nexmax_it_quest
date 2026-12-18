import { lazy, Suspense } from "react";
import { useLocation } from "wouter";
import { AdminLoading } from "@/app/admin/parts";
import { TitleLoginLink } from "@/app/TitleLoginLink";
import { useAuth } from "@/lib/auth";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const LiveReviewFrame = lazy(() =>
  import("@/app/admin/LiveReviewFrame").then((m) => ({ default: m.LiveReviewFrame })),
);

/**
 * 管理者だけが開ける「画面共有レビュー（Gemini Live）」の画面（/admin/live-review）。
 * AdminScreen・KoeTimeScreen と同じ profiles.is_admin の印で確認し、管理者以外は
 * ツール本体を読み込まずに「管理者だけ使えます」の案内だけを出す。
 */
export function LiveReviewScreen() {
  const [, navigate] = useLocation();
  const isAdmin = useAuth((s) => s.isAdmin);
  const ready = useAuth((s) => s.ready && s.adminStatus !== "checking");

  if (!ready) {
    return (
      <main
        className="bg-pastel-page grid h-full place-items-center p-6"
        style={{
          backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        data-testid="admin-live-review"
      >
        <div className="glass-rainbow w-full max-w-sm rounded-[26px] p-5">
          <AdminLoading />
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main
        className="bg-pastel-page grid h-full place-items-center p-6"
        style={{
          backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        data-testid="admin-live-review"
      >
        <div
          className="glass-rainbow text-ink flex max-w-lg flex-col gap-3 rounded-[26px] p-5 text-lg font-bold"
          data-testid="admin-denied"
        >
          <p>
            <RubyText text={t("admin.notAdmin")} />
          </p>
          <TitleLoginLink />
        </div>
      </main>
    );
  }

  return (
    <main
      className="flex h-full flex-col overflow-hidden bg-[#0f172a]"
      data-testid="admin-live-review"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200">
        <span className="font-bold text-white">
          <RubyText text={t("admin.liveReviewTitle")} />
        </span>
        <button
          type="button"
          className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1 font-bold text-white hover:bg-slate-700"
          onClick={() => navigate("/admin")}
          data-testid="admin-live-review-back"
        >
          <RubyText text={t("admin.liveReviewBack")} />
        </button>
      </div>
      <Suspense
        fallback={
          <div className="grid flex-1 place-items-center p-6">
            <AdminLoading />
          </div>
        }
      >
        <LiveReviewFrame />
      </Suspense>
    </main>
  );
}
