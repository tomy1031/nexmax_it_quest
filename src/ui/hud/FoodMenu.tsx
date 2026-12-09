import { useCallback, useEffect, useState } from "react";
import type { FoodEntry } from "@/content/schema";
import { FOODS, foodBookCount, foodById, isHidden, menuFoods, researchKey } from "@/lib/foods";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { hasResearchSite, ResearchPanel } from "@/ui/hud/ResearchPanel";

const BASE = import.meta.env.BASE_URL;

/** 料理の カード（メニューと ずかんの 一覧）。押せる 物は 乗せると 2px 上がり、下に あつみが 見える。 */
const CARD =
  "border-line bg-paper text-ink flex flex-col items-center gap-1 rounded-[22px] border-2 p-2.5 text-center shadow-[0_3px_0_var(--color-line-2)] transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_5px_0_var(--color-line-2)] disabled:cursor-default disabled:bg-paper-3";

/**
 * 料理の 絵（Codex で 作った 絵。無ければ 絵文字）。hidden の ときは「？」の 箱を 出す
 * （「？」の 料理は、たのむまで 絵を かくす。docs/design/08_ランチと飲み会.md §2）。
 */
export function FoodPicture({
  food,
  size,
  hidden = false,
}: {
  food: FoodEntry;
  size: "lg" | "md";
  hidden?: boolean;
}) {
  const box = size === "lg" ? "h-52 w-52 sm:h-60 sm:w-60" : "h-24 w-24 sm:h-28 sm:w-28";
  const emoji = size === "lg" ? "text-8xl" : "text-5xl";
  if (hidden) {
    // まだ 見て いない 料理は、ふた（クローシュ）の 形＋「まだ」の 札。CSS の 形だけの 仮の 絵（絵が 届いたら 入れかえる）
    const lg = size === "lg";
    return (
      <span
        className={`${box} border-line bg-paper-3 relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-[20px] border-2`}
        aria-hidden
        data-testid="food-hidden"
      >
        <span className={`flex flex-col items-center ${lg ? "-mt-6" : "-mt-4"}`}>
          <span
            className={`bg-cocoa-btn rounded-full ${lg ? "h-4 w-8" : "h-2.5 w-4"} shadow-[inset_0_1px_0_rgb(255_255_255/0.3)]`}
          />
          <span
            className={`border-cocoa-btn/60 from-paper to-line-2 -mt-0.5 rounded-t-full border-2 border-b-0 bg-linear-to-b ${lg ? "h-20 w-36" : "h-9 w-16"} relative overflow-hidden`}
          >
            <span
              className={`absolute rounded-full bg-white/70 ${lg ? "top-4 left-6 h-8 w-3" : "top-2 left-3 h-3.5 w-1.5"} -rotate-30`}
            />
          </span>
          <span
            className={`bg-cocoa-btn rounded-full ${lg ? "h-4 w-44" : "h-2.5 w-20"} shadow-[0_2px_0_var(--color-cocoa-deep)]`}
          />
        </span>
        <span
          className={`pill pill-cocoa absolute ${lg ? "bottom-5 px-5 py-1 text-xl" : "bottom-2 px-3 py-0.5 text-sm"}`}
        >
          <RubyText text={t("food.notYet")} />
        </span>
      </span>
    );
  }
  if (food.img) {
    return (
      <img
        src={`${BASE}img/foods/${food.img}`}
        alt=""
        className={`${box} border-line bg-paper shrink-0 rounded-[20px] border-2 object-cover`}
        loading="lazy"
        data-testid="food-picture"
      />
    );
  }
  return (
    <span
      className={`${box} border-line bg-paper grid shrink-0 place-items-center rounded-[20px] border-2 ${emoji} leading-none`}
      aria-hidden
    >
      {food.icon}
    </span>
  );
}

/** おどろき度の ★（1〜3。のこりは うすい ☆）。 */
export function OdorokiStars({ n }: { n: number }) {
  return (
    <span
      className="text-amber-btn tracking-wider"
      aria-label={`${n}/3`}
      data-testid="food-odoroki-stars"
    >
      {"★".repeat(n)}
      <span className="text-line-2">{"★".repeat(3 - n)}</span>
    </span>
  );
}

