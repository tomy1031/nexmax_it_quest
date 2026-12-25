const BASE = import.meta.env.BASE_URL;

export type GameIconName =
  | "library"
  | "cert"
  | "avatar"
  | "home"
  | "flag"
  | "quiz"
  | "trophy"
  | "why"
  | "check"
  | "lock"
  | "fire"
  | "star";

/** 画面の ふっくらした 絵の アイコン（public/img/ui/icon-*.webp）。ほかの 絵文字の 代わりは src/ui/EmojiPic.tsx。 */
export function GameIcon({
  name,
  className = "h-5 w-5",
}: {
  name: GameIconName;
  className?: string;
}) {
  return (
    <img
      src={`${BASE}img/ui/icon-${name}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      className={`inline-block shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(74,52,38,0.22)] ${className}`}
    />
  );
}
