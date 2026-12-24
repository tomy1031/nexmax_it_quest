import * as THREE from "three";
import type { AvatarConfig } from "@/lib/store";
import { shade, softMaterial, yukataMaterial } from "@/three/avatar-parts";

/**
 * 浴衣（夏祭りの 間だけ 着る 服。docs/design/13_週ごとの並び.md §20）。
 * 上着と 袖は avatar.glb の 形に 模様を かけ、下の 長い 布・えり・帯・たもと（下に たれる 袖）を ここで 足す。
 * えりは、着る 人の 左がわの 布が 上（前から 見ると 小文字の y の 形）。
 * 色は config.coat（浴衣）と config.pants（帯）。
 */

/** 形の uv を 長さ（m）に そろえる（模様の 大きさを 上着と 合わせる）。 */
function scaleUv(g: THREE.BufferGeometry, u: number, v: number): THREE.BufferGeometry {
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return g;
}

/** 腰から 足首まで（下へ 少し 細く なる 筒）。 */
const HEM_Y = 0.045;
const robeGeo = scaleUv(
  new THREE.LatheGeometry(
    [
      [0.108, HEM_Y],
      [0.116, 0.1],
      [0.129, 0.2],
      [0.134, 0.28],
      [0.128, 0.36],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    28,
  ),
  4,
  1.5,
);
/** 前の 重ね（左がわの 布の はし。すこし 前へ 出た 線）。 */
const edgeGeo = new THREE.BoxGeometry(0.008, 0.27, 0.006);
const obiGeo = new THREE.CylinderGeometry(0.139, 0.141, 0.082, 28, 1, true);
const obiLineGeo = new THREE.CylinderGeometry(0.1425, 0.1435, 0.014, 28, 1, true);
const collarGeo = new THREE.CapsuleGeometry(0.013, 0.15, 4, 8);
const collarBackGeo = new THREE.TorusGeometry(0.068, 0.013, 8, 20, Math.PI);
const loopGeo = new THREE.SphereGeometry(0.05, 14, 10);
const tailGeo = new THREE.BoxGeometry(0.038, 0.1, 0.012);
/** たもと（袖の 下に たれる 布）。 */
const sleeveGeo = scaleUv(new THREE.CapsuleGeometry(0.034, 0.1, 4, 12), 1, 0.8);

/** 体に 付く 部分（下の 布・えり・帯・後ろの 結び）。 */
export function YukataBody({ config }: { config: AvatarConfig }) {
  const cloth = yukataMaterial(config.coat);
  const edge = softMaterial(shade(config.coat, 0.8), false, undefined, "cloth");
  const inner = softMaterial("#fffdf6", false, undefined, "cloth");
  const obi = softMaterial(config.pants, false, "twill", "cloth");
  const line = softMaterial("#ffe9b8", false, undefined, "cloth");
  const female = config.figure === "f";
  return (
    <group>
      <mesh geometry={robeGeo} material={cloth} />
      <mesh
        geometry={edgeGeo}
        material={edge}
        position={[-0.036, 0.19, 0.121]}
        rotation={[0.07, -0.28, 0.02]}
      />
      {/* えり: 右がわ（下）→ 左がわ（上。向かって 右の 肩から 左の 脇へ） */}
      <mesh
        geometry={collarGeo}
        material={inner}
        position={[-0.036, 0.505, 0.094]}
        rotation={[-0.34, 0, 0.48]}
      />
      <mesh
        geometry={collarGeo}
        material={edge}
        position={[0.022, 0.49, 0.105]}
        rotation={[-0.34, 0, -0.56]}
        scale={[1, 1.22, 1]}
      />
      <mesh
        geometry={collarBackGeo}
        material={inner}
        position={[0, 0.585, 0.004]}
        rotation={[Math.PI / 2 + 0.2, 0, Math.PI]}
      />
      <mesh geometry={obiGeo} material={obi} position={[0, female ? 0.385 : 0.345, 0]} />
      <mesh geometry={obiLineGeo} material={line} position={[0, female ? 0.385 : 0.345, 0]} />
      {/* 後ろの 結び（女性は ちょうの 形・男性は 小さい 結び） */}
      <group position={[0, female ? 0.4 : 0.35, -0.155]} scale={female ? 1.25 : 0.72}>
        {([-1, 1] as const).map((sx) => (
          <group key={sx}>
            <mesh
              geometry={loopGeo}
              material={obi}
              position={[sx * 0.058, 0.012, 0]}
              rotation={[0, 0, sx * 0.3]}
              scale={[1.25, 0.78, 0.42]}
            />
            <mesh
              geometry={tailGeo}
              material={obi}
              position={[sx * 0.026, -0.062, -0.006]}
              rotation={[0.12, 0, sx * 0.2]}
            />
          </group>
        ))}
        <mesh geometry={loopGeo} material={line} scale={[0.42, 0.42, 0.42]} />
      </group>
    </group>
  );
}

/** 腕に 付く たもと。sx = 左 1・右 -1。 */
export function YukataSleeve({ config, sx }: { config: AvatarConfig; sx: 1 | -1 }) {
  return (
    <mesh
      geometry={sleeveGeo}
      material={yukataMaterial(config.coat)}
      position={[sx * 0.014, -0.15, -0.045]}
      scale={[0.95, 1.05, 2.5]}
    />
  );
}
