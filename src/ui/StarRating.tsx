import type { StageStars } from "@/lib/stage-stars";

/**
 * ステージクリア時の星 1〜5 評価を表示する。
 * 獲得した星はあたたかい金色、未獲得の星はうすい枠星で 5つ並べる。
 */
export function StarRating({
  stars,
  size = "sm",
  testid,
}: {
  stars: StageStars;
  size?: "xs" | "sm" | "md";
  testid?: string;
}) {
  const dim = size === "xs" ? "h-3 w-3" : size === "sm" ? "h-3.5 w-3.5" : "h-4.5 w-4.5";
  const gap = size === "xs" ? "gap-0.5" : "gap-0.5";
  return (
    <span
      className={`inline-flex items-center ${gap}`}
      aria-label={`★ ${stars} / 5`}
      data-testid={testid}
      data-stars={stars}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= stars;
        return (
          <svg key={n} viewBox="0 0 24 24" className={`${dim} shrink-0`} aria-hidden="true">
            <path
              d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"
              fill={filled ? "#ffc93f" : "#efe5d2"}
              stroke={filled ? "#e59a16" : "#d6c8ae"}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </span>
  );
}
