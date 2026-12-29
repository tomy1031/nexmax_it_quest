import { useEffect, useState } from "react";
import { sceneDate } from "@/lib/season";
import { dateLabel } from "@/lib/time-card";
import { t, type UiKey } from "@/lib/t";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";
import "@/styles/menu-book.css";

/**
 * メニューの 絵: 会社の 手帳（tomy さん 2026-12-28「メニューの デザインは 前の 方が 良かったかも」）。
 * 前の メニューの 良い 所（大きい 色の カード・ひと目で 分かる 絵）を、いまの 紙と 布の 見た目で 作り直した 物。
 * 左の ページ＝仕事で 使う 物、右の ページ＝あつめた 物（切手）と 自分の 物（ポケット）。
 * 大きさと スマホの ならびは src/styles/menu-book.css。ほかの 案は docs/codex/メニューの案.md。
 */
export type AppId =
  | "nmchat"
  | "routemap"
  | "memo"
  | "items"
  | "marine"
  | "tips"
  | "words"
  | "foods"
  | "certs"
  | "avatar"
  | "settings"
  | "quit";

export type App = {
  id: AppId;
  label: UiKey;
  /** public/img/ui/ の 絵。無い 物は 下の Gears・Folder。 */
  img?: string;
  /** カードの 地の 色。 */
  color: string;
  testid?: string;
};

const DOTS =
  "radial-gradient(circle, rgb(255 255 255 / 0.26) 22%, transparent 25%) 0 0 / calc(24 * var(--u)) calc(24 * var(--u))";
const GRID = [90, 180]
  .map(
    (deg) =>
      `linear-gradient(${deg}deg, rgb(255 255 255 / 0.28) 1.5px, transparent 0) 0 0 / calc(26 * var(--u)) calc(26 * var(--u))`,
  )
  .join(", ");
const lines = (deg: number, thin: number, wide: number) =>
  `repeating-linear-gradient(${deg}deg, rgb(255 255 255 / 0.18) 0 calc(${thin} * var(--u)), transparent 0 calc(${wide} * var(--u)))`;

/** 左の ページ: 地の 模様と テープの 色。 */
const WORK: readonly (App & { pat: string; tape: string })[] = [
  {
    id: "nmchat",
    label: "menu.nmchat",
    img: "menu-chat",
    color: "#58c3bb",
    testid: "menu-nmchat",
    pat: DOTS,
    tape: "#ffc3b0",
  },
  {
    id: "routemap",
    label: "nav.menu",
    img: "menu-map",
    color: "#74b9f0",
    testid: "menu-navigation",
    pat: GRID,
    tape: "#ffe08a",
  },
  {
    id: "memo",
    label: "menu.memo",
    img: "menu-memo",
    color: "#ffcb52",
    pat: lines(180, 3, 18),
    tape: "#a9dfd6",
  },
  {
    id: "items",
    label: "menu.items",
    img: "menu-bag",
    color: "#85cf8b",
    pat: lines(45, 9, 24),
    tape: "#ffc3b0",
  },
  // お客さまの 資料（要求カード・要件定義書 など）は、作った あとで 出る
  {
    id: "marine",
    label: "menu.marine",
    color: "#f7a978",
    testid: "menu-marine",
    pat: DOTS,
    tape: "#c9d8ff",
  },
];

const COLLECTION: readonly App[] = [
  { id: "tips", label: "menu.tips", img: "menu-tip", color: "#ff9d95", testid: "menu-tips" },
  { id: "words", label: "menu.words", img: "menu-words", color: "#93b4f4", testid: "menu-words" },
  { id: "foods", label: "menu.foods", img: "menu-food", color: "#ffb762", testid: "menu-foods" },
  {
    id: "certs",
    label: "certShelf.title",
    img: "menu-cert",
    color: "#7fd0b4",
    testid: "menu-certs",
  },
];

