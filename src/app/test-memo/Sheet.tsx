import { useEffect, useState } from "react";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 画面の キーボードに かくれて いない 所（iPad は、キーボードが 出ても ページの 大きさが 変わらない）。 */
function useVisibleArea(): { top: number; height: number } | undefined {
  const [area, setArea] = useState<{ top: number; height: number }>();
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const look = () =>
      setArea(
        // 指で 大きく して いる ときは、合わせない
        v.scale > 1.01 || window.innerHeight - v.height < 80
          ? undefined
          : { top: v.offsetTop, height: v.height },
      );
    look();
    v.addEventListener("resize", look);
    v.addEventListener("scroll", look);
    return () => {
      v.removeEventListener("resize", look);
      v.removeEventListener("scroll", look);
    };
  }, []);
  return area;
}

/** メモの 道具の 小さな 窓。 */
export function Sheet({
  title,
  onClose,
  children,
  wide,
  testid,
}: {
  title: UiKey;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  testid: string;
}) {
  const area = useVisibleArea();
  return (
    <div
      style={area && { top: area.top, height: area.height, bottom: "auto" }}
      className="fixed inset-0 z-[2001] grid place-items-center bg-[#14284b]/55 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid={testid}
    >
      <div
        className={`text-ink flex max-h-full w-full flex-col gap-3 overflow-y-auto rounded-[22px] bg-white p-4 shadow-2xl ${wide ? "max-w-4xl" : "max-w-md"}`}
        role="dialog"
        aria-label={t(title)}
      >
        <div className="sticky -top-4 z-20 -mx-4 -mt-4 flex items-center justify-between gap-3 bg-white px-4 pt-4 pb-2">
          <h2 className="text-lg font-extrabold">
            <RubyText text={t(title)} />
          </h2>
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={onClose}
            data-testid={`${testid}-close`}
          >
            <RubyText text={t("tmemo.close")} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
