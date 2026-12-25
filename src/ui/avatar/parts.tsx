import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import { drawEyePair } from "@/three/chibi";
import { PATTERNS } from "@/three/avatar/patterns";
import type { TopPattern } from "@/lib/store";
import type { AvatarLook } from "@/three/face-parts";
import type { ColorKey, ColorSlot } from "@/ui/avatar/choose";
import { paintZoom, type Zoom } from "@/ui/avatar/face-zoom";
import { showWhole, useFirstCards, useStable } from "@/ui/avatar/wardrobe";
import { RubyText } from "@/ui/RubyText";
import { IconCheck } from "@/ui/icons";

/**
 * 着がえの 画面の カードと 色の しずく。
 * カードは、わたす 物が 変わった 時だけ 描き直す（選ぶ たびに 変わるのは、はずした 1まいと 選んだ 1まい）。
 */

const BASE = import.meta.env.BASE_URL;

/** 選んだ 物の 丸い 印。 */
export const Picked = () => (
  <span className="av-check" aria-hidden>
    <IconCheck />
  </span>
);

/** カードの 絵。3D の 部品を 撮った 絵・いまの 自分の 顔・目 の どれか。 */
export interface Pic {
  /** public/img/avatar/<img>.webp */
  img?: string;
  /** 自分の 色を かける 所（<img>-tint.webp に かける CSS の 色の 名前）。 */
  dye?: string;
  /** 自分の 色の かわりに かける 色。 */
  dyeOf?: string;
  /** 顔の 見た目（JSON）と、寄る 所。 */
  face?: string;
  zoom?: Zoom;
  /** 顔の 形の 線（48x46 の 中の path）。 */
  outline?: string;
  /** 目の 見た目（JSON）。 */
  eyes?: string;
  /** もようの 布（[もよう, 地の 色, もようの 色] の JSON）。 */
  cloth?: string;
}

function Picture({ img, dye, dyeOf, face, zoom = "face", outline, eyes, cloth }: Pic) {
  if (img) return <PartImage name={img} dye={dye} color={dyeOf} />;
  if (cloth) return <Cloth look={cloth} />;
  if (eyes) return <EyePair look={eyes} />;
  if (face) return <FaceZoom look={face} zoom={zoom} outline={outline} />;
  return null;
}

function PartImage({ name, dye, color }: { name: string; dye?: string; color?: string }) {
  // 上に かける 色の 絵は、もとの 絵が 見える 所に 来てから 読む
  const [seen, setSeen] = useState(false);
  const url = `url(${BASE}img/avatar/${name}-tint.webp)`;
  return (
    <span className="av-pic">
      <img
        src={`${BASE}img/avatar/${name}.webp`}
        alt=""
        width={240}
        height={240}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={dye ? () => setSeen(true) : undefined}
      />
      {dye && seen && (
        <span
          className="av-dye"
          style={{ backgroundColor: color ?? `var(${dye})`, backgroundImage: url, maskImage: url }}
        />
      )}
    </span>
  );
}

/** 今の 顔の まゆ・鼻・口・ほっぺの 所に 寄った 絵（3D の 顔と 同じ 描き方）。 */
function FaceZoom({ look, zoom, outline }: { look: string; zoom: Zoom; outline?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cfg = JSON.parse(look) as AvatarLook;
  useEffect(() => {
    if (ref.current) paintZoom(ref.current, JSON.parse(look) as AvatarLook, zoom);
  }, [look, zoom]);
  if (outline) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 46"><path d="${outline}"/></svg>`;
    return (
      <span className="av-pic av-outline">
        <canvas
          ref={ref}
          width={192}
          height={184}
          style={{ maskImage: `url('data:image/svg+xml,${encodeURIComponent(svg)}')` }}
          aria-hidden
        />
        <svg viewBox="0 0 48 46" aria-hidden>
          <path d={outline} fill="none" stroke="#8a5f42" strokeWidth="1.3" />
        </svg>
      </span>
    );
  }
  return (
    <span className="av-pic av-crop" style={{ background: cfg.skin }}>
      <canvas ref={ref} width={192} height={132} aria-hidden />
    </span>
  );
}

