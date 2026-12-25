import { hangCard } from "@/three/avatar/build";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { create } from "zustand";
import { drawNeonMark, MINT_DEEP } from "@/stages/ses/neon-parts";
import { drawRuby, ensureFont, makeCanvas, roundRect, toTexture } from "@/factory/text-canvas";
import type { AvatarConfig } from "@/lib/store";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { avatarPortrait } from "@/three/portrait";

/**
 * 入館証（docs/design/13_はじめての日.md §4 V3）。ひも付きの カード。
 * 自分の 顔（アバターの 顔。写真は 使わない。tomy さん 2026-12-15）・ニックネーム・「ネオンモール」・「30階」。
 * 首に かける（ちびキャラの 胸の 前。Chibi の chest に 入れる）・受付の 机に 置く、の どちらでも 使う。
 *
 * 持って いるか どうかは、持ち物（useGame の inventory）の NYUKANSHO で 保存に 残る（台本の give）。
 * このあとの ステージ（仕様書・社員食堂・カードを なくす）は、場面の requires に NYUKANSHO を 書くと、
 * とちゅうから 始めても 首に かかった ままに なる。
 */

export const NYUKANSHO = "nyukansho";

/**
 * 入館証を なくして いる 間（ステージ card の 場面1〜3と、場面4で 拾う 前。docs/design/19_案件の構成.md §13）。
 * 持ち物（inventory）は そのまま（なくした あと 見つかるので、保存の データは 変えない）。場面が 立てて、場面が 下ろす。
 * Player は これが 立って いる 間、カードの 代わりに ひもと 開いた 金具（NyukanshoBroken）を 首に かける。
 */
export const usePassLost = create<{ lost: boolean }>(() => ({ lost: false }));

/** カードの 大きさ（m）。名札より 少し 大きい（アップで 字が 読める）。 */
export const CARD_W = 0.082;
export const CARD_H = 0.112;

const PX_W = 330;
const PX_H = Math.round((PX_W * CARD_H) / CARD_W);

/** カードの 絵を 描く（上の ミントの 帯に 白い 字「入館証」・顔・名前・ネオンモール・30階）。 */
function drawCard(
  ctx: CanvasRenderingContext2D,
  name: string,
  face: HTMLImageElement | null,
): void {
  const w = PX_W;
  const h = PX_H;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 0, 0, w, h, w * 0.06);
  ctx.fill();
  // 上の 帯（こい ティールの 地に 白い 字。ふりがなも 白）
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h * 0.17);
  drawRuby(ctx, t("neon.pass"), w / 2, h * 0.14, {
    size: h * 0.075,
    color: "#ffffff",
    align: "center",
  });
  // 顔（まるい わくの 中）
  const cx = w / 2;
  const cy = h * 0.4;
  const r = w * 0.25;
  ctx.fillStyle = "#e9fbf6";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (face) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    // 写した 顔は 正方形。頭が わくに 入る ように 少し 大きく
    const s = r * 2.5;
    ctx.drawImage(face, cx - s / 2, cy - s * 0.42, s, s);
    ctx.restore();
  }
  ctx.strokeStyle = "#8fd8c8";
  ctx.lineWidth = w * 0.02;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // ニックネーム
  if (name) {
    drawRuby(ctx, name, cx, h * 0.72, { size: h * 0.075, color: "#3b2c23", align: "center" });
  }
  // ネオンモール（しるしと 名前）・30階
  drawNeonMark(ctx, w * 0.17, h * 0.84, h * 0.04);
  drawRuby(ctx, t("neon.brand"), w * 0.56, h * 0.865, {
    size: h * 0.06,
    color: MINT_DEEP,
    align: "center",
  });
  ctx.fillStyle = "#ffab96";
  roundRect(ctx, w * 0.3, h * 0.9, w * 0.4, h * 0.075, h * 0.03);
  ctx.fill();
  drawRuby(ctx, t("neon.floor", { n: 30 }), cx, h * 0.96, {
    size: h * 0.05,
    color: "#3b2c23",
    align: "center",
  });
}

