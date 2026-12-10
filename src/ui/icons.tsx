/** 画面で使う小さな記号（線の絵）。キャラクターではないので SVG で描いてよい。 */
type P = { className?: string; style?: React.CSSProperties };

export const IconPlay = ({ className, style }: P) => (
  <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden>
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
);

export const IconBook = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z" />
    <path d="M12 6v14" />
  </svg>
);

export const IconGear = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </svg>
);

export const IconMenu = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    aria-hidden
  >
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const IconChat = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M4 5h16v11H9l-5 4z" />
  </svg>
);

export const IconMap = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <circle cx="6" cy="6" r="2" />
    <circle cx="18" cy="18" r="2" />
    <path d="M6 8v4a4 4 0 0 0 4 4h6" />
  </svg>
);

export const IconMemo = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M6 3h9l3 3v15H6z" />
    <path d="M9 10h6M9 14h6M9 18h4" />
  </svg>
);

export const IconBag = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M5 8h14l-1 13H6z" />
    <path d="M9 8a3 3 0 0 1 6 0" />
  </svg>
);

export const IconBulb = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
  </svg>
);

export const IconShirt = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M8 3l4 3 4-3 5 4-3 3v11H6V10L3 7z" />
  </svg>
);

export const IconClose = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    aria-hidden
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconExit = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />
  </svg>
);

export const IconCheck = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    aria-hidden
  >
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

export const IconCamera = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <path d="M4 7h4l2-2h4l2 2h4v12H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
);

/** 開いた本（ボタンのイメージの「ストーリー」の記号）。 */
export const IconBookOpen = ({ className, style }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    style={style}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden
  >
    {/* ひらいた本（左右のページ・まん中の背・ページの行） */}
    <path d="M12 6.4C9.6 4.9 6.3 4.6 2.6 5.3v13.5c3.7-.7 7-.4 9.4 1.2 2.4-1.6 5.7-1.9 9.4-1.2V5.3c-3.7-.7-7-.4-9.4 1.1z" />
    <path d="M12 6.4V20" />
    <path d="M5.2 9.3h4.2M5.2 12.4h4.2M5.2 15.5h4.2M14.6 9.3h4.2M14.6 12.4h4.2M14.6 15.5h4.2" />
  </svg>
);

/** 歯車（ぬりつぶし・8つの歯・まん中に穴。ボタンのイメージの「設定」の記号）。 */
export const IconGearSolid = ({ className, style }: P) => (
  <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden>
    <defs>
      <mask id="gear-hole">
        <rect width="24" height="24" fill="white" />
        <circle cx="12" cy="12" r="3.3" fill="black" />
      </mask>
    </defs>
    <g mask="url(#gear-hole)">
      <circle cx="12" cy="12" r="7.4" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <rect
          key={a}
          x="10.1"
          y="1.6"
          width="3.8"
          height="5"
          rx="1"
          transform={`rotate(${a} 12 12)`}
        />
      ))}
    </g>
  </svg>
);

export const IconUtensils = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M4 11h16v2a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-2z" />
    <path d="M8 7v2M12 6v3M16 7v2" />
    <path d="M3 11h18" />
  </svg>
);

export const IconAward = ({ className }: P) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <circle cx="12" cy="9" r="5.5" />
    <path d="M8.5 13.8L7 21l5-2.5L17 21l-1.5-7.2" />
  </svg>
);

/* --- 見本パネル1準拠の ぷっくり白塗りメニューアイコン（やわらかな立体と縁どり） --- */
const MENU_STROKE = "rgba(74, 52, 38, 0.28)";

export const MenuIconChat = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M27.5 15c4.7 0 8.5 3.1 8.5 7 0 2.1-1.1 4-2.9 5.3l.9 3.6-3.9-1.6c-.8.2-1.7.3-2.6.3-4.7 0-8.5-3.1-8.5-7s3.8-7.6 8.5-7.6z"
      fill="#e8f7f6"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M16.5 8C9.6 8 4 12.6 4 18.2c0 3 1.6 5.8 4.2 7.6L6.8 31l5.6-2.4c1.3.4 2.7.6 4.1.6 6.9 0 12.5-4.6 12.5-10.2S23.4 8 16.5 8z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <circle cx="11.5" cy="18.2" r="1.7" fill="#52b8bd" />
    <circle cx="16.5" cy="18.2" r="1.7" fill="#52b8bd" />
    <circle cx="21.5" cy="18.2" r="1.7" fill="#52b8bd" />
  </svg>
);

export const MenuIconMap = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M5 13l9-3.5v21L5 34V13z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M14 9.5l12 4v21l-12-4v-21z"
      fill="#e7f3ff"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M26 13.5l9-3.5v21l-9 3.5v-21z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M9 24c3-2 6-5 11-2s7-2 11-5"
      fill="none"
      stroke="#58a6f0"
      strokeWidth="2"
      strokeLinecap="round"
      strokeDasharray="2.5 3"
    />
    <path
      d="M20 7.5a5.5 5.5 0 0 0-5.5 5.5c0 4 5.5 9.5 5.5 9.5s5.5-5.5 5.5-9.5A5.5 5.5 0 0 0 20 7.5z"
      fill="#fffef9"
      stroke="#3d8ee0"
      strokeWidth="1.6"
    />
    <circle cx="20" cy="12.8" r="2.1" fill="#4fa2f0" />
  </svg>
);

