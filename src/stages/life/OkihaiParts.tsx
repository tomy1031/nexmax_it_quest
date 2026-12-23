import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { t, type UiKey } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { ENTRANCE_X, FRONT_Z } from "@/stages/life/gomi-parts";
import { BOX_X } from "@/stages/life/yubin-parts";
import {
  BOX_NO,
  BOX_PIN,
  initialPad,
  type OkihaiState,
  padMax,
  pressPad,
} from "@/stages/life/yubin-state";
import { closedBoxGeometry } from "@/stages/life/yubinkyoku-parts";
import { usePlay } from "@/stages/play-store";
import { Interactable } from "@/three/Interactable";
import type { Layout, V3 } from "@/three/layout";

/**
 * 置き配の 指定と 宅配ボックス（不在票の ステージの s06。docs/design/08_ランチと飲み会.md §5-7）。
 * マンションの 前（YubinScene）に、荷物を 置く 所の 札 4つ・スマホ・ボックスの 番号の 紙・数字の ボタンを 足す。
 * 進むのに 要る 字（場所の 名前・番号の 紙・打った 数字）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: okihai／アップ: okihai-phone・okihai-zenbu・okihai-kami・okihai-pad・okihai-tobira
 *   押せる 物: oki-box・oki-iriguchi・oki-jitensha・oki-gomi・key-0〜9・key-clear・key-ok・oki-nimotsu
 *   合図: box-ok（開いた）・box-ng-no（ボックス番号が ちがう）・box-ng-pin（暗証番号が ちがう）
 *   演出（fx）: yubin-state.ts の applyOkihaiFx
 */
const WHITE = "#ffffff";
const INK = "#26364d";
const NAVY = "#27466f";

const PHONE: V3 = [-0.75, 1.45, 0.25];
const FACE_Z = FRONT_Z + 0.606;
const PAD: V3 = [BOX_X + 0.22, 1.265, FACE_Z];
const KAMI: V3 = [BOX_X - 0.21, 1.27, FACE_Z + 0.06];
/** 3番の とびら（画面の 下）。 */
const DOOR: V3 = [BOX_X + 0.22, 0.88, FRONT_Z + 0.586];

export const OKIHAI_ANCHORS: Layout["anchors"] = {
  okihai: { pos: [-1.5, 0, -0.3], yaw: Math.PI },
};
export const OKIHAI_SHOTS: Layout["shots"] = {
  // 下は セリフが 出るので、スマホは 画面の 上に よせる
  "okihai-phone": {
    pos: [PHONE[0], PHONE[1] - 0.13, PHONE[2] + 1.15],
    look: [PHONE[0], PHONE[1] - 0.13, PHONE[2]],
    fov: 44,
  },
  "okihai-zenbu": { pos: [-1.6, 3.0, 6.0], look: [-1.6, 0.85, -1.4], fov: 54 },
  "okihai-kami": {
    pos: [KAMI[0], KAMI[1] - 0.06, KAMI[2] + 0.78],
    look: [KAMI[0], KAMI[1] - 0.06, KAMI[2]],
    fov: 40,
  },
  "okihai-pad": {
    pos: [BOX_X + 0.02, 1.285, FACE_Z + 0.88],
    look: [BOX_X + 0.02, 1.285, FACE_Z],
    fov: 40,
  },
  "okihai-tobira": {
    pos: [BOX_X + 0.45, 1.35, FACE_Z + 1.35],
    look: [BOX_X + 0.15, 0.85, FACE_Z],
    fov: 44,
  },
};

