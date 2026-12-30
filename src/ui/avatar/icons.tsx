import type { ReactNode } from "react";

/** 着がえの 画面の 丸くて 太い しるし（線の 絵。キャラクターでは ない）。 */

export type PartIcon = "presets" | "face" | "hair" | "outfit" | "items";

/** 種類の 絵の しるし（丸い 地に、おすすめ・顔・髪・服・小物）。 */
export function PartPic({ id, className }: { id: PartIcon; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <circle cx="20" cy="20" r="20" fill="#fffaf0" />
      {PART_ART[id]}
    </svg>
  );
}

const PART_ART: Record<PartIcon, ReactNode> = {
  presets: (
    <>
      <path
        d="M20 7.5l3.7 7.4 8.2 1.2-6 5.7 1.5 8.1-7.4-3.9-7.4 3.9 1.5-8.1-6-5.7 8.2-1.2z"
        fill="#f6b52e"
        stroke="#f6b52e"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 17.6l3.4-.7 1.6-3.2"
        fill="none"
        stroke="#fff3c9"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  ),
  face: (
    <>
      <circle cx="20" cy="20.5" r="12" fill="#ffd2ad" />
      <ellipse cx="15.4" cy="19.6" rx="1.9" ry="2.9" fill="#4a2f2a" />
      <ellipse cx="24.6" cy="19.6" rx="1.9" ry="2.9" fill="#4a2f2a" />
      <circle cx="11.8" cy="24.4" r="2.2" fill="#ff9c96" />
      <circle cx="28.2" cy="24.4" r="2.2" fill="#ff9c96" />
      <path
        d="M17 25.4c1.8 2 4.2 2 6 0"
        fill="none"
        stroke="#7a2b22"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  ),
  hair: (
    <>
      <circle cx="20" cy="22.5" r="10" fill="#ffd2ad" />
      <path
        d="M8.2 25C6.4 14 11.8 7.2 20.4 7.2S33.4 14 31.8 25c-2.6-1.6-3.6-4.4-3.8-7.6-3.4 1.2-7.6.6-10-1.8-1.4 2.6-3.8 4-6 4.4-.4 2-1.6 3.8-3.8 5z"
        fill="#7d4f35"
      />
      <path
        d="M13.4 12.4c2-1.8 4.6-2.6 7.4-2.4"
        fill="none"
        stroke="#b98562"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  outfit: (
    <>
      <path
        d="M14.6 9.6l-7 5 3 6 2.8-1.4V30h13.2V19.2l2.8 1.4 3-6-7-5c-1.4 3-9.4 3-10.8 0z"
        fill="#4f86c6"
        stroke="#4f86c6"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M14.8 9.4c1.6 5 8.8 5 10.4 0"
        fill="none"
        stroke="#fffaf0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect x="16" y="22" width="8" height="5" rx="2" fill="#8db7e4" />
    </>
  ),
  items: (
    <>
      <path d="M8 21.4C8 13 13 8.8 19.4 8.8S30.8 13 30.8 21.4z" fill="#e8685c" />
      <path
        d="M7.4 21.2h21c3.6 0 5.6 1.4 5.6 3.4 0 1.6-1.8 2-4 1.6-7-1.4-15-1.4-22 0-2.8.4-3.2-5-.6-5z"
        fill="#c74f46"
      />
      <circle cx="19.4" cy="9" r="2.2" fill="#c74f46" />
      <path
        d="M12.6 17.4c.6-2.4 2-4 4-4.8"
        fill="none"
        stroke="#ffb3a8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
};

/** 顔の 小さい 種類の 絵（線と 面だけ。カードの 絵が まだ 自分の 顔で 描かれて いない 時も、何の 種類か 分かる）。 */
export function FacePic({ id }: { id: FaceIcon }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden>
      {FACE_ART[id]}
    </svg>
  );
}
export type FaceIcon =
  | "faceShape"
  | "skin"
  | "eyes"
  | "eyebrow"
  | "nose"
  | "mouth"
  | "cheek"
  | "faceMark"
  | "beard"
  | "hair"
  | "topPattern";

const SKIN = "#ffd2ad";
const pen = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const FACE_ART: Record<FaceIcon, ReactNode> = {
  faceShape: (
    <>
      <path d="M20 6C11 6 6 13 6 21c0 8 6 13.5 14 13.5S34 29 34 21C34 13 29 6 20 6z" fill={SKIN} />
      <path
        d="M20 6C11 6 6 13 6 21c0 8 6 13.5 14 13.5S34 29 34 21C34 13 29 6 20 6z"
        stroke="#a9694a"
        strokeWidth="2.6"
        strokeDasharray="4 4.4"
        {...pen}
      />
    </>
  ),
  skin: (
    <>
      <circle cx="15" cy="14.5" r="8.5" fill="#ffe3cc" />
      <circle cx="26" cy="17" r="8.5" fill="#dda57a" />
      <circle cx="18" cy="26" r="8.5" fill="#8d5d3e" />
    </>
  ),
  eyes: (
    <>
      <ellipse cx="20" cy="21" rx="10" ry="12.5" fill="#3f2620" />
      <path d="M10.6 25a10 12.5 0 0 0 18.8 0c-5-4-13.8-4-18.8 0z" fill="#a4622f" />
      <circle cx="15.8" cy="15" r="4" fill="#fff" />
      <circle cx="24.5" cy="25.5" r="2" fill="#fff" />
      <path d="M8 13c4-6.5 20-6.5 24 0" stroke="#3f2620" strokeWidth="3" {...pen} />
    </>
  ),
  eyebrow: (
    <>
      <path d="M6 17c2-4.5 6-6.5 11-5.5" stroke="#5a3a2a" strokeWidth="5" {...pen} />
      <path d="M34 17c-2-4.5-6-6.5-11-5.5" stroke="#5a3a2a" strokeWidth="5" {...pen} />
      <ellipse cx="12" cy="26.5" rx="3" ry="4.2" fill="#cbb29c" />
      <ellipse cx="28" cy="26.5" rx="3" ry="4.2" fill="#cbb29c" />
    </>
  ),
  nose: (
    <>
      <path
        d="M21 7c-1 6-3.5 9.5-6.5 13.5-3 4.5 0 9 5.5 9s8.5-3 6.5-6.5"
        fill={SKIN}
        stroke="#d98a62"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  mouth: (
    <>
      <path d="M8 15.5c4 2.5 20 2.5 24 0 .5 9-4.5 16-12 16s-12.5-7-12-16z" fill="#a8343a" />
      <path d="M12.5 27.5c3-3.5 12-3.5 15 0-2 2.5-4.5 4-7.5 4s-5.5-1.5-7.5-4z" fill="#ff8d8a" />
      <path d="M10.5 16.6c5 1.6 14 1.6 19 0l-.6 3.2c-4.6 1.4-13.2 1.4-17.8 0z" fill="#fff" />
    </>
  ),
  cheek: (
    <>
      <circle cx="20" cy="20" r="14" fill={SKIN} />
      <ellipse cx="11.5" cy="24" rx="5" ry="3.8" fill="#ff8f8a" />
      <ellipse cx="28.5" cy="24" rx="5" ry="3.8" fill="#ff8f8a" />
      <circle cx="15.5" cy="17" r="1.9" fill="#4a2f2a" />
      <circle cx="24.5" cy="17" r="1.9" fill="#4a2f2a" />
    </>
  ),
  faceMark: (
    <>
      <g transform="rotate(-32 20 20)">
        <rect x="4.5" y="13.5" width="31" height="13" rx="6.5" fill="#f3b98a" />
        <rect x="14" y="13.5" width="12" height="13" fill="#ffe6cb" />
        <g fill="#c98a5a">
          <circle cx="17.5" cy="17.8" r="1.2" />
          <circle cx="22.5" cy="17.8" r="1.2" />
          <circle cx="17.5" cy="22.3" r="1.2" />
          <circle cx="22.5" cy="22.3" r="1.2" />
        </g>
      </g>
    </>
  ),
  beard: (
    <path
      d="M20 15.5c-2-3-6.5-3-8.5 0-1.8 2.7-4 3.2-6.5 2 .5 5.5 9.5 8.5 15 3.5 5.5 5 14.5 2 15-3.5-2.5 1.2-4.7.7-6.5-2-2-3-6.5-3-8.5 0z"
      fill="#5a3a2a"
    />
  ),
  hair: (
    <>
      <path d="M20 5c5.5 7.5 10 12.5 10 19a10 10 0 0 1-20 0c0-6.5 4.5-11.5 10-19z" fill="#8a5636" />
      <path d="M20 5c5.5 7.5 10 12.5 10 19a10 10 0 0 1-10 10z" fill="#f28aa6" />
      <path
        d="M14.5 23.5c0 3 1.5 5 3.5 6"
        stroke="#fff"
        strokeOpacity=".7"
        strokeWidth="2.6"
        {...pen}
      />
    </>
  ),
  topPattern: (
    <>
      <rect x="5" y="5" width="30" height="30" rx="7" fill="#fff0cf" />
      <g fill="#e8707f">
        <circle cx="12.5" cy="12.5" r="3.4" />
        <circle cx="27.5" cy="12.5" r="3.4" />
        <circle cx="20" cy="20" r="3.4" />
        <circle cx="12.5" cy="27.5" r="3.4" />
        <circle cx="27.5" cy="27.5" r="3.4" />
      </g>
    </>
  ),
};
