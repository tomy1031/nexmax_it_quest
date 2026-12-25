import type { UiKey } from "@/lib/t";

/** 鏡の 前の 自分（MirrorStage）に わたす 物。 */

const BASE = import.meta.env.BASE_URL;

export type BackdropId = "rainbow" | "sakura" | "mint" | "sunset" | "cyber";

/** 鏡の 中の 色と、台の ふちの 色。 */
export const BACKDROPS: Record<
  BackdropId,
  { label: UiKey; css: string; dot: string; ring: string; rim: string }
> = {
  rainbow: {
    label: "avatar.bg.rainbow",
    css: `url(${BASE}img/ui/pastel-sky.webp) center/cover no-repeat, linear-gradient(180deg, #c4ebff, #ffe6f2)`,
    dot: "linear-gradient(135deg,#ff9fc5,#ffe478,#7ddbb0,#6bc8ff)",
    ring: "#7cc9ec",
    rim: "#e8f8ff",
  },
  sakura: {
    label: "avatar.bg.sakura",
    css: "radial-gradient(circle at 50% 24%, #fff8fa 0%, #ffd6e7 52%, #d9eeff 100%)",
    dot: "#ffb7d5",
    ring: "#f59dbf",
    rim: "#ffd6ea",
  },
  mint: {
    label: "avatar.bg.mint",
    css: "radial-gradient(circle at 50% 24%, #fffef5 0%, #cdf0df 54%, #bfe2f3 100%)",
    dot: "#7ddbb0",
    ring: "#6cc79a",
    rim: "#d8ffea",
  },
  sunset: {
    label: "avatar.bg.sunset",
    css: "radial-gradient(circle at 50% 24%, #fff5df 0%, #ffc9a4 50%, #d2bdf0 100%)",
    dot: "#ffb07c",
    ring: "#f39b6d",
    rim: "#ffe0b8",
  },
  cyber: {
    label: "avatar.bg.cyber",
    css: "radial-gradient(circle at 50% 28%, #3a7bff 0%, #0d327d 62%, #061842 100%)",
    dot: "#38e1ff",
    ring: "#38c6e8",
    rim: "#8ae8ff",
  },
};

/** 選んだ あとの 動き。turn＝1回 まわって 見せる・peek＝後ろを ちらっと 見せる・sway＝左右を 見せる・hop＝その場で はずむ。 */
export type Show = "turn" | "peek" | "sway" | "hop";

/** 手で 回した 角度と いきおい。画面の 部品（pointer）が 書き、3D が 毎こま 読む。 */
export interface Spin {
  on: boolean;
  x: number;
  at: number;
  offset: number;
  speed: number;
}
export const newSpin = (): Spin => ({ on: false, x: 0, at: 0, offset: 0, speed: 0 });
