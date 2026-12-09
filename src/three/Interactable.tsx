import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { playSfx } from "@/lib/audio";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { useLayout, type V3 } from "@/three/layout";
import { player, walkTo } from "@/three/player";

/**
 * いま場面にある「クリックできる物」（十字キーだけでも遊べるように。tomy さん 2026-11-23）。
 * Player が、待っている物の前（approach）に歩いて入ったら 合図を出す。Enter・スペースでも押せる。
 */
export const interactables = new Map<string, { approach?: [number, number]; disabled?: boolean }>();

/** 物を押した合図を出す（クリック・十字キー・Enter で同じ）。 */
export function fireInteractable(id: string): void {
  playSfx("click");
  questEvents.emit(`click:${id}`);
}

/** ドラッグ（カメラを回す）と、クリックを見分ける（動いた量が多ければクリックにしない）。 */
export function isDrag(e: ThreeEvent<MouseEvent>): boolean {
  return e.delta > 6;
}

/**
 * クリックできる物。クリックすると、approach の地点まで歩いてから「click:<id>」を出す。
 * R3F の onClick だけで作る（VR ではコントローラーの光線が同じ合図になる。docs/design/00_全体設計.md）。
 * 光の玉（クリックできる印）を上に出す。marker の位置は目印（矢印）にも使う。
 */
export function Interactable({
  id,
  approach,
  marker,
  children,
  disabled,
  tone = "act",
}: {
  id: string;
  /** ここまで歩いてから合図を出す（XZ）。無ければその場で合図を出す。 */
  approach?: [number, number];
  /** 印を出す位置（世界の座標）。 */
  marker: V3;
  children: React.ReactNode;
  disabled?: boolean;
  /** 印の 色と 形。act = 進むのに 押す 物（黄色の ピン）／word = 押すと ことばの カードが 出る 字（オレンジ色の きらきら。WordSpot）／why = 日本の なぜ？（うすい むらさきの きらきら）。 */
  tone?: "act" | "word" | "why";
}) {
  const [hover, setHover] = useState(false);

  useEffect(() => {
    interactables.set(id, { approach, disabled });
    return () => {
      interactables.delete(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, approach?.[0], approach?.[1], disabled]);

  useEffect(() => {
    useLayout.setState((s) => ({ targets: { ...s.targets, [id]: marker } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, marker[0], marker[1], marker[2]]);

  useEffect(() => {
    document.body.style.cursor = hover ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (disabled || isDrag(e)) return;
    e.stopPropagation();
    const play = usePlay.getState();
    if (play.line || play.panel) return;
    playSfx("click");
    const fire = () => questEvents.emit(`click:${id}`);
    // アップ（focus）の 間は 自分が 歩けない（Player.tsx）。歩かずに その場で 合図を 出す
    // （山本社長を クリックしても 会話が 始まらなかった。tomy さん 2026-11-26）
    if (approach && !play.focus) {
      const d = Math.hypot(player.pos.x - approach[0], player.pos.z - approach[1]);
      if (d < 0.25) fire();
      else walkTo(approach[0], approach[1], fire);
    } else fire();
  };

  return (
    <group
      onClick={onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!disabled) setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      {children}
      {!disabled && <Sparkle position={marker} hot={hover} tone={tone} />}
    </group>
  );
}

/**
 * 印の 形（docs/design/10_見た目の決まり.md §6。シアンの 光は 使わない）。
 * act = 進むのに 押す 物: あたたかい 黄色の ぷっくりした ピン（下が とがる）。
 * word・why = 見つけた 人だけが 押す 物: 小さい きらきら（4つの 先の 星）。ことばは オレンジ、なぜ？は うすい むらさき。
 * どれも 白い ふちを 付けて、明るい 景色の 上でも 暗い 景色の 上でも 見える ように する。
 */
const pinGeo = (() => {
  const ball = new THREE.SphereGeometry(0.085, 16, 12);
  ball.translate(0, 0.05, 0);
  const tip = new THREE.ConeGeometry(0.062, 0.12, 14);
  tip.rotateX(Math.PI);
  tip.translate(0, -0.045, 0);
  return mergeGeometries([ball, tip], false)!;
})();
const starGeo = (() => {
  const a = new THREE.OctahedronGeometry(0.075, 0);
  a.scale(0.42, 1, 0.42);
  const b = new THREE.OctahedronGeometry(0.075, 0);
  b.scale(1, 0.42, 0.42);
  return mergeGeometries([a, b], false)!;
})();
const basic = (color: string, back = false) =>
  new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    side: back ? THREE.BackSide : THREE.FrontSide,
  });
const RIM = basic("#fffdf2", true);
const TONE_MAT = { act: basic("#ffc93c"), word: basic("#ff9f2e"), why: basic("#c99af5") };

function Sparkle({
  position,
  hot,
  tone,
}: {
  position: V3;
  hot: boolean;
  tone: "act" | "word" | "why";
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const tt = s.clock.elapsedTime;
    m.rotation.y = tt * (tone === "act" ? 1.4 : 2);
    m.position.y = position[1] + 0.06 + Math.sin(tt * 3) * 0.04;
    const k = hot ? 1.6 : 1 + Math.sin(tt * 4) * 0.1;
    m.scale.setScalar(tone === "act" ? k * 1.15 : k * 0.85);
  });
  const geo = tone === "act" ? pinGeo : starGeo;
  return (
    <group ref={ref} position={position}>
      <mesh geometry={geo} material={RIM} scale={1.22} raycast={() => null} />
      <mesh geometry={geo} material={TONE_MAT[tone]} raycast={() => null} />
    </group>
  );
}