/** 荷物を 置く 所の 候補（at = 荷物の 位置、tag = 名前の 札）。 */
const PLACES: { id: string; k: UiKey; at: V3 | null; tag: V3; stand: [number, number] }[] = [
  {
    id: "oki-box",
    k: "yubin.box",
    at: null,
    tag: [BOX_X, 2.1, FRONT_Z + 0.62],
    stand: [BOX_X, FRONT_Z + 1.2],
  },
  {
    id: "oki-iriguchi",
    k: "okihai.iriguchi",
    at: [ENTRANCE_X, 0, FRONT_Z + 1.35],
    tag: [ENTRANCE_X, 0.75, FRONT_Z + 1.35],
    stand: [ENTRANCE_X, FRONT_Z + 2.1],
  },
  {
    id: "oki-jitensha",
    k: "okihai.jitensha",
    at: [-6.1, 0, FRONT_Z + 1.65],
    tag: [-6.1, 0.75, FRONT_Z + 1.65],
    stand: [-5.6, FRONT_Z + 2.3],
  },
  {
    id: "oki-gomi",
    k: "okihai.gomi",
    at: [2.3, 0, 0.8],
    tag: [2.3, 0.75, 0.8],
    stand: [2.0, 1.5],
  },
];

export function OkihaiParts({ st }: { st: OkihaiState }) {
  const waiting = usePlay((s) => s.waitingFor);
  const focus = usePlay((s) => s.focus);
  const choosing = waiting === "click:oki-box";
  const parcel = useMemo(() => closedBoxGeometry(), []);
  useEffect(() => () => parcel.dispose(), [parcel]);
  return (
    <>
      <Numbers />
      {choosing &&
        PLACES.map((p) => (
          <Interactable
            key={p.id}
            id={p.id}
            approach={p.stand}
            marker={[p.tag[0], p.tag[1] + 0.42, p.tag[2]]}
          >
            {p.at ? (
              <mesh geometry={parcel} material={FLAT} position={p.at} scale={1.6} />
            ) : (
              <mesh position={[BOX_X, 0.9, FRONT_Z + 0.6]}>
                <boxGeometry args={[0.95, 1.8, 0.1]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            )}
            <Tag k={p.k} pos={p.tag} />
          </Interactable>
        ))}
      {st.phone && focus === "okihai-phone" && <Phone />}
      {st.paper && <Kami />}
      {st.yoru && <Pad on={st.paper} />}
      {st.door === "open" && <OpenDoor taken={st.taken} parcel={parcel} waiting={waiting} />}
    </>
  );
}

/** 場所の 名前の 札（こい 地に 白い 字）。 */
function Tag({ k, pos }: { k: UiKey; pos: V3 }) {
  const text = t(k);
  return (
    <CanvasPanel
      width={1.75}
      height={0.44}
      position={pos}
      rotation={[-0.12, 0, 0]}
      emissive
      fontText={text}
      draw={(ctx, w, h) => {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, text, w / 2, h * 0.82, {
          size: h * 0.46,
          color: WHITE,
          rubyColor: WHITE,
          align: "center",
        });
      }}
    />
  );
}

/** とびらの 番号（1〜5。画面の 左が 1番）。 */
const NUMBERS: [string, number, number][] = [
  ["1", -0.36, 1.34],
  ["2", -0.36, 1.02],
  ["3", 0.08, 1.02],
  ["4", -0.36, 0.56],
  ["5", 0.08, 0.56],
];
function Numbers() {
  return NUMBERS.map(([n, dx, y]) => (
    <CanvasPanel
      key={n}
      width={0.08}
      height={0.08}
      ppm={900}
      position={[BOX_X + dx, y, FRONT_Z + 0.592]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = WHITE;
        ctx.font = `800 ${h * 0.8}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText(n, w / 2, h * 0.8);
      }}
    />
  ));
}

/** スマホの 知らせ（荷物が 明日の 昼に 届く）。 */
function Phone() {
  const lines = [
    t("okihai.ph.title"),
    t("okihai.ph.item"),
    t("okihai.ph.when"),
    t("okihai.ph.ask"),
  ];
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = PHONE[1] + Math.sin(clock.elapsedTime * 2) * 0.006;
  });
  return (
    <group ref={ref} position={PHONE}>
      <mesh position={[0, 0, -0.012]} raycast={() => null}>
        <boxGeometry args={[0.35, 0.6, 0.02]} />
        <meshStandardMaterial color="#e9eef5" />
      </mesh>
      <CanvasPanel
        width={0.32}
        height={0.56}
        ppm={1400}
        emissive
        fontText={lines.join("")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = NAVY;
          ctx.fillRect(0, 0, w, h);
          ctx.font = `${h * 0.15}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("📦", w / 2, h * 0.24);
          const o = { color: WHITE, rubyColor: WHITE, align: "center" as const };
          drawRuby(ctx, lines[0]!, w / 2, h * 0.39, { ...o, size: h * 0.05 });
          drawRuby(ctx, lines[1]!, w / 2, h * 0.51, { ...o, size: h * 0.042 });
          drawRuby(ctx, lines[2]!, w / 2, h * 0.64, { ...o, size: h * 0.052 });
          ctx.fillStyle = "#1c7a5a";
          ctx.fillRect(w * 0.07, h * 0.73, w * 0.86, h * 0.17);
          drawRuby(ctx, lines[3]!, w / 2, h * 0.855, { ...o, size: h * 0.05 });
        }}
      />
    </group>
  );
}

