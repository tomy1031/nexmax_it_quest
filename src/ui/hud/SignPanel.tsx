import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { signOk, type Stroke } from "@/lib/yubin";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";

const W = 520;
const H = 170;
const INK = "#1f2d4d";

/**
 * 郵便を 受け取る サイン（台本の panel "sign"。docs/design/08_ランチと飲み会.md §5-7）。
 * 配達の 人が 出した 受け取りの 紙に、指か マウスで 自分の 名前を 書く（字の 形は 見ない。線が 少し あれば よい）。
 * mode "honnin" は 郵便局の 窓口（本人限定受取。無ければ 書留）。
 * 点を 打った だけ・小さすぎる ときは「もう 少し 大きく」。書いた 線は 保存しない。
 */
export function SignPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  // 本人限定受取（郵便局の 窓口）の ときは、郵便の 種類と 差出人が ちがう
  const honnin = mode === "honnin";
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<[number, number][][]>([]);
  const drawing = useRef(false);
  const [msg, setMsg] = useState(false);
  const [done, setDone] = useState(false);
  const [, setTick] = useState(0);

  const ctx = () => canvas.current?.getContext("2d") ?? null;
  const redraw = () => {
    const c = ctx();
    if (!c) return;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const s of strokes.current) {
      c.beginPath();
      s.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      if (s.length === 1) c.lineTo(s[0]![0] + 0.1, s[0]![1]);
      c.stroke();
    }
  };
  useEffect(redraw, []);

  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  };

  return (
    <div
      className="pop text-ink clip-board flex w-full max-w-2xl flex-col overflow-hidden"
      data-testid="sign"
      data-done={done ? "1" : "0"}
    >
      <PanelHead icon="✍️" title={t("sign.title")} paper />
      <div className="flex flex-col gap-3 px-5 pt-3 pb-5">
        <dl className="cream-box grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-[1.4rem] px-4 pt-3 pb-2 text-lg font-bold">
          <dt className="text-[#6b5a4a]">
            <RubyText text={t("yubin.slip.kind")} />
          </dt>
          <dd>
            <RubyText text={t(honnin ? "honnin.kind" : "yubin.slip.kindValue")} />
          </dd>
          <dt className="text-[#6b5a4a]">
            <RubyText text={t("yubin.slip.from")} />
          </dt>
          <dd>
            <RubyText text={t(honnin ? "honnin.from" : "yubin.slip.fromValue")} />
          </dd>
        </dl>
        <p className="text-xl leading-relaxed font-black">
          <RubyText text={t("sign.help")} />
        </p>
        <div className="paper-card relative overflow-hidden rounded-[1.4rem]">
          <span className="pointer-events-none absolute top-2 left-4 text-base font-bold text-[#8c7a5e]">
            <RubyText text={t("sign.here")} />
          </span>
          <canvas
            ref={canvas}
            width={W}
            height={H}
            className="block w-full touch-none"
            style={{ aspectRatio: `${W} / ${H}`, cursor: done ? "default" : "crosshair" }}
            onPointerDown={(e) => {
              if (done) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drawing.current = true;
              strokes.current.push([at(e)]);
              setMsg(false);
              redraw();
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              strokes.current.at(-1)?.push(at(e));
              redraw();
            }}
            onPointerUp={() => {
              drawing.current = false;
              setTick((n) => n + 1);
            }}
            data-testid="sign-pad"
          />
          <span className="pointer-events-none absolute right-6 bottom-6 left-6 border-b-3 border-dotted border-[#d8c4a4]" />
        </div>
        {msg && (
          <p className="say-ng text-center" data-testid="sign-msg">
            <RubyText text={t("sign.e.short")} />
          </p>
        )}
        {done && (
          <p className="say-ok text-center text-lg" data-testid="sign-ok">
            <RubyText text={t("sign.okText")} />
          </p>
        )}
        <div className="flex gap-3">
          {!done && (
            <button
              type="button"
              className="btn btn-sub min-h-12 flex-1"
              onClick={() => {
                strokes.current = [];
                setMsg(false);
                redraw();
                setTick((n) => n + 1);
              }}
              data-testid="sign-clear"
            >
              <RubyText text={t("sign.clear")} />
            </button>
          )}
          {done ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 flex-1 text-xl"
              onClick={onDone}
              data-testid="sign-go"
            >
              <RubyText text={t("sign.go")} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 flex-[2] text-xl"
              disabled={strokes.current.length === 0}
              onClick={() => {
                if (signOk(strokes.current as Stroke[], W)) {
                  playSfx("ok");
                  setDone(true);
                } else {
                  playSfx("ng");
                  setMsg(true);
                }
              }}
              data-testid="sign-ok-btn"
            >
              <RubyText text={t("sign.ok")} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
