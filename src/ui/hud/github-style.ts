/** アプリの 中の GitHub の 形の 画面の 色（src/ui/hud/GitHubParts.tsx と いっしょに 使う）。 */

export type DiffSign = "+" | "-" | " ";
export interface DiffLine {
  no: number;
  sign: DiffSign;
  code: string;
}

/** 行の 色（足した 行は 緑、消した 行は 赤）。 */
export const ROW_COLOR = { "+": "bg-[#dafbe1]", "-": "bg-[#ffebe9]", " ": "bg-white" } as const;
export const SIGN_COLOR = {
  "+": "bg-[#aceebb]",
  "-": "bg-[#ffcecb]",
  " ": "bg-[#f6f8fa]",
} as const;
/** 押した 行の わく（正解 = 緑・不正解 = 赤・選んで いる = 青）。 */
export const LINE_MARK = {
  ok: "outline outline-[3px] -outline-offset-[3px] outline-[#1f7a55]",
  ng: "outline outline-[3px] -outline-offset-[3px] outline-[#a3352c]",
  chosen: "outline outline-[3px] -outline-offset-[3px] outline-[#0969da]",
} as const;
