import { t, type UiKey } from "@/lib/t";
import type { PartsFor } from "@/three/avatar/catalog";
import { Picked } from "@/ui/avatar/parts";
import { RubyText } from "@/ui/RubyText";

/**
 * 着がえの 画面の いちばん はじめ: 男性・女性・どちらも（tomy さん 2026-12-31「性別を 最初に 選択して、その 上で
 * 色んな 服や 顔を 選べる ように」）。ならべる 部品を 分けるだけで、学生 本人の 性別は 聞かない。
 * 選んだ 物は この 端末にだけ 置く（src/lib/store.ts の avatarParts）。あとから 鏡の 上の 札で えらび直せる。
 */
const BASE = import.meta.env.BASE_URL;

export const WHO: readonly { id: PartsFor; label: UiKey; note: UiKey; pics: string[] }[] = [
  { id: "m", label: "avatar.who.m", note: "avatar.who.mNote", pics: ["figure-m"] },
  { id: "f", label: "avatar.who.f", note: "avatar.who.fNote", pics: ["figure-f"] },
  {
    id: "any",
    label: "avatar.who.any",
    note: "avatar.who.anyNote",
    pics: ["figure-m", "figure-f"],
  },
];

export function WhoPicker({ value, pick }: { value?: PartsFor; pick: (id: PartsFor) => void }) {
  return (
    <div className="av-scroll av-who pretty-scroll" data-testid="avatar-who-picker">
      <h3>
        <RubyText text={t("avatar.who.title")} />
      </h3>
      <div className="av-who-cards">
        {WHO.map((w) => (
          <button
            key={w.id}
            type="button"
            className="av-card"
            aria-pressed={value === w.id}
            onClick={() => pick(w.id)}
            data-testid={`avatar-who-${w.id}`}
          >
            {value === w.id && <Picked />}
            <span className="av-who-pic">
              {w.pics.map((p) => (
                <img key={p} src={`${BASE}img/avatar/${p}.webp`} alt="" draggable={false} />
              ))}
            </span>
            <span className="av-who-name">
              <RubyText text={t(w.label)} />
            </span>
            <span className="av-who-note">
              <RubyText text={t(w.note)} />
            </span>
          </button>
        ))}
      </div>
      <p className="av-hint">
        <RubyText text={t("avatar.who.later")} />
      </p>
    </div>
  );
}
