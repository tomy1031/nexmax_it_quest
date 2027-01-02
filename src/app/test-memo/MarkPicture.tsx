import { useEffect, useRef, useState, type PointerEvent } from "react";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

type Line = { x: number; y: number }[];

const RED = "#e0002a";

/** 絵に 線を かく。押した だけの 所は 丸に する。大きさは 絵の 長い 辺に 合わせる。 */
function draw(g: CanvasRenderingContext2D, w: number, h: number, lines: readonly Line[]): void {
  const base = Math.max(w, h);
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [color, width] of [
    ["#fff", base * 0.0105],
    [RED, base * 0.0055],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (const line of lines) {
      const first = line[0]!;
      g.beginPath();
      if (line.length < 3) g.arc(first.x * w, first.y * h, base * 0.035, 0, Math.PI * 2);
      else {
        g.moveTo(first.x * w, first.y * h);
        for (const p of line.slice(1)) g.lineTo(p.x * w, p.y * h);
      }
      g.stroke();
    }
  }
}

async function bake(src: string, lines: readonly Line[]): Promise<Blob | null> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0);
  draw(g, c.width, c.height, lines);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
}

/**
 * 撮った 絵に 赤い 印を 付ける（指・マウス。押すと 丸、なぞると 線）。
 * 「ここ」が 絵で 分かるので、字を 長く 書かなくて よい。
 */
export function MarkPicture({
  src,
  onChange,
}: {
  src: string;
  /** 印を 付けた 絵を 作る 関数（印が 無ければ null）。 */
  onChange: (make: (() => Promise<Blob | null>) | null) => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef<Line | null>(null);

  const paint = (all: readonly Line[]) => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(c.clientWidth * k) || c.height !== Math.round(c.clientHeight * k)) {
      c.width = Math.round(c.clientWidth * k);
      c.height = Math.round(c.clientHeight * k);
    }
    g.clearRect(0, 0, c.width, c.height);
    draw(g, c.width, c.height, all);
  };
  useEffect(() => {
    paint(lines);
    onChange(lines.length ? () => bake(src, lines) : null);
    // onChange は 親が 毎回 作る ので 見ない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, src]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const up = () => {
    const line = now.current;
    now.current = null;
    if (line) setLines((all) => [...all, line]);
  };
  return (
    <div className="flex flex-col gap-1">
      <div className="relative self-center overflow-hidden rounded-xl border-2 border-[#b9c7dc]">
        <img src={src} alt="" className="block max-h-[38dvh] w-auto max-w-full" />
        <canvas
          ref={canvas}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
          aria-label={t("tmemo.markHelp")}
          data-testid="tmemo-mark"
          data-lines={lines.length}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            now.current = [at(e)];
            paint([...lines, now.current]);
          }}
          onPointerMove={(e) => {
            if (!now.current) return;
            const p = at(e);
            const last = now.current.at(-1)!;
            if (Math.hypot(p.x - last.x, p.y - last.y) < 0.008) return;
            now.current.push(p);
            paint([...lines, now.current]);
          }}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      <div className="flex min-h-9 items-center justify-between gap-2 text-sm font-bold">
        <span className="text-cocoa">
          <RubyText text={t("tmemo.markHelp")} />
        </span>
        {lines.length > 0 && (
          <button
            type="button"
            className="btn btn-sub min-h-9 text-sm"
            onClick={() => setLines((all) => all.slice(0, -1))}
            data-testid="tmemo-mark-undo"
          >
            <RubyText text={t("tmemo.markUndo")} />
          </button>
        )}
      </div>
    </div>
  );
}
