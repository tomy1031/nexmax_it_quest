import type { YukataColor } from "@/content/wear-kinds";

/** 浴衣の 色（台本の wear の color → 地の 色と 帯の 色）。 */
export const YUKATA_COLORS: Record<YukataColor, { coat: string; pants: string }> = {
  kon: { coat: "#2f4a86", pants: "#e8b04a" },
  shiro: { coat: "#f3f6fa", pants: "#c2452f" },
  murasaki: { coat: "#7a5bb0", pants: "#f2d06b" },
};
