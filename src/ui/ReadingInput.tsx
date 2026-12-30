import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BtnIcon } from "@/ui/BtnIcon";
import { t } from "@/lib/t";
import {
  canAppendRomaji,
  ROMAJI_KEY,
  romajiBackspace,
  romajiCandidates,
  romajiDisplay,
} from "@/lib/text/romaji";

/**
 * 読みの ひらがな入力（単語 テスト。docs/design/04_ことばと読む補助.md §12）。
 * 姉妹アプリ academy の src/components/arcade/reading-input.tsx と 同じ 作り。直す ときは academy と そろえる。
 *
 * - コピー・貼り付け・右クリックを 止める。Enter か「けってい」で 決める。
 * - PC（マウスの ある きかい）では 入力欄を 読み取り専用に して OS の 日本語入力（IME）を 起こさない。
 *   IME の 予測候補に 画面と 同じ 漢字が 出ると、入力欄の 中で 答え合わせが できて しまうため。
 *   打った キーは src/lib/text/romaji.ts で ひらがなに する。スマホは 端末の キーボードで 打つ。
 * - 外した ときは 親が shakeKey を 変える。欄が ゆれて 空に なる（何度でも 打ち直せる）。
 */
export function ReadingInput({
  onSubmit,
  disabled,
  shakeKey = 0,
  accepts,
}: {
  onSubmit: (value: string) => void;
  disabled?: boolean;
  /** ふるえの 通し番号。変わるたびに もう一度 ふるえる。 */
  shakeKey?: number;
  /** 正しい 読みか（ローマ字の 解釈が 割れた とき、当たる ほうを 渡す。konnichiha など）。 */
  accepts?: (kana: string) => boolean;
}) {
  const romajiMode = useRomajiMode();
  const [value, setValue] = useState("");
  /** PC で 打った ローマ字（画面には ひらがなに して 出す）。 */
  const [raw, setRaw] = useState("");
  /** 打ちかけが 残った まま Enter を 押した 回数（ふるえて「まだ 決まらない」を 知らせる）。 */
  const [nudge, setNudge] = useState(0);
  const boxRef = useRef<HTMLInputElement>(null);

  // 入力欄が 主役の 画面。出た ときに すぐ 打てる ように する
  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || (!shakeKey && !nudge)) return;
    el.classList.remove("shake-input");
    void el.offsetWidth; // 再生の やり直し
    el.classList.add("shake-input");
    const timer = setTimeout(() => el.classList.remove("shake-input"), 320);
    return () => clearTimeout(timer);
  }, [shakeKey, nudge]);

  const submit = () => {
    if (disabled) return;
    if (romajiMode) {
      const candidates = romajiCandidates(raw);
      if (candidates.length === 0) {
        if (raw) setNudge((n) => n + 1);
        return;
      }
      onSubmit(candidates.find((kana) => accepts?.(kana)) ?? candidates[0]!);
      setRaw("");
      return;
    }
    onSubmit(value);
    setValue("");
  };

  return (
    <form
      className="flex w-full gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input
        ref={boxRef}
        type="text"
        value={romajiMode ? (romajiDisplay(raw) ?? "") : value}
        disabled={disabled}
        readOnly={romajiMode}
        onKeyDown={
          romajiMode
            ? (e) => {
                if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                  return;
                }
                if (e.key === "Backspace") {
                  e.preventDefault();
                  setRaw((r) => romajiBackspace(r));
                  return;
                }
                if (e.key === " ") e.preventDefault();
                const key = romajiKeyOf(e.nativeEvent);
                if (!key) return;
                e.preventDefault();
                setRaw((r) => (canAppendRomaji(r, key) ? r + key : r));
              }
            : undefined
        }
        onChange={(e) => setValue(e.target.value.replace(/\s+/g, ""))}
        onPaste={(e) => e.preventDefault()}
        onCopy={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode="text"
        lang="ja"
        placeholder={t("wtest.readHint")}
        aria-label={t("wtest.readLabel")}
        className="text-ink w-full cursor-text rounded-[18px] border-4 border-[#f2b632] bg-white px-4 py-3 text-center text-3xl font-black shadow-[0_5px_0_rgba(0,79,141,.18)] outline-none sm:text-4xl"
        data-testid="wtest-input"
      />
      <button
        type="submit"
        disabled={disabled}
        className="btn btn-primary shrink-0 px-6 text-xl"
        data-testid="wtest-decide"
      >
        <BtnIcon name="good" />
        {t("wtest.decide")}
      </button>
    </form>
  );
}

/** 指の きかい（スマホ・タブレット）か。 */
const COARSE = "(pointer: coarse)";

function subscribePointer(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(COARSE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** PC（指の きかい では ない）なら、ローマ字を アプリで ひらがなに する。 */
function useRomajiMode(): boolean {
  return useSyncExternalStore(
    subscribePointer,
    () => typeof window.matchMedia === "function" && !window.matchMedia(COARSE).matches,
    () => false,
  );
}

/**
 * 押された キーの ローマ字（a〜z・-・'）。
 * ふつうは key を 見る。IME が キーを 取った ときの "Process" や、英字の 無い 配列（クメール語など）の 字は、
 * 物理キーの code から 引く。
 */
function romajiKeyOf(e: KeyboardEvent): string | null {
  const key = e.key.length === 1 ? e.key.toLowerCase() : "";
  if (ROMAJI_KEY.test(key)) return key;
  if (/^[\x20-\x7e]$/.test(key)) return null;
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  if (e.code === "Minus") return "-";
  return null;
}
