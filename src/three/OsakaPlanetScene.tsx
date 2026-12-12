import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import type { Season } from "@/lib/season";
import type { AreaTheme, TownArea } from "@/three/town-layout";

const BASE = import.meta.env.BASE_URL;
const PLANET_RADIUS = 1.76;
const UP = new THREE.Vector3(0, 1, 0);

export type PlanetPinState = {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
};

/**
 * 8エリアの 球面座標（lat: 緯度 deg, lon: 経度 deg）。ぐるぐる回すと全周に大阪のエリアが現れる。
 * エリアの 並び（src/app/stage-order.ts の AREAS。1日目 → 1週目 → … → 5月から）の 順に、
 * 西へ 45° ずつ 1周 する（星を 同じ 向きに 回すと、次の 日・次の 週が 出て くる）。
 */
export const AREA_GLOBE_COORDS: Record<AreaTheme, { lat: number; lon: number; color: string }> = {
  day1: { lat: -10, lon: 28, color: "#ff8fb3" },
  day1pm: { lat: 18, lon: -17, color: "#f5a04a" },
  week1: { lat: -14, lon: -62, color: "#2ec28b" },
  week1end: { lat: 24, lon: -100, color: "#f59d36" },
  week2: { lat: -10, lon: -152, color: "#38a8e8" },
  weekend2: { lat: 16, lon: 163, color: "#e2543c" },
  week3: { lat: -8, lon: 110, color: "#8c6be0" },
  later: { lat: 22, lon: 73, color: "#2a9a8c" },
};

/** エリアの ミニチュア（絵の 種類は 5つ＋京都。同じ 種類を 2つの エリアで 使う 所が ある）。 */
const AREA_MINIATURE: Record<
  AreaTheme,
  "onboarding" | "work" | "team" | "life" | "kurashi" | "kyoto"
> = {
  day1: "onboarding",
  day1pm: "work",
  week1: "team",
  week1end: "life",
  week2: "kurashi",
  weekend2: "kyoto",
  week3: "life",
  later: "work",
};

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    radius * cosLat * Math.sin(lon),
    radius * Math.sin(lat),
    radius * cosLat * Math.cos(lon),
  );
}

/** 球面上の位置と外向き法線に合わせた回転を返す。 */
function surfaceTransform(latDeg: number, lonDeg: number, radius = PLANET_RADIUS) {
  const pos = latLonToVec3(latDeg, lonDeg, radius);
  const normal = pos.clone().normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, normal);
  return { position: pos, quaternion: quat };
}

/**
 * 地球のようにドラッグで360度ぐるぐる回せる 3D「バーチャル空間 Osaka」惑星マップ。
 * 大きな湖は置かず、大阪をイメージした街・細い川・大阪城・通天閣風タワー・電車・桜並木と
 * 8つのエリアを球面いっぱいに配置。選んだエリアへカメラがズームしてステージ選択へ移る。
 */
