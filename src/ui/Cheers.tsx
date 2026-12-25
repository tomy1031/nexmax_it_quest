import { useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/audio";
import { BASE_URL } from "@/lib/env";
import { dropCheer, useCheers, watchCheers, type CheerEvent } from "@/lib/cheer";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * 「分かった！」の 瞬間の 小さい 演出（src/lib/cheer.ts。docs/design/04_ことばと読む補助.md §11）。
 * どの 画面の 上にも 出す（ステージの 中・ステージ選択の 今日の 5問 など）。押せない（じゃまを しない）。
 * 動きを 減らす 設定（prefers-reduced-motion）の ときは、動かさずに 字だけ 出して 消す。
 */
export function Cheers() {
  useEffect(() => watchCheers(), []);
  const events = useCheers((s) => s.events);
  const reduce = useReducedMotion();
  const starKeys = events.filter((e) => e.kind === "star").map((e) => e.key);
  return (
    <div className="pointer-events-none fixed inset-0 z-[1000] print:hidden" aria-live="polite">
      {events.map((e) =>
        e.kind === "star" ? (
          <StarFly
            key={e.key}
            id={e.key}
            reduce={reduce}
            delay={Math.min(starKeys.indexOf(e.key), 2) * 180}
          />
        ) : e.kind === "why" ? (
          <WhyFound key={e.key} id={e.key} reduce={reduce} />
        ) : (
          <Milestone key={e.key} ev={e} reduce={reduce} withStar={starKeys.length > 0} />
        ),
      )}
    </div>
  );
}

function useReducedMotion(): boolean {
  const q = "(prefers-reduced-motion: reduce)";
  const [reduce, setReduce] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.(q).matches === true,
  );
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setReduce(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** 決まった 時間で 消す（アニメーションが 止まって いても 必ず 消える）。 */
function useDropAfter(id: number, ms: number) {
  useEffect(() => {
    const timer = window.setTimeout(() => dropCheer(id), ms);
    return () => window.clearTimeout(timer);
  }, [id, ms]);
}

/** ★が 飛んで いく 先（メニューの ボタン＝ことばノートの 入口。無ければ 右上）。 */
function targetPoint(): { x: number; y: number } {
  const el = document.querySelector<HTMLElement>("[data-cheer-target]");
  const r = el?.getBoundingClientRect();
  if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return { x: window.innerWidth - 56, y: 36 };
}

/**
 * ★が 飛び出す 所: 押した 答えの ボタン（押すと フォーカスが 入る）。
 * 分からない ときは 画面の まん中の 少し 上。
 */
function startPoint(): { x: number; y: number } {
  const el = document.activeElement;
  const r = el instanceof HTMLButtonElement ? el.getBoundingClientRect() : null;
  if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.38 };
}

/** ★が 押した 答えから、ことばノートの 方へ 飛んで 小さく なる ＋「★ +1」。 */
function StarFly({ id, reduce, delay }: { id: number; reduce: boolean; delay: number }) {
  useDropAfter(id, (reduce ? 1200 : 1300) + delay);
  useEffect(() => {
    const timer = window.setTimeout(() => playSfx("star"), delay);
    return () => window.clearTimeout(timer);
  }, [delay]);
  const pos = useMemo(() => {
    const to = targetPoint();
    const from = startPoint();
    return { from, dx: to.x - from.x, dy: to.y - from.y, to };
  }, []);

  if (reduce) {
    // 動かさない: ことばノートの 入口の 下に「★ +1」を 出すだけ
    return (
      <div
        className="absolute rounded-full bg-[#b06d12] px-3 py-1 text-lg font-extrabold text-white shadow"
        style={{ left: Math.max(8, pos.to.x - 90), top: pos.to.y + 26 }}
        data-testid="cheer-star"
        data-motion="reduce"
      >
        {t("cheer.star")}
      </div>
    );
  }
  return (
    <div
      className="absolute"
      style={{ left: pos.from.x, top: pos.from.y }}
      data-testid="cheer-star"
      data-motion="full"
    >
      <span
        className="cheer-star absolute -translate-x-1/2 -translate-y-1/2 text-6xl"
        style={
          {
            "--dx": `${pos.dx}px`,
            "--dy": `${pos.dy}px`,
            animationDelay: `${delay}ms`,
          } as React.CSSProperties
        }
        aria-hidden
      >
        <EmojiPic ch="⭐" />
      </span>
      <span
        className="cheer-plus absolute top-6 -translate-x-1/2 rounded-full bg-[#b06d12] px-3 py-0.5 text-lg font-extrabold whitespace-nowrap text-white shadow"
        style={{ animationDelay: `${delay}ms` }}
      >
        {t("cheer.star")}
      </span>
    </div>
  );
}

/** はずむ 小さい 葉と 星（6こ だけ）。場所は 決まって いる。 */
const LEAVES = [
  { x: 18, y: -74, r: -40, star: false },
  { x: 62, y: -96, r: 20, star: true },
  { x: 108, y: -84, r: 60, star: false },
  { x: 150, y: -62, r: 10, star: true },
  { x: 188, y: -78, r: 110, star: false },
  { x: 222, y: -44, r: 40, star: false },
] as const;

function Leaves() {
  return LEAVES.map((p, i) => (
    <svg
      key={i}
      viewBox="0 0 24 24"
      className="leaf-hop absolute top-8 left-8 h-6 w-6"
      style={
        {
          "--cx": `${p.x}px`,
          "--cy": `${p.y}px`,
          "--rot": `${p.r}deg`,
          animationDelay: `${i * 40}ms`,
        } as React.CSSProperties
      }
      aria-hidden
    >
      <path
        d={
          p.star
            ? "M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"
            : "M12 21C5.5 17 4.5 9 12 3c7.5 6 6.5 14 0 18z"
        }
        fill={p.star ? "#ffc93f" : i % 4 === 0 ? "#57b98a" : "#8fce7e"}
        stroke={p.star ? "#ffc93f" : "none"}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  ));
}

/** はじめて 見つけた「日本の なぜ？」: 左の まん中に ネクマックスが ぴょこっと 出て、葉と 星が はずむ。 */
function WhyFound({ id, reduce }: { id: number; reduce: boolean }) {
  useDropAfter(id, reduce ? 1300 : 1500);
  useEffect(() => playSfx("found"), []);
  return (
    <div
      className={`absolute top-[36%] left-4 flex items-end gap-2 ${reduce ? "" : "cheer-why"}`}
      data-testid="cheer-why"
      data-motion={reduce ? "reduce" : "full"}
    >
      <img src={`${BASE_URL}img/nexmax/cheer.webp`} alt="" className="h-20 w-20 object-contain" />
      <span className="name-tag mb-4 bg-[#7a57a8] text-base">
        <RubyText text={t("cheer.why")} />
      </span>
      {!reduce && <Leaves />}
    </div>
  );
}

/** 区切りの カード（ネクマックスが「〇こ おぼえました！」）。1回だけ（保存は src/lib/cheer.ts）。 */
function Milestone({
  ev,
  reduce,
  withStar,
}: {
  ev: Extract<CheerEvent, { kind: "milestone" }>;
  reduce: boolean;
  withStar: boolean;
}) {
  // ★が 飛ぶ ときは、★が 入ってから 出す
  const wait = withStar && !reduce ? 800 : 0;
  const [shown, setShown] = useState(wait === 0);
  useDropAfter(ev.key, wait + 3400);
  useEffect(() => {
    if (wait === 0) {
      playSfx("cheer");
      return;
    }
    const timer = window.setTimeout(() => {
      setShown(true);
      playSfx("cheer");
    }, wait);
    return () => window.clearTimeout(timer);
  }, [wait]);
  if (!shown) return null;
  const main =
    ev.what === "star"
      ? t("cheer.stars", { n: ev.n })
      : ev.all
        ? t("cheer.whysAll")
        : t("cheer.whys", { n: ev.n });
  const sub =
    ev.what === "star" ? t("cheer.starsSub") : ev.all ? t("cheer.whysAllSub") : t("cheer.whysSub");
  return (
    <div className="absolute inset-x-0 top-3 flex justify-center px-4">
      <div
        className={`glass-rainbow flex max-w-md items-center gap-3 rounded-[var(--r-card)] py-2 pr-6 pl-2 ${reduce ? "" : "cheer-card"}`}
        data-testid="cheer-milestone"
        data-what={ev.what}
        data-n={ev.all ? "all" : ev.n}
        data-motion={reduce ? "reduce" : "full"}
      >
        <img
          src={`${BASE_URL}img/nexmax/cheer.webp`}
          alt=""
          className="h-20 w-20 shrink-0 object-contain"
        />
        <div className="flex flex-col">
          <p className="text-xl leading-loose font-extrabold">
            <EmojiPic ch={ev.what === "star" ? "⭐" : "🔎"} /> <RubyText text={main} />
          </p>
          <p className="text-cocoa text-sm leading-loose font-bold">
            <RubyText text={sub} />
          </p>
        </div>
      </div>
    </div>
  );
}
