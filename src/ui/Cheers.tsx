import { useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/audio";
import { BASE_URL } from "@/lib/env";
import { dropCheer, useCheers, watchCheers, type CheerEvent } from "@/lib/cheer";
import { t } from "@/lib/t";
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
    <div className="pointer-events-none fixed inset-0 z-[1000]" aria-live="polite">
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
        className="pill pill-amber absolute px-3 py-1 text-lg"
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
        className="cheer-star text-sun absolute -translate-x-1/2 -translate-y-1/2 text-6xl"
        style={
          {
            "--dx": `${pos.dx}px`,
            "--dy": `${pos.dy}px`,
            animationDelay: `${delay}ms`,
          } as React.CSSProperties
        }
        aria-hidden
      >
        ★
      </span>
      <span
        className="cheer-plus pill pill-amber absolute top-6 -translate-x-1/2 px-3 py-0.5 text-lg whitespace-nowrap"
        style={{ animationDelay: `${delay}ms` }}
      >
        {t("cheer.star")}
      </span>
    </div>
  );
}

/** 紙ふぶき（すこし）。色は 決まりの さし色: やまぶき・桜・若葉・空色・白（docs/design/10_見た目の決まり.md）。 */
const CONFETTI = [
  "var(--color-sun)",
  "var(--color-sakura)",
  "var(--color-leaf)",
  "var(--color-sky)",
  "white",
  "var(--color-sakura)",
];

/** 紙ふぶきの 1まいずつ（id から 決まる ばらつき。描くたびに 変わらない）。 */
function confetti(seed: number) {
  let x = (seed * 9301 + 49297) % 233280;
  const rnd = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  return Array.from({ length: 18 }, (_, i) => {
    const a = (-165 + (i / 17) * 150 + (rnd() * 10 - 5)) * (Math.PI / 180);
    const d = 90 + rnd() * 90;
    return {
      cx: Math.cos(a) * d + 40,
      cy: Math.sin(a) * d,
      rot: Math.round(rnd() * 540 - 270),
      color: CONFETTI[i % CONFETTI.length],
      w: 6 + (i % 3) * 2,
    };
  });
}

/** はじめて 見つけた「日本の なぜ？」: 左の まん中に ネクマックスが ぴょこっと 出て、紙ふぶき。 */
function WhyFound({ id, reduce }: { id: number; reduce: boolean }) {
  useDropAfter(id, reduce ? 1300 : 1500);
  useEffect(() => playSfx("found"), []);
  const pieces = useMemo(() => confetti(id), [id]);
  return (
    <div
      className={`absolute top-[36%] left-4 flex items-end gap-2 ${reduce ? "" : "cheer-why"}`}
      data-testid="cheer-why"
      data-motion={reduce ? "reduce" : "full"}
    >
      <img src={`${BASE_URL}img/nexmax/cheer.webp`} alt="" className="h-20 w-20 object-contain" />
      <span className="pill pill-grape mb-3 border-2 border-white px-3 py-1 text-base leading-[1.9] whitespace-nowrap">
        <RubyText text={t("cheer.why")} />
      </span>
      {!reduce &&
        pieces.map((p, i) => (
          <span
            key={i}
            className="cheer-confetti absolute top-6 left-10 block rounded-[3px] shadow-[0_1px_0_rgb(var(--shadow-rgb)/0.25)]"
            style={
              {
                width: p.w,
                height: p.w * 1.6,
                background: p.color,
                "--cx": `${p.cx}px`,
                "--cy": `${p.cy}px`,
                "--rot": `${p.rot}deg`,
              } as React.CSSProperties
            }
            aria-hidden
          />
        ))}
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
        className={`glass-light text-ink flex max-w-md items-center gap-3 rounded-[24px] border-4 py-2 pr-5 pl-2 ${ev.what === "star" ? "border-sun" : "border-grape-btn"} ${reduce ? "" : "cheer-card"}`}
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
            {ev.what === "star" ? "★ " : "🔎 "}
            <RubyText text={main} />
          </p>
          <p className="text-cocoa text-base leading-loose font-bold">
            <RubyText text={sub} />
          </p>
        </div>
      </div>
    </div>
  );
}
