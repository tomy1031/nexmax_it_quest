import { useEffect, useRef, useState, type ReactNode } from "react";
import { BASE_URL } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { judgePress, PRESS_MS, type InkanSpec, type PressResult } from "@/lib/inkan";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { InkanMark } from "@/ui/InkanMark";
import { RubyText } from "@/ui/RubyText";

const SIZE = 104;
/** 朱肉と 印鑑の 絵（横2 ます。tools/textures/art_u2-gamen.py）。 */
const SET = `url("${BASE_URL}img/ui/inkan-set.webp")`;
/** 手に 持つ 印鑑の 大きさと、絵の 中の 先（紙に つく 所）の 場所。 */
const HANKO = 150;
const TIP = [0.39, 0.77] as const;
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
  /** 押した 時の 場所（はなす 時の 場所では なく、ここで 決める）。 */
  const hit = useRef<[number, number]>([0, 0]);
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
  const press = (pos: [number, number]) => {
    if (ok) return;
    hit.current = pos;
    start.current = performance.now();
    setDown(true);
    setMark(null);
  };
  const release = () => {
    if (!down) return;
    const pos = hit.current;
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
    } else if (!isDown) release();
    else if (!e.repeat) press(at);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="inkan-osu" data-ink={ink ? "1" : "0"}>
      <p className="text-xl leading-relaxed font-black">
        <RubyText text={t(ink ? "inkan.step2" : "inkan.step1")} />
      </p>
      <div className="flex items-stretch gap-3">
        <button
          type="button"
          className={`flex w-28 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[1.6rem] px-1 py-3 font-extrabold transition-transform hover:scale-[1.03] sm:w-40 ${ink ? "bg-[#f5e9d0]" : "bg-[#ffe9e4] outline-4 -outline-offset-4 outline-[#ffcf4a]"}`}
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
            className="h-24 w-24 bg-[length:200%_100%] bg-left sm:h-36 sm:w-36"
            style={{ backgroundImage: SET }}
          />
          <RubyText text={t("inkan.shuniku")} />
        </button>
        <div
          ref={paper}
          role="button"
          tabIndex={0}
          aria-label={t("inkan.paperLabel")}
          className="print-sheet relative flex min-h-64 min-w-0 flex-1 touch-none flex-col overflow-hidden px-4 pt-5 pb-4 select-none [--band:#c65a4a] focus-visible:outline-4 focus-visible:outline-[#2a869e]"
          style={{ cursor: ok ? "default" : "none" }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const pos = place(e.clientX, e.clientY);
            setAt(pos);
            press(pos);
          }}
          onPointerMove={(e) => !down && setAt(place(e.clientX, e.clientY))}
          onPointerUp={release}
          onPointerCancel={() => setDown(false)}
          onKeyDown={(e) => key(e, true)}
          onKeyUp={(e) => key(e, false)}
          onBlur={() => setDown(false)}
          data-testid="inkan-paper"
        >
          <div className="pointer-events-none pb-2">{children}</div>
          <div
            ref={target}
            className="pointer-events-none relative mt-auto mr-1 grid shrink-0 place-items-center self-end rounded-full border-3 border-dashed border-[#dd9d90] bg-[#fff6f1] text-sm font-bold text-[#8f5c5c] sm:mr-3"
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
            {/* 手に 持って いる 印鑑（先が 指の 所）。押すと すこし 沈む */}
            {!ok && ink && (
              <span
                aria-hidden
                className="absolute top-1/2 left-1/2 bg-[length:200%_100%] bg-right"
                style={{
                  width: HANKO,
                  height: HANKO,
                  backgroundImage: SET,
                  transformOrigin: `${TIP[0] * 100}% ${TIP[1] * 100}%`,
                  transform: `translate(${at[0] - HANKO * TIP[0]}px, ${at[1] - HANKO * TIP[1]}px) scale(${down ? 0.9 : 1})`,
                }}
              />
            )}
          </div>
        </div>
      </div>
      <p
        // 文が 無い 間も 場所を 空けて おく（出たり 消えたり すると、押す 時に 紙が 動く）
        className={`flex min-h-19 items-center justify-center text-center text-lg sm:min-h-13 ${ok ? "say-ok" : mark ? "say-ng" : ""}`}
        role="status"
        data-testid="inkan-result"
        data-result={mark?.result ?? ""}
      >
        {mark && <RubyText text={t(mark.result === "ok" ? "inkan.good" : NG_TEXT[mark.result])} />}
      </p>
      <div className="flex min-h-14 flex-wrap items-center justify-end gap-2">
        {other && !ok && (
          <button
            type="button"
            className="btn btn-sub min-h-12 px-5"
            onClick={other.go}
            data-testid="inkan-other"
          >
            <BtnIcon name="stamp" /> <RubyText text={t(other.key)} />
          </button>
        )}
        {!ok && fails >= HELP_AFTER && (
          <button
            type="button"
            className="btn btn-sub min-h-12 px-5"
            onClick={force}
            data-testid="inkan-help"
          >
            <BtnIcon name="chat" />
            <RubyText text={t("inkan.help")} />
          </button>
        )}
        {ok && (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-8 text-xl"
            onClick={onDone}
            data-testid="inkan-done"
          >
            <RubyText text={t("inkan.next")} />
            <BtnIcon name="next" end />
          </button>
        )}
      </div>
    </div>
  );
}
