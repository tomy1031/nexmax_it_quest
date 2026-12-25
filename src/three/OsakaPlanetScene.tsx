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
import { BIG_SIGN, MARKS } from "@/three/planet/marks";
import { chooseMarks, pushOut, type Box } from "@/three/planet/pin-layout";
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
  markElsRef,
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
  /** 名所の 名前の 札（古墳・大阪城 など。押せない）。 */
  markElsRef: MutableRefObject<Partial<Record<string, HTMLElement | null>>>;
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
        // いちばん 見せたい 絵なので、かるい でも ふちを なめらかに する
        gl={{ antialias: true, alpha: true }}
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
          markElsRef={markElsRef}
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
  markElsRef,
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
  markElsRef: MutableRefObject<Partial<Record<string, HTMLElement | null>>>;
  onSelectLibrary: () => void;
}) {
  const globeRef = useRef<THREE.Group>(null);
  const { camera, size, gl } = useThree();
  /** 画面の ボタンと 札の 大きさ。毎こまは 測らず、0.25秒に 1回だけ 測りなおす。 */
  const layout = useRef({
    at: -1,
    avoid: [] as Box[],
    sizes: new Map<string, { w: number; h: number }>(),
    moved: new Map<string, { dx: number; dy: number }>(),
    marks: new Set<string>(),
  });
  const reduced = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const drawnRef = useRef(0);
  // テスト用ハンドル（ぐるぐる回転とエリア選択の確認用）
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__planet = {
      spin: (rotY: number, rotX = 0.16) => {
        dragRef.current.rotY = rotY;
        dragRef.current.rotX = rotX;
        // ドラッグの 勢いも 止める（残ると、おそい PC ほど 置いた 向きから ずれる）
        dragRef.current.velY = 0;
        dragRef.current.velX = 0;
        dragRef.current.targetRotY = null;
        dragRef.current.targetRotX = null;
      },
      rotation: () => ({ rotY: dragRef.current.rotY, rotX: dragRef.current.rotX }),
      // 何枚 描いたか（向きを 変えた あと、新しい 向きの 札が 出るまで 待つ ため）
      drawn: () => drawnRef.current,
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
    const pins: {
      id: AreaTheme | null;
      btn: HTMLButtonElement | null | undefined;
      localAnchor: THREE.Vector3;
      surfaceNormal: THREE.Vector3;
    }[] = [
      ...anchors.map((a) => ({ ...a, id: a.area.id, btn: pinElsRef.current[a.area.id] })),
      { ...libraryAnchor, id: null, btn: libraryPinRef.current },
    ];
    const lay = layout.current;
    if (lay.at < 0 || state.clock.elapsedTime - lay.at > 0.25) {
      lay.at = state.clock.elapsedTime;
      const home = gl.domElement.getBoundingClientRect();
      lay.avoid = Array.from(document.querySelectorAll("[data-pin-avoid]"), (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height };
      }).filter((r) => r.w > 0 && r.h > 0);
      const measure = (key: string, el: HTMLElement | null | undefined) => {
        if (el) lay.sizes.set(key, { w: el.offsetWidth, h: el.offsetHeight });
      };
      for (const { id, btn } of pins) measure(id ?? "library", btn);
      for (const m of MARKS) measure(m.id, markElsRef.current[m.id]);
    }
    const bounds = { w: size.width, h: size.height };
    // 遠近投影の地平線。裏の建物は地球の向こうなのでピンも当たり判定も隠す。
    const horizon = PLANET_RADIUS / camera.position.distanceTo(g.position);
    const place = (point: THREE.Vector3, normal: THREE.Vector3) => {
      tmpPos.copy(point).applyMatrix4(g.matrixWorld);
      tmpNorm.copy(normal).transformDirection(g.matrixWorld);
      const facing = tmpNorm.dot(tmpCamDir);
      const proj = tmpPos.project(camera);
      return {
        facing,
        x: (proj.x * 0.5 + 0.5) * size.width,
        y: (-proj.y * 0.5 + 0.5) * size.height,
      };
    };
    const taken: Box[] = [...lay.avoid];
    const order = pins
      .map((pin) => ({ ...pin, at: place(pin.localAnchor, pin.surfaceNormal) }))
      .sort((a, b) => b.at.facing - a.at.facing);
    for (const { id, btn, at } of order) {
      if (!btn) continue;
      const key = id ?? "library";
      const { facing } = at;
      const front = facing > horizon;
      const opacity = enteringArea
        ? enteringArea === id
          ? 1
          : 0
        : front
          ? THREE.MathUtils.clamp((facing - horizon - 0.1) * 14, 0, 1)
          : 0;
      const scale = front ? 0.84 + THREE.MathUtils.clamp(facing, 0, 1) * 0.16 : 0.72;
      const visible = opacity > 0.5 && !enteringArea;
      let sx = at.x;
      let sy = at.y - Math.min(9, size.height * 0.011) * Math.max(0, facing);
      const box = lay.sizes.get(key);
      if (visible && box) {
        // 札が 上の ボタンなどの 下に 入ったら、すき間へ ずらす（急に 飛ばない ように 少しずつ）
        const w = box.w * scale;
        const h = box.h * scale;
        const top = sy - box.h * 0.6 - h / 2;
        const from = { x: sx - w / 2, y: top, w, h };
        // 先に 置いた（正面に 近い）札とも 重ねない。遠くまで 動かさないと 空かない ときは、重なった まま
        const free = pushOut(from, taken, bounds, 3);
        const goal = Math.hypot(free.dx, free.dy) < 46 ? free : pushOut(from, lay.avoid, bounds);
        const last = lay.moved.get(key);
        const k = reduced || !last ? 1 : 1 - Math.exp(-14 * d);
        const dx = THREE.MathUtils.lerp(last?.dx ?? 0, goal.dx, k);
        const dy = THREE.MathUtils.lerp(last?.dy ?? 0, goal.dy, k);
        lay.moved.set(key, { dx, dy });
        sx += dx;
        sy += dy;
        taken.push({ x: sx - w / 2, y: top + dy, w, h });
      } else lay.moved.delete(key);
      btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -110%) scale(${scale.toFixed(3)})`;
      btn.style.opacity = opacity.toFixed(3);
      btn.style.pointerEvents = visible ? "auto" : "none";
      if (btn.disabled === visible) btn.disabled = !visible;
      btn.style.zIndex = String(Math.round(20 + facing * 20));
    }

    // 大看板の 絵には、名所の 札を 重ねない（大きさは 画面の 高さに 合わせる）
    const sign = place(BIG_SIGN.point, BIG_SIGN.normal);
    if (sign.facing > horizon) {
      const w = (92 * 8) / camera.position.z;
      const px = (size.height / 720) * w;
      taken.push({ x: sign.x - px / 2, y: sign.y - px * 0.7, w: px, h: px * 1.4 });
    }

    // 名所の 名前の 札（正面に 近い 物から 少しだけ。ほかの 札とは 重ねない）
    const spots = MARKS.map(({ id, point, normal }) => {
      const { facing, x, y } = place(point, normal);
      const { w, h } = lay.sizes.get(id) ?? { w: 0, h: 0 };
      return { id, facing, px: x, py: y, box: { x: x - w / 2, y: y - h - 5, w, h } };
    });
    lay.marks = enteringArea
      ? new Set()
      : chooseMarks(
          spots.filter((s) => s.box.w > 0),
          taken,
          bounds,
          lay.marks,
          size.width < 480 ? 2 : 4,
        );
    for (const { id, px, py } of spots) {
      const el = markElsRef.current[id];
      if (!el) continue;
      const on = lay.marks.has(id);
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${(py - 5).toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = on ? "1" : "0";
      el.dataset.on = String(on);
    }
    drawnRef.current += 1;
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