/** 荷物が 入って いる ボックスの 番号の 紙（郵便受けに 入って いた「ご不在連絡票」）。 */
function Kami() {
  const title = t("yubin.slip.title");
  const place = t("okihai.kami.in");
  const no = t("okihai.kami.no");
  const pin = t("okihai.kami.pin");
  return (
    <CanvasPanel
      width={0.35}
      height={0.36}
      ppm={2000}
      position={KAMI}
      emissive
      fontText={title + place + no + pin}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf0";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#1c6b4f";
        ctx.fillRect(0, 0, w, h * 0.19);
        drawRuby(ctx, title, w / 2, h * 0.155, {
          size: h * 0.085,
          color: WHITE,
          rubyColor: WHITE,
          align: "center",
        });
        drawRuby(ctx, place, w / 2, h * 0.32, { size: h * 0.062, color: INK, align: "center" });
        for (const [i, [label, value]] of [
          [no, BOX_NO],
          [pin, BOX_PIN],
        ].entries()) {
          const y = h * (0.38 + i * 0.3);
          ctx.fillStyle = "#e5f1ea";
          ctx.fillRect(w * 0.05, y, w * 0.9, h * 0.26);
          drawRuby(ctx, label!, w * 0.09, y + h * 0.165, { size: h * 0.06, color: INK });
          ctx.fillStyle = "#b03a2e";
          ctx.font = `800 ${h * 0.14}px ${FONT_FAMILY}`;
          ctx.textAlign = "right";
          ctx.fillText(value!, w * 0.92, y + h * 0.18);
        }
      }}
    />
  );
}

const KEYS = ["1", "2", "3", "clear", "4", "5", "6", "0", "7", "8", "9", "ok"] as const;
const LABEL: Record<string, string> = { clear: "⌫", ok: "OK" };

