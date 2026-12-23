import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 3回 うまく いかなかった ときの 見本と「つぎへ 進む」（行き止まりに しない。書く 画面で 同じ 形を 使う）。
 * 何回目から 出すかは src/lib/talk-feedback.ts の TALK_STUCK_AFTER。
 */
export function StuckModel({
  lines,
  onSkip,
  testid,
}: {
  /** 見本の 文。 */
  lines: readonly string[];
  onSkip: () => void;
  testid: string;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#e0a25a] bg-[#fff4e0] p-3"
      data-testid={`${testid}-stuck`}
    >
      <p className="w-full text-lg font-bold">
        <RubyText text={`${t("talk.stuck.model")} ${lines.join(" ")}`} />
      </p>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={onSkip}
        data-testid={`${testid}-skip`}
      >
        <RubyText text={t("talk.stuck.skip")} /> ▶
      </button>
    </div>
  );
}
