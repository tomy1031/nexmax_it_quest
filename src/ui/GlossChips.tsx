import { useMemo } from "react";
import { useGlossApi } from "@/lib/gloss-api";
import { t } from "@/lib/t";
import { playActions } from "@/stages/play-store";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";
import { useGlossZone } from "@/ui/gloss-zone";

/**
 * 選択肢などの ボタンの 中の ことばを、ボタンの 外に 並べる 小さい「ことば」の 札（多くて 5つ）。
 * ボタンの 中の ことばは 押せない（押すと 答えに なる）ので、代わりに ここで 意味を 見る
 * （docs/design/04_ことばと読む補助.md §16）。選択肢の 箱の すぐ 下に 1行 置く。ことばが 無ければ 何も 出ない。
 * `ask` は 問いの 文。「○○」の 意味を 聞く 問いなら、その ことばは 出さない。
 */
export function GlossChips({
  texts,
  ask,
  className = "",
}: {
  texts: readonly (string | undefined | null)[];
  ask?: string;
  className?: string;
}) {
  const { on } = useGlossZone();
  const api = useGlossApi();
  const key = texts.filter(Boolean).join("\n");
  const words = useMemo(
    () => (on && api && key ? api.chips(key.split("\n"), ask) : []),
    [on, api, key, ask],
  );
  if (words.length === 0) return null;
  return (
    <div className={`gloss-chips ${className}`} data-testid="gloss-chips">
      <span className="gloss-chips-label">
        <RubyText text={t("word.chips")} />
      </span>
      <GlossOff>
        {words.map((w) => (
          <button
            key={w.id}
            type="button"
            className="gloss-chip"
            onClick={(e) => {
              e.stopPropagation();
              playActions.openWord(w.id);
            }}
            data-testid={`gloss-chip-${w.id}`}
          >
            <RubyText text={w.word} />
          </button>
        ))}
      </GlossOff>
    </div>
  );
}
