import { useState } from "react";
import type { JikoCard } from "@/content/schema";

/**
 * 自己紹介の 絵の カード 1枚の 絵。本物の 絵（image）→ 仮の 絵（draft）→ 絵文字（icon）の 順に 出す。
 * 本物の 絵の ファイルを 置けば、データを 変えずに そのまま 替わる（docs/codex/自己紹介の絵.md）。
 */
export function JikoCardImage({ card, size = 72 }: { card: JikoCard; size?: number }) {
  const chain = [card.image, card.draft].filter((x): x is string => Boolean(x));
  const [failed, setFailed] = useState(0);
  const src = chain[failed];
  if (src)
    return (
      <img
        key={src}
        src={`${import.meta.env.BASE_URL}${src.replace(/^\//, "")}`}
        alt=""
        width={size}
        height={size}
        className="rounded-xl object-cover"
        style={{ width: size, height: size }}
        onError={() => setFailed((n) => n + 1)}
        data-testid="jiko-card-img"
      />
    );
  return (
    <span
      className="grid place-items-center rounded-xl bg-[#fff4dc]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
      aria-hidden
      data-testid="jiko-card-icon"
    >
      {card.icon}
    </span>
  );
}
