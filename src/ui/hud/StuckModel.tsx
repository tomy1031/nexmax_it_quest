import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * 3回 うまく いかなかった ときの 見本と「つぎへ 進む」（行き止まりに しない。書く 画面で 同じ 形を 使う）。
 * 何回目から 出すかは src/lib/talk-feedback.ts の TALK_STUCK_AFTER。
 */
export function StuckModel({
  lines,
  onSkip,
  testid,
  code = false,
}: {
  /** 見本の 文。 */
  lines: readonly string[];
  onSkip: () => void;
  testid: string;
  /** 見本が コード・コマンド（英語）の とき。字の 形が 分かる 等幅の 字で、1行ずつ 出す。 */
  code?: boolean;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-[1.6rem] bg-[#ffeeb8] px-5 pt-3 pb-4"
      data-testid={`${testid}-stuck`}
    >
      <p className="w-full text-lg font-bold">
        <RubyText
          text={code ? t("talk.stuck.model") : `${t("talk.stuck.model")} ${lines.join(" ")}`}
        />
        {code && (
          <code className="mt-1 block overflow-x-auto rounded-xl bg-[#1b2a31] px-4 py-2 font-mono text-white">
            {lines.map((l, i) => (
              <span key={i} className="block whitespace-pre">
                {l}
              </span>
            ))}
          </code>
        )}
      </p>
      <button type="button" className="btn btn-sub" onClick={onSkip} data-testid={`${testid}-skip`}>
        <RubyText text={t("talk.stuck.skip")} /> <BtnIcon name="next" end />
      </button>
    </div>
  );
}
