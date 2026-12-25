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
 * クリックできる物を押したときの処理。
 * アップ（focus）や 座って いる・寝て いる（pose）の 間は 自分が 歩けない（Player.tsx）ので、
 * approach が 付いて いても 歩かずに その場で 合図を 出す。
 */
export function triggerInteractableClick(
  id: string,
  approach?: [number, number],
  point?: V3,
): boolean {
  const play = usePlay.getState();
  if (play.line || play.panel) return false;
  playSfx("click");
  const fire = () =>
    point ? questEvents.emit(`click:${id}`, { point }) : questEvents.emit(`click:${id}`);
  if (approach && !play.focus && !player.pose) {
    const d = Math.hypot(player.pos.x - approach[0], player.pos.z - approach[1]);
    if (d < 0.25) fire();
    else walkTo(approach[0], approach[1], fire);
  } else fire();
  return true;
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
  keepMarker = false,
  withPoint,
}: {
  id: string;
  /** ここまで歩いてから合図を出す（XZ）。無ければその場で合図を出す。 */
  approach?: [number, number];
  /** 印を出す位置（世界の座標）。 */
  marker: V3;
  children: React.ReactNode;
  disabled?: boolean;
  /**
   * 印の 色。act = 進むのに 押す 物（青緑）／word = 押すと ことばの カードが 出る 字（オレンジ色。WordSpot）／
   * why = 日本の なぜ？（むらさき）／basho = 町の 場所（桃色の ピン。遠くからも 見えるように 大きい）。
   */
  tone?: MarkerTone;
  /**
   * 押せない 間も 印を 出したままに する（町の 場所の ピン。tomy さん 2026-12-16「何を 指して いるか 分からない」で、
   * ネクマックスが ピンを 見せながら 説明する ため。押せない 間は 光らない・押しても 何も 起きない）。
   */
  keepMarker?: boolean;
  /**
   * 押した 所の 点（世界の 座標）を 合図に 付ける（click:<id> の payload が { point: [x, y, z] }）。
   * 地面の どこを 押したかが 要る 物に 使う（立て札を 置く 地面。VR では 光線が 当たった 点になる）。
   */
  withPoint?: boolean;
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
    triggerInteractableClick(
      id,
      approach,
      withPoint ? [e.point.x, e.point.y, e.point.z] : undefined,
    );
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
      {(!disabled || keepMarker) && (
        <Sparkle position={marker} hot={hover && !disabled} tone={tone} />
      )}
    </group>
  );
}

/** 形の 上を 明るく、下を すこし こく（光を 当てない 素材でも ふっくら 見える）。頂点の 色で 入れる。 */
function puffy(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  const pos = geo.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const k = 0.72 + 0.62 * ((pos.getY(i) - min.y) / (max.y - min.y));
    col.fill(k, i * 3, i * 3 + 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/** 印の 形: かどの 丸い しずく（先が 下の 物を さす）。 */
const sparkleGeo = puffy(
  new THREE.LatheGeometry(
    [
      [0, -0.095],
      [0.02, -0.084],
      [0.042, -0.04],
      [0.063, 0.004],
      [0.065, 0.034],
      [0.047, 0.062],
      [0, 0.073],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    10,
  ),
);
const markMat = (color: string) =>
  new THREE.MeshBasicMaterial({
    color,
    vertexColors: true,
    toneMapped: false,
    transparent: true,
    opacity: 0.96,
  });
const sparkleMat = markMat("#4fd3cf");
/** ことばの 印（文の 中の 点線と 同じ オレンジ色）。 */
const wordSparkleMat = markMat("#ffb02e");
/** 「日本の なぜ？」の 印（むらさき。ことばの 印と 見分ける）。 */
const whySparkleMat = markMat("#c58cf2");
/** 「町の 場所」の 印（桃色の ピン。docs/design/12_日本の3D素材.md §8）。 */
const bashoSparkleMat = markMat("#ff86b4");
const TONE_MAT = {
  act: sparkleMat,
  word: wordSparkleMat,
  why: whySparkleMat,
  basho: bashoSparkleMat,
};

export type MarkerTone = "act" | "word" | "why" | "basho";

/** ピンの 形（丸い 頭と、下を 向いた 先）。原点は 頭の まん中。 */
const pinGeo = (() => {
  const head = new THREE.SphereGeometry(0.16, 14, 10);
  const tip = new THREE.ConeGeometry(0.1, 0.3, 12);
  tip.rotateX(Math.PI);
  tip.translate(0, -0.2, 0);
  const merged = mergeGeometries([head.toNonIndexed(), tip.toNonIndexed()]);
  return puffy(merged ?? head);
})();
const pinDotMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const pinDotGeo = new THREE.SphereGeometry(0.06, 10, 8);

function Sparkle({ position, hot, tone }: { position: V3; hot: boolean; tone: MarkerTone }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const tt = s.clock.elapsedTime;
    m.rotation.y = tt * 2;
    m.position.y = position[1] + Math.sin(tt * 3) * 0.04;
    const k = hot ? 1.8 : 1 + Math.sin(tt * 4) * 0.15;
    m.scale.setScalar(tone === "word" ? k * 0.7 : tone === "basho" ? k * 1.6 : k);
  });
  if (tone === "basho")
    return (
      <mesh
        ref={ref}
        geometry={pinGeo}
        material={bashoSparkleMat}
        position={position}
        raycast={() => null}
      >
        <mesh
          geometry={pinDotGeo}
          material={pinDotMat}
          position={[0, 0.02, 0.12]}
          raycast={() => null}
        />
      </mesh>
    );
  return (
    <mesh
      ref={ref}
      geometry={sparkleGeo}
      material={TONE_MAT[tone]}
      position={position}
      raycast={() => null}
    />
  );
}
