import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/t";
import type { FuriganaEntry } from "@/lib/text/furigana";
import { RubyText } from "@/ui/RubyText";

/**
 * ライブラリの 画面で 使う 小さな 部品（docs/design/11_ネクストメイクライブラリ.md）。
 * academy の 教材は 教材ごとに 読み方を 持つので、その 読みを 文脈で わたし、R が RubyText の own に 入れる。
 */
const Readings = createContext<readonly FuriganaEntry[] | undefined>(undefined);

export function ReadingsProvider({
  readings,
  children,
}: {
  readings: readonly FuriganaEntry[];
  children: ReactNode;
}) {
  return <Readings.Provider value={readings}>{children}</Readings.Provider>;
}

/** 教材の 文（教材の 読み → 読み方のデータ の 順に ふりがなを 付ける）。 */
export function R({ text, className }: { text: string; className?: string }) {
  const own = useContext(Readings);
  return <RubyText text={text} own={own} className={className} />;
}

/**
 * 絵を 大きく 見る（まんがの ページ・記事の 図）。押すと もっと 大きく（2ばい）、外側か「とじる」か Esc で もどる。
 * 開いて いる 間は ← → で コマを 送らない（大きい 絵を 横に 動かす キーに する）。
 */
export function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const [double, setDouble] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 overflow-auto bg-[#241a14]/90"
      data-testid="library-zoom"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        ref={closeRef}
        type="button"
        className="btn btn-sub fixed top-3 right-3 z-10 px-4 py-2 text-sm"
        onClick={onClose}
        data-testid="library-zoom-close"
      >
        ✕ <RubyText text={t("library.close")} />
      </button>
      <button
        type="button"
        onClick={() => setDouble((v) => !v)}
        aria-label={t("library.zoomMore")}
        className={`mx-auto block py-14 ${double ? "w-[200%] max-w-none cursor-zoom-out" : "w-full max-w-4xl cursor-zoom-in"}`}
      >
        <img src={src} alt="" className="h-auto w-full rounded-lg" />
      </button>
    </div>
  );
}

/** 読んだ・遊んだ の しるし（緑の 丸い 札）。 */
export function DoneMark({ label, testId }: { label: string; testId?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border-2 border-white bg-[linear-gradient(180deg,#36c789,#1f9e68)] px-2.5 pt-1 pb-0.5 text-xs font-black text-white shadow-[0_2px_6px_rgba(31,158,104,0.35)]"
      data-testid={testId}
    >
      <span aria-hidden>✓</span>
      <RubyText text={label} />
    </span>
  );
}
