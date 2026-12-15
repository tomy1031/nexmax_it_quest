import type { UiKey } from "@/lib/t";

/**
 * オープニングの「ストーリー」の 中身（docs/design/18_オープニングのストーリー.md）。
 * 文は content/ui.json の story.*。絵の 場所と 順番は ここ 1か所に まとめる。
 *
 * 絵: image は 本物の 絵（Antigravity が 作る。docs/codex/オープニングの絵.md・scripts/story_pictures.mjs）。
 * 本物が まだ 無い 間は draft（今 ある 絵）が 出る（StoryPicture が image → draft の 順に 読む）。
 */

export type StoryIcon = { src: string; label: UiKey; round?: boolean };

export type StoryPage =
  /** 1枚の 絵。work が ある ときは 絵の 上に 名前と アイコンを 出す（4〜7枚目の 勉強する 中身）。 */
  | {
      kind: "picture";
      text: UiKey;
      image: string;
      draft: string;
      work?: { n: number; name: UiKey; icon: string };
    }
  /** アイコンを 3つ 並べる（3枚目の 学べる こと・8枚目の 授業の 受け方）。flow は 間に 矢印を 入れる。 */
  | { kind: "icons"; text: UiKey; icons: StoryIcon[]; flow?: boolean };

const S = "img/story/";

export const STORY_PAGES: StoryPage[] = [
  {
    kind: "picture",
    text: "story.1",
    image: `${S}world.webp`,
    // 仮: ステージ選択の 地球儀の 3D の 写真（字の 札を 消して 撮った）
    draft: `${S}draft-world.webp`,
  },
  {
    kind: "picture",
    text: "story.2",
    image: `${S}itquest.webp`,
    draft: "img/words/gamen.webp",
  },
  {
    kind: "icons",
    text: "story.3",
    icons: [
      { src: "img/ui/flow/speak.webp", label: "story.icon.speak" },
      { src: "img/ui/flow/ear.webp", label: "story.icon.listen" },
      { src: "img/ui/flow/clock.webp", label: "story.icon.rule" },
    ],
  },
  {
    kind: "picture",
    text: "story.4",
    image: `${S}work-1.webp`,
    draft: "img/words/uchiawase.webp",
    work: { n: 1, name: "story.work.1", icon: "img/ui/flow/laptop.webp" },
  },
  {
    kind: "picture",
    text: "story.5",
    image: `${S}work-2.webp`,
    draft: "img/words/kinmusaki.webp",
    work: { n: 2, name: "story.work.2", icon: "img/ui/flow/office.webp" },
  },
  {
    kind: "picture",
    text: "story.6",
    image: `${S}work-3.webp`,
    draft: "img/words/meeting.webp",
    work: { n: 3, name: "story.work.3", icon: "img/ui/flow/handshake.webp" },
  },
  {
    kind: "picture",
    text: "story.7",
    image: `${S}work-4.webp`,
    draft: "img/words/project.webp",
    work: { n: 4, name: "story.work.4", icon: "img/ui/flow/smartphone.webp" },
  },
  {
    kind: "icons",
    text: "story.8",
    flow: true,
    icons: [
      { src: "img/words/tamesu.webp", label: "story.icon.try", round: true },
      { src: "img/ui/menu-tip.webp", label: "story.icon.hint" },
      { src: "img/ui/flow/memo.webp", label: "story.icon.nippo" },
    ],
  },
];

/**
 * ストーリーの 最初の ムービー。**仮（アテ）**: tomy さん 2026-12-15「ムービーは べっと 検討するので、アテで 入れて おいてください」。
 * 今 ある 絵を ゆっくり 切りかえる スライドで、最後に「ようこそ」と 世界の 名前だけ 出す。ナレーションは 無い。
 *
 * 本物に 替える ときは、ここ 1か所を 差しかえる:
 * - 動画が できたら { kind: "video", src: "video/opening.mp4", end: … } に する（OpeningMovie が video を 流す）。
 * - 3D の カメラ映像に する ときは、OpeningMovie の kind を 1つ 足す（場面と カメラの 道すじを ここに 書く）。
 * 4つ目〜7つ目の 場面は、あとの 4〜7枚目（勉強する 中身）と 同じ 順番に そろえる。
 */
export type MovieShot = { image: string; seconds: number };
export type MovieEnd = { image: string };
export type OpeningMovieDef =
  | { kind: "slides"; shots: MovieShot[]; end: MovieEnd }
  | { kind: "video"; src: string; end: MovieEnd };

export const OPENING_MOVIE: OpeningMovieDef = {
  kind: "slides",
  shots: [
    // 朝の 電車 → 町を 歩く → 会社の ビルに 着く
    { image: "img/words/chikatetsu.webp", seconds: 3.5 },
    { image: "img/words/tatemono.webp", seconds: 3.5 },
    { image: "img/words/honsha.webp", seconds: 3.5 },
    // これからの 仕事（4〜7枚目と 同じ 順番）
    { image: "img/words/uchiawase.webp", seconds: 2.5 },
    { image: "img/words/kinmusaki.webp", seconds: 2.5 },
    { image: "img/words/meeting.webp", seconds: 2.5 },
    { image: "img/words/gamen.webp", seconds: 2.5 },
  ],
  // 最後: ネクストシティ大阪の 地球儀に「ようこそ」「ネクストシティ大阪」
  end: { image: `${S}draft-world.webp` },
};
