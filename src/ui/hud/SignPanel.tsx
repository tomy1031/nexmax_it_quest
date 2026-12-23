import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { signOk, type Stroke } from "@/lib/yubin";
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
      className="pop text-ink flex w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#cfd8e6] bg-[#fdfdfb] shadow-2xl"
      data-testid="sign"
      data-done={done ? "1" : "0"}
    >
      <header className="flex items-center gap-3 bg-[#2f4f7f] px-4 py-2 text-white">
        <span aria-hidden className="text-2xl">
          ✍️
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t("sign.title")} />
        </span>
      </header>
      <div className="flex flex-col gap-2 p-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-[#f2f5fa] px-3 py-2 font-bold">
          <dt className="text-[#4a5b78]">
            <RubyText text={t("yubin.slip.kind")} />
          </dt>
          <dd>
            <RubyText text={t(honnin ? "honnin.kind" : "yubin.slip.kindValue")} />
          </dd>
          <dt className="text-[#4a5b78]">
            <RubyText text={t("yubin.slip.from")} />
          </dt>
          <dd>
            <RubyText text={t(honnin ? "honnin.from" : "yubin.slip.fromValue")} />
          </dd>
        </dl>
        <p className="text-lg font-extrabold">
          <RubyText text={t("sign.help")} />
        </p>
        <div className="relative rounded-xl border-2 border-dashed border-[#9aaed0] bg-white">
          <span className="pointer-events-none absolute top-1 left-3 text-sm font-bold text-[#9aaed0]">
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
          <span className="pointer-events-none absolute right-6 bottom-6 left-6 border-b-2 border-[#c7d2e3]" />
        </div>
        {msg && (
          <p
            className="rounded-xl bg-[#fdecea] px-3 py-1 text-center font-extrabold text-[#b03a2e]"
            data-testid="sign-msg"
          >
            <RubyText text={t("sign.e.short")} />
          </p>
        )}
        {done && (
          <p className="text-center text-lg font-extrabold text-[#1f7a4d]" data-testid="sign-ok">
            <RubyText text={t("sign.okText")} />
          </p>
        )}
        <div className="flex gap-2">
          {!done && (
            <button
              type="button"
              className="btn min-h-12 flex-1"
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
              className="btn btn-primary min-h-12 flex-1 text-lg"
              onClick={onDone}
              data-testid="sign-go"
            >
              <RubyText text={t("sign.go")} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-12 flex-[2] text-lg"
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
