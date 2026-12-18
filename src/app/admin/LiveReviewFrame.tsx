import { useEffect } from "react";
import reviewHtml from "../../../tools/live-review/index.html?raw";
import { useSettings } from "@/lib/store";

const REVIEW_KEY_STORAGE = "nexmax_live_review_api_key_v1";

/**
 * 管理者だけ読み込まれる画面共有レビューツールの本体。
 * tools/live-review/index.html をそのまま読み込むため、ローカル版（npm run review:tool）と
 * まったく同じ中身を GitHub Pages の管理者専用ページでも使える。
 */
export function LiveReviewFrame() {
  const geminiKey = useSettings((s) => s.geminiKey);

  // NEXMAX IT QUEST の設定に入っている Gemini キーがあれば、初回だけ自動で引き継ぐ
  useEffect(() => {
    const key = geminiKey.trim();
    if (!key) return;
    try {
      if (!localStorage.getItem(REVIEW_KEY_STORAGE)) {
        localStorage.setItem(REVIEW_KEY_STORAGE, key);
      }
    } catch {
      /* プライベートブラウザ等で localStorage が使えなくても続行 */
    }
  }, [geminiKey]);

  return (
    <iframe
      srcDoc={reviewHtml}
      title="Live Review"
      allow="microphone; display-capture; clipboard-write"
      className="h-full min-h-0 w-full flex-1 border-0 bg-[#0f172a]"
      data-testid="admin-live-review-frame"
    />
  );
}
