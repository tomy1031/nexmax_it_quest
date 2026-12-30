import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { NEON } from "@/lib/neon";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { Frame } from "@/ui/neon/Frame";
import { RubyText } from "@/ui/RubyText";

const S = NEON.shashin;

/** 写っては いけない 物の 所（写真の 左上からの %。x・y・はば・高さ）。 */
const AREA: Record<string, [number, number, number, number]> = {
  yotei: [3, 24, 29, 28],
  code: [50, 57, 38, 22],
  namae: [10, 74, 32, 16],
};

/**
 * スマホの カメラの 中を よく 見る（はじめての 日。docs/design/29_ネオンモールの仕事.md §4-1）。
 * まだ 写真は 撮って いない。景色の ほかに 写って いる 物を 3つ 見つけて 押す。
 */
export function Shashin({ onDone }: { onDone: () => void }) {
  const [found, setFound] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const all = found.length === S.spots.length;

  const log = (answer: string, ok: boolean) =>
    logAnswer({
      kind: "choice",
      itemId: "neon:shashin",
      label: S.lead,
      answer,
      result: ok ? "ok" : "ng",
    });

  const press = (spot: (typeof S.spots)[number]) => {
    if (found.includes(spot.id)) return;
    log(spot.name, true);
    playSfx("ok");
    setFound((f) => [...f, spot.id]);
    setNote({ ok: true, text: spot.why });
  };

  return (
    <Frame
      icon="📱"
      title={S.title}
      testid="neon-shashin"
      footer={
        <>
          {!all && (
            <HintLadder ladder={S.ladder} className={`mr-auto min-w-0 flex-1 ${HINT_ROW}`} />
          )}
          {all && (
            <button
              type="button"
              className="btn btn-primary min-h-12 px-8 text-lg"
              onClick={onDone}
              data-testid="neon-done"
            >
              <RubyText text={NEON.ui.tsugi} /> <BtnIcon name="next" end />
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        {/* スマホの 画面（たて） */}
        <div
          className="relative aspect-[3/4] w-[min(78vw,46dvh)] shrink-0 overflow-hidden rounded-[22px] border-[6px] border-[#20242c] bg-[#bfe3f7] shadow-[var(--lift-s)]"
          data-testid="neon-photo"
          data-hint-target="shashin"
          onClick={() => {
            if (all) return;
            playSfx("ng");
            log("-", false);
            setNote({ ok: false, text: S.ng });
          }}
        >
          <PhotoArt />
          {/* 絵の 中の 字（漢字には ふりがな） */}
          <span className="pointer-events-none absolute top-[26%] left-[5%] w-[25%] text-center text-[clamp(8px,1.5dvh,13px)] leading-[1.9] font-extrabold text-[#2b3a55]">
            <RubyText text={S.board} />
          </span>
          <span className="pointer-events-none absolute top-[79%] left-[26%] -translate-x-1/2 -rotate-3 text-center text-[clamp(9px,1.7dvh,14px)] leading-[1.9] font-extrabold whitespace-nowrap text-[#2b3a55]">
            <RubyText text={S.paper} />
          </span>
          {S.spots.map((spot) => {
            const [x, y, w, h] = AREA[spot.id]!;
            const on = found.includes(spot.id);
            return (
              <button
                key={spot.id}
                type="button"
                className={`absolute rounded-xl border-4 ${on ? "border-[#e0533f] bg-[#e0533f]/15" : "border-transparent"}`}
                style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  press(spot);
                }}
                aria-label={on ? spot.name : S.sub}
                aria-pressed={on}
                data-testid={`neon-spot-${spot.id}`}
              />
            );
          })}
        </div>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
          <p className="text-lg leading-[2] font-extrabold">
            <GlossText text={S.lead} />
            <br />
            <GlossText text={S.sub} />
          </p>
          <ol className="flex flex-col gap-1.5">
            {S.spots.map((_, i) => {
              const spot = S.spots.find((s) => s.id === found[i]);
              return (
                <li
                  key={i}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border-2 px-3 pt-1.5 pb-0.5 text-lg font-bold ${spot ? "border-[#e0533f] bg-[#fffdf7]" : "border-dashed border-[#ead9bd]"}`}
                  data-testid={spot ? `neon-found-${spot.id}` : undefined}
                >
                  <span aria-hidden className="font-extrabold">
                    {i + 1}
                  </span>
                  {spot && <GlossText text={spot.name} />}
                </li>
              );
            })}
          </ol>
          {note && (
            <p
              role="status"
              className={`rounded-2xl px-4 pt-2.5 pb-1.5 text-lg font-extrabold text-white ${note.ok ? "bg-[var(--c-green-deep)]" : "bg-[var(--c-brown)]"}`}
              data-testid="neon-shashin-note"
              data-ok={note.ok ? "1" : "0"}
            >
              <RubyText text={note.text} />
            </p>
          )}
          {all && (
            <p className="text-lg font-extrabold" data-testid="neon-shashin-done">
              <RubyText text={S.done} />
            </p>
          )}
        </div>
      </div>
    </Frame>
  );
}

/** 窓の 景色と、手前の 机・ホワイトボード（字は 上に 重ねる）。 */
function PhotoArt() {
  const towers: [number, number, number, string][] = [
    [96, 128, 24, "#8fa9c4"],
    [122, 104, 20, "#7d97b5"],
    [146, 140, 28, "#a3b8cd"],
    [178, 112, 18, "#8fa9c4"],
    [200, 146, 30, "#7d97b5"],
    [234, 120, 22, "#a3b8cd"],
    [260, 138, 40, "#8fa9c4"],
  ];
  return (
    <svg viewBox="0 0 300 400" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="neon-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ecbee" />
          <stop offset="1" stopColor="#e6f5fc" />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#neon-sky)" />
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="210" cy="46" rx="34" ry="11" />
        <ellipse cx="232" cy="40" rx="22" ry="12" />
        <ellipse cx="140" cy="70" rx="24" ry="8" />
      </g>
      <path d="M90 150 L150 118 L210 146 L262 122 L300 142 V210 H90 Z" fill="#a9c7b4" />
      {towers.map(([x, y, w, c]) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={225 - y} fill={c} />
          {[0, 1, 2, 3, 4].map((r) => (
            <rect
              key={r}
              x={x + 4}
              y={y + 8 + r * 15}
              width={w - 8}
              height="5"
              fill="#e9f2f8"
              opacity="0.8"
            />
          ))}
        </g>
      ))}
      <path d="M90 214 Q190 196 300 218 V236 H90 Z" fill="#6fb0d6" />
      {/* 窓わく */}
      <g fill="#f3efe6">
        <rect x="0" y="0" width="300" height="12" />
        <rect x="86" y="0" width="8" height="240" />
        <rect x="0" y="228" width="300" height="14" />
      </g>
      <rect x="0" y="12" width="86" height="216" fill="#e9e2d3" />
      {/* ホワイトボード（左の かべ） */}
      <rect x="10" y="98" width="84" height="108" rx="4" fill="#5f6b7a" />
      <rect x="14" y="102" width="76" height="98" rx="2" fill="#ffffff" />
      {[0, 1, 2, 3].map((r) => (
        <g key={r}>
          <circle
            cx="22"
            cy={140 + r * 15}
            r="3.5"
            fill={["#e0533f", "#2e7dc4", "#1f9b6c", "#c47a14"][r]}
          />
          <rect
            x="30"
            y={137 + r * 15}
            width={[48, 36, 52, 30][r]}
            height="5"
            rx="2"
            fill="#8794a6"
          />
        </g>
      ))}
      {/* 机 */}
      <rect x="0" y="286" width="300" height="114" fill="#c99a6b" />
      <rect x="0" y="286" width="300" height="7" fill="#dcb284" />
      {/* パソコン（コード） */}
      <rect x="154" y="230" width="106" height="72" rx="5" fill="#3a4250" />
      <rect x="159" y="235" width="96" height="61" fill="#10161f" />
      {[
        [164, 40, "#7fd3ff"],
        [172, 54, "#ffd58a"],
        [180, 34, "#9be6a8"],
        [180, 48, "#f3a6c4"],
        [172, 28, "#7fd3ff"],
        [164, 44, "#ffd58a"],
      ].map(([x, w, c], r) => (
        <rect
          key={r}
          x={x as number}
          y={241 + r * 9}
          width={w as number}
          height="4.5"
          rx="2"
          fill={c as string}
        />
      ))}
      <path d="M146 302 H268 L276 314 H138 Z" fill="#d5dbe3" />
      {/* 名前の 紙 */}
      <g transform="rotate(-3 78 328)">
        <rect x="34" y="304" width="90" height="50" rx="2" fill="#ffffff" stroke="#c9d3e0" />
        <rect x="42" y="340" width="60" height="4" rx="2" fill="#b7c2d0" />
      </g>
      {/* コーヒーと 植木（写っても 大丈夫な 物） */}
      <g>
        <ellipse cx="232" cy="352" rx="17" ry="6" fill="#a97b4e" />
        <path d="M218 334 H246 L243 354 H221 Z" fill="#ffffff" />
        <ellipse cx="232" cy="334" rx="14" ry="4" fill="#6b4226" />
        <path d="M246 338 q10 2 0 11" fill="none" stroke="#ffffff" strokeWidth="3" />
      </g>
      <g>
        <path d="M274 268 h20 l-3 20 h-14 z" fill="#b5654a" />
        <g fill="#3f8f5a">
          <ellipse cx="284" cy="256" rx="6" ry="15" />
          <ellipse cx="275" cy="260" rx="5" ry="12" transform="rotate(-28 275 260)" />
          <ellipse cx="293" cy="260" rx="5" ry="12" transform="rotate(28 293 260)" />
        </g>
      </g>
    </svg>
  );
}
