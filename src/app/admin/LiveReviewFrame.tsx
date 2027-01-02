import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import reviewHtml from "../../../tools/live-review/index.html?raw";
import { MemoList } from "@/app/test-memo/MemoList";
import { useMemoMode } from "@/app/test-memo/mode";
import { useSettings } from "@/lib/store";
import { moveOldItems, reviewHost, type ReviewHost } from "@/lib/test-memo/review-host";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** アプリの 中で 開いた しるし。キーの 欄と 道具の 中の 一覧を 出さず、下の __reviewHost を 使う。 */
const html = reviewHtml.replace('<html lang="ja">', '<html lang="ja" data-host>');

/**
 * 管理者だけが 読みこむ 画面共有レビューの 本体。左が 道具（tools/live-review。npm run review:tool と 同じ 物）、
 * 右が メモの 一覧。見つけた 物は、遊びながら 取る メモと 同じ 一覧に 入る（docs/design/35_オフラインの確認.md §5）。
 */
export function LiveReviewFrame() {
  const [, navigate] = useLocation();
  const hasKey = useSettings((s) => Boolean(s.geminiKey.trim()));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const w = window as { __reviewHost?: ReviewHost };
    const host = (w.__reviewHost = reviewHost());
    void moveOldItems().finally(() => setReady(true));
    return () => {
      host.stop();
      delete w.__reviewHost;
    };
  }, []);
  // iPad と スマホには 画面の 共有が 無い
  const canShare = "getDisplayMedia" in (navigator.mediaDevices ?? {});
  const box = "text-ink flex flex-col gap-3 rounded-[22px] bg-white p-4 font-bold";
  return (
    <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] gap-2 p-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-1">
      {!canShare ? (
        <div className={`${box} self-start`} data-testid="live-review-no-share">
          <p>
            <RubyText text={t("admin.liveReviewNoShare")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-12 self-start"
            onClick={() => {
              useMemoMode.getState().set({ on: true });
              navigate("/");
            }}
            data-testid="live-review-debug"
          >
            <RubyText text={t("admin.liveReviewDebug")} />
          </button>
        </div>
      ) : !hasKey && ready ? (
        <div className={`${box} self-start`} data-testid="live-review-no-key">
          <p>
            <RubyText text={t("admin.liveReviewNoKey")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-12 self-start"
            onClick={() => navigate("/settings")}
            data-testid="live-review-settings"
          >
            <RubyText text={t("admin.liveReviewSettings")} />
          </button>
        </div>
      ) : ready ? (
        <iframe
          srcDoc={html}
          title="Live Review"
          allow="microphone; display-capture; clipboard-write"
          className="h-full min-h-0 w-full border-0 bg-[#0f172a]"
          data-testid="admin-live-review-frame"
        />
      ) : (
        <span />
      )}
      <section
        className={`${box} min-h-0 overflow-y-auto`}
        aria-label={t("tmemo.listTitle")}
        data-testid="live-review-list"
      >
        <h2 className="text-lg font-extrabold">
          <RubyText text={t("tmemo.listTitle")} />
        </h2>
        <MemoList brief />
      </section>
    </div>
  );
}
