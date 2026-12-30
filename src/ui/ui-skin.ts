import { useSettings } from "@/lib/store";

/**
 * 画面 全体の 見た目の 下じたく（src/styles/app.css が 使う 変数と 印）。読みこむだけで 1回 動く。
 * - --ui-emoji-1〜5: 絵文字の 代わりの 絵の 表（src/ui/EmojiPic.tsx）。読みこめた ときだけ data-emoji を 付ける
 *   （読みこめない ときは、もとの 絵文字が そのまま 出る）。
 * - --ui-btn-icons: ボタンの カラーアイコンの 表（src/ui/BtnIcon.tsx）。
 * - data-quality="low": 画質「かるい」。地の 模様・はずむ 動きを 止める。
 */
const BASE = import.meta.env.BASE_URL;

if (typeof document !== "undefined") {
  const root = document.documentElement;
  const mark = (quality: string) => {
    root.dataset.quality = quality;
  };
  mark(useSettings.getState().quality);
  useSettings.subscribe((s) => mark(s.quality));

  // ボタンの アイコン（src/ui/BtnIcon.tsx）は さいしょの 画面から 使う
  root.style.setProperty("--ui-btn-icons", `url("${BASE}img/ui/emoji/btn-icons.webp")`);

  const load = (n: number) => {
    const src = `${BASE}img/ui/emoji/emoji-${n}.webp`;
    root.style.setProperty(`--ui-emoji-${n}`, `url("${src}")`);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => root.setAttribute(`data-emoji${n}`, "");
    img.src = src;
  };
  load(1);
  load(2);
  // 出番の 少ない 表は、さいしょの 画面が 出て 手が 空いてから 読む（3D で 手が 空かない ときも 3秒で 読む）
  const rest = () => [3, 4, 5].forEach(load);
  if (window.requestIdleCallback) window.requestIdleCallback(rest, { timeout: 3000 });
  else window.setTimeout(rest, 400);
}

/** 動きを 出さない とき（画質「かるい」・動きを 減らす 設定）。 */
export function isCalm(): boolean {
  return (
    useSettings.getState().quality === "low" ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true)
  );
}
