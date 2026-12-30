import { useEffect } from "react";
import { foodById } from "@/lib/foods";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { FOOD_CHOSEN, useSamplePick } from "@/stages/life/sample-store";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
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
        className="glass pop text-ink pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-[var(--r-box)] px-6 pt-4 pb-2.5 text-xl font-extrabold"
        data-testid="sample-lead"
      >
        <EmojiPic ch="👆" /> <RubyText text={t("food.sampleLead")} />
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
      className="glass-light pop text-ink pointer-events-auto absolute bottom-4 left-4 flex w-[min(92vw,460px)] flex-col gap-3 rounded-[var(--r-card)] px-5 pt-4 pb-5"
      data-testid="sample-card"
      data-food={food.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-4xl leading-[1.7] font-black" data-testid="sample-name">
          <RubyText text={food.name} />
        </p>
        <span className="tag tag-amber px-4 text-xl">
          {food.price.toLocaleString()}
          <RubyText text={t("tm.yen")} />
        </span>
      </div>
      <section className="cream-box flex flex-col gap-0.5 rounded-[var(--r-box)] px-5 pt-2.5 pb-2.5">
        <p className="text-lg leading-[2.1] font-bold" data-testid="sample-easy">
          <RubyText text={food.easy} />
        </p>
        <p lang="en" className="text-cocoa text-base font-extrabold">
          {food.en}
        </p>
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        {canSpeak && (
          <button type="button" className="btn btn-sub px-4" onClick={() => speakJa(food.name)}>
            <BtnIcon name="speaker" />
            <RubyText text={t("hud.speak")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sub min-h-12 px-4"
          onClick={() => useSamplePick.setState({ openId: null })}
          data-testid="sample-back"
        >
          <BtnIcon name="eyes" />
          <RubyText text={t("food.sampleLook")} />
        </button>
        <button
          type="button"
          className="btn btn-primary min-h-12 px-5 text-lg"
          onClick={choose}
          data-testid="sample-choose"
        >
          <BtnIcon name="good" />
          <RubyText text={t("food.choose")} />
        </button>
      </div>
    </div>
  );
}