/**
 * おどろき度と「カンボジアでは？」の 問いかけ（docs/design/08_ランチと飲み会.md §2-1）。
 * 自分の 国と 比べて 考える ための 質問で、答えは 書かない（カンボジアの 食べ物に ついて 決めつけない）。
 */
function FoodCompare({ food }: { food: FoodEntry }) {
  if (!food.odoroki && !food.cambodia) return null;
  return (
    <section
      className="border-line bg-paper flex w-full flex-col items-center gap-1.5 rounded-[20px] border-2 px-4 py-2.5"
      data-testid="food-compare"
    >
      {food.odoroki && (
        <p className="flex items-center gap-2 text-lg font-extrabold" data-testid="food-odoroki">
          <span className="text-cocoa">
            😲 <RubyText text={t("food.odoroki")} />
          </span>
          <span className="text-2xl">
            <OdorokiStars n={food.odoroki} />
          </span>
        </p>
      )}
      {food.cambodia && (
        <p className="text-lg leading-[2.1] font-bold" data-testid="food-cambodia">
          <span className="pill pill-cocoa mr-2 px-3 py-1 text-base">
            <RubyText text={t("food.cambodia")} />
          </span>
          <RubyText text={food.cambodia} />
        </p>
      )}
    </section>
  );
}

function Price({ food }: { food: FoodEntry }) {
  return (
    <span className="font-extrabold">
      {food.price.toLocaleString()}
      <RubyText text={t("tm.yen")} />
    </span>
  );
}

/**
 * 料理の カード（絵・名前・やさしい 日本語・英語・ねだん・味の ことば）。
 * hidden の ときは 名前と ねだんだけ 出して「たのむと 分かります。」と 書く。
 */
export function FoodDetail({ food, hidden = false }: { food: FoodEntry; hidden?: boolean }) {
  const canSpeak = useCanSpeak();
  return (
    <div className="flex flex-col items-center gap-2.5 text-center" data-food={food.id}>
      <div className="flex flex-col items-center gap-x-5 gap-y-2 sm:flex-row">
        <FoodPicture food={food} size="lg" hidden={hidden} />
        <div className="flex flex-col items-center gap-2">
          <p className="text-4xl leading-[1.8] font-extrabold break-keep" data-testid="food-name">
            <RubyText text={food.name} />
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-xl">
            <Price food={food} />
            {canSpeak && (
              <button
                type="button"
                className="btn btn-sky min-h-11 px-4 py-1.5"
                onClick={() => speakJa(food.name)}
              >
                🔊 <RubyText text={t("hud.speak")} />
              </button>
            )}
          </div>
        </div>
      </div>
      <section className="cream-box flex w-full flex-col items-center gap-1 rounded-2xl px-4 py-2.5">
        {hidden ? (
          <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-mystery">
            <RubyText text={t("food.mysteryLead")} />
          </p>
        ) : (
          <>
            <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-easy">
              <RubyText text={food.easy} />
            </p>
            <p lang="en" className="text-cocoa text-xl font-extrabold" data-testid="food-en">
              {food.en}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="text-cocoa text-base font-extrabold">
                <RubyText text={t("food.taste")} />
              </span>
              {food.tastes.map((x) => (
                <span key={x} className="pill pill-amber px-3 py-1 text-base">
                  <RubyText text={x} />
                </span>
              ))}
            </div>
          </>
        )}
      </section>
      {!hidden && <FoodCompare food={food} />}
    </div>
  );
}

/**
 * 絵つきの メニュー（台本の panel "food-menu"）。料理を 押すと 料理の カードが 出て、「これに する」で 決まる。
 * 決めた 料理は 台本の 変数（%food% = 名前、%senpai% = ヘンディさんの ひとこと、foodid = id）に 入る。
 * 読めずに「？」の 料理を たのんでも、まちがいでは ない（点は 引かない）。
 */
