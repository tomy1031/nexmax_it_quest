/**
 * オープニングの 動画に 入れる プレイ映像の 一覧（docs/design/24_オープニングの動画.md）。
 *   until  この セリフ（一部）か パネルが 出るまで 台本を 進めてから 撮る
 *   secs   撮る 長さ（秒）
 *   show   セリフの ほかに 見せる 画面の 部品
 *   emote  撮りはじめて すこし あとに 手を あげる・おじぎを する
 *   mask   セリフを「？？？」に する（日本に 来た ばかりの ときの 聞こえ方）
 */
export const PLAY_CLIPS = {
  // 3. 日本に 来た とき、何も 分かりませんでした
  "lost-train": {
    who: "f",
    stage: "stage1",
    from: "s09-train",
    until: "",
    secs: 2.4,
    mask: true,
    bare: true,
  },
  "lost-shop": {
    who: "m",
    stage: "konbini",
    from: "s02-register",
    until: "いらっしゃいませ",
    secs: 2.4,
    mask: true,
  },
  "lost-meeting": {
    who: "f",
    stage: "stage3",
    from: "s03-listen",
    until: "まず",
    secs: 2.4,
    mask: true,
  },
  // 6. 間違えても 大丈夫
  "oops-frog": {
    who: "m",
    stage: "stage1",
    from: "s15-hall",
    until: "着ぐるみ",
    outfit: "kigurumi",
    secs: 3,
  },
  "oops-seat": { who: "f", stage: "stage1", from: "s15-hall", until: "前の 方に", secs: 3 },
  // はじめて 通じた
  "raise-hand": {
    who: "m",
    stage: "lunch",
    from: "s02-order",
    until: "wait:emote:raise",
    emote: "raise",
    secs: 3.6,
  },
  // コミュニケーションを たくさん 練習しましょう
  "talk-chorei": {
    who: "f",
    stage: "ticket",
    from: "t01-chorei",
    until: "朝礼を 始めます",
    secs: 2.2,
  },
  "talk-konbini": {
    who: "f",
    stage: "konbini",
    from: "s02-register",
    until: "お願いします。",
    secs: 2.2,
  },
  "talk-lunch": { who: "m", stage: "lunch", from: "s03-eat", until: "たくさん 食べて", secs: 2.2 },
  "talk-meeting": {
    who: "m",
    stage: "stage3",
    from: "s04-question",
    until: "質問しましょう",
    secs: 2.2,
  },
  "talk-seat": {
    who: "m",
    stage: "nomikai",
    from: "s01-seat",
    until: "いらっしゃいませ",
    secs: 2.2,
  },
  "talk-kanpai": {
    who: "f",
    stage: "nomikai",
    from: "s02-kanpai",
    until: "これから よろしく",
    secs: 2.4,
    bare: true,
  },
  "talk-iraii": { who: "f", stage: "irai", from: "s03-shitsumon", until: "いい 質問", secs: 2.2 },
};
