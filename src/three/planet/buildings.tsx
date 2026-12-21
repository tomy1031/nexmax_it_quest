import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { boxBuildings, type BoxBuilding } from "@/three/planet/planet-layout";
import { SignQuads } from "@/three/planet/merge";
import { quadAt, type Quad } from "@/three/planet/quads";

/**
 * 箱ビル（14章 §2。高画質 64・低画質 32）。InstancedMesh 1つ・instanceColor・窓は 共通の 64×128 の キャンバスの 絵。
 * 夜は 窓が 黄色に 光る（emissiveMap）。②の 店の 看板は 道頓堀・新世界の 箱の 正面に 貼る。
 */

/** 窓の 絵（day: 白い かべに 水色の 窓。mask: 窓だけ 白、ほかは 黒）。いちばん上の 8px は 窓の 無い 帯（屋根に 使う）。 */
function windowCanvas(mask: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = mask ? "#000000" : "#ffffff";
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = mask ? "#ffd977" : "#a9d8f2";
  for (let y = 14; y < 120; y += 16) {
    for (let x = 6; x < 60; x += 14) g.fillRect(x, y, 8, 9);
  }
  return c;
}

const ROOF_V = 1 - 4 / 128; // 窓の 無い 帯の たての 位置

/** 箱の 形（上と 下の 面は 窓の 無い 帯の 色に する）。 */
function buildingGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  // BoxGeometry の 面の 並び: +x, -x, +y, -y, +z, -z（1面 4頂点）
  for (const face of [2, 3]) {
    for (let i = 0; i < 4; i += 1) uv.setXY(face * 4 + i, 0.5, ROOF_V);
  }
  uv.needsUpdate = true;
  return g;
}

const SINK = 0.025;

export function BoxBuildings({ night, low }: { night: boolean; low: boolean }) {
  const all = useMemo(() => boxBuildings(), []);
  // 高画質は GLB に 置きかえる 2こを 除く。低画質は low の 印の 32こ
  const list = useMemo(() => all.filter((b) => (low ? b.low : !b.glb)), [all, low]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => buildingGeometry(), []);
  const tex = useMemo(() => {
    const dayCanvas = document.createElement("canvas");
    dayCanvas.width = 128;
    dayCanvas.height = 256;
    const dg = dayCanvas.getContext("2d")!;
    dg.drawImage(windowCanvas(false), 0, 0, 128, 256);
    const day = new THREE.CanvasTexture(dayCanvas);
    day.colorSpace = THREE.SRGBColorSpace;
    day.magFilter = THREE.LinearFilter;
    const img = new Image();
    img.onload = () => {
      dg.drawImage(img, 0, 0, 128, 256);
      dg.fillStyle = "#ffffff";
      dg.fillRect(0, 0, 128, 16);
      day.needsUpdate = true;
    };
    img.src = `${import.meta.env.BASE_URL}img/tex/planet-windows.webp`;
    const mask = new THREE.CanvasTexture(windowCanvas(true));
    mask.colorSpace = THREE.SRGBColorSpace;
    mask.magFilter = THREE.NearestFilter;
    return { day, mask };
  }, []);
  useLayoutEffect(
    () => () => {
      geo.dispose();
      tex.day.dispose();
      tex.mask.dispose();
    },
    [geo, tex],
  );

  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    list.forEach((b, i) => {
      m.copy(b.m)
        .multiply(new THREE.Matrix4().makeTranslation(0, -SINK, 0))
        .multiply(new THREE.Matrix4().makeScale(b.w, b.h + SINK, b.d));
      im.setMatrixAt(i, m);
      im.setColorAt(i, c.set(b.color));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [list]);

  const signQuads = useMemo(() => storeSigns(list), [list]);

  return (
    <>
      <instancedMesh
        key={list.length}
        ref={ref}
        args={[geo, undefined, list.length]}
        raycast={() => {}}
        frustumCulled={false}
      >
        <meshStandardMaterial
          key={night ? "night" : "day"}
          map={tex.day}
          emissiveMap={night ? tex.mask : null}
          emissive={night ? "#ffffff" : "#000000"}
          emissiveIntensity={night ? 0.9 : 0}
          roughness={0.85}
        />
      </instancedMesh>
      <SignQuads file="dotonbori-signs.webp" quads={signQuads} glow={night} />
    </>
  );
}

/** ②の 店の 看板（横4×たて2の 1枚の 絵の 1こまを、箱の 正面の 上の方に 貼る）。 */
function storeSigns(list: readonly BoxBuilding[]): Quad[] {
  const quads: Quad[] = [];
  for (const b of list) {
    if (b.sign === undefined) continue;
    const col = b.sign % 4;
    const row = Math.floor(b.sign / 4);
    const s = Math.min(b.w * 0.8, b.h * 0.55);
    quads.push({
      m: quadAt(b.m, 0, b.h - s * 0.62, b.d / 2 + 0.003, s, s),
      uv: [col / 4, 1 - (row + 1) / 2, (col + 1) / 4, 1 - row / 2],
    });
  }
  return quads;
}