const ME: readonly App[] = [
  {
    id: "avatar",
    label: "menu.avatar",
    img: "icon-avatar",
    color: "#ffb3c8",
    testid: "menu-avatar",
  },
  { id: "settings", label: "menu.settings", color: "#ffd36b" },
  { id: "quit", label: "menu.quit", img: "icon-flag", color: "#ffd9cf", testid: "menu-quit" },
];

export const APPS: readonly App[] = [...WORK, ...COLLECTION, ...ME];

export function MenuBook({
  marine,
  unread,
  skip,
  onOpen,
}: {
  /** お客さまの 資料が もう あるか。 */
  marine: boolean;
  /** NMChat の 未読の 数。 */
  unread: number;
  /** 「ここを とばす」（出せる ときだけ）。 */
  skip?: React.ReactNode;
  onOpen: (id: AppId) => void;
}) {
  const work = WORK.filter((a) => a.id !== "marine" || marine);
  return (
    // 見出しと 名前には 言葉の 印（点線）を 付けない
    <GlossOff>
      <Pen />
      <div className="mbook-cover" aria-hidden />
      <h2 className="mbook-title">
        <RubyText text={t("menu.title")} />
      </h2>
      <div className="mbook-pages pretty-scroll">
        <section className="mbook-page is-left">
          <Clock />
          <Head text={t("menu.groupWork")} color="#1f7a86" />
          <div className={`mbook-cards is-work ${marine ? "has-late" : ""}`}>
            {work.map((a) => (
              <Card
                key={a.id}
                app={a}
                hero={a.id === "nmchat"}
                style={{ "--pat": a.pat }}
                onClick={() => onOpen(a.id)}
              >
                <span
                  aria-hidden
                  className="mbook-tape"
                  style={{ "--tp": a.tape } as React.CSSProperties}
                />
                {a.id === "nmchat" && unread > 0 && (
                  <span className="mbook-badge" data-testid="menu-nmchat-badge">
                    <span>
                      <RubyText text={t("chat.unread")} /> {unread}
                    </span>
                  </span>
                )}
              </Card>
            ))}
          </div>
          {skip}
        </section>
        <section className="mbook-page is-right">
          <Head text={t("menu.groupCollection")} color="#b8405a" />
          <div className="mbook-cards is-coll">
            {COLLECTION.map((a) => (
              <Card key={a.id} app={a} onClick={() => onOpen(a.id)} />
            ))}
          </div>
          <div className="mbook-pocket">
            <Head text={t("menu.groupMe")} color="#7257ad" />
            <div className="mbook-cards is-me">
              {ME.map((a) => (
                <Card key={a.id} app={a} onClick={() => onOpen(a.id)} />
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="mbook-rings" aria-hidden>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} />
        ))}
      </div>
    </GlossOff>
  );
}

/** 組の 見出し。 */
function Head({ text, color }: { text: string; color: string }) {
  return (
    <h3 className="mbook-head" style={{ "--t": color } as React.CSSProperties}>
      <span>
        <RubyText text={text} />
      </span>
    </h3>
  );
}

function Card({
  app,
  hero,
  style,
  onClick,
  children,
}: {
  app: App;
  /** NMChat: いちばん 大きい 1まい。 */
  hero?: boolean;
  style?: Record<string, string>;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  const quit = app.id === "quit";
  return (
    <button
      type="button"
      className={`mbook-card ${hero ? "is-hero" : ""} ${quit ? "is-quit" : ""}`}
      style={{ "--c": app.color, ...style } as React.CSSProperties}
      onClick={onClick}
      data-testid={app.testid}
    >
      <span className="mbook-face" aria-hidden />
      <span className="mbook-art" aria-hidden>
        {app.img ? <Pic src={`ui/${app.img}`} /> : app.id === "settings" ? <Gears /> : <Folder />}
        {hero && (
          <span className="mbook-mate">
            <img src={`${import.meta.env.BASE_URL}img/nexmax/hello.webp`} alt="" />
          </span>
        )}
      </span>
      <span className="mbook-label">
        <span>
          <RubyText text={t(app.label)} />
        </span>
        {quit && (
          <small>
            <RubyText text={t("menu.quitNote")} />
          </small>
        )}
      </span>
      {children}
    </button>
  );
}

const Pic = ({ src }: { src: string }) => (
  <img src={`${import.meta.env.BASE_URL}img/${src}.webp`} alt="" className="mbook-pic" />
);

/** 時刻は この PC の 時計、日付は いま 遊んで いる 場面の 日。 */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="mbook-top">
      <span className="mbook-time">
        {now.getHours()}:{String(now.getMinutes()).padStart(2, "0")}
      </span>
      <span className="mbook-date">
        <RubyText text={dateLabel(sceneDate())} />
      </span>
    </div>
  );
}

