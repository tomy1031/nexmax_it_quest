import { useState, type ReactNode } from "react";
import { playSfx } from "@/lib/audio";
import {
  cleanInkanName,
  fallbackInkan,
  INKAN_MAX,
  inkanNameError,
  similarInkan,
  type InkanNameError,
  type InkanSpec,
} from "@/lib/inkan";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { InkanMark } from "@/ui/InkanMark";
import { InkanOsu } from "@/ui/InkanOsu";
import { RubyText } from "@/ui/RubyText";
import { SignPanel } from "@/ui/hud/SignPanel";

const ERR: Record<InkanNameError, UiKey> = {
  empty: "inkan.e.empty",
  kana: "inkan.e.kana",
  long: "inkan.e.long",
};

/**
 * 印鑑の 画面（台本の panel "inkan"。docs/design/27_買い物と印鑑.md §4）。
 * mode: chumon（注文書: 名前と 縦・横）・kakunin（できた 印鑑の 字を 確かめる）・osu（受け取りの 紙に 押す）・
 *   yubin（郵便の 受け取りに 押す。サインも 選べる）
 */
export function InkanPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  const profile = useGame((s) => s.profile);
  const order = useGame((s) => s.inkanOrder);
  const inkan = useGame((s) => s.inkan);
  const setInkan = useGame((s) => s.setInkan);
  const [sign, setSign] = useState(false);
  const spec =
    (mode === "yubin" || mode === "osu" ? (inkan ?? order) : order) ??
    fallbackInkan([profile.nickname, profile.name], t("inkan.sample"));

  if (mode === "chumon") return <Chumon onDone={onDone} />;
  if (mode === "kakunin")
    return (
      <Kakunin
        spec={spec}
        onDone={() => {
          setInkan(spec);
          onDone();
        }}
      />
    );
  const yubin = mode === "yubin";
  if (yubin && sign) return <SignPanel onDone={onDone} />;
  return (
    <Frame title={yubin ? "inkan.yubinTitle" : "inkan.osuTitle"}>
      <InkanOsu
        spec={spec}
        onDone={() => {
          if (!inkan) setInkan(spec);
          onDone();
        }}
        other={yubin ? { key: "inkan.toSign", go: () => setSign(true) } : undefined}
      >
        <p className="border-b-2 border-[#d8d2c4] pb-1 text-lg font-extrabold">
          <RubyText text={t(yubin ? "inkan.yubinPaper" : "inkan.osuPaper")} />
        </p>
        <p className="mt-2 font-bold">
          <RubyText text={t(yubin ? "inkan.yubinBody" : "inkan.osuBody")} />
        </p>
        <p className="mt-2 font-bold break-words">
          <RubyText text={t("inkan.name")} />
          {`：${profile.name}`}
        </p>
      </InkanOsu>
    </Frame>
  );
}

function Frame({ title, children }: { title: UiKey; children: ReactNode }) {
  return (
    <div
      className="pop text-ink flex max-h-[var(--panel-h)] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e2cdbd] bg-[#fffdf8] shadow-2xl"
      data-testid="inkan"
    >
      <header className="flex shrink-0 items-center gap-3 bg-[#a02c2c] px-4 py-2 text-white">
        <span aria-hidden className="text-2xl">
          🔴
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t(title)} />
        </span>
      </header>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">{children}</div>
    </div>
  );
}

