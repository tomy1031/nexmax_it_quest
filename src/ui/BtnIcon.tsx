/**
 * ボタンの カラーアイコン（tomy さん 2026-12-30「ひと目で 何を するか わかる かわいい カラーアイコン」）。
 * 絵は public/img/ui/emoji/btn-icons.webp の 表（横8 × たて7）。並びは tools/textures/art_btn-icons.py と 同じ。
 * どの 動きに どの 絵を 使うかは docs/design/34_画面の部品の一覧.md §5。新しい ボタンにも、同じ 動きには 同じ 絵を 使う。
 * 答えの 選択肢には 付けない（ヒントに なって しまう ため）。
 */
export const BTN_ICONS = [
  // 1段目
  "mic",
  "speaker",
  "next",
  "back",
  "again",
  "check",
  "hint",
  "send",
  // 2段目
  "close",
  "leave",
  "play",
  "book",
  "pencil",
  "save",
  "eyes",
  "camera",
  // 3段目
  "shirt",
  "pin",
  "phone",
  "good",
  "plus",
  "trash",
  "search",
  "chat",
  // 4段目
  "food",
  "cart",
  "key",
  "print",
  "list",
  "stop",
  "medal",
  "gear",
  // 5段目
  "stamp",
  "dice",
  "folder",
  "clock",
  "rocket",
  "wrench",
  "copy",
  "film",
  // 6段目
  "flag",
  "smile",
  "question",
  "laptop",
  "pause",
  "stage",
  "paper",
  "point",
  // 7段目
  "mute",
  "techo",
  "lock",
  "face",
  "turn",
  "pose",
  "palette",
  "redo",
] as const;
export type BtnIconName = (typeof BTN_ICONS)[number];

/** 字の 左に 置く。「つぎへ」だけは 進む 向きに 合わせて 字の 右（end）。大きさは 字の 大きさに 合わせて 変わる。 */
export function BtnIcon({
  name,
  end = false,
  className = "",
}: {
  name: BtnIconName | undefined;
  end?: boolean;
  className?: string;
}) {
  if (!name) return null;
  const i = BTN_ICONS.indexOf(name);
  return (
    <span
      aria-hidden
      data-btn-icon={name}
      className={`bi ${end ? "bi-end" : ""} ${className}`}
      style={{
        backgroundPosition: `${((i % 8) / 7) * 100}% ${(Math.floor(i / 8) / 6) * 100}%`,
      }}
    />
  );
}
