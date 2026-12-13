import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 勤怠の 画面（KintaiPanel・YukyuPanel）で 使う 小さな 部品と 色。
 * 色の 意味は 変えない（§7-1: 緑＝出勤・正解、オレンジ＝退勤、赤＝打刻もれ・不正解）。
 */

/** 見出しの 帯（紺。字は 白）。 */
export const NAVY = "#1d3557";
export const RED = "#b03a2e";
export const GREEN = "#1f7a4d";
/** 出勤の ボタン（緑）と 退勤の ボタン（オレンジ）。3D の 機械と 同じ 色。 */
export const IN_COLOR = "#2f9e6e";
export const OUT_COLOR = "#d9772b";

export function Feedback({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className="rounded-xl bg-white px-3 py-2 text-lg font-extrabold"
      style={{ color: ok ? GREEN : RED }}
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
      className="btn btn-primary min-h-12 self-end px-6 text-lg"
      onClick={onDone}
      data-testid="kintai-done"
    >
      <RubyText text={t("kintai.next")} />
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
