import { NyukanshoNeck } from "@/stages/ses/nyukansho";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { Group, Material, Mesh, Object3D } from "three";
import type { ShotDef } from "@/app/shots";
import { DEFAULT_AVATAR } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Detail } from "@/three/avatar/form";
import { HEAD, type Expression } from "@/three/chibi";
import type { AvatarLook } from "@/three/face-parts";

/**
 * アバターを 確かめる 撮影台（開発用）。URL の items に 見た目を 並べて、好きな 角度で まとめて 見る。
 * /factory?shot=avatar-check&items=[{"p":{"hairStyle":"bob"},"yaw":0.8,"expr":"happy"}]&cols=6&view=face
 * 顔・髪・ぼうし・めがねを 直した ときは、ここで 正面・斜め・横・後ろを 見て、はだの 突き抜けと すきまを 確かめる。
 *
 * 着がえの 画面の カードの 絵（public/img/avatar/）は、下の avatar-thumb で 作る（npm run shots:avatar）。
 */
export interface AvatarCheckItem {
  p: Partial<AvatarLook>;
  yaw?: number;
  expr?: Expression;
  motion?: ChibiMotion;
  /** 首の かたむき（見上げる = pitch が −）。 */
  gaze?: ComponentProps<typeof Chibi>["gaze"];
  /** 動きの 時刻（書かなければ、まばたきと 話す 口が 止まって いる）。 */
  phase?: number;
  /** くわしさ（書かなければ、着がえの 画面と 同じ close）。 */
  detail?: Detail;
  /** 首から 下げる 入館証の 名前（書いた ときだけ 下げる）。 */
  pass?: string;
  build?: ComponentProps<typeof Chibi>["build"];
}

const VIEWS = {
  /** 顔だけ・全身・くつ。cell は 1人分の はばと 高さ（m）。y は まん中の 高さ。 */
  face: { w: 0.78, h: 0.8, y: HEAD.y + 0.022 },
  full: { w: 0.86, h: 1.42, y: 0.6 },
  feet: { w: 0.4, h: 0.4, y: 0.14 },
} as const;

const query = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search);

/** あかりは 着がえの 画面（src/ui/avatar/MirrorStage.tsx）と 同じに する。 */
export function StudioLights() {
  return (
    <>
      <hemisphereLight args={["#fffaff", "#ffdfcc", 1.38]} />
      <directionalLight position={[-3, 3.8, 3.8]} intensity={2.05} color="#fffcf5" />
      <directionalLight position={[3, 1.6, -2.4]} intensity={1.15} color="#e8f8ff" />
    </>
  );
}

/** 数こま 描いたら、写して よい 合図（window.__avatarReady）を 出す。 */
function ReadySoon() {
  const n = useRef(0);
  useFrame(() => {
    n.current += 1;
    if (n.current === 5) (window as unknown as { __avatarReady?: boolean }).__avatarReady = true;
  });
  return null;
}

function CheckGrid() {
  const q = query();
  const items = JSON.parse(q.get("items") ?? "[{}]") as AvatarCheckItem[];
  // cell=はば,高さ,まん中の 高さ（m）で、好きな 所を 切りとれる（scripts/avatar_thumbs.mjs が 使う）
  const cell = q.get("cell")?.split(",").map(Number);
  const v = cell
    ? { w: cell[0]!, h: cell[1]!, y: cell[2]! }
    : (VIEWS[(q.get("view") as keyof typeof VIEWS) ?? "face"] ?? VIEWS.face);
  const cols = Number(q.get("cols") ?? 6);
  const rows = Math.ceil(items.length / cols);
  return (
    <>
      <StudioLights />
      <ReadySoon />
      {items.map((it, i) => (
        <group
          key={i}
          position={[
            ((i % cols) - (cols - 1) / 2) * v.w,
            ((rows - 1) / 2 - Math.floor(i / cols)) * v.h - v.y,
            0,
          ]}
          rotation={[0, it.yaw ?? 0, 0]}
        >
          <Chibi
            config={{ ...DEFAULT_AVATAR, outfit: "casual", ...it.p }}
            expression={it.expr}
            motion={it.motion}
            build={it.build}
            gaze={it.gaze}
            detail={it.detail ?? "close"}
            phase={it.phase ?? -100}
            chest={
              it.pass && (
                <NyukanshoNeck
                  config={{ ...DEFAULT_AVATAR, outfit: "casual", ...it.p }}
                  name={it.pass}
                />
              )
            }
            shadow={q.get("shadow") === "1"}
          />
        </group>
      ))}
    </>
  );
}

