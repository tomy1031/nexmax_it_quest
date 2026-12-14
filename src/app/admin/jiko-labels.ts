import type { JikoStatus } from "@/lib/jiko/rules";
import type { UiKey } from "@/lib/t";

/** 自己紹介の 状態の 名前と 色（濃い 色の 地に 白い 字。docs/design/17_自己紹介.md）。 */
export const STATUS_LABEL: Record<JikoStatus, UiKey> = {
  todo: "jiko.stTodo",
  done: "jiko.stDone",
  skip: "jiko.stSkip",
  later: "jiko.stLater",
  absent: "jiko.stAbsent",
};
export const STATUS_COLOR: Record<JikoStatus, string> = {
  todo: "#8b6953",
  done: "#1f7a4d",
  skip: "#c2720c",
  later: "#3d5a8a",
  absent: "#8a4b8f",
};