export function OsakaPlanetScene<Id extends string | number>({
  areas,
  hoveredArea,
  focusedArea,
  enteringArea,
  night,
  season,
  onSelectArea,
  onHoverArea,
  pinElsRef,
}: {
  areas: readonly TownArea<Id>[];
  hoveredArea: AreaTheme | null;
  focusedArea: AreaTheme | null;
  enteringArea: AreaTheme | null;
  night: boolean;
  season: Season;
  onSelectArea: (area: AreaTheme) => void;
  onHoverArea: (area: AreaTheme | null) => void;
  pinElsRef: MutableRefObject<Partial<Record<AreaTheme, HTMLButtonElement | null>>>;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const dragRef = useRef({
    down: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    rotY: -0.05,
    rotX: 0.16,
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
      className="h-full w-full cursor-grab active:cursor-grabbing"
      style={{ touchAction: "none" }}
      data-testid="osaka-planet-canvas"
      onPointerDown={(e) => {
        if (enteringArea) return;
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
        if (!dragRef.current.down || enteringArea) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.rotY += dx * 0.0075;
        dragRef.current.rotX = THREE.MathUtils.clamp(
          dragRef.current.rotX + dy * 0.0055,
          -0.62,
          0.62,
        );
        dragRef.current.velY = dx * 0.006;
        dragRef.current.velX = dy * 0.004;
      }}
      onPointerUp={() => {
        dragRef.current.down = false;
      }}
      onPointerLeave={() => {
        dragRef.current.down = false;
      }}
    >
      <Canvas
        camera={{ position: [0, 0.2, 8.15], fov: 36, near: 0.1, far: 100 }}
        dpr={low ? 1 : [1, 1.5]}
        gl={{ antialias: !low, alpha: true }}
      >
        <ambientLight intensity={night ? 0.72 : 0.98} color={night ? "#d2dcff" : "#fffcf5"} />
        <hemisphereLight
          args={[night ? "#9cb0f0" : "#e6f8ff", night ? "#3b4c7a" : "#9ae062", 0.78]}
        />
        <directionalLight
          position={[5, 8, 7]}
          intensity={night ? 0.6 : 1.18}
          color={night ? "#dfe8ff" : "#fff6e2"}
        />
        <directionalLight position={[-5, -3, 4]} intensity={0.35} color="#ffdcf0" />

        {night && <NightStars />}
        {!night && <SkyBackdrop />}

        <OsakaPlanetRig
          areas={areas}
          hoveredArea={hoveredArea}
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
        />
      </Canvas>
    </div>
  );
}

/** 惑星全体の回転・慣性・ズームイン・ピン投影を管理する 3D リグ。 */
function OsakaPlanetRig<Id extends string | number>({
  areas,
  hoveredArea,
  enteringArea,
  night,
  season,
  low,
  dragRef,
  onSelectArea,
  onHoverArea,
  pinElsRef,
}: {
  areas: readonly TownArea<Id>[];
  hoveredArea: AreaTheme | null;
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

  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpNorm = useMemo(() => new THREE.Vector3(), []);
  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05);
    const dr = dragRef.current;

    // ターゲット回転（ドック選択やズーム時）
    if (dr.targetRotY !== null && dr.targetRotX !== null) {
      const k = enteringArea ? 10 : 6;
      dr.rotY = THREE.MathUtils.lerp(dr.rotY, dr.targetRotY, 1 - Math.exp(-k * d));
      dr.rotX = THREE.MathUtils.lerp(dr.rotX, dr.targetRotX, 1 - Math.exp(-k * d));
      if (Math.abs(dr.rotY - dr.targetRotY) < 0.004 && Math.abs(dr.rotX - dr.targetRotX) < 0.004) {
        dr.targetRotY = null;
        dr.targetRotX = null;
      }
    } else if (!dr.down) {
      // 慣性＋ゆっくり自転（ホバー中や動き軽減設定では止める）
      dr.rotY += dr.velY;
      dr.rotX = THREE.MathUtils.clamp(dr.rotX + dr.velX, -0.62, 0.62);
      dr.velY *= Math.pow(0.06, d);
      dr.velX *= Math.pow(0.06, d);
      if (!reduced && !hoveredArea && !enteringArea && Math.abs(dr.velY) < 0.0005) {
        dr.rotY += d * 0.1;
      }
    }

    // カメラのズームイン演出（エリア選択時）
    const targetZ = enteringArea ? 4.2 : 8.15;
    const targetY = enteringArea ? 0.1 : 0.2;
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 1 - Math.exp(-7 * d));
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 1 - Math.exp(-7 * d));
    camera.lookAt(0, -0.04, 0);

    const g = globeRef.current;
    if (!g) return;
    g.rotation.y = dr.rotY;
    g.rotation.x = dr.rotX;
    // ふわふわ浮く感覚（少し上に寄せて下部ドックとゆとりを取る）
    g.position.y = reduced ? 0.14 : 0.14 + Math.sin(state.clock.elapsedTime * 1.1) * 0.045;
    g.updateMatrixWorld(true);

    // エリアのピンを 3D → 2D 画面座標へ同期（React 再描画ゼロで 60fps）
    tmpCamDir.copy(camera.position).normalize();
    for (const area of areas) {
      const btn = pinElsRef.current[area.id];
      if (!btn) continue;
      const coord = AREA_GLOBE_COORDS[area.id];
      const localAnchor = latLonToVec3(coord.lat, coord.lon, PLANET_RADIUS + 0.54);
      tmpPos.copy(localAnchor).applyMatrix4(g.matrixWorld);
      tmpNorm.copy(localAnchor).normalize().transformDirection(g.matrixWorld);
      const facing = tmpNorm.dot(tmpCamDir);

      const proj = tmpPos.clone().project(camera);
      const sx = (proj.x * 0.5 + 0.5) * size.width;
      const sy = (-proj.y * 0.5 + 0.5) * size.height;
      // 球体の表側（facing > 0.14）にあるエリアだけ明るく押せる
      const front = facing > 0.14;
      const opacity = enteringArea
        ? enteringArea === area.id
          ? 1
          : 0
        : front
          ? THREE.MathUtils.clamp((facing - 0.14) * 2.6, 0, 1)
          : 0;
      const scale = front ? 0.84 + THREE.MathUtils.clamp(facing, 0, 1) * 0.16 : 0.72;
      btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -110%) scale(${scale.toFixed(3)})`;
      btn.style.opacity = opacity.toFixed(3);
      btn.style.pointerEvents = front && !enteringArea ? "auto" : "none";
      btn.style.zIndex = String(Math.round(20 + facing * 20));
    }
  });

  const surfaceTex = useMemo(() => createOsakaPlanetTexture(night, season), [night, season]);
  useEffect(() => () => surfaceTex.dispose(), [surfaceTex]);

  return (
    <group>
      {/* 惑星の背後のやさしいパステル光の輪 */}
      <mesh position={[0, 0.14, -0.45]} raycast={() => null}>
        <ringGeometry args={[PLANET_RADIUS + 0.08, PLANET_RADIUS + 0.34, 64]} />
        <meshBasicMaterial
          color={night ? "#7d9cff" : "#e0fbff"}
          transparent
          opacity={night ? 0.28 : 0.55}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>

      {/* 回転する大阪の星本体 */}
      <group ref={globeRef}>
        <mesh>
          <sphereGeometry args={[PLANET_RADIUS, 48, 36]} />
          <meshStandardMaterial map={surfaceTex} roughness={0.86} metalness={0.02} />
        </mesh>

        {/* 大阪の各エリアのミニチュア 3D ランドマーク */}
        {areas.map((area) => (
          <AreaDistrict3D
            key={area.id}
            area={area}
            season={season}
            night={night}
            highlighted={hoveredArea === area.id || enteringArea === area.id}
            onClick={() => onSelectArea(area.id)}
            onHover={(on) => onHoverArea(on ? area.id : null)}
          />
        ))}

        {/* 大阪らしいミニチュア名所（北極に大阪城、南に通天閣風タワー＆観覧車、赤道に電車、街並み） */}
        <OsakaCastleLandmark season={season} />
        <OsakaTowerLandmark />
        <FerrisWheelLandmark />
        <OrbitingOsakaTrain />
        <AmbientTownDetails season={season} />
      </group>

      {/* まわりをゆっくり回るふわふわ雲＆桜の花びら */}
      <OrbitingClouds night={night} />
      {!low && <OrbitingPetals />}
    </group>
  );
}

/** 大きな湖を置かず、明るい芝生・細い大阪の川・環状道路・8エリアの広場を描いたパステル地表テクスチャ。 */
function createOsakaPlanetTexture(night: boolean, season: Season): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // 1. 季節ごとの明るくやさしい芝生ベース
  const baseGreen = night
    ? "#38527a"
    : season === "winter"
      ? "#e8f2f5"
      : season === "autumn"
        ? "#a8d668"
        : "#97df66";
  const patchLight = night
    ? "#43608c"
    : season === "winter"
      ? "#f4fafc"
      : season === "autumn"
        ? "#bde07a"
        : "#ade978";
  const patchWarm = night
    ? "#31496e"
    : season === "winter"
      ? "#d9e9f0"
      : season === "autumn"
        ? "#d6cf72"
        : "#84d257";

  ctx.fillStyle = baseGreen;
  ctx.fillRect(0, 0, w, h);

  // やわらかい丘の模様
  const hills = [
    [140, 140, 130, 70, patchLight],
    [420, 350, 160, 80, patchWarm],
    [760, 180, 150, 75, patchLight],
    [920, 340, 130, 70, patchWarm],
    [280, 260, 120, 60, patchLight],
    [600, 120, 130, 65, patchWarm],
  ] as const;
  for (const [cx, cy, rx, ry, col] of hills) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 細い大阪の川（淀川・堂島川イメージの細いキラキラした川。大きな湖にしない）
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = night ? "#4a6fa8" : "#dceeff";
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(0, 290);
  ctx.bezierCurveTo(220, 230, 380, 350, 560, 275);
  ctx.bezierCurveTo(730, 205, 860, 330, 1024, 290);
  ctx.stroke();

  ctx.strokeStyle = night ? "#355d9e" : "#5cc6f7";
  ctx.lineWidth = 18;
  ctx.stroke();

  // 川面の白いキラキラハイライト
  ctx.strokeStyle = night ? "rgba(210,232,255,0.45)" : "rgba(255,255,255,0.72)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 22]);
  ctx.stroke();
  ctx.restore();

  // 3. 大阪環状線・御堂筋イメージのあたたかいクリーム色の道
  ctx.save();
  ctx.strokeStyle = night ? "#707898" : "#f7ecd2";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, 236);
  ctx.bezierCurveTo(260, 265, 510, 205, 760, 255);
  ctx.bezierCurveTo(880, 275, 960, 245, 1024, 236);
  ctx.stroke();

  // 縦の連絡道
  for (const x of [170, 390, 610, 840]) {
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.quadraticCurveTo(x + 28, 256, x - 18, 435);
    ctx.stroke();
  }
  ctx.restore();

  // 4. エリアそれぞれのパステル広場パッチ（座標に一致）
  const areaTints: Record<AreaTheme, string> = {
    day1: night ? "#664d75" : "#ffe6ef",
    day1pm: night ? "#6e5c52" : "#fff1de",
    week1: night ? "#3c6870" : "#dbf7ea",
    week1end: night ? "#6e5c52" : "#fff0d6",
    week2: night ? "#44608c" : "#dff3ff",
    weekend2: night ? "#704a50" : "#ffe5de",
    week3: night ? "#564c80" : "#ece4ff",
    later: night ? "#3c6870" : "#ddf6f2",
  };
  for (const [id, coord] of Object.entries(AREA_GLOBE_COORDS) as [
    AreaTheme,
    { lat: number; lon: number },
  ][]) {
    // Three.js SphereGeometry の UV に対応（u = (lon+180)/360 付近）
    const u = ((((coord.lon + 90) % 360) + 360) % 360) / 360;
    const v = 0.5 - coord.lat / 180;
    const px = u * w;
    const py = v * h;
    ctx.fillStyle = areaTints[id];
    ctx.beginPath();
    ctx.ellipse(px, py, 52, 42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 小さな花や桜の花びらドット
  const flowerCols = night ? ["#ffe89c", "#b8d0ff"] : ["#ffb8d6", "#fff2a8", "#ffffff", "#c4ecff"];
  for (let i = 0; i < 140; i += 1) {
    const fx = (i * 73.1) % w;
    const fy = 45 + ((i * 41.7) % (h - 90));
    ctx.fillStyle = flowerCols[i % flowerCols.length]!;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.6 + (i % 3) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 球面上に 1つの大阪エリアのミニチュア 3D 街並みを配置。 */
function AreaDistrict3D<Id extends string | number>({
  area,
  season,
  night,
  highlighted,
  onClick,
  onHover,
}: {
  area: TownArea<Id>;
  season: Season;
  night: boolean;
  highlighted: boolean;
  onClick: () => void;
  onHover: (on: boolean) => void;
}) {
  const coord = AREA_GLOBE_COORDS[area.id];
  const mini = AREA_MINIATURE[area.id];
  const { position, quaternion } = useMemo(
    () => surfaceTransform(coord.lat, coord.lon, PLANET_RADIUS - 0.02),
    [coord.lat, coord.lon],
  );
  const ringRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (ringRef.current) {
      const s = highlighted ? 1.18 + Math.sin(t * 5) * 0.06 : 1 + Math.sin(t * 2) * 0.03;
      ringRef.current.scale.set(s, s, 1);
    }
    if (groupRef.current) {
      const targetScale = highlighted ? 1.12 : 1.0;
      const cur = groupRef.current.scale.x;
      const next = THREE.MathUtils.lerp(
        cur,
        targetScale,
        1 - Math.exp(-10 * Math.min(delta, 0.05)),
      );
      groupRef.current.scale.setScalar(next);
    }
  });

  const treeColor =
    season === "spring"
      ? "#ffc0dc"
      : season === "summer"
        ? "#6fd46c"
        : season === "autumn"
          ? "#f5be3d"
          : "#eef5fa";

  return (
    <group position={position} quaternion={quaternion}>
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover(false);
        }}
      >
        {/* 地面のあたたかい円形プラザ台座 */}
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.38, 0.41, 0.04, 24]} />
          <meshStandardMaterial color={highlighted ? "#fff6cc" : "#fff8eb"} roughness={0.85} />
        </mesh>
        {/* 選択・ホバー時の繊細な光るリング */}
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.042, 0]}>
          <ringGeometry args={[0.37, 0.43, 32]} />
          <meshBasicMaterial
            color={highlighted ? "#ffe26a" : coord.color}
            transparent
            opacity={highlighted ? 0.95 : 0.78}
            toneMapped={false}
          />
        </mesh>

        {/* エリアごとの特徴的なミニチュア建物 */}
        {mini === "onboarding" && <OnboardingMiniature night={night} treeColor={treeColor} />}
        {mini === "work" && <WorkMiniature night={night} treeColor={treeColor} />}
        {mini === "team" && <TeamMiniature night={night} treeColor={treeColor} />}
        {mini === "life" && <LifeMiniature night={night} treeColor={treeColor} />}
        {mini === "kurashi" && <KurashiMiniature night={night} treeColor={treeColor} />}
        {mini === "kyoto" && <KyotoMiniature treeColor={treeColor} />}
      </group>
    </group>
  );
}

function MiniTree({
  position,
  color,
  scale = 1,
}: {
  position: [number, number, number];
  color: string;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.025, 0.036, 0.18, 8]} />
        <meshStandardMaterial color="#9c7154" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <sphereGeometry args={[0.11, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
    </group>
  );
}

/** エリア1：大阪の駅・桜並木・小さな電車 */
function OnboardingMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffe99e" : "#8fd8ff";
  return (
    <group>
      {/* 駅舎 */}
      <mesh position={[-0.08, 0.16, 0]}>
        <boxGeometry args={[0.34, 0.24, 0.24]} />
        <meshStandardMaterial color="#fff3dc" roughness={0.85} />
      </mesh>
      {/* 赤い屋根 */}
      <mesh position={[-0.08, 0.34, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.28, 0.18, 4]} />
        <meshStandardMaterial color="#f07268" roughness={0.75} />
      </mesh>
      {/* 駅の窓 */}
      <mesh position={[-0.08, 0.17, 0.125]}>
        <boxGeometry args={[0.2, 0.08, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      {/* 小さな御堂筋電車 */}
      <mesh position={[0.18, 0.1, 0.18]}>
        <boxGeometry args={[0.22, 0.1, 0.09]} />
        <meshStandardMaterial color="#f2f5f8" roughness={0.5} />
      </mesh>
      <mesh position={[0.18, 0.1, 0.228]}>
        <boxGeometry args={[0.22, 0.028, 0.01]} />
        <meshStandardMaterial color="#e64545" roughness={0.5} />
      </mesh>
      <MiniTree position={[0.24, 0.04, -0.14]} color={treeColor} scale={1.1} />
      <MiniTree position={[-0.28, 0.04, 0.16]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** エリア2：ネクストメイク ITカンパニー本社ビル＋屋上ガーデン */
function WorkMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#fff0a8" : "#7ad4ff";
  return (
    <group>
      {/* メイン IT ビル */}
      <mesh position={[0, 0.24, -0.02]}>
        <boxGeometry args={[0.36, 0.4, 0.28]} />
        <meshStandardMaterial color="#f5f8ff" roughness={0.7} />
      </mesh>
      {/* 青い屋根トリム */}
      <mesh position={[0, 0.45, -0.02]}>
        <boxGeometry args={[0.39, 0.05, 0.31]} />
        <meshStandardMaterial color="#3c9be6" roughness={0.6} />
      </mesh>
      {/* ガラス窓列 */}
      {[0.18, 0.31].map((y, i) => (
        <mesh key={i} position={[0, y, 0.125]}>
          <boxGeometry args={[0.26, 0.07, 0.02]} />
          <meshBasicMaterial color={winCol} />
        </mesh>
      ))}
      {/* パラソルテラス */}
      <mesh position={[0.24, 0.12, 0.14]}>
        <cylinderGeometry args={[0.015, 0.015, 0.16, 6]} />
        <meshStandardMaterial color="#a88060" />
      </mesh>
      <mesh position={[0.24, 0.21, 0.14]}>
        <coneGeometry args={[0.1, 0.06, 8]} />
        <meshStandardMaterial color="#ff7a8a" />
      </mesh>
      <MiniTree position={[-0.26, 0.04, 0.12]} color={treeColor} scale={0.95} />
    </group>
  );
}

/** エリア3：チームオフィス＋抹茶カフェ＋パステル虹アーチ */
function TeamMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffe99e" : "#96e8ff";
  return (
    <group>
      {/* ミント色オフィス */}
      <mesh position={[-0.14, 0.22, -0.04]}>
        <boxGeometry args={[0.24, 0.36, 0.22]} />
        <meshStandardMaterial color="#e8fff5" roughness={0.75} />
      </mesh>
      <mesh position={[-0.14, 0.41, -0.04]}>
        <boxGeometry args={[0.26, 0.04, 0.24]} />
        <meshStandardMaterial color="#30be8a" roughness={0.6} />
      </mesh>
      <mesh position={[-0.14, 0.23, 0.075]}>
        <boxGeometry args={[0.16, 0.14, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      {/* 抹茶カフェ */}
      <mesh position={[0.16, 0.13, 0.08]}>
        <boxGeometry args={[0.22, 0.18, 0.18]} />
        <meshStandardMaterial color="#f5e3c2" roughness={0.85} />
      </mesh>
      <mesh position={[0.16, 0.25, 0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.18, 0.11, 4]} />
        <meshStandardMaterial color="#68a866" roughness={0.8} />
      </mesh>
      {/* 小さな虹アーチ */}
      <mesh position={[0, 0.18, -0.18]}>
        <torusGeometry args={[0.3, 0.025, 8, 24, Math.PI]} />
        <meshBasicMaterial color="#ff9ec8" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.18, -0.18]}>
        <torusGeometry args={[0.265, 0.022, 8, 24, Math.PI]} />
        <meshBasicMaterial color="#7de0ff" toneMapped={false} />
      </mesh>
      <MiniTree position={[0.28, 0.04, -0.1]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** エリア4：商店街（食堂・コンビニ・病院） */
function LifeMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffea99" : "#9be4ff";
  return (
    <group>
      {/* 食堂（オレンジ屋根） */}
      <mesh position={[-0.18, 0.13, 0.08]}>
        <boxGeometry args={[0.2, 0.18, 0.18]} />
        <meshStandardMaterial color="#fff1d8" roughness={0.85} />
      </mesh>
      <mesh position={[-0.18, 0.25, 0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.16, 0.1, 4]} />
        <meshStandardMaterial color="#f2884b" roughness={0.75} />
      </mesh>
      {/* コンビニ（みどり帯） */}
      <mesh position={[0.04, 0.14, -0.12]}>
        <boxGeometry args={[0.22, 0.2, 0.18]} />
        <meshStandardMaterial color="#f7fff9" roughness={0.75} />
      </mesh>
      <mesh position={[0.04, 0.25, -0.12]}>
        <boxGeometry args={[0.24, 0.045, 0.2]} />
        <meshStandardMaterial color="#38c47c" roughness={0.65} />
      </mesh>
      {/* 病院（ミント水色） */}
      <mesh position={[0.19, 0.16, 0.1]}>
        <boxGeometry args={[0.2, 0.24, 0.18]} />
        <meshStandardMaterial color="#eafbf8" roughness={0.75} />
      </mesh>
      <mesh position={[0.19, 0.29, 0.1]}>
        <boxGeometry args={[0.22, 0.04, 0.2]} />
        <meshStandardMaterial color="#4bbab0" roughness={0.65} />
      </mesh>
      <mesh position={[0.19, 0.17, 0.195]}>
        <boxGeometry args={[0.12, 0.08, 0.015]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      <MiniTree position={[-0.26, 0.04, -0.16]} color={treeColor} scale={0.9} />
    </group>
  );
}

/** エリア5：区役所・銀行・赤い郵便ポスト */
function KurashiMiniature({ night, treeColor }: { night: boolean; treeColor: string }) {
  const winCol = night ? "#ffea99" : "#94dcff";
  return (
    <group>
      {/* 区役所＋時計台 */}
      <mesh position={[-0.1, 0.18, -0.02]}>
        <boxGeometry args={[0.3, 0.28, 0.22]} />
        <meshStandardMaterial color="#f6f0ff" roughness={0.8} />
      </mesh>
      <mesh position={[-0.1, 0.35, -0.02]}>
        <boxGeometry args={[0.14, 0.12, 0.14]} />
        <meshStandardMaterial color="#8d72d8" roughness={0.7} />
      </mesh>
      <mesh position={[-0.1, 0.18, 0.095]}>
        <boxGeometry args={[0.2, 0.1, 0.02]} />
        <meshBasicMaterial color={winCol} />
      </mesh>
      {/* 銀行（エメラルド屋根） */}
      <mesh position={[0.18, 0.14, 0.04]}>
        <boxGeometry args={[0.2, 0.2, 0.18]} />
        <meshStandardMaterial color="#eefaf2" roughness={0.8} />
      </mesh>
      <mesh position={[0.18, 0.26, 0.04]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.16, 0.1, 4]} />
        <meshStandardMaterial color="#389c72" roughness={0.7} />
      </mesh>
      {/* 赤い郵便ポスト */}
      <mesh position={[0.04, 0.1, 0.22]}>
        <cylinderGeometry args={[0.04, 0.04, 0.14, 10]} />
        <meshStandardMaterial color="#e84848" roughness={0.6} />
      </mesh>
      <MiniTree position={[-0.28, 0.04, 0.16]} color={treeColor} scale={0.9} />
    </group>
  );
}

/** 2週目の 週末：京都の 伏見稲荷（赤い 鳥居が 何本も 続く 道と 小さな お社） */
function KyotoMiniature({ treeColor }: { treeColor: string }) {
  const red = "#e2543c";
  return (
    <group>
      {/* 千本鳥居（奥へ 少しずつ 小さく） */}
      {[0, 1, 2, 3].map((i) => {
        const z = 0.2 - i * 0.12;
        const k = 1 - i * 0.08;
        return (
          <group key={i} position={[-0.08, 0, z]} scale={k}>
            <mesh position={[-0.09, 0.12, 0]}>
              <cylinderGeometry args={[0.016, 0.018, 0.24, 6]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
            <mesh position={[0.09, 0.12, 0]}>
              <cylinderGeometry args={[0.016, 0.018, 0.24, 6]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.245, 0]}>
              <boxGeometry args={[0.28, 0.03, 0.04]} />
              <meshStandardMaterial color="#3b2a24" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.22, 0.02, 0.03]} />
              <meshStandardMaterial color={red} roughness={0.7} />
            </mesh>
          </group>
        );
      })}
      {/* 小さな お社 */}
      <mesh position={[0.2, 0.1, -0.08]}>
        <boxGeometry args={[0.16, 0.14, 0.14]} />
        <meshStandardMaterial color="#fff3e6" roughness={0.85} />
      </mesh>
      <mesh position={[0.2, 0.2, -0.08]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.14, 0.08, 4]} />
        <meshStandardMaterial color={red} roughness={0.75} />
      </mesh>
      <MiniTree position={[0.24, 0.04, 0.16]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** 北極付近のミニチュア大阪城（パステルミントの瓦と金のしゃちほこ） */
function OsakaCastleLandmark({ season }: { season: Season }) {
  const { position, quaternion } = useMemo(() => surfaceTransform(52, 4, PLANET_RADIUS - 0.03), []);
  const treeColor = season === "spring" ? "#ffc2df" : "#78d674";
  return (
    <group position={position} quaternion={quaternion}>
      {/* 石垣 */}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 0.16, 8]} />
        <meshStandardMaterial color="#d8d2c5" roughness={0.92} />
      </mesh>
      {/* 1層目 */}
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[0.3, 0.16, 0.3]} />
        <meshStandardMaterial color="#fffcf5" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.28, 0.09, 4]} />
        <meshStandardMaterial color="#58bfa0" roughness={0.75} />
      </mesh>
      {/* 2層目 */}
      <mesh position={[0, 0.39, 0]}>
        <boxGeometry args={[0.19, 0.12, 0.19]} />
        <meshStandardMaterial color="#fffcf5" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.48, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.19, 0.1, 4]} />
        <meshStandardMaterial color="#4cb596" roughness={0.75} />
      </mesh>
      {/* 金の飾り */}
      <mesh position={[0, 0.55, 0]}>
        <sphereGeometry args={[0.042, 8, 8]} />
        <meshStandardMaterial color="#ffd44f" roughness={0.4} />
      </mesh>
      <MiniTree position={[0.32, 0.02, 0.16]} color={treeColor} scale={0.85} />
      <MiniTree position={[-0.32, 0.02, -0.12]} color={treeColor} scale={0.85} />
    </group>
  );
}

/** 大阪のシンボルのミニチュアタワー（通天閣イメージ） */
function OsakaTowerLandmark() {
  const { position, quaternion } = useMemo(
    () => surfaceTransform(-44, 4, PLANET_RADIUS - 0.02),
    [],
  );
  return (
    <group position={position} quaternion={quaternion}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.08, 0.16, 0.32, 6]} />
        <meshStandardMaterial color="#ff9d8a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[0.17, 0.11, 0.17]} />
        <meshStandardMaterial color="#fff8e8" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.02, 0.06, 0.22, 8]} />
        <meshStandardMaterial color="#ff7a70" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.65, 0]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#ffe46b" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** ゆっくり回るパステル観覧車 */
function FerrisWheelLandmark() {
  const { position, quaternion } = useMemo(
    () => surfaceTransform(-36, -68, PLANET_RADIUS - 0.02),
    [],
  );
  const wheelRef = useRef<THREE.Group>(null);
  useFrame((_, d) => {
    if (wheelRef.current) wheelRef.current.rotation.z += Math.min(d, 0.05) * 0.5;
  });
  const podColors = ["#ff9ec8", "#ffe47a", "#8ae6ff", "#98f0b8", "#d6b8ff", "#ffb88a"];
  return (
    <group position={position} quaternion={quaternion}>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.03, 0.1, 0.3, 6]} />
        <meshStandardMaterial color="#fff4df" roughness={0.85} />
      </mesh>
      <group ref={wheelRef} position={[0, 0.34, 0.04]}>
        <mesh>
          <torusGeometry args={[0.22, 0.02, 8, 24]} />
          <meshStandardMaterial color="#ffd56b" roughness={0.6} />
        </mesh>
        {podColors.map((col, i) => {
          const a = (i / podColors.length) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0]}>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color={col} roughness={0.7} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/** 惑星の赤道付近をぐるっと走るミニ大阪メトロ電車 */
function OrbitingOsakaTrain() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.28;
  });
  const r = PLANET_RADIUS + 0.07;
  return (
    <group ref={ref} rotation={[0.38, 0, -0.22]}>
      <group position={[0, 0, r]}>
        <mesh>
          <boxGeometry args={[0.26, 0.1, 0.11]} />
          <meshStandardMaterial color="#f8fbff" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.058]}>
          <boxGeometry args={[0.26, 0.03, 0.01]} />
          <meshStandardMaterial color="#e84848" />
        </mesh>
      </group>
    </group>
  );
}

/** 球体いっぱいにパステルの家々・赤い鳥居・桜並木を散らしてにぎやかな大阪の星にする */
function AmbientTownDetails({ season }: { season: Season }) {
  const treeColor =
    season === "spring"
      ? "#ffc4e0"
      : season === "summer"
        ? "#74d670"
        : season === "autumn"
          ? "#f5be3d"
          : "#edf4fa";
  const houses = useMemo(
    (): [number, number, string, string][] => [
      [18, 2, "#fff5df", "#ff8c78"],
      [-26, 56, "#f2f8ff", "#6db6f5"],
      [42, -98, "#fff4e6", "#f2a65a"],
      [40, 108, "#f0fbf4", "#5bc28c"],
      [-18, 128, "#f7f1ff", "#9b80e0"],
      [-24, -124, "#fff2f6", "#f07da0"],
      [26, -152, "#eef8ff", "#5fa8e6"],
      [14, -118, "#fff7e2", "#e88b52"],
    ],
    [],
  );
  const trees = useMemo(
    () => [
      [34, 34],
      [32, -28],
      [-28, 22],
      [-28, -22],
      [6, 58],
      [4, -62],
      [36, 136],
      [-34, 146],
      [-32, -142],
      [46, 168],
      [-48, 88],
      [-48, -110],
    ],
    [],
  );
  const torii = useMemo(() => surfaceTransform(16, 122, PLANET_RADIUS - 0.02), []);

  return (
    <group>
      {/* パステルのミニチュア住宅・お店 */}
      {houses.map(([lat, lon, wall, roof], i) => {
        const tf = surfaceTransform(lat, lon, PLANET_RADIUS - 0.02);
        return (
          <group key={`h-${i}`} position={tf.position} quaternion={tf.quaternion}>
            <mesh position={[0, 0.09, 0]}>
              <boxGeometry args={[0.17, 0.14, 0.15]} />
              <meshStandardMaterial color={wall} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[0.14, 0.09, 4]} />
              <meshStandardMaterial color={roof} roughness={0.75} />
            </mesh>
          </group>
        );
      })}
      {/* 赤い小さな鳥居（神社スポット） */}
      <group position={torii.position} quaternion={torii.quaternion}>
        <mesh position={[-0.08, 0.11, 0]}>
          <cylinderGeometry args={[0.016, 0.018, 0.22, 6]} />
          <meshStandardMaterial color="#e84f45" />
        </mesh>
        <mesh position={[0.08, 0.11, 0]}>
          <cylinderGeometry args={[0.016, 0.018, 0.22, 6]} />
          <meshStandardMaterial color="#e84f45" />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <boxGeometry args={[0.26, 0.032, 0.04]} />
          <meshStandardMaterial color="#e84f45" />
        </mesh>
        <mesh position={[0, 0.17, 0]}>
          <boxGeometry args={[0.2, 0.02, 0.03]} />
          <meshStandardMaterial color="#e84f45" />
        </mesh>
      </group>
      {/* 季節の木・桜並木 */}
      {trees.map(([lat, lon], i) => {
        const tf = surfaceTransform(lat!, lon!, PLANET_RADIUS - 0.02);
        return (
          <group key={`t-${i}`} position={tf.position} quaternion={tf.quaternion}>
            <MiniTree position={[0, 0, 0]} color={treeColor} scale={0.9} />
          </group>
        );
      })}
    </group>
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
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh>
            <sphereGeometry args={[0.7, 10, 8]} />
            <meshBasicMaterial color={col} transparent opacity={0.92} />
          </mesh>
          <mesh position={[-0.56, -0.12, 0]}>
            <sphereGeometry args={[0.5, 10, 8]} />
            <meshBasicMaterial color={col} transparent opacity={0.92} />
          </mesh>
          <mesh position={[0.58, -0.1, 0]}>
            <sphereGeometry args={[0.52, 10, 8]} />
            <meshBasicMaterial color={col} transparent opacity={0.92} />
          </mesh>
        </group>
      ))}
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

function SkyBackdrop() {
  const tex = useMemo(() => {
    const t = new THREE.TextureLoader().load(`${BASE}img/ui/bg-sky-clouds.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[0, 0.4, -14]} raycast={() => null}>
      <planeGeometry args={[28, 16]} />
      <meshBasicMaterial map={tex} toneMapped={false} depthWrite={false} />
    </mesh>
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
