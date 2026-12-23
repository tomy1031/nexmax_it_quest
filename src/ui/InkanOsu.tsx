import { useEffect, useRef, useState, type ReactNode } from "react";
import { playSfx } from "@/lib/audio";
import { judgePress, PRESS_MS, type InkanSpec, type PressResult } from "@/lib/inkan";
import { t, type UiKey } from "@/lib/t";
import { InkanMark } from "@/ui/InkanMark";
import { RubyText } from "@/ui/RubyText";

const SIZE = 104;
/** 3回 うまく いかない ときは、きれいに 押せた ことに して 進める。 */
const HELP_AFTER = 3;
const NG_TEXT: Record<Exclude<PressResult, "ok">, UiKey> = {
  nashi: "inkan.nashi",
  usui: "inkan.usui",
  zure: "inkan.zure",
};

/**
 * 印鑑を 押す（はんこの 店・郵便の 受け取り・修了証で 同じ 部品。docs/design/27_買い物と印鑑.md §4）。
 * 朱肉を 押す → 紙の まるの 中を 長く 押す → はなすと 名前が うつる。
 * 短い = うすい、まるの 外 = ずれた。何回でも やり直せる（点は つけない）。
 * マウス・指・キーボード（矢印で 動かす・スペースか Enter を 長く 押す）の どれでも できる。
 */
