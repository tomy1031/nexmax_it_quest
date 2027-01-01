import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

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
  return (
    <div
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
        <div className="flex items-center justify-between gap-3">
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