const OUTLINE = "#7d5a45";

/** 設定: 大小の 歯車。 */
function Gears() {
  const gear = (x: number, y: number, size: number, turn: number, color: string) => {
    const teeth = Array.from({ length: 8 }, (_, i) => (
      <rect
        key={i}
        x="-9.5"
        y="-48"
        width="19"
        height="22"
        rx="4"
        transform={`rotate(${45 * i})`}
      />
    ));
    return (
      <g transform={`translate(${x} ${y}) scale(${size}) rotate(${turn})`} fill={color}>
        <g stroke={OUTLINE} strokeWidth="8" strokeLinejoin="round">
          {teeth}
          <circle r="35" />
        </g>
        {teeth}
        <circle r="35" />
        <circle r="26" fill="none" stroke="#fff" strokeOpacity="0.38" strokeWidth="6" />
        <circle r="14" fill="#fff6e2" stroke={OUTLINE} strokeWidth="4" />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 140 120" className="mbook-pic">
      {gear(56, 60, 0.98, 6, "#8fb8ea")}
      {gear(112, 88, 0.5, 20, "#ffd978")}
    </svg>
  );
}

/** お客さまの 資料: 書類の 入った ファイル。 */
function Folder() {
  return (
    <svg
      viewBox="0 0 140 120"
      className="mbook-pic"
      fill="none"
      stroke={OUTLINE}
      strokeWidth="4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        d="M14 30Q14 22 22 22H50Q55 22 58 26L63 33H118Q126 33 126 41V104Q126 111 118 111H22Q14 111 14 104Z"
        fill="#3f9e97"
      />
      <rect x="50" y="8" width="66" height="80" rx="5" fill="#fffdf5" transform="rotate(5 90 40)" />
      <g transform="rotate(-4 60 44)">
        <rect x="28" y="10" width="70" height="82" rx="5" fill="#fffdf5" />
        <path d="M40 27H66M40 38H84" stroke="#e2685f" strokeWidth="5" />
        <path d="M40 49H84" stroke="#c9b69c" />
      </g>
      <path
        d="M8 62Q7 54 15 54H125Q133 54 132 62L126 104Q125 112 117 112H23Q15 112 14 104Z"
        fill="#6cc7be"
      />
      <path d="M17 62H123" stroke="#fff" strokeOpacity="0.55" />
      <rect x="46" y="74" width="48" height="22" rx="6" fill="#fff6e2" />
      <path d="M57 85H83" />
    </svg>
  );
}

/** 表紙の 右に さした えんぴつ（PC だけ）。 */
function Pen() {
  return (
    <div className="mbook-pen" aria-hidden>
      <svg
        viewBox="0 0 24 290"
        className="h-full w-full"
        stroke={OUTLINE}
        strokeWidth="2.4"
        strokeLinejoin="round"
      >
        <path d="M5 34h14v198l-7 40-7-40z" fill="#ffcf5c" />
        <path d="M5 232h14l-7 40z" fill="#fbe3bd" />
        <path d="M9.4 257h5.2L12 272z" fill={OUTLINE} />
        <path d="M5 34h14v14H5z" fill="#e9eef2" />
        <path d="M5 34V22a7 7 0 0 1 14 0v12z" fill="#f4a0aa" />
      </svg>
    </div>
  );
}