/** 注文書: 名前を カタカナで 書く・縦か 横を 選ぶ。見本が すぐ 変わる。 */
function Chumon({ onDone }: { onDone: () => void }) {
  const profile = useGame((s) => s.profile);
  const before = useGame((s) => s.inkanOrder);
  const setOrder = useGame((s) => s.setInkanOrder);
  const [name, setName] = useState(before?.text ?? "");
  const [tate, setTate] = useState(before?.tate ?? true);
  const [err, setErr] = useState<InkanNameError | null>(null);
  const clean = cleanInkanName(name);
  const problem = inkanNameError(name);
  const send = () => {
    if (problem) {
      playSfx("ng");
      setErr(problem);
      return;
    }
    playSfx("ok");
    setOrder({ text: clean, tate });
    onDone();
  };
  return (
    <Frame title="inkan.chumonTitle">
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
          <label className="flex flex-col gap-1 font-extrabold">
            <RubyText text={t("inkan.nameAsk", { n: INKAN_MAX })} />
            <input
              lang="ja"
              className="text-ink min-h-12 w-full rounded-2xl border-2 border-[#e2cdbd] bg-white px-4 text-xl font-bold outline-none focus:border-[#a02c2c]"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErr(null);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter" && !e.nativeEvent.isComposing) send();
              }}
              maxLength={24}
              autoComplete="off"
              data-testid="inkan-name"
            />
          </label>
          <p className="text-cocoa text-sm font-bold break-words">
            <RubyText text={t("inkan.yourName")} />
            {profile.name}
          </p>
          <fieldset className="flex flex-col gap-1">
            <legend className="font-extrabold">
              <RubyText text={t("inkan.dirAsk")} />
            </legend>
            <div className="flex gap-2">
              {([true, false] as const).map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={tate === v}
                  className={`min-h-12 flex-1 rounded-xl border-[3px] text-lg font-extrabold ${tate === v ? "border-[#a02c2c] bg-[#a02c2c] text-white" : "border-[#e2cdbd] bg-white"}`}
                  onClick={() => {
                    playSfx("click");
                    setTate(v);
                  }}
                  data-testid={v ? "inkan-tate" : "inkan-yoko"}
                >
                  <RubyText text={t(v ? "inkan.tate" : "inkan.yoko")} />
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="flex flex-col items-center gap-1 rounded-2xl bg-[#f7f1e6] px-5 py-3">
          <span className="font-extrabold">
            <RubyText text={t("inkan.preview")} />
          </span>
          <InkanMark
            spec={{ text: problem ? "" : clean, tate }}
            size={150}
            testid="inkan-preview"
            className="rounded-full bg-white"
          />
        </div>
      </div>
      {err && (
        <p
          className="rounded-xl bg-[#fdecea] px-3 py-1 font-extrabold text-[#a8362a]"
          role="status"
          data-testid="inkan-msg"
          data-reason={err}
        >
          <RubyText text={t(ERR[err], { n: INKAN_MAX })} />
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary min-h-12 self-end px-8 text-lg"
        onClick={send}
        data-testid="inkan-order"
      >
        <RubyText text={t("inkan.order")} />
      </button>
    </Frame>
  );
}

/** できた 印鑑を 確かめる: 字の にて いる 3つから、注文書と 同じ 物を さがす。 */
function Kakunin({ spec, onDone }: { spec: InkanSpec; onDone: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [a, b] = similarInkan(spec.text);
  // 正しい 物の 場所は 名前の 長さで きめる（いつも 同じ 所に しない）
  const list = [a, b];
  list.splice([...spec.text].length % 3, 0, spec.text);
  const ok = picked === spec.text;
  return (
    <Frame title="inkan.kakuninTitle">
      <p className="text-lg font-extrabold">
        <RubyText text={t("inkan.kakuninAsk")} />
      </p>
      <p className="rounded-xl bg-[#f7f1e6] px-3 py-2 text-lg font-extrabold">
        <RubyText text={t("inkan.orderNote")} />
        <span className="ml-2 text-2xl tracking-widest" data-testid="inkan-order-name">
          {spec.text}
        </span>
      </p>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {list.map((x, i) => (
          <button
            key={x}
            type="button"
            className={`flex flex-col items-center gap-1 rounded-2xl border-[3px] bg-white p-2 ${picked === x ? (ok ? "border-[#1f7a4d]" : "border-[#c8281f]") : "border-[#e2cdbd]"}`}
            onClick={() => {
              if (ok) return;
              playSfx(x === spec.text ? "ok" : "ng");
              setPicked(x);
            }}
            data-testid={`inkan-pick-${i}`}
            data-correct={x === spec.text ? "1" : undefined}
          >
            <span className="font-extrabold">{i + 1}</span>
            <InkanMark spec={{ text: x, tate: spec.tate }} size={92} />
          </button>
        ))}
      </div>
      <p
        className={`min-h-10 rounded-xl px-3 py-1 text-center text-lg font-extrabold ${ok ? "bg-[#e6f6ec] text-[#1f7a4d]" : picked ? "bg-[#fdecea] text-[#a8362a]" : ""}`}
        role="status"
        data-testid="inkan-verdict"
        data-ok={picked ? (ok ? "1" : "0") : ""}
      >
        {picked && <RubyText text={t(ok ? "inkan.kakuninOk" : "inkan.kakuninNg")} />}
      </p>
      {ok && (
        <button
          type="button"
          className="btn btn-primary min-h-12 self-end px-8 text-lg"
          onClick={onDone}
          data-testid="inkan-take"
        >
          <RubyText text={t("inkan.next")} />
        </button>
      )}
    </Frame>
  );
}
