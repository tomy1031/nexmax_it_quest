import type { CSSProperties } from "react";

/**
 * ボタンの アイコン。**主人公が 物語の 中で する 動き** だけに 付ける（tomy さん 2026-12-30）。
 * 話す・聞く・たのむ・電話を かける など。「つぎへ」「もう一度」「とじる」「決定」の ように、画面を 動かす だけの ボタンには 付けない。
 * 答えの 選択肢にも 付けない（ヒントに なって しまう ため）。
 *
 * 色は ボタンの 色に そろう（緑・からし・赤・クリーム）。CSS の --tone（src/styles/app.css の .bi）が 決めるので、ここでは 選ばない。
 * 絵は public/img/ui/emoji/btn-icons.webp の 表。並びは tools/textures/art_btn-icons.py と 同じ。使い分けは docs/design/34_画面の部品の一覧.md §5。
 */
export const BTN_ICONS = [
  // 1段目
  "mic",
  "speaker",
  "stop",
  "chat",
  "phone",
  "pencil",
  "send",
  "food",
  // 2段目
  "cart",
  "camera",
  "stamp",
  "paper",
  "laptop",
  "stage",
  "search",
  "wrench",
  // 3段目
  "rocket",
  "clock",
  "bow",
  "raise",
  "clap",
] as const;
export type BtnIconName = (typeof BTN_ICONS)[number];

/** 字の 左に 置く。大きさは 字の 大きさに 合わせて 変わる。 */
export function BtnIcon({
  name,
  className = "",
}: {
  name: BtnIconName | undefined;
  className?: string;
}) {
  if (!name) return null;
  const i = BTN_ICONS.indexOf(name);
  return (
    <span
      aria-hidden
      data-btn-icon={name}
      className={`bi ${className}`}
      style={{ "--bi-x": i % 8, "--bi-y": Math.floor(i / 8) } as CSSProperties}
    />
  );
}
