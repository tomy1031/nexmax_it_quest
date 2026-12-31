import { memo, useState } from "react";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import {
  PRESET_THEMES,
  presetPicture,
  recommendationsFor,
  type AvatarPreset,
  type PresetTheme,
} from "@/three/avatar-presets";
import type { PartsFor } from "@/three/avatar/catalog";
import type { AvatarLook } from "@/three/face-parts";
import { Picked, PillTabs } from "@/ui/avatar/parts";
import { OWN_BODY, showWhole, useFirstCards, useStable } from "@/ui/avatar/wardrobe";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

const THEME_ICON: Record<PresetTheme | "all", string> = {
  all: "✨",
  work: "💼",
  daily: "👕",
  season: "🌸",
  fun: "🎉",
};

/** いま 着て いる おすすめか（服と 小物が 全部 同じ）。 */
function wears(look: AvatarLook, patch: Partial<AvatarLook>): boolean {
  const plain = (v: unknown) => (v === undefined || v === false ? "none" : v);
  return (Object.keys(patch) as (keyof AvatarLook)[]).every(
    (k) => OWN_BODY.includes(k) || plain(look[k]) === plain(patch[k]),
  );
}

const PresetCard = memo(function PresetCard({
  id,
  label,
  accent,
  on,
  pick,
}: {
  id: string;
  label: UiKey;
  accent: string;
  on: boolean;
  pick: (id: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className="av-card av-preset"
      style={{ "--tone": accent } as React.CSSProperties}
      onClick={(e) => {
        pick(id);
        showWhole(e.currentTarget);
      }}
      data-testid={`avatar-preset-${id}`}
    >
      {on && <Picked />}
      <span className="av-pic">
        <img
          src={`${BASE}${presetPicture(id)}`}
          alt=""
          width={240}
          height={320}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      </span>
      <span className="av-name">
        <RubyText text={t(label)} />
      </span>
    </button>
  );
});

/** おすすめ。その 服を 着た 全身の 絵の カードを、テーマごとに 選ぶ。 */
export function PresetPicker({
  look,
  today,
  who,
  clothesOnly,
  onClothesOnly,
  onPick,
}: {
  look: AvatarLook;
  /** スーツで 来る 日（スーツの おすすめを 先に 出す）。 */
  today: boolean;
  /** はじめに 選んだ 男性・女性・どちらも。 */
  who?: PartsFor;
  clothesOnly: boolean;
  onClothesOnly: (on: boolean) => void;
  onPick: (p: AvatarPreset) => void;
}) {
  const [theme, setTheme] = useState<PresetTheme | "all">("all");
  const list = recommendationsFor(who === "m" || who === "f" ? who : "all", today, theme);
  const count = useFirstCards(12, list.length);
  const pick = useStable((id: string) => {
    const p = list.find((x) => x.id === id);
    if (p) onPick(p);
  });
  return (
    <>
      <PillTabs
        items={PRESET_THEMES}
        value={theme}
        pick={setTheme}
        testid="avatar-theme"
        label={t("avatar.cat.presets")}
        icon={(id) => <EmojiPic ch={THEME_ICON[id]} className="av-tab-pic" />}
      />
      <div className="av-scroll pretty-scroll">
        {!today && (
          <div className="av-filter">
            <label className="av-only">
              <input
                type="checkbox"
                checked={clothesOnly}
                onChange={(e) => {
                  playSfx("click");
                  onClothesOnly(e.target.checked);
                }}
                data-testid="avatar-clothes-only"
              />
              <RubyText text={t("avatar.clothesOnly")} />
            </label>
            {clothesOnly && (
              <p className="av-changes" role="status">
                <RubyText text={t("avatar.changes")} />
              </p>
            )}
          </div>
        )}
        <div className="av-grid av-grid-tall">
          {list.slice(0, count).map((p) => (
            <PresetCard
              key={p.id}
              id={p.id}
              label={p.label}
              accent={p.accent}
              on={wears(look, p.patch)}
              pick={pick}
            />
          ))}
        </div>
      </div>
    </>
  );
}
