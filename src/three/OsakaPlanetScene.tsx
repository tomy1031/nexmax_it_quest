import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type MutableRefObject } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import type { Season } from "@/lib/season";
import type { AreaTheme, TownArea } from "@/three/town-layout";
import { FirstFrame } from "@/three/FirstFrame";
import { LoadingScreen } from "@/ui/LoadingMeter";
import { Merged } from "@/three/planet/merge";
import { RiverTown, labelPoint, libraryLabelPoint } from "@/three/planet/RiverTown";
import { Craft } from "@/three/planet/craft";
import { airplane } from "@/three/planet/landmarks";
import { LoopTrain } from "@/three/planet/rail";
import {
  AREA_GLOBE_COORDS,
  latLonToVec3,
  LIBRARY_SITE,
  PLANET_RADIUS,
} from "@/three/planet/planet-layout";

export type PlanetPinState = {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
};
/**
 * 地球のようにドラッグで360度ぐるぐる回せる 3D「バーチャル空間 Osaka」惑星マップ。
 * 大きな湖は置かず、大阪をイメージした街・細い川・大阪城・通天閣風タワー・電車・桜並木と
 * 8つのエリアを球面いっぱいに配置。選んだエリアへカメラがズームしてステージ選択へ移る。
 */
export function OsakaPlanetScene<Id extends string | number>({
  children,
  areas,
  hoveredArea,
  focusedArea,
  enteringArea,
  night,
  season,
  onSelectArea,
  onHoverArea,
  pinElsRef,
  libraryPinRef,
  onSelectLibrary,
}: {
  children: ReactNode;
  areas: readonly TownArea<Id>[];
  hoveredArea: AreaTheme | null;
  focusedArea: AreaTheme | null;
  enteringArea: AreaTheme | null;
  night: boolean;
  season: Season;
  onSelectArea: (area: AreaTheme) => void;
  onHoverArea: (area: AreaTheme | null) => void;
  pinElsRef: MutableRefObject<Partial<Record<AreaTheme, HTMLButtonElement | null>>>;
  /** 図書館の 札（建物の 上に 出す）。 */
  libraryPinRef: MutableRefObject<HTMLButtonElement | null>;
  onSelectLibrary: () => void;
}) {
  const [ready, setReady] = useState(false);
  const low = useSettings((s) => s.quality) === "low";
  const dragRef = useRef({
    down: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    rotY: -0.018,
    rotX: 0.054,
    velY: 0,
    velX: 0,
    targetRotY: null as number | null,
    targetRotX: null as number | null,
  });

  // 画面下部のエリアドック等でエリアを指定されたら、そのエリアが正面に来るよう滑らかに回す
  useEffect(() => {
    const target = enteringArea ?? focusedArea;
    if (!target) return;
    const c = AREA_GLOBE_COORDS[target];
    const desiredY = -THREE.MathUtils.degToRad(c.lon);
    const desiredX = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(c.lat) * 0.65, -0.55, 0.55);
    // 最短角度へ正規化
    const curY = dragRef.current.rotY;
    let diff = ((desiredY - curY + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    dragRef.current.targetRotY = curY + diff;
    dragRef.current.targetRotX = desiredX;
    dragRef.current.velY = 0;
    dragRef.current.velX = 0;
  }, [focusedArea, enteringArea]);

  return (
    <div
      className="relative h-full w-full cursor-grab active:cursor-grabbing"
      style={{ touchAction: "none" }}
      data-testid="osaka-planet-canvas"
      onPointerDown={(e) => {
        if (enteringArea || !e.isPrimary || e.button !== 0) return;
        // 回転中にエリアのピンが指の下を通っても、ドラッグを途中で切らない。
        const target =
          e.target instanceof Element ? (e.target.closest("button") ?? e.target) : e.currentTarget;
        target.setPointerCapture(e.pointerId);
        dragRef.current.startX = e.clientX;
        dragRef.current.startY = e.clientY;
        dragRef.current.down = true;
        dragRef.current.moved = false;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.targetRotY = null;
        dragRef.current.targetRotX = null;
        dragRef.current.velY = 0;
        dragRef.current.velX = 0;
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary || !dragRef.current.down || enteringArea) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        // ゆっくり1pxずつ動かしても、押した位置からの距離で判定。
        if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 5)
          dragRef.current.moved = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.rotY += dx * 0.0075;
        dragRef.current.rotX = THREE.MathUtils.clamp(
          dragRef.current.rotX + dy * 0.0055,
          -0.62,
          0.62,
        );
        dragRef.current.velY = THREE.MathUtils.clamp(dx * 0.002, -0.055, 0.055);
        dragRef.current.velX = THREE.MathUtils.clamp(dy * 0.0015, -0.04, 0.04);
      }}
      onClickCapture={(e) => {
        if (dragRef.current.moved && e.detail > 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onPointerCancel={() => {
        dragRef.current.down = false;
        dragRef.current.moved = true;
      }}
      onPointerUp={(e) => {
        if (e.isPrimary) dragRef.current.down = false;
      }}
      onLostPointerCapture={(e) => {
        if (e.isPrimary) dragRef.current.down = false;
      }}
    >
      <Canvas
        camera={{ position: [0, 0.2, 8.15], fov: 36, near: 0.1, far: 100 }}
        dpr={low ? 1 : [1.22, 1.5]}
        gl={{ antialias: !low, alpha: true }}
      >
        <ambientLight intensity={night ? 0.72 : 0.5} color={night ? "#d2dcff" : "#fffcf5"} />
        <hemisphereLight
          args={[night ? "#9cb0f0" : "#e6f8ff", night ? "#3b4c7a" : "#a6b5d6", 0.84]}
        />
        <directionalLight
          position={[-5, 8, 6]}
          intensity={night ? 0.6 : 1.72}
          color={night ? "#dfe8ff" : "#fff6e2"}
        />
        <directionalLight position={[4, 3, -5]} intensity={0.65} color="#b6efff" />
        <directionalLight position={[0, 1.5, 7]} intensity={night ? 0.18 : 0.62} color="#fff4e1" />

        {night && <NightStars />}

        <OsakaPlanetRig
          areas={areas}
          hoveredArea={hoveredArea}
          focusedArea={focusedArea}
          enteringArea={enteringArea}
          night={night}
          season={season}
          low={low}
          dragRef={dragRef}
          onSelectArea={(id) => {
            if (!dragRef.current.moved) onSelectArea(id);
          }}
          onHoverArea={onHoverArea}
          pinElsRef={pinElsRef}
          libraryPinRef={libraryPinRef}
          onSelectLibrary={() => {
            if (!dragRef.current.moved && !enteringArea) onSelectLibrary();
          }}
        />
        {!ready && <FirstFrame onReady={() => setReady(true)} />}
      </Canvas>
      {!ready && <LoadingScreen />}
      {children}
    </div>
  );
}

/** 惑星全体の回転・慣性・ズームイン・ピン投影を管理する 3D リグ。 */
function OsakaPlanetRig<Id extends string | number>({
  areas,
  hoveredArea,
  focusedArea,
  enteringArea,
  night,
  season,
  low,
  dragRef,
  onSelectArea,
  onHoverArea,
  pinElsRef,
  libraryPinRef,
  onSelectLibrary,
}: {
  areas: readonly TownArea<Id>[];
  hoveredArea: AreaTheme | null;
  focusedArea: AreaTheme | null;
  enteringArea: AreaTheme | null;
  night: boolean;
  season: Season;
  low: boolean;
  dragRef: MutableRefObject<{
    down: boolean;
    moved: boolean;
    lastX: number;
    lastY: number;
    rotY: number;
    rotX: number;
    velY: number;
    velX: number;
    targetRotY: number | null;
    targetRotX: number | null;
  }>;
  onSelectArea: (area: AreaTheme) => void;
  onHoverArea: (area: AreaTheme | null) => void;
  pinElsRef: MutableRefObject<Partial<Record<AreaTheme, HTMLButtonElement | null>>>;
  libraryPinRef: MutableRefObject<HTMLButtonElement | null>;
  onSelectLibrary: () => void;
}) {
  const globeRef = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const reduced = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // テスト用ハンドル（ぐるぐる回転とエリア選択の確認用）
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__planet = {
      spin: (rotY: number, rotX = 0.16) => {
        dragRef.current.rotY = rotY;
        dragRef.current.rotX = rotX;
        dragRef.current.targetRotY = null;
        dragRef.current.targetRotX = null;
      },
      rotation: () => ({ rotY: dragRef.current.rotY, rotX: dragRef.current.rotX }),
    };
    return () => {
      delete w.__planet;
    };
  }, [dragRef]);

  const anchors = useMemo(
    () =>
      areas.map((area) => {
        const coord = AREA_GLOBE_COORDS[area.id];
        return {
          area,
          localAnchor: labelPoint(area.id),
          surfaceNormal: latLonToVec3(coord.lat, coord.lon, 1),
        };
      }),
    [areas],
  );
  const libraryAnchor = useMemo(
    () => ({
      localAnchor: libraryLabelPoint(),
      surfaceNormal: latLonToVec3(LIBRARY_SITE.lat, LIBRARY_SITE.lon, 1),
    }),
    [],
  );
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpNorm = useMemo(() => new THREE.Vector3(), []);
  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05);
    const dr = dragRef.current;

    // ターゲット回転（ドック選択やズーム時）
    if (dr.targetRotY !== null && dr.targetRotX !== null) {
      const k = enteringArea ? 10 : 6;
      dr.rotY = THREE.MathUtils.lerp(dr.rotY, dr.targetRotY, reduced ? 1 : 1 - Math.exp(-k * d));
      dr.rotX = THREE.MathUtils.lerp(dr.rotX, dr.targetRotX, reduced ? 1 : 1 - Math.exp(-k * d));
      if (Math.abs(dr.rotY - dr.targetRotY) < 0.004 && Math.abs(dr.rotX - dr.targetRotX) < 0.004) {
        dr.targetRotY = null;
        dr.targetRotX = null;
      }
    } else if (!dr.down) {
      // 慣性＋ゆっくり自転（ホバー中や動き軽減設定では止める）
      if (reduced) dr.velY = dr.velX = 0;
      dr.rotY += dr.velY * d * 60;
      dr.rotX = THREE.MathUtils.clamp(dr.rotX + dr.velX * d * 60, -0.62, 0.62);
      dr.velY *= Math.pow(0.06, d);
      dr.velX *= Math.pow(0.06, d);
      if (!reduced && !hoveredArea && !focusedArea && !enteringArea && Math.abs(dr.velY) < 0.0005) {
        dr.rotY += d * 0.015;
      }
    }

    // カメラのズームイン演出（エリア選択時）
    // 学ぶ場所の彫り込みが読める距離。縦長では船や天守が欠けないよう横幅で退く。
    const targetZ = enteringArea ? 4.2 : Math.max(7.89, (8.5 * size.height) / size.width);
    const targetY = enteringArea ? 0.1 : 0.2;
    camera.position.z = THREE.MathUtils.lerp(
      camera.position.z,
      targetZ,
      reduced ? 1 : 1 - Math.exp(-7 * d),
    );
    camera.position.y = THREE.MathUtils.lerp(
      camera.position.y,
      targetY,
      reduced ? 1 : 1 - Math.exp(-7 * d),
    );
    camera.lookAt(0, enteringArea ? -0.04 : 0.259, 0);
    camera.updateMatrixWorld();

    const g = globeRef.current;
    if (!g) return;
    g.rotation.y = dr.rotY;
    g.rotation.x = dr.rotX;
    // ふわふわ浮く感覚（少し上に寄せて下部ドックとゆとりを取る）
    g.position.y = reduced ? 0.14 : 0.14 + Math.sin(state.clock.elapsedTime * 1.1) * 0.045;
    g.updateMatrixWorld(true);

    // エリアのピンを 3D → 2D 画面座標へ同期（React 再描画ゼロで 60fps）
    tmpCamDir.copy(camera.position).sub(g.position).normalize();
    const pins = [
      ...anchors.map((a) => ({ ...a, id: a.area.id, btn: pinElsRef.current[a.area.id] })),
      { ...libraryAnchor, id: null, btn: libraryPinRef.current },
    ];
    for (const { id, btn, localAnchor, surfaceNormal } of pins) {
      if (!btn) continue;
      tmpPos.copy(localAnchor).applyMatrix4(g.matrixWorld);
      tmpNorm.copy(surfaceNormal).transformDirection(g.matrixWorld);
      const facing = tmpNorm.dot(tmpCamDir);

      const proj = tmpPos.project(camera);
      const sx = (proj.x * 0.5 + 0.5) * size.width;
      const sy =
        (-proj.y * 0.5 + 0.5) * size.height -
        Math.min(9, size.height * 0.011) * Math.max(0, facing);
      // 遠近投影の地平線。裏の建物は地球の向こうなのでピンも当たり判定も隠す。
      const horizon = PLANET_RADIUS / camera.position.distanceTo(g.position);
      const front = facing > horizon;
      const opacity = enteringArea
        ? enteringArea === id
          ? 1
          : 0
        : front
          ? THREE.MathUtils.clamp((facing - horizon - 0.1) * 14, 0, 1)
          : 0;
      const scale = front ? 0.84 + THREE.MathUtils.clamp(facing, 0, 1) * 0.16 : 0.72;
      btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -110%) scale(${scale.toFixed(3)})`;
      btn.style.opacity = opacity.toFixed(3);
      const visible = opacity > 0.5 && !enteringArea;
      btn.style.pointerEvents = visible ? "auto" : "none";
      if (btn.disabled === visible) btn.disabled = !visible;
      btn.style.zIndex = String(Math.round(20 + facing * 20));
    }
  });

  return (
    <group>
      <PlanetRim night={night} low={low} />

      {/* 回転する大阪の星本体 */}
      <group ref={globeRef}>
        <RiverTown
          still={reduced || low}
          night={night}
          low={low}
          season={season}
          focus={
            enteringArea ??
            focusedArea ??
            hoveredArea ??
            areas.find((a) => a.spots.some((s) => s.isNew && !s.cleared))?.id ??
            "join"
          }
          active={areas.map((a) => a.id)}
          onHover={onHoverArea}
          onSelect={(id) => {
            if (pinElsRef.current[id]?.disabled === false) onSelectArea(id);
          }}
          onLibrary={() => {
            if (libraryPinRef.current?.disabled === false) onSelectLibrary();
          }}
        />
        <LoopTrain still={reduced || low} low={low} />
      </group>

      {/* まわりをゆっくり回るふわふわ雲＆桜の花びら */}
      {night && !low && !reduced && <OrbitingClouds night={night} />}
      {!low && !reduced && <OrbitingPetals />}
      {!low && !reduced && <FlyingPlane night={night} />}
    </group>
  );
}

/** 固い円の境目に見えないよう、光は頂点の透明度で薄くほどけさせる。描画は1回。 */
function PlanetRim({ night, low }: { night: boolean; low: boolean }) {
  const geometry = useMemo(() => {
    const inner = PLANET_RADIUS + 0.026;
    const outer = PLANET_RADIUS + 0.34;
    const g = new THREE.RingGeometry(inner, outer, low ? 48 : 64, 4);
    const pos = g.getAttribute("position");
    const rgb = new THREE.Color(night ? "#8ea7ff" : "#d7f9ff");
    const rgba = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i += 1) {
      const t = THREE.MathUtils.clamp(
        (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner),
        0,
        1,
      );
      rgba[i * 4] = rgb.r;
      rgba[i * 4 + 1] = rgb.g;
      rgba[i * 4 + 2] = rgb.b;
      rgba[i * 4 + 3] = Math.sin(t * Math.PI) ** 1.7 * (night ? 0.26 : 0.56);
    }
    g.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
    return g;
  }, [night, low]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh position={[0, 0.14, -0.45]} geometry={geometry} raycast={() => null}>
      <meshBasicMaterial vertexColors transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/** 惑星の周りをゆっくり浮かぶパステル雲 */
function OrbitingClouds({ night }: { night: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.08;
  });
  const col = night ? "#9db2e6" : "#ffffff";
  const clouds: [number, number, number, number][] = [
    [-2.75, 1.35, 0.4, 0.44],
    [2.85, 0.95, -0.6, 0.48],
    [1.8, -1.65, 1.2, 0.36],
    [-2.2, -1.3, -1.1, 0.4],
  ];
  return (
    <group ref={ref}>
      {/* 雲 4つ（球 12こ）を 1つの 形に まとめて 描く */}
      <Merged deps={[night]}>
        {clouds.map(([x, y, z, s], i) => (
          <group key={i} position={[x, y, z]} scale={s}>
            <mesh>
              <sphereGeometry args={[0.7, 10, 8]} />
              <meshBasicMaterial color={col} toneMapped={false} />
            </mesh>
            <mesh position={[-0.56, -0.12, 0]}>
              <sphereGeometry args={[0.5, 10, 8]} />
              <meshBasicMaterial color={col} toneMapped={false} />
            </mesh>
            <mesh position={[0.58, -0.1, 0]}>
              <sphereGeometry args={[0.52, 10, 8]} />
              <meshBasicMaterial color={col} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </Merged>
    </group>
  );
}

/** 日本へ 来る 飛行機。町の 上を ゆっくり 回る（描画は 1回）。 */
function FlyingPlane({ night }: { night: boolean }) {
  const orbit = useRef<THREE.Group>(null);
  const shape = useMemo(() => {
    const c = new Craft(night, false);
    airplane(c);
    return c.build();
  }, [night]);
  useEffect(() => () => shape.dispose(), [shape]);
  useFrame(({ clock }) => {
    if (orbit.current) orbit.current.rotation.y = 0.5 + clock.elapsedTime * 0.11;
  });
  return (
    <group rotation={[0.36, 0, -0.34]} position={[0, 0.2, 0]}>
      <group ref={orbit}>
        <mesh
          geometry={shape}
          position={[0, 0, 2.42]}
          rotation={[0.24, 0, 0.05]}
          scale={0.34}
          raycast={() => null}
        >
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

const PLANET_PETALS = Array.from({ length: 28 }, (_, i) => ({
  angle: (i / 28) * Math.PI * 2,
  radius: 2.55 + (i % 5) * 0.24,
  y: ((i * 1.13) % 3.6) - 1.8,
  speed: 0.14 + (i % 4) * 0.05,
}));

function OrbitingPetals() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    PLANET_PETALS.forEach((_, i) => {
      c.set(i % 2 === 0 ? "#ffb8d8" : "#ffe0ee");
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  useFrame((state) => {
    const m = mesh.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    PLANET_PETALS.forEach((p, i) => {
      const a = p.angle + t * p.speed;
      dummy.position.set(
        Math.cos(a) * p.radius,
        p.y + Math.sin(t * 1.2 + i) * 0.18,
        Math.sin(a) * p.radius,
      );
      dummy.rotation.set(t + i, t * 0.7, i);
      dummy.scale.set(0.08, 0.045, 0.01);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, PLANET_PETALS.length]}
      raycast={() => null}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

const NIGHT_STAR_POS = (() => {
  const arr = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i += 1) {
    arr[i * 3] = ((i * 5.71) % 16) - 8;
    arr[i * 3 + 1] = ((i * 3.89) % 9) - 4.5;
    arr[i * 3 + 2] = -8 - (i % 4);
  }
  return arr;
})();

function NightStars() {
  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[NIGHT_STAR_POS, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#fff3b8" size={0.14} toneMapped={false} />
    </points>
  );
}
