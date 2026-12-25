import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { Craft, earth, frame, rad, type Site, type Point } from "./craft";
import {
  district,
  districtAnchor,
  office,
  shop,
  terrace,
  keep,
  wheel,
  pagoda,
  station,
  library,
} from "./facades";
import {
  arcade,
  brickHouse,
  danjiri,
  deer,
  gate,
  glassTower,
  goldenHall,
  greatTemple,
  octopusShop,
  rooftopWheel,
  runnerSign,
  signShop,
  skyGarden,
  tsutenkaku,
} from "./landmarks";
import { sunlit, type Clock } from "./light";
import { poles, pond, Water } from "./poles";
import { signAtlas, Signs } from "./signs";
import { river, waterfront, terrain, type Shadow } from "./quays";
import { orchard } from "./orchard";
import { AREA_GLOBE_COORDS, LIBRARY_SITE, PLANET_RADIUS } from "./planet-layout";
import type { AreaTheme } from "@/three/town-layout";
import type { Season } from "@/lib/season";

const ids = Object.keys(AREA_GLOBE_COORDS) as AreaTheme[];
/** Label attachment and selectable building use one common local frame. */
export function labelPoint(id: AreaTheme) {
  const { site, size, yaw, height, tilt, lift } = districtAnchor(id);
  return new T.Vector3(0, size * height, 0).applyMatrix4(frame(site, yaw, lift, tilt));
}
const LIBRARY = { size: 0.42, yaw: -6, tilt: 60 };
const libraryLift = Math.sin((LIBRARY.tilt - LIBRARY_SITE.lat) * rad) * LIBRARY.size * 0.083;
const librarySite: Site = [LIBRARY_SITE.lon, LIBRARY_SITE.lat];
/** 図書館の 札を つける 点（開いた 本の 上）。 */
export function libraryLabelPoint() {
  return new T.Vector3(0, LIBRARY.size * 1.05, 0).applyMatrix4(
    frame(librarySite, LIBRARY.yaw, libraryLift, LIBRARY.tilt),
  );
}
/** 街の 形（地球儀と、オープニングの 動画の 撮影で 使う）。 */
export function scenery(night: boolean, low: boolean, season: Season) {
  const shadows: Shadow[] = [];
  const c = new Craft(night, low);
  const signs = new Signs();
  const water = new Water(night);
  const buildings = ids.map((id) => {
    const block = new Craft(night, low);
    district(block, id);
    shadows.push([districtAnchor(id).site, 8.9, 6.5, 1.9]);
    return { id, shape: block.build() };
  });
  const model = (x: number, y: number, angle: number, s: number, draw: (c: Craft) => void) => {
    const site: Site = [x, y];
    const tilt = Math.max(49, Math.min(68, 62 + y * 0.4));
    c.at(site, angle, Math.max(0.02, Math.sin((tilt - y) * rad) * s * 0.098), tilt, s);
    draw(c);
    shadows.push([site, s * 16, s * 11, s * 3]);
  };
  // 正面 = 大阪。城・通天閣・梅田・道頓堀
  model(2, 42, -20, 0.62, keep);
  model(4, 16, -14, 0.363, (b) => {
    station(b);
    signs.add(b, "station", 0, 0.83, 0.33, 0.5, 0.22);
    b.box(0, 0.83, 0.31, 0.53, 0.25, 0.03, "#1b2d57");
  });
  model(-51, 18, 50, 0.45, rooftopWheel);
  model(33, 25, -30, 0.56, (b) => tsutenkaku(b, signs));
  model(-39, 35, 30, 0.47, skyGarden);
  model(52, 36, -26, 0.4, glassTower);
  c.at([-20, -21.5], 10, 0.075, 62, 0.5);
  runnerSign(c, signs);
  shadows.push([[-20, -21.5], 9, 6.5, 2]);
  model(-36, -28, 28, 0.38, (b) => octopusShop(b, signs));
  model(9, -30, -8, 0.36, (b) => signShop(b, signs, "kushikatsu", "#ff9b28", "#ffe2bb"));
  model(21, -40, -16, 0.4, (b) => arcade(b, signs));
  model(-27, -34, 22, 0.24, (b) => signShop(b, signs, "okonomiyaki", "#1c9c93", "#fff4d6"));
  model(-13, -33, 6, 0.24, (b) => signShop(b, signs, "udon", "#386587", "#ffe2bb"));
  model(46, 15, -44, 0.25, (b) => signShop(b, signs, "ramen", "#e53e24", "#fff4d6"));
  model(43, -42, -34, 0.24, (b) => signShop(b, signs, "gyoza", "#386587", "#ffd9a6"));
  // だんじり（大通りを 走る）
  c.at([-19, 3.4], 62, 0.03, 66, 0.31);
  danjiri(c);
  // 裏 = 京都・奈良・神戸
  model(125, 21, -19, 0.45, (b) => {
    terrace(b);
    pagoda(b, 5);
  });
  model(157, 51, 8, 0.46, goldenHall);
  model(97, 47, -4, 0.5, (b) => {
    terrace(b, 1.42, 0.9);
    greatTemple(b);
  });
  for (const [x, y, a] of [
    [92, 37, -40],
    [101, 36.5, 100],
    [109, 37.5, -70],
    [118, 43, 30],
    [121, 39, 60],
  ].slice(0, low ? 3 : 5) as [number, number, number][]) {
    c.at([x, y], a, 0.004, 62, 0.13);
    deer(c);
  }
  const gates = low ? 6 : 11;
  for (let i = 0; i < gates; i++) {
    const t = i / (gates - 1),
      x = 157 + 25 * t;
    c.at([x, -9 + 8 * t * t], 72 - 24 * t, 0.002, 52, 0.19);
    gate(c);
  }
  model(-88, 50, 16, 0.4, brickHouse);
  // 神戸の 山
  for (const [x, y, r, h] of [
    [-108, 61, 0.19, 0.23],
    [-125, 58, 0.15, 0.17],
    [-92, 64, 0.16, 0.19],
  ] as [number, number, number, number][]) {
    c.at([x, y], 20, -0.02, 66);
    c.drum(0, 0, 0, r, h * 0.55, "#4f9440", low ? 7 : 11, r * 0.62);
    c.drum(0, h * 0.55, 0, r * 0.62, h * 0.45, "#7ab84a", low ? 7 : 11, r * 0.12);
    shadows.push([[x, y], (r * 60) / Math.cos(y * rad), r * 46, 2]);
  }
  model(-129, 26, 18, 0.49, (b) => {
    terrace(b);
    shop(b, "#407585", "#ffd7ba", "#a33139");
  });
  model(-100, -11, -28, 0.49, wheel);
  model(137, 39, 21, 0.39, (b) => {
    terrace(b);
    shop(b, "#825627", "#ffce65", "#245264");
  });
  const city: [number, number, number, number, number][] = [
    [-68, 41, 0.352, 34, 4],
    [-57, 45, 0.3, 24, 3],
    [55, 10, 0.26, -52, 2],
    [50, 20, 0.33, -29, 3],
    [-104, 44, 0.32, 19, 3],
    [-139, 9, 0.36, 18, 3],
    [76, -7, 0.327, 19, 3],
    [94, 19, 0.29, -20, 4],
    [150, -10, 0.31, -23, 3],
    [-81, 18, 0.27, 12, 3],
  ];
  for (const [i, [x, y, s, a, n]] of city.entries()) {
    // 軽い 画質では、名所で ない ビルを 少し へらす
    if (low && i % 3 === 2) continue;
    model(x, y, a, s, (b) => {
      terrace(b);
      office(b, n, ["#5783aa", "#9f5635", "#397875"][i % 3]!, 1 + (i % 3));
    });
  }
  const shops: [number, number, number, number][] = [
    [-36, 22, 0.23, 19],
    [6, -41, 0.23, 14],
    [-112, -11, 0.25, 30],
    [-91, -12, 0.29, -26],
    [-123, 26, 0.26, 25],
    [-138, -12, 0.24, 18],
    [128, 13, 0.24, 12],
    [152, 19, 0.26, 21],
    [152, 25, 0.23, -25],
    [64, -1, 0.28, -27],
    [102, 22, 0.28, -20],
    [-49, -15, 0.248, 24],
    [-66, 3, 0.28, 28],
  ];
  for (const [i, [x, y, s, a]] of shops.entries()) {
    if (low && i % 4 === 3) continue;
    model(x, y, a, s, (b) => {
      terrace(b);
      shop(
        b,
        ["#e53e24", "#ff9b28", "#1c9c93"][i % 3]!,
        i % 2 ? "#ffe2bb" : "#fff4d6",
        i % 3 ? "#386587" : "#be493c",
        i % 2 === 0,
      );
    });
  }
  const books = new Craft(night, low);
  books.at(librarySite, LIBRARY.yaw, libraryLift, LIBRARY.tilt, LIBRARY.size);
  terrace(books);
  library(books);
  shadows.push([librarySite, 7, 5, 1.6]);
  waterfront(c);
  // One boat on either side of the globe. The bow and wheelhouse follow the river tangent.
  for (const x of [16, 109]) {
    c.at([x, river(x) - 1.3], 0, 0.031, 34);
    c.m.multiply(
      new T.Matrix4().makeRotationY(Math.atan((river(x + 1) - river(x - 1)) * 0.5) + 0.1),
    );
    c.frustum(0, 0, 0, 0.296, 0.101, 0.367, 0.136, 0.046, "#174e93", 0.65, 0.049);
    c.box(0, 0.047, 0, 0.374, 0.018, 0.143, "#fffefa", 0.88, 0.053);
    c.box(-0.009, 0.085, 0, 0.223, 0.068, 0.107, "#245583", 0.79, 0.016);
    for (let i = -2; i <= 2; i++) c.box(i * 0.04, 0.085, 0, 0.006, 0.07, 0.112, "#fffce5");
    c.box(-0.009, 0.123, 0, 0.236, 0.014, 0.119, "#fffce7", 0.96, 0.023);
    c.box(0.015, 0.134, 0, 0.089, 0.014, 0.062, "#54b5f6");
    for (const k of [-1, 1])
      c.beam([-0.144, 0.002, 0.041 * k], [-0.26, 0.002, 0.081 * k], 0.01, "#e6ffff");
    shadows.push([[x, river(x)], 6, 2.45, 0.31]);
  }
  const lamps: Site[] = [
    [-32, 5],
    [-16, 8],
    [-7, 11],
    [4, 9],
    [17, 12],
    [15, -1],
    [39, -5],
    [41, -14],
    [-46, -10],
    [-36, -12],
    [-30, -14.6],
    [-9, -13.6],
    [3, -20.5],
    [16, -26],
    [35, -20],
    [-4, 27],
    [-31, 29],
    [-43, 5],
    [25, 30],
    [3, 22],
    [52, -4],
    [-56, 0],
    [-63, -21],
    [-26, -38],
    [-13, -35],
    [-88, 1],
    [-108, 6],
    [-125, 6],
    [-143, -3],
    [-163, -4],
    [169, 1],
    [159, 5],
    [125, -6],
    [99, -8],
    [80, 14],
    [110, 11],
    [141, 9],
  ];
  for (const [i, site] of lamps.entries()) {
    if (low && i % 2) continue;
    c.at(site, 0, 0.002, 50);
    c.box(0, 0.076, 0, 0.013, 0.152, 0.013, "#443442");
    c.box(0, 0.024, 0, 0.027, 0.048, 0.027, "#3a3843");
    c.frustum(0, 0.14, 0, 0.031, 0.031, 0.043, 0.043, 0.052, "!#ffd454", 1);
    c.frustum(0, 0.192, 0, 0.06, 0.06, 0.009, 0.009, 0.028, "#3c3850");
    if (!low) {
      c.box(0, 0.14, 0, 0.036, 0.009, 0.036, "#433444");
      c.box(0, 0.192, 0, 0.054, 0.01, 0.054, "#433444");
      c.box(0, 0.221, 0, 0.01, 0.013, 0.01, "!#ffc23a");
      c.pane(0, 0.166, 0.022, 0.024, 0.038, "!#fff4b8");
    }
    shadows.push([site, 1.4, 0.91, 0.65]);
  }
  // 大阪城の ほり・金の お寺の 池
  pond(c, water, [2, 42.6], 0.47, 0.44, [0.83, 0.83]);
  pond(c, water, [155, 41.5], 0.25, 0.105);
  poles(c, water, shadows);
  const foliage = orchard(c, season, shadows);
  const surface = terrain(low, night, season, shadows);
  const town = c.build();
  return {
    buildings,
    town,
    surface,
    foliage,
    books: books.build(),
    water: water.build(),
    signs: signs.build(),
  };
}
function outline(id: AreaTheme) {
  const c = new Craft(false, false);
  const { site } = districtAnchor(id);
  for (let i = 0; i < 96; i++) {
    const p = (j: number, r: number): Point => {
      const a = (j / 48) * Math.PI;
      return earth(
        [site[0] + (Math.cos(a) * r) / Math.cos(site[1] * rad), site[1] + Math.sin(a) * r],
        0.019,
      ).toArray();
    };
    c.face("#ffd43b", 1, [p(i, 9.8), p(i + 1, 9.8), p(i + 1, 10.6), p(i, 10.6)]);
    c.face("#fffce9", 1, [p(i, 9.4), p(i + 1, 9.4), p(i + 1, 9.8), p(i, 9.8)]);
  }
  return c.build();
}
export function RiverTown({
  night,
  low,
  season,
  focus,
  active,
  onSelect,
  onHover,
  onLibrary,
  still,
}: {
  /** 動きを 止める（画質「軽い」・動きを 減らす 設定）。水の きらめきも 止まる。 */
  still: boolean;
  night: boolean;
  low: boolean;
  season: Season;
  focus: AreaTheme;
  /** 画面に 出て いる エリア。ほかの 建物（ステージが まだ ない エリア）は 町の 飾りで、さわっても 何も 起きない。 */
  active: readonly AreaTheme[];
  onSelect: (id: AreaTheme) => void;
  onHover: (id: AreaTheme | null) => void;
  onLibrary: () => void;
}) {
  const { buildings, surface, town, foliage, books, water, signs } = useMemo(
    () => scenery(night, low, season),
    [night, low, season],
  );
  const time = useMemo<Clock>(() => ({ value: 0 }), []);
  useFrame(({ clock }) => {
    if (!still) time.value = clock.elapsedTime;
  });
  const look = useMemo(() => {
    const side = T.DoubleSide;
    const atlas = signAtlas();
    return {
      atlas,
      ground: sunlit(night, { map: surface }, 0.36),
      solid: sunlit(night, { vertexColors: true, side }, 0.13),
      leaf: sunlit(
        night,
        {
          map: foliage.map,
          vertexColors: true,
          side,
          color: night ? "#909adb" : "#ffffff",
          alphaTest: 0.33,
          alphaToCoverage: !low,
        },
        0.13,
      ),
      water: sunlit(night, { vertexColors: true, side }, 0.36, time),
      // 看板は 夜も 明るい まま（灯りの かわり）
      sign: new T.MeshBasicMaterial({ map: atlas, side, toneMapped: false }),
    };
  }, [night, low, surface, foliage, time]);
  useEffect(
    () => () => {
      look.atlas.dispose();
      for (const m of [look.ground, look.solid, look.leaf, look.water, look.sign]) m.dispose();
    },
    [look],
  );
  const ring = useMemo(() => outline(focus), [focus]);
  useEffect(() => () => ring.dispose(), [ring]);
  useEffect(
    () => () => {
      for (const { shape } of buildings) shape.dispose();
      surface.dispose();
      town.dispose();
      foliage.geometry.dispose();
      foliage.map.dispose();
      books.dispose();
      water.dispose();
      signs.dispose();
    },
    [buildings, surface, town, foliage, books, water, signs],
  );
  return (
    <>
      <mesh
        material={look.ground}
        onClick={(e) => e.stopPropagation()}
        onPointerOver={(e) => e.stopPropagation()}
      >
        <sphereGeometry args={[PLANET_RADIUS, low ? 44 : 100, low ? 26 : 64]} />
      </mesh>
      <mesh geometry={town} material={look.solid} raycast={() => null} />
      <mesh geometry={water} material={look.water} raycast={() => null} />
      <mesh geometry={signs} material={look.sign} raycast={() => null} />
      <mesh geometry={foliage.geometry} material={look.leaf} raycast={() => null} />
      <mesh geometry={ring} raycast={() => null}>
        <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh
        geometry={books}
        material={look.solid}
        onClick={(e) => {
          e.stopPropagation();
          onLibrary();
        }}
      />
      {buildings.map(({ id, shape }) =>
        !active.includes(id) ? (
          <mesh key={id} geometry={shape} material={look.solid} raycast={() => null} />
        ) : (
          <mesh
            key={id}
            geometry={shape}
            material={look.solid}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHover(id);
            }}
            onPointerOut={() => onHover(null)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(id);
            }}
          />
        ),
      )}
    </>
  );
}
