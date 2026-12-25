import "@/ui/ui-skin";
import { Fragment, type CSSProperties } from "react";

/**
 * 絵文字の 代わりの 絵（docs/design/29_見た目と操作の手本.md §3「アイコン」）。
 * 絵は public/img/ui/emoji/emoji-1〜5.webp の 表（横8 × たて5 ます）。並びは tools/textures/art_ui-core.py（1・2）と
 * icons_u1.py（3〜5）と 同じ。
 * もとの 絵文字は 字の まま 残し、透明に して 絵を 重ねる（読み上げ・写し取り・テストの 文字は 変わらない）。
 * 表に 無い 絵文字は、今までどおり 字で 出る。
 */

/** 1まいごとの ます（左上から 右へ）。1つの 絵を 意味の 近い 絵文字で 分け合う。 */
const SHEETS: readonly (readonly string[])[] = [
  [
    "💡",
    "💬💭🗨",
    "📅📆🗓",
    "❌✖",
    "✅✔☑",
    "📄📃📑",
    "📋",
    "🏢",
    "💴💰💵🪙",
    "📝🗒📒📓",
    "👀👁",
    "🍵",
    "👥👪👫🧑‍🤝‍🧑",
    "✏✍🖊",
    "📍📌",
    "🏠🏡🏘",
    "🎤",
    "🙋",
    "📞☎",
    "🧪",
    "🍱🥢",
    "➡⏩⏭",
    "⭕",
    "🧾",
    "📦",
    "📖📘🔖",
    "💻⌨",
    "🔍🔎",
    "🙇🙏",
    "✉📧📨📩💌",
    "🤝",
    "🖥",
    "📱",
    "👍",
    "⏳⌛",
    "🧮🔢",
    "🗺",
    "🪪📛",
    "⭐🌟",
    "🌴",
  ],
  [
    "🏪🏬",
    "❓",
    "⏰🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛🕠⏱🕰",
    "🌙",
    "🏯",
    "👉",
    "🎯",
    "🔒🔐",
    "👤🧑",
    "⚠❗",
    "👔",
    "📷",
    "✨",
    "🗣",
    "📚",
    "🎉",
    "🎫🎟",
    "🔁🔄",
    "🚃🚉🚆🚇",
    "🌱",
    "🗂📁📂",
    "🔥",
    "🔊",
    "🪑",
    "☀",
    "🌸",
    "🍙",
    "📊📈",
    "🔧🛠🧰",
    "🏷",
    "🌏🌐🌍",
    "🎁",
    "🔑",
    "📣📢",
    "📜",
    "👂",
    "☂☔🌂",
    "💼",
    "🏆",
    "⚙",
  ],
  [
    "😊🙂😀😄",
    "🤔",
    "😢😭😥",
    "😲😱😮",
    "🐞🐛",
    "🤖",
    "🎨🖌",
    "📐📏",
    "🚫⛔",
    "🗑",
    "🎧",
    "🏅🥇",
    "🖼",
    "📮📬",
    "🚀",
    "🎓",
    "🧩",
    "🔗",
    "🖨",
    "➕",
    "🎵🎶",
    "👕",
    "🔤",
    "🎬",
    "🎭",
    "🙈",
    "🔔",
    "🧳",
    "👷⛑",
    "⚡🔌",
    "🛡",
    "📎🖇",
    "✂",
    "🗄",
    "💳",
    "📰",
    "🧹",
    "⚖",
    "🎮",
    "📥",
  ],
  [
    "🚪",
    "🚶",
    "🏫",
    "🏦🏛",
    "🏥🩺",
    "⛩",
    "🏮",
    "🎆🎇",
    "🎍",
    "🛒",
    "🛍👜",
    "🍳🍽",
    "🍚",
    "🍜",
    "🍗",
    "🍲",
    "☕",
    "🥤🧃",
    "💊",
    "🔋",
    "🧸",
    "🚄🚅",
    "✈🛫",
    "🚚",
    "🚲",
    "🦌",
    "🌊",
    "💧",
    "☁",
    "🌅🌄🌇",
    "🏨🏙",
    "👏",
    "💮",
    "♻",
    "👘",
    "🎒",
    "🛏🛌",
    "🔓",
    "🌳🌲",
    "🌀",
  ],
  [
    "🙅",
    "🧍",
    "👨👨‍💼🧑‍💼👩‍💼",
    "🧑‍🎓👨‍🎓👩‍🎓",
    "🧑‍💻👨‍💻👩‍💻",
    "👩",
    "🤐",
    "😟",
    "🌫",
    "🔴",
    "🔵",
    "🟢",
    "🟡",
    "🟦",
    "🟨",
    "⬜",
    "🍛",
    "🍞",
    "🪟",
    "🗻⛰",
    "🚩🏁",
    "🚗🚙",
    "🃏🎴",
    "💪",
    "🐷",
    "🧥",
    "🪜",
    "💾",
    "🚨",
    "📤",
    "🎂",
    "✋🖐",
    "🕵",
    "🧭",
    "🧢",
    "🪣",
    "🛁",
    "🚽",
    "🐙",
    "🔦",
  ],
];
/** 向きだけ ちがう 絵文字（同じ 絵を 回す）。 */
const TURNED: Record<string, readonly [string, CSSProperties]> = {
  "👆": ["👉", { rotate: "-90deg" }],
  "☝": ["👉", { rotate: "-90deg" }],
  "👇": ["👉", { rotate: "90deg" }],
  "👈": ["👉", { scale: "-1 1" }],
  "⬅": ["➡", { scale: "-1 1" }],
  "⬆": ["➡", { rotate: "-90deg" }],
  "⬇": ["➡", { rotate: "90deg" }],
};

