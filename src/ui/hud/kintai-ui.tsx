import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * 勤怠の 画面（KintaiPanel・YukyuPanel）で 使う 小さな 部品と 色。
 * 色の 意味は 変えない（§7-1: 緑＝出勤・正解、オレンジ＝退勤、赤＝打刻もれ・不正解）。
 */

/** 見出しと 機械の 色（青緑。字は 白）。 */
export const NAVY = "#17697a";
export const RED = "#b03a2e";
export const GREEN = "#1f7a4d";
/** 出勤の ボタン（緑）と 退勤の ボタン（オレンジ）。3D の 機械と 同じ 色。 */
export const IN_COLOR = "#2f9e6e";
export const OUT_COLOR = "#d9772b";

export function Feedback({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={`text-lg ${ok ? "say-ok" : "say-ng"}`}
      data-testid="kintai-fb"
      data-ok={ok ? "1" : "0"}
    >
      <RubyText text={`${ok ? "✓" : "✕"} ${text}`} />
    </p>
  );
}

export function DoneButton({ onDone }: { onDone: () => void }) {
  return (
    <button
      type="button"
      className="btn btn-primary min-h-14 self-end px-8 text-xl"
      onClick={onDone}
      data-testid="kintai-done"
    >
      <RubyText text={t("kintai.next")} />
      <BtnIcon name="next" end />
    </button>
  );
}

/** 判子（正解・できた ときに ぽんと 押す）。 */
export function Stamp({ text }: { text: string }) {
  return (
    <span
      className="pop inline-grid h-20 w-20 -rotate-12 place-items-center rounded-full border-4 text-center text-lg leading-tight font-black"
      style={{ borderColor: RED, color: RED }}
      data-testid="kintai-stamp"
      aria-hidden
    >
      <RubyText text={text} />
    </span>
  );
}