/** もようの 布の 見本。今の 上着の 色と もようの 色で、3D の 服と 同じ 式で 描く。 */
function Cloth({ look }: { look: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [id, base, ink] = JSON.parse(look) as [TopPattern, string, string];
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const S = 200;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    const p = PATTERNS[id];
    if (p) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 256;
      p.ink(tile.getContext("2d")!, 256, ink, base);
      // 3D の 服の 胴と だいたい 同じ 細かさ（tile 1 = 約 10cm。見本は 20cm）
      const size = p.tile * 100;
      g.imageSmoothingQuality = "high";
      for (let x = -size * 0.2; x < S; x += size)
        for (let y = -size * 0.2; y < S; y += size) g.drawImage(tile, x, y, size, size);
    }
    // 布の ひだ
    const fold = g.createLinearGradient(0, 0, S, S * 0.36);
    [0.1, 0, 0.09, 0, 0.12].forEach((a, i) => fold.addColorStop(i / 4, `rgba(96,60,36,${a})`));
    g.globalAlpha = 1;
    g.fillStyle = fold;
    g.fillRect(0, 0, S, S);
  }, [id, base, ink]);
  return (
    <span className="av-pic av-cloth">
      <canvas ref={ref} width={200} height={200} aria-hidden />
    </span>
  );
}

function EyePair({ look }: { look: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cfg = JSON.parse(look) as AvatarLook;
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 192, 116);
    drawEyePair(ctx, JSON.parse(look) as AvatarLook, 96, 58, 46, 470);
  }, [look]);
  return (
    <span className="av-pic av-crop" style={{ background: cfg.skin }}>
      <canvas ref={ref} width={192} height={116} aria-hidden />
    </span>
  );
}

/** 絵が 主役の カード。選んだ 物には 緑の 輪と 丸い 印。 */
export const PartCard = memo(function PartCard({
  id,
  on,
  label,
  note,
  pick,
  testid,
  ...pic
}: {
  id: string;
  on: boolean;
  label: UiKey;
  note?: UiKey;
  pick: (id: string) => void;
  testid?: string;
} & Pic) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className="av-card"
      onClick={(e) => {
        pick(id);
        showWhole(e.currentTarget);
      }}
      data-testid={testid}
    >
      {on && <Picked />}
      <Picture {...pic} />
      <span className="av-name">
        <RubyText text={t(label)} />
      </span>
      {note && (
        <span className="av-note">
          <RubyText text={t(note)} />
        </span>
      )}
    </button>
  );
});

/** 同じ 種類の カードの 格子。 */
export function PartGrid<T extends string>({
  items,
  value,
  pick,
  testid,
  pic,
  note,
  size = "normal",
}: {
  items: readonly (readonly [T, UiKey])[];
  value: string;
  pick: (id: T) => void;
  /** data-testid の 前の 部分。 */
  testid?: string;
  pic: (id: T) => Pic;
  note?: (id: T) => UiKey;
  /** big = 3つ くらいの 大きい カード。 */
  size?: "normal" | "big";
}) {
  const same = useStable((id: string) => pick(id as T));
  // いま 着て いる 物までは、はじめから 出す（開いた 時に そこまで 流す）
  const worn = items.findIndex(([id]) => id === value);
  const count = useFirstCards(Math.max(12, worn + 5), items.length);
  return (
    <div className={size === "big" ? "av-grid av-grid-big" : "av-grid"}>
      {items.slice(0, count).map(([id, label]) => (
        <PartCard
          key={id}
          id={id}
          on={value === id}
          label={label}
          note={note?.(id)}
          pick={same}
          testid={testid && `${testid}-${id}`}
          {...pic(id)}
        />
      ))}
    </div>
  );
}

/** 見出しの ついた ひとまとまり。 */
export function Block({ title, children }: { title: UiKey; children: ReactNode }) {
  return (
    <section className="av-block">
      <h3>
        <RubyText text={t(title)} />
      </h3>
      {children}
    </section>
  );
}

/** 色ちがいの 自分を 並べた、名前の ない カード（はだ・髪の 色）。custom が あれば、最後に 好きな 色。 */
export function ToneGrid({
  colors,
  value,
  pick,
  title,
  pic,
  small = false,
  custom,
  testid,
}: {
  colors: readonly string[];
  value: string;
  pick: (c: string) => void;
  title: UiKey;
  pic: (c: string) => Pic;
  small?: boolean;
  /** 好きな 色を 選んだ とき（色を ずらす たびに 呼ばれる）。 */
  custom?: (c: string) => void;
  testid?: string;
}) {
  const same = useStable(pick);
  const own = custom !== undefined && !colors.includes(value);
  return (
    <div className={small ? "av-grid av-tones av-tones-small" : "av-grid av-tones"}>
      {colors.map((c, i) => (
        <ToneCard
          key={c}
          color={c}
          on={value === c}
          label={`${t(title)} ${i + 1}`}
          pick={same}
          {...pic(c)}
        />
      ))}
      {custom && (
        <label className="av-card av-tone-own" data-on={own || undefined}>
          {own && <Picked />}
          {own ? <Picture {...pic(value)} /> : <span className="av-pic" />}
          <i aria-hidden />
          <input
            type="color"
            value={value}
            onChange={(e) => custom(e.target.value)}
            aria-label={t("avatar.colorCustom")}
            data-testid={testid}
          />
        </label>
      )}
    </div>
  );
}
const ToneCard = memo(function ToneCard({
  color,
  on,
  label,
  pick,
  ...pic
}: { color: string; on: boolean; label: string; pick: (c: string) => void } & Pic) {
  return (
    <button
      type="button"
      className="av-card"
      aria-pressed={on}
      aria-label={label}
      onClick={() => pick(color)}
    >
      {on && <Picked />}
      <Picture {...pic} />
    </button>
  );
});