/** 絵文字 1つ（つなぎ U+200D で できた 組は、組で 1つ）。 */
const ONE = /\p{Emoji}(?:\u200d\p{Emoji})*/gu;
type Cell = { sheet: number; style: CSSProperties };
const CELLS = new Map<string, Cell>();
SHEETS.forEach((cells, s) =>
  cells.forEach((group, i) => {
    const style = {
      backgroundPosition: `${((i % 8) / 7) * 100}% ${(Math.floor(i / 8) / 4) * 100}%`,
    };
    for (const ch of group.match(ONE)!) CELLS.set(ch, { sheet: s + 1, style });
  }),
);
for (const [ch, [from, turn]] of Object.entries(TURNED)) {
  const cell = CELLS.get(from)!;
  CELLS.set(ch, { sheet: cell.sheet, style: { ...cell.style, ...turn } });
}

/**
 * 表に ある 絵文字を 見つける。はだの 色の 付いた 物と、表に 無い つなぎ（ZWJ）の 組は 別の 絵なので さわらない。
 * ✔ ✖ ☑ は 字としても 使う（ボタンの 中の 白い ✔）ので、絵文字の 印（U+FE0F）が 付いた ときだけ 絵に する。
 */
const TEXT_LIKE = "✔✖☑";
const JOINED = [...CELLS.keys()].filter((c) => c.includes("\u200d"));
const PLAIN = [...CELLS.keys()]
  .filter((c) => !TEXT_LIKE.includes(c) && !JOINED.includes(c))
  .join("");
const FOUND = new RegExp(
  `(?<!\\u200d)(?:${JOINED.join("|")}|[${PLAIN}]\\ufe0f?|[${TEXT_LIKE}]\\ufe0f)(?![\\u200d\\u{1f3fb}-\\u{1f3ff}])`,
  "gu",
);
const cellOf = (ch: string) => CELLS.get(ch.replace("\ufe0f", ""));

/** 絵文字 1つを 絵で 出す。大きさは 字の 大きさ（text-2xl など）で 決まる。表に 無ければ 字の まま。 */
export function EmojiPic({ ch, className = "" }: { ch: string; className?: string }) {
  const cell = cellOf(ch);
  return (
    <span
      className={`${cell ? `emo emo-${cell.sheet}` : ""} ${className}`.trim()}
      style={cell?.style}
    >
      {ch}
    </span>
  );
}

/** 文の 中の 絵文字だけを 絵に する（RubyText は これを 自動で 使う。ふりがなの 無い 文にも 使える）。 */
export function EmojiText({ text }: { text: string }) {
  // test() は つぎの 位置を おぼえ、matchAll が 最初の 絵文字を とばすので 使わない
  if (text.search(FOUND) < 0) return text;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(FOUND)) {
    if (m.index > at) out.push(<Fragment key={at}>{text.slice(at, m.index)}</Fragment>);
    out.push(<EmojiPic key={`e${m.index}`} ch={m[0]} />);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(<Fragment key={at}>{text.slice(at)}</Fragment>);
  return <>{out}</>;
}

/** えらぶ 札（.opt）の 左に 出る 指の 印。札に のせた とき・選んだ ときだけ 見える（app.css）。 */
export function OptHand() {
  return (
    <svg viewBox="0 0 32 32" className="opt-hand h-7 w-7" aria-hidden>
      <path
        d="M17.5 8.2h9.3a2.7 2.7 0 0 1 0 5.4h-7.2 2.3a2.4 2.4 0 0 1 .4 4.7 2.4 2.4 0 0 1-1.3 4.3 2.3 2.3 0 0 1-2.2 3.2H11c-4 0-7-3-7-7.3 0-3.6 2-6 5-7.7l5-3.5c1.6-1.1 3.6-.6 3.5.9z"
        fill="#fff3dc"
        stroke="#6b4a33"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
