import type { MangaKashiItem } from "@/content/schema";
import type { Rect } from "@/app/library/manga-direction";
import { R } from "@/app/library/parts";
import { libraryImg } from "@/lib/library";
import { komaFontSize } from "@/lib/manga-kashi";

/** コマの 絵（ページの 絵から その コマだけを 切って 見せる。もとの 絵の ファイルは 変えない）。 */
export interface KomaImage {
  image: string;
  w: number;
  h: number;
  frame: Rect;
}

/** コマの はば ÷ 高さ。 */
export const komaAspect = ({ frame, w, h }: KomaImage) => (frame[2] * w) / (frame[3] * h);

const pct = (v: number) => `${v * 100}%`;
const place = (r: readonly number[]): React.CSSProperties => ({
  left: pct(r[0]!),
  top: pct(r[1]!),
  width: pct(r[2]!),
  height: pct(r[3]!),
});

const LOOK = {
  // 吹き出しの 中を ぬる（吹き出しの 線は 絵の まま）
  plain: "rounded-[2cqw] bg-white",
  // チャットの 1つの 箱
  card: "rounded-[1.6cqw] border-[0.3cqw] border-[#b9c3d4] bg-white",
  // 新しい 吹き出し（吹き出しの 無い コマ）
  bubble: "rounded-[7cqw] border-[0.5cqw] border-[#1d1a18] bg-white",
} as const;

/**
 * まんがの 1コマ。koma を わたすと、もとの 字に 白い 紙を 重ねて、value を その 上に 出す（空なら「？」）。
 */
export function MangaKoma({
  pic,
  koma,
  value = "",
  testid,
}: {
  pic: KomaImage;
  koma?: MangaKashiItem["koma"];
  value?: string;
  testid?: string;
}) {
  const [x, y, w, h] = pic.frame;
  const aspect = komaAspect(pic);
  const text = value.trim();
  return (
    <div
      className="@container relative w-full overflow-hidden rounded-2xl border-[3px] border-white bg-[#2d2622] shadow-[0_8px_22px_rgba(74,52,38,0.22)]"
      style={{ aspectRatio: aspect }}
      data-testid={testid}
      data-hint-target={koma ? "manga-koma" : undefined}
    >
      <img
        src={libraryImg(pic.image)}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{ width: pct(1 / w), height: pct(1 / h), left: pct(-x / w), top: pct(-y / h) }}
      />
      {koma?.paper.map((p) => (
        <span
          key={p.rect.join()}
          className={`absolute ${LOOK[p.look]}`}
          style={place(p.rect)}
          aria-hidden
        />
      ))}
      {koma?.tail && <Tail tip={koma.tail} box={koma.paper[0]!.rect} aspect={aspect} />}
      {koma && (
        <div
          className="absolute grid place-items-center overflow-hidden text-center"
          style={place(koma.text)}
          data-testid="koma-text"
        >
          {text ? (
            <p
              className="text-ink w-full leading-[1.75] font-black break-words whitespace-pre-line"
              style={{ fontSize: `${komaFontSize(text, koma.text, aspect)}cqw` }}
            >
              <R text={text} />
            </p>
          ) : (
            <span className="animate-pulse text-[11cqw] leading-none font-black text-[#c2410c]">
              ？
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** 新しい 吹き出しの しっぽ（話す 人の 口へ 向ける）。箱の 線を 消して、箱と 1つの 形に 見せる。 */
function Tail({
  tip,
  box,
  aspect,
}: {
  tip: readonly [number, number];
  box: readonly number[];
  aspect: number;
}) {
  // 箱の 線（0.5cqw）の すぐ 内がわ から 出す
  const base = box[1]! + 0.006 * aspect;
  const cx = Math.min(box[0]! + box[2]! - 0.1, Math.max(box[0]! + 0.1, tip[0]));
  const points = [
    [cx - 0.045, base],
    [tip[0], tip[1]],
    [cx + 0.045, base],
  ]
    .map(([px, py]) => `${px! * 100},${py! * 100}`)
    .join(" ");
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      <polyline
        points={points}
        fill="#ffffff"
        stroke="#1d1a18"
        strokeWidth={3}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
