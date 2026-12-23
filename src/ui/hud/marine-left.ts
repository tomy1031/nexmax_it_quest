import { createContext, type ReactNode } from "react";
import type { MarineStep } from "@/content/schema";

/** 作業の 画面の 左に 出す 資料。生活の ステージ（KurashiPanel）は、自分の 資料（content/kurashi.json）に 替える。 */
export const MarineLeft = createContext<((step: Pick<MarineStep, "doc">) => ReactNode) | null>(
  null,
);
