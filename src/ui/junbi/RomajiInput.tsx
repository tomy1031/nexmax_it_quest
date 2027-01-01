import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  canAppendRomaji,
  romajiBackspace,
  romajiCandidates,
  romajiDisplay,
} from "@/lib/text/romaji";
import { useJunbi } from "@/lib/junbi/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { Keyboard } from "@/ui/junbi/Keyboard";
import { useKeys } from "@/ui/junbi/keys";

/**
 * 字を 入れる 欄（漢字に 変える 練習と 名前）。2つの 動き方が ある（§5）:
 * - 本物: この パソコンの 日本語入力を 使う（「あ」が 打てた 人）。変換が おわったら 知らせる。
 * - アプリ: 日本語入力が 入れられない パソコン。ローマ字を ひらがなに して、スペースで 候補を 出し、Enter で 決める。
 * いつでも 切りかえられる（行き止まりに しない）。
 */
export function RomajiInput({
  value,
  onChange,
  convert,
  onEnter,
  onDraft,
  next,
  action,
  testid,
}: {
  /** 決まった 字。 */
  value: string;
  onChange: (v: string) => void;
  /** ひらがな → 変換の 候補（アプリの 動き方）。 */
  convert: (kana: string) => readonly string[];
  /** 打ちかけが 無い ときの Enter。 */
  onEnter?: () => void;
  /** まだ 決めて いない 字（Enterを 押さないで ボタンを 押しても 消えない ように、親が 知る）。 */
  onDraft?: (text: string) => void;
  /** 光らせる キー（打ちかけの 字・変換の 候補を 出して いるかから 決める）。 */
  next?: (raw: string, converting: boolean) => string | null;
  /** 「次へ」など（入力の 切りかえと 同じ 段に 置く）。 */
  action: ReactNode;
  testid: string;
}) {
  const ime = useJunbi((s) => s.ime);
  const setIme = useJunbi((s) => s.setIme);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ime) box.current?.focus();
  }, [ime]);
  return (
    <div className="romaji-in flex w-full flex-col items-center gap-2.5">
      {ime ? (
        <input
          ref={box}
          className="input text-ink max-w-xl bg-white text-center !text-3xl font-black"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) onEnter?.();
          }}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          lang="ja"
          data-testid={testid}
        />
      ) : (
        <AppInput {...{ value, onChange, convert, onEnter, onDraft, next, testid }} />
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {action}
        <button
          type="button"
          className="btn btn-sub min-h-11 px-4 text-sm"
          onClick={(e) => {
            // 選ばれた ままだと、つぎの スペースが この ボタンを もう一度 押して しまう
            e.currentTarget.blur();
            onDraft?.("");
            onChange("");
            setIme(!ime);
          }}
          data-testid="junbi-ime-switch"
        >
          <RubyText text={t(ime ? "junbi.toApp" : "junbi.toIme")} />
        </button>
      </div>
    </div>
  );
}

function AppInput({
  value,
  onChange,
  convert,
  onEnter,
  onDraft,
  next,
  testid,
}: Omit<Parameters<typeof RomajiInput>[0], "action">) {
  const [raw, setRaw] = useState("");
  /** 変換の 候補の どれか（null = まだ ひらがな）。 */
  const [pick, setPick] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ key: string; ok: boolean; n: number } | null>(null);
  const kana = romajiCandidates(raw)[0] ?? "";
  const list = pick === null ? [] : convert(kana);
  /** 打ちかけの 字と 候補を 変えて、親にも 知らせる。 */
  const put = (r: string, p: number | null) => {
    setRaw(r);
    setPick(p);
    const k = romajiCandidates(r)[0] ?? "";
    onDraft?.(p === null ? k || r : (convert(k)[p] ?? k));
  };
  const commit = (rest = "") => {
    const text = pick === null ? kana : (list[pick] ?? kana);
    if (text) onChange(value + text);
    put(rest, null);
  };
  useKeys((k) => press(k));
  const press = (k: string) => {
    if (k === "space") {
      if (!raw) {
        if (value && !/\s$/.test(value)) onChange(`${value} `);
        return;
      }
      if (!kana) return;
      const n = convert(kana).length;
      put(raw, pick === null ? 0 : (pick + 1) % n);
      return;
    }
    if (k === "enter") {
      if (raw && !kana) return;
      if (raw) commit();
      else onEnter?.();
      return;
    }
    if (k === "back") {
      if (pick !== null) put(raw, null);
      else if (raw) put(romajiBackspace(raw), null);
      else onChange(value.slice(0, -1));
      return;
    }
    if (!/^[a-z'-]$/.test(k)) return;
    const ok = pick !== null || canAppendRomaji(raw, k);
    setFlash((f) => ({ key: k, ok, n: (f?.n ?? 0) + 1 }));
    if (!ok) return;
    if (pick !== null) commit(k);
    else put(raw + k, null);
  };
  return (
    <>
      <div
        className="text-ink flex min-h-14 w-full max-w-xl items-center justify-center rounded-[18px] border-4 border-[#f2b632] bg-white px-4 pt-1.5 pb-0.5 text-3xl font-black"
        data-testid={testid}
        data-value={value}
        data-raw={raw}
      >
        <span>{value}</span>
        {raw && (
          <span
            className={`border-b-4 ${pick === null ? "border-dashed border-[#8fb9c4]" : "border-[#11767a]"}`}
          >
            {pick === null ? romajiDisplay(raw) : list[pick]}
          </span>
        )}
        <span aria-hidden className="ml-0.5 h-8 w-0.5 bg-[#11767a]" />
      </div>
      {/* 候補の 段は いつも 場所を 取って おく（出た とき 下の ボタンが 動かない） */}
      <div className="-my-1 flex min-h-9 items-center">
        {list.length > 1 && (
          <ul className="flex flex-wrap justify-center gap-2" data-testid="junbi-candidates">
            {list.map((c, i) => (
              <li
                key={c}
                className={`rounded-[0.8rem] px-3 pt-1.5 pb-1 text-lg font-bold ${i === pick ? "bg-[#11767a] text-white" : "text-ink bg-white"}`}
              >
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="kb-low">
        <Keyboard next={next?.(raw, pick !== null) ?? null} onKey={press} flash={flash} extra />
      </div>
    </>
  );
}