/**
 * いま 選んで いる 部品の 色（カードの すぐ 下に いつも 出る）。変えられる 色が 2つ以上なら、
 * 先に どの 色かを 選ぶ（上着・もよう・シャツ）。出る 色が 変わったら key を 変えて 作り直す（先頭の 色に もどる）。
 */
export function ColorBar({
  slots,
  value,
  pick,
  plain,
}: {
  slots: readonly ColorSlot[];
  value: (key: ColorKey) => string | undefined;
  pick: (key: ColorKey, color: string, dragging: boolean) => void;
  plain?: { label: UiKey; pick: () => void };
}) {
  const [at, setAt] = useState<ColorKey>(slots[0]!.key);
  const slot = slots.find((s) => s.key === at) ?? slots[0]!;
  const now = (s: ColorSlot) => value(s.key) ?? s.now;
  const color = now(slot);
  const own = color !== undefined && !slot.colors.includes(color);
  return (
    <div className="av-paint" role="group" aria-label={t(slot.label)}>
      <div className="av-paint-for">
        {slots.length > 1 ? (
          slots.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={s.key === slot.key}
              onClick={() => {
                playSfx("click");
                setAt(s.key);
              }}
              data-testid={`avatar-color-${s.key}`}
            >
              <i aria-hidden style={{ background: now(s) }} />
              <RubyText text={t(s.label)} />
            </button>
          ))
        ) : (
          <b>
            <RubyText text={t(slot.label)} />
          </b>
        )}
        {plain && (
          <button type="button" aria-pressed={color === undefined} onClick={plain.pick}>
            <RubyText text={t(plain.label)} />
          </button>
        )}
      </div>
      <div className="av-paint-drops">
        {slot.colors.map((c, i) => (
          <button
            key={c}
            type="button"
            className="av-drop"
            aria-pressed={color === c}
            aria-label={`${t(slot.label)} ${i + 1}`}
            style={{ "--drop": c } as React.CSSProperties}
            onClick={() => pick(slot.key, c, false)}
          >
            <i aria-hidden />
          </button>
        ))}
        <label className="av-drop av-drop-own" data-on={own || undefined}>
          <i aria-hidden style={own ? { background: color } : undefined} />
          <input
            type="color"
            value={color ?? "#53352c"}
            onChange={(e) => pick(slot.key, e.target.value, true)}
            aria-label={t("avatar.colorCustom")}
            data-testid={`avatar-${slot.key}-custom`}
          />
        </label>
      </div>
    </div>
  );
}

/** 小さい 丸い タブの 1だん（種類・テーマ・髪の 長さ）。 */
export function PillTabs<T extends string>({
  items,
  value,
  pick,
  testid,
  label,
  icon,
  small = false,
}: {
  items: readonly { id: T; label: UiKey }[];
  value: T;
  pick: (id: T) => void;
  testid?: string;
  label: string;
  icon?: (id: T) => ReactNode;
  small?: boolean;
}) {
  return (
    <div className={small ? "av-tabs av-tabs-small" : "av-tabs"} role="group" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="av-pill"
          aria-pressed={value === it.id}
          onClick={() => {
            playSfx("click");
            pick(it.id);
          }}
          data-testid={testid && `${testid}-${it.id}`}
        >
          {icon?.(it.id)}
          <RubyText text={t(it.label)} />
        </button>
      ))}
    </div>
  );
}

/** 小さい 種類の 1だん（絵の アイコン ＋ 名前。絵は、いま 身に つけて いる 物）。 */
export function KindTabs<T extends string>({
  items,
  value,
  pick,
  label,
}: {
  items: readonly { id: T; label: UiKey; pic: ReactNode }[];
  value: T;
  pick: (id: T) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // せまい 画面で、選んだ 種類が 横に かくれない ように する
  useEffect(() => {
    const row = box.current;
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={box} className="av-kinds" role="group" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => {
            playSfx("click");
            pick(it.id);
          }}
          data-testid={`avatar-tab-${it.id}`}
        >
          <span>{it.pic}</span>
          <RubyText text={t(it.label)} />
        </button>
      ))}
    </div>
  );
}
