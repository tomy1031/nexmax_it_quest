import openingJson from "@content/movies/opening.json";
import type { MovieData } from "@/content/schema";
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
 * ストーリーの 最初の ムービー（docs/design/24_オープニングの動画.md）。
 * 2032年の 自分から 電話が 来て、ネクストシティ大阪を 見せて くれる。セリフと 字幕の 時間は content/movies/opening.json。
 * 動画の 中には 字幕を 焼きこんで いない（ふりがなを 読み方の データから 付けて、画面の 上に 重ねる）。
 */
export type OpeningMovieDef = {
  /** 上から 順に、流せる 形式の ものを 使う。 */
  sources: { src: string; type: string }[];
  /** 読みこむ 間の 絵。 */
  poster: string;
  captions: MovieData;
  /** おわりの「ようこそ」「ネクストシティ大阪」の 後ろの 絵。 */
  end: { image: string };
};

export const OPENING_MOVIE: OpeningMovieDef = {
  sources: [
    { src: openingJson.video.replace(/\.mp4$/, ".webm"), type: "video/webm" },
    { src: openingJson.video, type: "video/mp4" },
  ],
  poster: "video/opening-poster.webp",
  captions: openingJson as MovieData,
  end: { image: `${S}draft-world.webp` },
};
