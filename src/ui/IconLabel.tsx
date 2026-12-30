import { t, type UiKey } from "@/lib/t";
import { BtnIcon, type BtnIconName } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/** 字を キーで 受け取る みんなの ボタン（要件・勤怠・チケットなど）の アイコン。ここに 無い 言葉は「つぎへ」と 同じ 矢印。 */
const OF: Partial<Record<UiKey, BtnIconName>> = {
  "youken.check": "check",
  "youken.close": "flag",
  "marine.decide": "good",
  "marine.showModel": "eyes",
  "marine.pokerOpen": "point",
  "marine.pokerBack": "again",
  "marine.pokerReason": "chat",
  "kyuryo.done": "good",
  "tkt.again": "again",
  "tkt.check": "check",
  "tkt.send": "send",
  "yform.go": "clock",
};

/** アイコンと 字。矢印だけは 字の 右に 出る。 */
export function IconLabel({ label }: { label: UiKey }) {
  const icon = OF[label];
  return (
    <>
      <BtnIcon name={icon} />
      <RubyText text={t(label)} />
      {!icon && <BtnIcon name="next" end />}
    </>
  );
}
