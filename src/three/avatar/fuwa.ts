/** 見本: 丸顔（頭は たてと よこが ほぼ 同じ・いちばん 広いのは ほお・あごは ゆるく 平ら・目は はなれる・鼻は 小さい 三角・口は 細い 線）。?fuwa=1 で 見る。 */
export const FUWA =
  typeof location !== "undefined" && new URLSearchParams(location.search).get("fuwa") === "1";
const q = (k: string, v: number) =>
  Number((typeof location !== "undefined" && new URLSearchParams(location.search).get(k)) || v);
/** 体の つりあい（頭・足・うで・はば）。 */
export const FUWA_BUILD = {
  head: q("bh", 0.98),
  leg: q("bl", 0.97),
  arm: q("ba", 0.92),
  wide: q("bw", 0.85),
};
/** 髪の 束の みぞと 丸みを、どれだけ のこすか（1 = 今の アプリ。小さいほど つるんと した 1まいの 面）。 */
export const SMOOTH = FUWA ? 0.42 : 1;