export function InkanOsu({
  spec,
  children,
  onDone,
  other,
}: {
  spec: InkanSpec;
  /** 紙に 書いて ある こと。 */
  children: ReactNode;
  onDone: () => void;
  /** ほかの やり方の ボタン（サインに する・やめる）。 */
  other?: { key: UiKey; go: () => void };
}) {
  const [ink, setInk] = useState(false);
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const [down, setDown] = useState(false);
  const [mark, setMark] = useState<{ at: [number, number]; result: PressResult } | null>(null);
  const [fails, setFails] = useState(0);
  const start = useRef(0);
  const paper = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const ok = mark?.result === "ok";

  // 押して いる 間、よい 長さに なったら 小さい 音で 知らせる
  useEffect(() => {
    if (!down || !ink) return;
    const id = setTimeout(() => playSfx("click"), PRESS_MS);
    return () => clearTimeout(id);
  }, [down, ink]);

  /** まるの まん中を (0, 0) と した 場所。 */
  const place = (x: number, y: number): [number, number] => {
    const r = target.current!.getBoundingClientRect();
    return [x - (r.left + r.width / 2), y - (r.top + r.height / 2)];
  };
  const press = () => {
    if (ok) return;
    start.current = performance.now();
    setDown(true);
    setMark(null);
  };
  const release = (pos: [number, number]) => {
    if (!down) return;
    setDown(false);
    const result = judgePress({
      ink,
      ms: performance.now() - start.current,
      dist: Math.hypot(...pos) / (SIZE / 2),
    });
    if (result === "ok") playSfx("ok");
    else if (result !== "nashi") setFails((n) => n + 1);
    // きれいに 押せたら、まるの まん中に そろえる
    setMark({ at: result === "ok" ? [0, 0] : pos, result });
  };
  const force = () => {
    playSfx("ok");
    setMark({ at: [0, 0], result: "ok" });
  };
  const key = (e: React.KeyboardEvent, isDown: boolean) => {
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-8, 0],
      ArrowRight: [8, 0],
      ArrowUp: [0, -8],
      ArrowDown: [0, 8],
    };
    const mv = step[e.key];
    if (!mv && e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();
    if (mv) {
      if (isDown && !down) setAt(([x, y]) => [x + mv[0], y + mv[1]]);
    } else if (!isDown) release(at);
    else if (!e.repeat) press();
  };

  return (
    <div className="flex flex-col gap-3" data-testid="inkan-osu" data-ink={ink ? "1" : "0"}>
      <p className="text-lg font-extrabold">
        <RubyText text={t(ink ? "inkan.step2" : "inkan.step1")} />
      </p>
      <div className="flex items-stretch gap-3">
        <button
          type="button"
          className={`flex w-28 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border-[3px] px-2 py-3 font-extrabold sm:w-36 ${ink ? "border-[#d9cdbb] bg-[#f7f1e6]" : "border-[#c8281f] bg-[#fff1ee]"}`}
          onClick={() => {
            playSfx("click");
            setInk(true);
            if (!ok) setMark(null);
          }}
          disabled={ok}
          data-testid="inkan-shuniku"
        >
          <span
            aria-hidden
            className="grid h-16 w-16 place-items-center rounded-full bg-[#2b2b2f] shadow-md sm:h-20 sm:w-20"
          >
            <span className="h-11 w-11 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ee5a4c,#c8281f_70%)] sm:h-14 sm:w-14" />
          </span>
          <RubyText text={t("inkan.shuniku")} />
        </button>
        <div
          ref={paper}
          role="button"
          tabIndex={0}
          aria-label={t("inkan.paperLabel")}
          className="relative flex min-h-60 min-w-0 flex-1 touch-none flex-col overflow-hidden rounded-xl border-2 border-[#d8d2c4] bg-white p-3 select-none focus-visible:outline-4 focus-visible:outline-[#2a869e]"
          style={{ cursor: ok ? "default" : "none" }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setAt(place(e.clientX, e.clientY));
            press();
          }}
          onPointerMove={(e) => !down && setAt(place(e.clientX, e.clientY))}
          onPointerUp={() => release(at)}
          onPointerCancel={() => setDown(false)}
          onKeyDown={(e) => key(e, true)}
          onKeyUp={(e) => key(e, false)}
          onBlur={() => setDown(false)}
          data-testid="inkan-paper"
        >
          <div className="pointer-events-none pb-2">{children}</div>
          <div
            ref={target}
            className="pointer-events-none relative mt-auto mr-1 grid shrink-0 place-items-center self-end rounded-full border-2 border-dashed border-[#c9a0a0] text-sm font-bold text-[#8f5c5c] sm:mr-3"
            style={{ width: SIZE, height: SIZE }}
            data-testid="inkan-target"
          >
            {!mark && !down && !ink && <RubyText text={t("inkan.here")} />}
            {mark && mark.result !== "nashi" && (
              <span
                className="absolute top-1/2 left-1/2"
                style={{
                  transform: `translate(calc(-50% + ${mark.at[0]}px), calc(-50% + ${mark.at[1]}px))`,
                }}
              >
                <InkanMark
                  spec={spec}
                  size={SIZE - 10}
                  alpha={mark.result === "usui" ? 0.28 : 1}
                  testid="inkan-pressed"
                />
              </span>
            )}
            {/* 手に 持って いる 印鑑（上から 見た 形）。押すと 小さく 沈む */}
            {!ok && ink && (
              <span
                aria-hidden
                className={`absolute top-1/2 left-1/2 rounded-full border-4 border-[#17181b] bg-[radial-gradient(circle_at_35%_30%,#5d6068,#26282d_75%)] transition-[opacity,scale] duration-150 ${down ? "scale-90 opacity-95 ring-4 ring-[#c8281f]/40" : "opacity-55"}`}
                style={{
                  width: SIZE * 0.72,
                  height: SIZE * 0.72,
                  transform: `translate(calc(-50% + ${at[0]}px), calc(-50% + ${at[1]}px))`,
                }}
              />
            )}
          </div>
        </div>
      </div>
      <p
        className={`min-h-10 rounded-xl px-3 py-1 text-center text-lg font-extrabold ${ok ? "bg-[#e6f6ec] text-[#1f7a4d]" : mark ? "bg-[#fdecea] text-[#a8362a]" : ""}`}
        role="status"
        data-testid="inkan-result"
        data-result={mark?.result ?? ""}
      >
        {mark && <RubyText text={t(mark.result === "ok" ? "inkan.good" : NG_TEXT[mark.result])} />}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {other && !ok && (
          <button
            type="button"
            className="btn min-h-12 px-5"
            onClick={other.go}
            data-testid="inkan-other"
          >
            <RubyText text={t(other.key)} />
          </button>
        )}
        {!ok && fails >= HELP_AFTER && (
          <button
            type="button"
            className="btn min-h-12 px-5"
            onClick={force}
            data-testid="inkan-help"
          >
            <RubyText text={t("inkan.help")} />
          </button>
        )}
        {ok && (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-8 text-lg"
            onClick={onDone}
            data-testid="inkan-done"
          >
            <RubyText text={t("inkan.next")} />
          </button>
        )}
      </div>
    </div>
  );
}
