import type { PressKey } from "@/ui/junbi/keys";

const ROWS: readonly (readonly string[])[] = [
  [..."1234567890-"],
  [..."qwertyuiop"],
  [..."asdfghjkl"],
  [..."zxcvbnm"],
];
const VOWELS = "aiueo";

/**
 * 画面の キーボード（ローマ字の 練習と シューティング）。つぎに 押す キーが 光る。
 * 母音（あいうえお）は からし色、行の キーは 青緑 —— 「行の キー → 母音の キー」の 順が 色で 分かる。
 * 指の きかい（スマホ・タブレット）では、この キーを 押して 打つ（端末の キーボードで 画面が かくれない）。
 */
export function Keyboard({
  next,
  onKey,
  keys,
  flash,
  extra = false,
  numbers = true,
}: {
  /** 光らせる キー。 */
  next?: string | null;
  onKey: (k: PressKey) => void;
  /** もう 習った キー（濃く 出す）。無ければ 全部。 */
  keys?: ReadonlySet<string>;
  /** さいごに 押した キー（n は 押す たびに 変わる 数）。 */
  flash?: { key: string; ok: boolean; n: number } | null;
  /** スペース・エンター・消す キーも 出す（漢字に 変える 練習）。 */
  extra?: boolean;
  /** 数字の 段（「ー」の キーが ある 段）を 出すか。 */
  numbers?: boolean;
}) {
  return (
    <div className="kb" data-testid="junbi-keyboard" aria-hidden>
      {ROWS.map((row, r) =>
        r === 0 && !numbers ? null : (
          <div key={r} className={`kb-row kb-row-${r}`}>
            {row.map((k) => (
              <Key
                // 押す たびに 作り直して、押した 動きを はじめから 見せる
                key={flash?.key === k ? `${k}${flash.n}` : k}
                k={k}
                on={next === k}
                dim={Boolean(keys && !keys.has(k))}
                flash={flash?.key === k ? flash : null}
                onKey={onKey}
              />
            ))}
            {r === 3 && (
              <span className="kb-touch contents">
                <Key
                  k="-"
                  on={next === "-"}
                  flash={flash?.key === "-" ? flash : null}
                  onKey={onKey}
                />
              </span>
            )}
            {extra && r === 3 && (
              <Key k="enter" label="Enter" wide on={next === "enter"} onKey={onKey} />
            )}
          </div>
        ),
      )}
      {extra && (
        <div className="kb-row">
          <Key k="space" label="Space" space on={next === "space"} onKey={onKey} />
          <Key k="back" label="⌫" wide on={false} onKey={onKey} />
        </div>
      )}
    </div>
  );
}

function Key({
  k,
  label,
  on,
  dim,
  flash,
  wide,
  space,
  onKey,
}: {
  k: string;
  label?: string;
  on: boolean;
  dim?: boolean;
  flash?: { ok: boolean; n: number } | null;
  wide?: boolean;
  space?: boolean;
  onKey: (k: PressKey) => void;
}) {
  const kind = VOWELS.includes(k) ? "v" : /^[a-z]$/.test(k) ? "c" : "x";
  return (
    <button
      type="button"
      tabIndex={-1}
      className="kb-key"
      data-kind={kind}
      data-on={on || undefined}
      data-dim={(dim && !on) || undefined}
      data-down={flash ? (flash.ok ? "yes" : "no") : undefined}
      data-wide={wide || undefined}
      data-space={space || undefined}
      data-home={k === "f" || k === "j" || undefined}
      data-key={k}
      // 速く 打てる ように、指が ふれた 時に 打つ
      onPointerDown={(e) => {
        e.preventDefault();
        onKey(k);
      }}
    >
      {label ?? k}
    </button>
  );
}
