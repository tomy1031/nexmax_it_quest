import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 消す 前に、本当に よいかを 聞く。 */
export function Ask({
  text,
  yes,
  onYes,
  onNo,
  testid,
}: {
  text: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
  testid: string;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#c8102e] bg-white p-3"
      role="alertdialog"
      aria-label={text}
      data-testid={testid}
    >
      <p className="font-extrabold">
        <RubyText text={text} />
      </p>
      <button
        type="button"
        className="btn btn-coral min-h-11 text-sm"
        onClick={onYes}
        data-testid={`${testid}-yes`}
      >
        <RubyText text={yes} />
      </button>
      <button type="button" className="btn btn-sub min-h-11 text-sm" onClick={onNo} autoFocus>
        <RubyText text={t("offline.cancel")} />
      </button>
    </div>
  );
}
