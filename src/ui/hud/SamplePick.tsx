import { useEffect } from "react";
import { foodById } from "@/lib/foods";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { FOOD_CHOSEN, useSamplePick } from "@/stages/life/sample-store";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

/**
 * 食品サンプルの ケースから 料理を 選ぶ カード（docs/design/08_ランチと飲み会.md §2-2）。
 * 台本が「food:chosen」を 待って いる 間だけ 出る。3D の サンプルを 押すと（click:sample-<id>）、
 * 名前・ねだん・やさしい 説明・英語が 出る。「これに する」で 決まり、台本の 変数に 入る
 * （%food% = 名前、%senpai% = ヘンディさんの ひとこと、%price% = ねだん、foodid = id）。
 * ケースが 見える ように、カードは 画面の 左下に 小さく 出す（3D を かくさない）。
 */
export function SamplePick() {
  const waiting = usePlay((s) => s.waitingFor === FOOD_CHOSEN && !s.line && !s.panel && !s.tip);
  const openId = useSamplePick((s) => s.openId);
  const canSpeak = useCanSpeak();

  useEffect(
    () =>
      questEvents.on((name) => {
        if (!name.startsWith("click:sample-")) return;
        if (usePlay.getState().waitingFor !== FOOD_CHOSEN) return;
        useSamplePick.setState({ openId: name.slice("click:sample-".length) });
      }),
    [],
  );
  useEffect(() => {
    if (!waiting) useSamplePick.setState({ openId: null });
  }, [waiting]);

  if (!waiting) return null;
  const food = openId ? foodById(openId) : undefined;
  if (!food) {
    return (
      <div
        className="glass pop text-ink pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-[22px] px-5 py-3 text-lg font-extrabold"
        data-testid="sample-lead"
      >
        👆 <RubyText text={t("food.sampleLead")} />
      </div>
    );
  }
  const choose = () => {
    usePlay.setState((s) => ({
      vars: {
        ...s.vars,
        food: food.name,
        foodid: food.id,
        senpai: food.senpai,
        price: food.price.toLocaleString(),
      },
    }));
    useSamplePick.setState({ openId: null });
    questEvents.emit(FOOD_CHOSEN);
  };
  return (
    <div
      className="glass-light pop text-ink pointer-events-auto absolute bottom-4 left-4 flex w-[min(92vw,420px)] flex-col gap-2 rounded-[26px] p-4"
      data-testid="sample-card"
      data-food={food.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-3xl leading-[1.8] font-extrabold break-keep" data-testid="sample-name">
          <RubyText text={food.name} />
        </p>
        <span className="pill pill-amber px-3.5 py-1 text-xl">
          {food.price.toLocaleString()}
          <RubyText text={t("tm.yen")} />
        </span>
      </div>
      <section className="cream-box flex flex-col gap-0.5 rounded-2xl px-3 py-2">
        <p className="text-xl leading-[2.1] font-bold" data-testid="sample-easy">
          <RubyText text={food.easy} />
        </p>
        <p lang="en" className="text-cocoa text-base font-extrabold">
          {food.en}
        </p>
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        {canSpeak && (
          <button
            type="button"
            className="btn btn-sky min-h-12 px-4"
            onClick={() => speakJa(food.name)}
          >
            🔊 <RubyText text={t("hud.speak")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sub min-h-12 px-4 text-lg"
          onClick={() => useSamplePick.setState({ openId: null })}
          data-testid="sample-back"
        >
          <RubyText text={t("food.sampleLook")} />
        </button>
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-xl"
          onClick={choose}
          data-testid="sample-choose"
        >
          <RubyText text={t("food.choose")} />
        </button>
      </div>
    </div>
  );
}
