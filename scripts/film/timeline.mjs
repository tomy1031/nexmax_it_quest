/**
 * オープニングの 動画の 時間割（docs/design/24_オープニングの動画.md）。上から 順に つなぐ。
 *   cg    CGの 場面（/factory?film=<名前>）。2つ 書くと 左右に 分ける
 *   play  プレイ映像（play-clips.mjs）
 *   secs  長さ・gray 色を ぬく（昔の 思い出）・split 赤みと 青みを 左右に ずらす（px。よく 見えない 気持ち）
 *
 * 前の 場面からの 切りかえ（どれか 1つ。無ければ ぱっと 変わる）。形は layers.py が 作る。場面の 秒数は 変わらない。
 *   fade  重ねて 切りかえる 長さ（秒）
 *   cut   { kind, secs, lead, … }  lead は、場面の 境目の 何秒 前に 始めるか（書かないと 0。band だけ secs の 半分）
 *     kind "iris"  丸い 窓が 開く。at: [[x, y], …]（窓の まん中。2つ 書くと 左右の 半分ずつ）
 *     kind "band"  色の 帯が ななめに 通る。color: "#d9566b"・back: true（右から 左へ）
 *     kind "zoom"  四角が 広がって 次の 場面に なる。from: [[x, y, 幅, 高さ], …]・round（角の 丸み）
 *     kind "spin"  丸が くるっと 回って 開く。at: [x, y]
 *     kind "open"  まん中の 線から、左右の 画面が 両がわへ 開く
 *   x・y は 1600×900 の 座標。1つ目の 場面の iris は、あたたかい 色の 紙から 開く。
 */
export const FPS = 24;
/** 読みこむ 間の 絵（表紙）に する 秒。はじめの 丸い 窓が 開ききった 後。 */
export const POSTER = 1.5;
export const TIMELINE = [
  {
    cg: ["room-f", "room-m"],
    secs: 6.25,
    cut: {
      kind: "iris",
      secs: 1.25,
      at: [
        [392, 440],
        [1194, 440],
      ],
    },
  },
  {
    cg: ["phone-f", "phone-m"],
    secs: 7.75,
    // スマホの 画面が ひろがる（数は graphics/part1-tools.ts の ZOOM と 同じに する）
    cut: {
      kind: "zoom",
      secs: 0.5,
      lead: 0.2,
      from: [
        [236, 116, 376, 744],
        [1036, 116, 376, 744],
      ],
      round: 42,
    },
  },
  { cg: ["pair"], secs: 4.25, cut: { kind: "open", secs: 0.65, lead: 0.6 } },
  { play: "lost-train", secs: 1.75, gray: true, split: 2.5, fade: 0.3 },
  { play: "lost-shop", secs: 1.75, gray: true, split: 2.5 },
  { play: "lost-meeting", secs: 1.75, gray: true, split: 2.5 },
  { cg: ["book"], secs: 11.75, fade: 0.4 },
  { cg: ["globe-day"], secs: 5.5, cut: { kind: "iris", secs: 0.6, at: [[800, 455]] } },
  // 町へ 速く 寄った すぐ 後は 回さない（目が まわる）。次からも 少しだけ 回す（turn）
  { play: "oops-frog", secs: 3, cut: { kind: "iris", secs: 0.55, at: [[800, 420]] } },
  { play: "oops-seat", secs: 3, cut: { kind: "spin", secs: 0.55, at: [660, 430], turn: -30 } },
  { cg: ["please"], secs: 3.5, cut: { kind: "spin", secs: 0.55, at: [900, 440], turn: -25 } },
  {
    cg: ["first-light"],
    secs: 3.25,
    // 2人の 顔の 間の 光の 玉から（part2-again.ts の BURST）
    cut: { kind: "iris", secs: 0.6, lead: 0.1, at: [[850, 300]] },
  },
  // 明かりの ついた 会社の 窓（655, 320）が ひらいて、会社の 中へ
  { cg: ["work"], secs: 13, cut: { kind: "iris", secs: 0.55, at: [[655, 320]] } },
  // 帯は 右から 左へ。左の 丸と 札の 所で 消えるので、目が 先に そこへ 行く
  {
    play: "talk-chorei",
    secs: 1.25,
    cut: { kind: "band", secs: 0.5, color: "#d9566b", back: true },
  },
  {
    play: "talk-lunch",
    secs: 1.25,
    cut: { kind: "band", secs: 0.5, color: "#2a9f70", back: true },
  },
  {
    play: "talk-kanpai",
    secs: 1.25,
    cut: { kind: "band", secs: 0.5, color: "#c2730f", back: true },
  },
  {
    play: "talk-meeting",
    secs: 1.25,
    cut: { kind: "band", secs: 0.5, color: "#1f7a86", back: true },
  },
  {
    play: "talk-iraii",
    secs: 1.25,
    cut: { kind: "band", secs: 0.5, color: "#7a5b46", back: true },
  },
  { play: "talk-seat", secs: 1.25, cut: { kind: "band", secs: 0.5, color: "#d9566b", back: true } },
  // 左の 光の 道の おわり（110, 640）から、夜の 町が ひらく
  { cg: ["finale"], secs: 7, cut: { kind: "iris", secs: 0.6, at: [[110, 640]] } },
  // 町の 名前から おりて きた 光が ノートに 着いて、そこから ひらく
  { cg: ["promise"], secs: 4.75, cut: { kind: "iris", secs: 0.5, lead: 0.2, at: [[800, 600]] } },
  { cg: ["merge"], secs: 4.25, fade: 0.4 },
];