/**
 * 着がえの カードの 1まい（scripts/avatar_thumbs.mjs が window.__thumb で たのむ）。
 * 見せたい 部品だけを 残して（hide）、1まいずつ 大きく 写す。
 */
export interface ThumbItem extends Pick<AvatarCheckItem, "p" | "yaw" | "expr"> {
  /** 写す 所: 高さ（m）・まん中の 高さ・横の ずれ。 */
  view: [size: number, y: number, x?: number];
  /** 前へ たおす 角度（＋ = 上から 見る）。 */
  pitch?: number;
  /** 出さない 所。face = 頭と 顔・hair = 髪。 */
  hide?: ("head" | "face" | "hair" | "body" | "arms" | "legs")[];
}
type Job = { item: ThumbItem; w: number; h: number; done: (png: string) => void };

/** Chibi の 中の かたまり（root > 腰 > [体, 頭, 左うで, 右うで]・root > 左足・右足）。 */
function hideParts(top: Object3D, hide: NonNullable<ThumbItem["hide"]>) {
  const root = top.children.find((o) => o.userData.noShadow);
  if (!root) return;
  const [body, head, ...arms] = root.children[0]!.children[0]!.children;
  const [face, ...onHead] = head!.children;
  const set = (o: Object3D[], part: (typeof hide)[number]) =>
    o.forEach((v) => (v.visible = !hide.includes(part)));
  set([body!], "body");
  set([head!], "head");
  set(arms, "arms");
  set(root.children.slice(1, 3), "legs");
  set([face!], "face");
  const isHair = (o: Object3D) =>
    ((o as Mesh).material as Material).customProgramCacheKey().startsWith("avatar-hair");
  set(onHead.filter(isHair), "hair");
}

function ThumbBooth() {
  const [job, setJob] = useState<Job | null>(null);
  const turn = useRef<Group>(null);
  const wait = useRef(0);
  useEffect(() => {
    const w = window as unknown as { __thumb?: unknown };
    w.__thumb = (item: ThumbItem, width: number, height: number) =>
      new Promise<string>((done) => {
        wait.current = 0;
        setJob({ item, w: width, h: height, done });
      });
    return () => void delete w.__thumb;
  }, []);
  useFrame(({ gl, scene, camera }) => {
    const who = turn.current?.children[0];
    if (!job || !who) return;
    hideParts(who, job.item.hide ?? []);
    wait.current += 1;
    // はじめの 数こまは、うでと 足が 立った 形に なるまで 待つ
    if (wait.current < 6) return;
    gl.render(scene, camera);
    const c = document.createElement("canvas");
    [c.width, c.height] = [job.w, job.h];
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(gl.domElement, 0, 0, job.w, job.h);
    job.done(c.toDataURL("image/png"));
    setJob(null);
  });
  if (!job) return <StudioLights />;
  const { p, expr, yaw = 0, pitch = 0, view } = job.item;
  const [size, y, x = 0] = view;
  return (
    <>
      <StudioLights />
      <group scale={1 / size} rotation={[pitch, 0, 0]}>
        <group position={[-x, -y, 0]} rotation={[0, yaw, 0]} ref={turn}>
          <group>
            <Chibi
              key={JSON.stringify(p)}
              config={{ ...DEFAULT_AVATAR, outfit: "casual", ...p }}
              expression={expr}
              detail="close"
              phase={-100}
              shadow={false}
            />
          </group>
        </group>
      </group>
    </>
  );
}

export const AVATAR_SHOTS: Record<string, ShotDef> = {
  // 1まいの 高さが 1m に なる 画角
  "avatar-thumb": {
    camera: { pos: [0, 0, 24], look: [0, 0, 0], fov: (Math.atan(0.5 / 24) * 360) / Math.PI },
    scene: () => <ThumbBooth />,
  },
  "avatar-check": {
    // 1ます 1ます を 正面から 見た 形に 近づける ため、遠くから 細い 画角で 撮る（画角は zoom で 変える）
    camera: { pos: [0, 0, 24], look: [0, 0, 0], fov: Number(query().get("fov") ?? 8) },
    bg: query().get("bg") === "none" ? undefined : (query().get("bg") ?? "#bfe3f7"),
    scene: () => <CheckGrid />,
  },
};