/** 操作の 画面と 数字の ボタン。パソコンの 数字の キー（と Backspace）でも 打てる。 */
function Pad({ on }: { on: boolean }) {
  const [pad, setPad] = useState(initialPad);
  const ref = useRef(pad);
  useEffect(() => {
    let timer = 0;
    const press = (key: string) => {
      const r = pressPad(ref.current, key);
      ref.current = r.pad;
      setPad(r.pad);
      // 台本が 次の 合図を 待てる ように、少し あとで 出す
      if (r.event) {
        const event = r.event;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => questEvents.emit(event), 60);
      }
    };
    const off = questEvents.on((name) => {
      if (name.startsWith("click:key-")) press(name.slice("click:key-".length));
    });
    const key = (e: KeyboardEvent) => {
      if (usePlay.getState().waitingFor !== "box-ok") return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("clear");
    };
    window.addEventListener("keydown", key);
    return () => {
      off();
      window.clearTimeout(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const name = t(pad.step === "box" ? "okihai.kami.no" : "okihai.kami.pin");
  const shown = pad.input.padEnd(padMax(pad), "_").split("").join(" ");
  return (
    <group position={PAD}>
      {/* ボタンの 下の 板（もとの 画面の 絵を かくす） */}
      <mesh position={[0, -0.002, -0.001]} raycast={() => null}>
        <boxGeometry args={[0.42, 0.285, 0.006]} />
        <meshStandardMaterial color="#1f2d3d" />
      </mesh>
      <CanvasPanel
        width={0.4}
        height={0.08}
        ppm={2000}
        position={[0, 0.093, 0.004]}
        emissive
        deps={[name, shown]}
        fontText={name}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#0f2b22";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, name, w * 0.03, h * 0.78, {
            size: h * 0.34,
            color: WHITE,
            rubyColor: WHITE,
          });
          ctx.fillStyle = WHITE;
          ctx.font = `800 ${h * 0.6}px ui-monospace, Menlo, Consolas, monospace`;
          ctx.textAlign = "right";
          ctx.fillText(shown, w * 0.97, h * 0.72);
        }}
      />
      {KEYS.map((k, i) => {
        const x = -0.15 + (i % 4) * 0.1;
        const y = 0.018 - Math.floor(i / 4) * 0.062;
        const bg = k === "ok" ? "#1c7a5a" : k === "clear" ? "#7a4a2f" : "#33475e";
        return (
          // 印は 出さない（12こ ならぶと 数字が 見えない。ボタンの 形で 分かる）
          <Interactable key={k} id={`key-${k}`} marker={[PAD[0] + x, -4, PAD[2]]} disabled={!on}>
            <mesh position={[x, y, 0.004]}>
              <boxGeometry args={[0.088, 0.054, 0.02]} />
              <meshStandardMaterial color={bg} />
            </mesh>
            <CanvasPanel
              width={0.084}
              height={0.05}
              ppm={1800}
              position={[x, y, 0.0155]}
              draw={(ctx, w, h) => {
                ctx.fillStyle = bg;
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = WHITE;
                ctx.font = `800 ${h * 0.7}px ${FONT_FAMILY}`;
                ctx.textAlign = "center";
                ctx.fillText(LABEL[k] ?? k, w / 2, h * 0.76);
              }}
            />
          </Interactable>
        );
      })}
    </group>
  );
}

/** 開いた 3番の とびらと、中の 荷物。 */
function OpenDoor({
  taken,
  parcel,
  waiting,
}: {
  taken: boolean;
  parcel: THREE.BufferGeometry;
  waiting: string | null;
}) {
  const inside = useMemo(
    () =>
      merge([
        box(0.38, 0.38, 0.008, "#4b5867", { pos: [0, 0, 0] }),
        box(0.38, 0.012, 0.012, "#aeb8c2", { pos: [0, -0.184, 0.004] }),
      ]),
    [],
  );
  const leaf = useMemo(
    () =>
      merge([
        box(0.4, 0.4, 0.014, "#eef1f4", { pos: [0.2, 0, 0] }),
        box(0.03, 0.12, 0.024, "#7d8893", { pos: [0.352, 0, 0.006] }),
      ]),
    [],
  );
  useEffect(
    () => () => {
      inside.dispose();
      leaf.dispose();
    },
    [inside, leaf],
  );
  const swing = useRef<THREE.Group>(null);
  const item = useRef<THREE.Group>(null);
  const rest: V3 = [DOOR[0], DOOR[1] - 0.18, DOOR[2] + 0.02];
  const held: V3 = [BOX_X + 0.3, 0.98, FACE_Z + 0.55];
  useFrame(() => {
    if (swing.current)
      swing.current.rotation.y = THREE.MathUtils.lerp(swing.current.rotation.y, -1.9, 0.09);
    item.current?.position.lerp(new THREE.Vector3(...(taken ? held : rest)), 0.12);
  });
  return (
    <>
      <mesh geometry={inside} material={FLAT} position={DOOR} raycast={() => null} />
      <group ref={swing} position={[DOOR[0] - 0.2, DOOR[1], DOOR[2] + 0.012]}>
        <mesh geometry={leaf} material={FLAT} raycast={() => null} />
      </group>
      <Interactable
        id="oki-nimotsu"
        marker={[DOOR[0], DOOR[1] + 0.12, DOOR[2] + 0.2]}
        disabled={waiting !== "click:oki-nimotsu"}
      >
        <group ref={item} position={rest}>
          <mesh geometry={parcel} material={FLAT} />
        </group>
      </Interactable>
    </>
  );
}
