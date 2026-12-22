/**
 * オープニングの 動画の 時間割（docs/design/24_オープニングの動画.md）。上から 順に つなぐ。
 *   cg    CGの 場面（/factory?film=<名前>）。2つ 書くと 左右に 分ける
 *   play  プレイ映像（play-clips.mjs）
 *   secs  長さ・fade 前の 場面と 重ねて 切りかえる 長さ（秒）・gray 色を ぬく（昔の 思い出）
 */
export const FPS = 24;
export const TIMELINE = [
  { cg: ["room-f", "room-m"], secs: 6.25 },
  { cg: ["phone-f", "phone-m"], secs: 7.75, fade: 0.25 },
  { cg: ["pair"], secs: 4.25, fade: 0.35 },
  { play: "lost-train", secs: 1.75, gray: true, fade: 0.3 },
  { play: "lost-shop", secs: 1.75, gray: true },
  { play: "lost-meeting", secs: 1.75, gray: true },
  { cg: ["book"], secs: 11.75, fade: 0.4 },
  { cg: ["globe-day"], secs: 5.5, fade: 0.5 },
  { play: "oops-frog", secs: 3, fade: 0.25 },
  { play: "oops-seat", secs: 3 },
  { play: "raise-hand", secs: 3.5 },
  { cg: ["first-light"], secs: 3.25, fade: 0.4 },
  { cg: ["work"], secs: 13, fade: 0.3 },
  { play: "talk-chorei", secs: 1.25 },
  { play: "talk-lunch", secs: 1.25 },
  { play: "talk-kanpai", secs: 1.25 },
  { play: "talk-meeting", secs: 1.25 },
  { play: "talk-iraii", secs: 1.25 },
  { play: "talk-seat", secs: 1.25 },
  { cg: ["finale"], secs: 7, fade: 0.4 },
  { cg: ["promise"], secs: 4.75, fade: 0.4 },
  { cg: ["merge"], secs: 4.25, fade: 0.4 },
];