export function FoodMenuPanel({
  level = "basic",
  again = false,
  onDone,
}: {
  level?: FoodEntry["level"];
  /** 上級の 2回目（売り切れの あと）。1回目に 選んだ 料理は「売り切れ」で 押せない。 */
  again?: boolean;
  onDone: () => void;
}) {
  const eaten = useGame((s) => s.foods);
  const soldout = usePlay((s) => (again ? s.vars.soldout : undefined));
  // 「思って いなかった 料理」で「ほかの 料理を たのむ」を 選んだ 料理（ヘンディさんが 食べる）。もう 一度は 選べない
  const passed = usePlay((s) => s.vars.passed ?? "");
  const [openId, setOpenId] = useState<string | null>(null);
  const list = menuFoods(level);
  const open = openId ? foodById(openId) : undefined;
  // 上級は 字だけの メニュー（絵と 説明は、たのむまで 出さない。食べた ことの ある 料理は 出す）
  const textOnly = level === "advanced";
  const hiddenOf = (food: FoodEntry) =>
    textOnly ? !eaten.includes(food.id) : isHidden(food, eaten);

  const choose = (food: FoodEntry) => {
    usePlay.setState((s) => ({
      vars: {
        ...s.vars,
        food: food.name,
        foodid: food.id,
        senpai: food.senpai,
        // 上級の 1回目に 選んだ 料理は、あとで「売り切れ」に なる
        ...(textOnly && !again ? { soldout: food.id } : {}),
      },
    }));
    onDone();
  };

  return (
    <div
      className="glass-light pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-[28px] p-4 sm:p-5"
      data-testid="food-menu"
    >
      {open ? (
        <>
          <FoodDetail food={open} hidden={hiddenOf(open)} />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-lg"
              onClick={() => setOpenId(null)}
              data-testid="food-card-back"
            >
              <RubyText text={t("food.back")} />
            </button>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => choose(open)}
              data-testid="food-choose"
            >
              <RubyText text={t("food.choose")} />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-0.5 text-center">
            <h3 className="text-2xl font-extrabold">
              <RubyText text={t(textOnly ? "food.menuTitleAdv" : "food.menuTitle")} />
            </h3>
            <p className="text-cocoa text-lg font-bold">
              <RubyText text={t(textOnly ? "food.menuLeadAdv" : "food.menuLead")} />
            </p>
          </div>
          {textOnly ? (
            <div className="flex flex-col gap-2" data-testid="food-text-menu">
              {list.map((food) => {
                const out = food.id === soldout;
                const gone = passed.split(",").includes(food.id);
                return (
                  <button
                    key={food.id}
                    type="button"
                    className="border-line bg-paper flex min-h-16 items-center justify-between gap-3 rounded-[20px] border-2 px-4 py-2 text-left shadow-[0_3px_0_var(--color-line-2)] transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_5px_0_var(--color-line-2)] disabled:opacity-60"
                    onClick={() => setOpenId(food.id)}
                    disabled={out || gone}
                    data-testid={`food-item-${food.id}`}
                    data-soldout={out}
                    data-passed={gone}
                  >
                    <span className="text-2xl leading-[1.9] font-extrabold break-keep">
                      <RubyText text={food.name} />
                    </span>
                    <span className="flex items-center gap-2 text-lg">
                      {out && (
                        <span className="pill pill-coral px-3 py-1 text-base">
                          <RubyText text={t("food.soldout")} />
                        </span>
                      )}
                      {gone && (
                        <span className="pill pill-cocoa px-3 py-1 text-base">
                          <RubyText text={t("food.passed")} />
                        </span>
                      )}
                      <Price food={food} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {list.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  className={CARD}
                  onClick={() => setOpenId(food.id)}
                  data-testid={`food-item-${food.id}`}
                >
                  <FoodPicture food={food} size="md" hidden={isHidden(food, eaten)} />
                  <span className="text-xl leading-[1.9] font-extrabold break-keep">
                    <RubyText text={food.name} />
                  </span>
                  <Price food={food} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * 料理が 来る 画面（台本の panel "food-serve"）。メニューで 決めた 料理を 大きく 出す。
 * 「？」の 料理は、ふたを 開けるまで かくして おく（開けると 絵と 説明が 出て、食べ物ずかんに 入る）。
 * 何を たのんだかは、はっきり 書く（「納豆定食を たのみました。」）。
 *
 * 「思って いなかった 料理」（surprise。ランチの 上級）は、ふたを 開けると おどろきの ひとことが 出て、
 * 「食べて みる」か「ほかの 料理を たのむ」を 選ぶ（どちらも 正しい。docs/design/08_ランチと飲み会.md §2-1）。
 * 閉じた あとに 台本へ「food:eat」か「food:change」を 送る（台本は wait で 待つ。待って いない 台本では 捨てられる）。
 */
export function FoodServePanel({ onDone }: { onDone: () => void }) {
  const id = usePlay((s) => s.vars.foodid);
  const food = id ? foodById(id) : undefined;
  // covered: ふたの 下（「？」）。surprise: 開けたら 思って いなかった 料理。open: 食べる（ずかんに 入る）
  const [step, setStep] = useState<"covered" | "surprise" | "open">(() =>
    food && isHidden(food, useGame.getState().foods) ? "covered" : "open",
  );

  const finish = useCallback(
    (kind: "eat" | "change") => {
      onDone();
      // 台本が 次の wait に 入ってから 送る（リスナーの 中で すぐ 送ると 合図が 落ちる）
      window.setTimeout(() => questEvents.emit(`food:${kind}`), 0);
    },
    [onDone],
  );

  useEffect(() => {
    // メニューを 通らずに 開いた ときは、何も 出さずに 先へ 進む
    if (!food) finish("eat");
    else if (step === "open") useGame.getState().eatFood(food.id);
  }, [food, step, finish]);

  if (!food) return null;
  const orderOther = () => {
    usePlay.setState((s) => ({
      vars: { ...s.vars, passed: [s.vars.passed, food.id].filter(Boolean).join(",") },
    }));
    finish("change");
  };
  return (
    <div
      className="glass-light pop text-ink flex max-h-full w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-[28px] p-4 sm:p-5"
      data-testid="food-serve"
      data-food={food.id}
      data-step={step}
    >
      <p className="text-center text-xl leading-[2.1] font-extrabold" data-testid="food-ordered">
        <RubyText text={t("food.ordered", { food: food.name })} />
      </p>
      {step === "covered" && (
        <>
          <div className="grid place-items-center">
            <FoodPicture food={food} size="lg" hidden />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={() => setStep(food.surprise ? "surprise" : "open")}
            data-testid="food-open"
          >
            <RubyText text={t("food.open")} />
          </button>
        </>
      )}
      {step === "surprise" && (
        <>
          <section
            className="pop border-amber-btn/45 bg-amber-soft flex flex-col items-center gap-1 rounded-[20px] border-2 px-4 py-2.5 text-center"
            data-testid="food-surprise"
          >
            <p className="text-2xl leading-[2.1] font-extrabold">
              😲 <RubyText text={t("food.surpriseTitle")} />
            </p>
            <p className="text-xl leading-[2.1] font-bold" data-testid="food-surprise-line">
              <RubyText text={food.surprise ?? ""} />
            </p>
          </section>
          <p className="text-cocoa text-center text-lg font-extrabold">
            <RubyText text={t("food.surpriseLead")} />
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => setStep("open")}
              data-testid="food-try"
            >
              🥢 <RubyText text={t("food.tryEat")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-xl"
              onClick={orderOther}
              data-testid="food-other"
            >
              <RubyText text={t("food.orderOther")} />
            </button>
          </div>
          {/* 選ぶ ボタンを 先に 出す（720px の 高さでも 見える ように）。絵と 説明は その 下 */}
          <FoodDetail food={food} />
        </>
      )}
      {step === "open" && (
        <>
          <div key="open" className="pop">
            <FoodDetail food={food} />
          </div>
          <p className="text-cocoa text-center text-lg font-extrabold" data-testid="food-in-book">
            📖 <RubyText text={t("food.inBook")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={() => finish("eat")}
            data-testid="food-serve-next"
          >
            <RubyText text={t("hud.next")} /> <span className="next-nudge">▶</span>
          </button>
        </>
      )}
    </div>
  );
}

/**
 * 食べ物ずかん（メニューから いつでも 見られる）。たのんだ 料理は 絵と 説明が 出る。
 * まだの 料理は「？」の まま（名前だけ）。「？」を 全部 うめたく なるように、のこりの 数を 出す。
 */
export function FoodBook() {
  const eaten = useGame((s) => s.foods);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? foodById(openId) : undefined;
  const count = foodBookCount(eaten);
  // おどろく 料理・居酒屋と コンビニの 料理は、ずかんから 自分で 調べられる（作り物の 食べ物の サイトを 読む）
  const notes = useGame((s) => s.foodNotes);
  const noteFood = useGame((s) => s.noteFood);
  const [researching, setResearching] = useState(false);

  if (open && researching) {
    return (
      <ResearchPanel
        siteId={`food-${researchKey(open)}`}
        onDone={() => {
          noteFood(researchKey(open));
          setResearching(false);
        }}
      />
    );
  }
  if (open) {
    // たのんだ 料理だけを「まえ」「つぎ」で 見て いける
    const gotList = FOODS.filter((f) => eaten.includes(f.id));
    const at = gotList.findIndex((f) => f.id === open.id);
    const prev = at > 0 ? gotList[at - 1] : undefined;
    const nextFood = at >= 0 && at < gotList.length - 1 ? gotList[at + 1] : undefined;
    return (
      <div className="flex flex-col items-center gap-3" data-testid="food-book-card">
        <div key={open.id} className="pop w-full">
          <FoodDetail food={open} />
        </div>
        {/* 下の ボタンの 列は、いつも 同じ 所（スクロールしても 見える） */}
        <div className="bg-paper/95 border-line sticky bottom-0 flex w-full flex-wrap items-center justify-center gap-2.5 rounded-[20px] border-2 px-3 py-2 shadow-[0_-6px_14px_rgb(var(--shadow-rgb)/0.08)]">
          <button
            type="button"
            className="btn btn-ghost min-h-12 px-5 text-lg"
            onClick={() => prev && setOpenId(prev.id)}
            disabled={!prev}
          >
            ◀ <RubyText text={t("food.prev")} />
          </button>
          {hasResearchSite(`food-${researchKey(open)}`) &&
            (notes.includes(researchKey(open)) ? (
              <p
                className="pill pill-leaf min-h-12 px-5 py-1.5 text-lg"
                data-testid="food-researched"
              >
                🔎 <RubyText text={t("food.researched")} /> ✓
              </p>
            ) : (
              <button
                type="button"
                className="btn btn-primary min-h-12 px-6 text-xl"
                onClick={() => setResearching(true)}
                data-testid="food-research-open"
              >
                🔎 <RubyText text={t("food.research")} />
              </button>
            ))}
          <button
            type="button"
            className="btn btn-sub min-h-12 px-6 text-lg"
            onClick={() => setOpenId(null)}
            data-testid="food-book-back"
          >
            <RubyText text={t("food.bookBack")} />
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-12 px-5 text-lg"
            onClick={() => nextFood && setOpenId(nextFood.id)}
            disabled={!nextFood}
          >
            <RubyText text={t("food.nextFood")} /> ▶
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-testid="food-book">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-cocoa text-lg font-bold">
          <RubyText text={t(count.got === 0 ? "food.bookEmpty" : "food.bookLead")} />
        </p>
        <span className="pill pill-amber gap-2 px-4 py-1 text-lg">
          <RubyText text={t("food.bookCountLabel")} />
          <span className="tabular-nums" data-testid="food-book-count">
            {count.got} / {count.total}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FOODS.map((food) => {
          const got = eaten.includes(food.id);
          return (
            <button
              key={food.id}
              type="button"
              className={CARD}
              onClick={() => setOpenId(food.id)}
              disabled={!got}
              data-testid={`food-book-${food.id}`}
              data-got={got}
            >
              <FoodPicture food={food} size="md" hidden={!got} />
              {/* おどろき度は、まだの 料理にも 出す（「★3つの 料理は 何だろう」と 食べて みたく なる ように） */}
              {food.odoroki && (
                <span
                  className="text-base leading-none"
                  data-testid={`food-book-odoroki-${food.id}`}
                >
                  <OdorokiStars n={food.odoroki} />
                </span>
              )}
              {got && hasResearchSite(`food-${researchKey(food)}`) && (
                <span className="text-base font-extrabold" aria-hidden>
                  {notes.includes(researchKey(food)) ? "🔎✓" : "🔎"}
                </span>
              )}
              <span className="text-[22px] leading-[1.9] font-extrabold break-keep">
                <RubyText text={food.name} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