export const MenuIconMemo = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <rect
      x="7"
      y="7"
      width="22"
      height="27"
      rx="4"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
    />
    <path
      d="M11.5 14h11M11.5 19.5h12M11.5 25h8"
      stroke="#e2b444"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M23.5 22.5l9-9a2.5 2.5 0 0 1 3.5 3.5l-9 9-4.5 1 1-4.5z"
      fill="#fff6d6"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M30 16l3.5 3.5" stroke="#e2a62b" strokeWidth="1.6" />
  </svg>
);

export const MenuIconBag = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M14 14v-3.2a6 6 0 0 1 12 0V14"
      fill="none"
      stroke="#fffef9"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <rect
      x="6"
      y="13"
      width="28"
      height="20"
      rx="6"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
    />
    <path
      d="M6.5 19.5c4 3 23 3 27 0"
      fill="none"
      stroke="#49ba7d"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <rect x="17" y="19" width="6" height="4.5" rx="1.6" fill="#49ba7d" />
  </svg>
);

export const MenuIconTips = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M20 6a10 10 0 0 0-6.2 17.8c1 .9 1.7 2.1 1.7 3.5v.7h9v-.7c0-1.4.7-2.6 1.7-3.5A10 10 0 0 0 20 6z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M16 14.5c.8-2.4 2.8-3.8 5-4"
      fill="none"
      stroke="#f5a5b0"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect
      x="15.5"
      y="28.5"
      width="9"
      height="3.2"
      rx="1.5"
      fill="#ffe4e7"
      stroke={MENU_STROKE}
      strokeWidth="1.2"
    />
    <rect
      x="17"
      y="32.2"
      width="6"
      height="2.6"
      rx="1.3"
      fill="#ffe4e7"
      stroke={MENU_STROKE}
      strokeWidth="1.2"
    />
  </svg>
);

export const MenuIconWords = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M20 11.5c-3.5-2.4-8.5-2.8-13.5-1.7v19.5c5-1.1 10-.7 13.5 1.7V11.5z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M20 11.5c3.5-2.4 8.5-2.8 13.5-1.7v19.5c-5-1.1-10-.7-13.5 1.7V11.5z"
      fill="#fff6dc"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M10 16h6.5M10 20.5h6.5M10 25h5M23.5 16H30M23.5 20.5H30M23.5 25h5"
      stroke="#e0a93a"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export const MenuIconFoods = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <rect
      x="8"
      y="7"
      width="24"
      height="27"
      rx="4.5"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
    />
    <rect x="8" y="7" width="4.5" height="27" rx="2" fill="#ffe1c4" />
    {/* 見本の料理図鑑のようなかわいいシェフ帽 */}
    <path
      d="M16.5 22v-1.2a3.2 3.2 0 0 1-.8-6.2 4.2 4.2 0 0 1 8.1-.5 3.2 3.2 0 0 1 .4 6.2V22h-7.7z"
      fill="#f28c4b"
    />
    <rect x="16.5" y="23" width="7.7" height="2.4" rx="1" fill="#f28c4b" />
  </svg>
);

export const MenuIconCerts = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <path
      d="M15 24l-2.5 10.5L20 31l7.5 3.5L25 24"
      fill="#ffe8a8"
      stroke={MENU_STROKE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <circle cx="20" cy="16.5" r="10" fill="#fffef9" stroke={MENU_STROKE} strokeWidth="1.5" />
    <path d="M20 10.5l1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6z" fill="#f0b034" />
  </svg>
);

export const MenuIconAvatar = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <circle cx="20" cy="14.5" r="7.2" fill="#fffef9" stroke={MENU_STROKE} strokeWidth="1.5" />
    <circle cx="17.5" cy="14" r="1.15" fill="#9a6ee6" />
    <circle cx="22.5" cy="14" r="1.15" fill="#9a6ee6" />
    <path
      d="M17.8 17.2c1.2 1.2 3.2 1.2 4.4 0"
      fill="none"
      stroke="#9a6ee6"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M8.5 33c1.2-6.2 5.7-9.5 11.5-9.5s10.3 3.3 11.5 9.5a2.5 2.5 0 0 1-2.5 3H11a2.5 2.5 0 0 1-2.5-3z"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const MenuIconSettings = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <g fill="#fffef9" stroke={MENU_STROKE} strokeWidth="1.2">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <rect
          key={a}
          x="17"
          y="4.5"
          width="6"
          height="8"
          rx="2.5"
          transform={`rotate(${a} 20 20)`}
        />
      ))}
    </g>
    <circle cx="20" cy="20" r="10.5" fill="#fffef9" stroke={MENU_STROKE} strokeWidth="1.4" />
    <circle cx="20" cy="20" r="4.8" fill="#6ab4f5" />
  </svg>
);

export const MenuIconExit = ({ className }: P) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden>
    <rect
      x="17"
      y="7"
      width="15"
      height="26"
      rx="4"
      fill="#fffef9"
      stroke={MENU_STROKE}
      strokeWidth="1.5"
    />
    <circle cx="27.5" cy="20" r="1.8" fill="#eb7892" />
    <path
      d="M16 14.5L9 20l7 5.5v-3.2h8v-4.6h-8v-3.2z"
      fill="#fffef9"
      stroke="#e36b86"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);