/** 入館証の 絵（3D の 板に 貼る）。顔の 絵が できたら 描き直す。 */
function useCardTexture(config: AvatarConfig, name: string): THREE.CanvasTexture {
  const [canvas, ctx] = useMemo(() => makeCanvas(PX_W, PX_H), []);
  const texture = useMemo(() => toTexture(canvas), [canvas]);
  const furigana = useSettings((s) => s.furigana);
  const key = JSON.stringify(config);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    let alive = true;
    let face: HTMLImageElement | null = null;
    const paint = () => {
      drawCard(ctx, name, face);
      texture.needsUpdate = true;
    };
    paint();
    const text = `${t("neon.pass")}${t("neon.brand")}${t("neon.floor", { n: 30 })}${name}`;
    void ensureFont(text).then(() => alive && paint());
    avatarPortrait(config)
      .then((url) => {
        const img = new Image();
        img.onload = () => {
          if (!alive) return;
          face = img;
          paint();
        };
        img.src = url;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, name, ctx, texture, furigana]);
  return texture;
}

/** 首ひもの 色と、カードの まん中の 高さ（ちびキャラの 体の 中）。 */
const STRAP = "#2f7f86";
const CARD_Y = 0.395;
const strapMat = new THREE.MeshToonMaterial({ color: STRAP, side: THREE.DoubleSide });
const holderMat = new THREE.MeshToonMaterial({ color: "#f4f6f8" });
const holderGeo = new THREE.BoxGeometry(CARD_W + 0.008, CARD_H + 0.008, 0.005);
const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);

/** カードの 板（ひもは 付けない。机の 上など）。 */
export function NyukanshoCard({ config, name }: { config: AvatarConfig; name: string }) {
  const map = useCardTexture(config, name);
  return (
    <group>
      <mesh geometry={holderGeo} material={holderMat} raycast={() => null} />
      <mesh geometry={cardGeo} position={[0, 0, 0.0035]} raycast={() => null}>
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * 首に かけた 入館証（ちびキャラの 胸の 前。Chibi の chest に 渡す。座標は ちびキャラの 体の 中の 位置）。
 * 首もとの かざりの「社員証」と 同じ 高さに、少し 大きい カードを 下げる。ひもと 奥行きは、着て いる 服に 合わせる。
 */
export function NyukanshoNeck({ config, name }: { config: AvatarConfig; name: string }) {
  const { straps, z } = useHang(config);
  return (
    <group>
      <mesh geometry={straps} material={strapMat} raycast={() => null} />
      <group position={[0, CARD_Y, z]}>
        <NyukanshoCard config={config} name={name} />
      </group>
    </group>
  );
}

/** 服の 上を 通る 首ひもと、服に うまらない カードの 奥行き（着て いる 服で かわる）。 */
function useHang(config: AvatarConfig) {
  const key = JSON.stringify(config);
  const hang = useMemo(
    () =>
      hangCard(JSON.parse(key) as AvatarConfig, {
        y: CARD_Y,
        half: [CARD_W / 2 + 0.004, CARD_H / 2 + 0.004],
        color: STRAP,
      }),
    [key],
  );
  useEffect(() => () => hang.straps.dispose(), [hang]);
  return hang;
}

const claspMat = new THREE.MeshToonMaterial({ color: "#c9ced6" });
const claspGeo = new THREE.TorusGeometry(0.011, 0.0035, 6, 12, Math.PI * 1.5);

/**
 * カードの 無い ひも（入館証を なくした 時。docs/design/19_案件の構成.md §13）。
 * ひもの 先の 金具が 開いて いて、カードが 付いて いない（金具が 外れた。学生の 不注意に しない。必ず守るルール8）。
 */
export function NyukanshoBroken({ config }: { config: AvatarConfig }) {
  const { straps, z } = useHang(config);
  return (
    <group>
      <mesh geometry={straps} material={strapMat} raycast={() => null} />
      {/* 開いた 金具（輪が 4分の1 欠けて いる） */}
      <mesh
        geometry={claspGeo}
        material={claspMat}
        position={[0, CARD_Y + CARD_H / 2, z]}
        rotation={[0, 0, 0.6]}
        raycast={() => null}
      />
    </group>
  );
}
