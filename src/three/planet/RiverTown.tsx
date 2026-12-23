import { useEffect, useMemo } from "react";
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
  tower,
  pagoda,
  station,
  library,
} from "./facades";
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
  model(2, 42, -24, 0.58, keep);
  model(4, 16, -14, 0.363, station);
  model(-51, 18, 55, 0.485, wheel);
  model(33, 25, -36, 0.55, tower);
  model(125, 21, -19, 0.45, (b) => {
    terrace(b);
    pagoda(b, 5);
  });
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
    [-50, 41, 0.35, 24, 3],
    [-43, 31, 0.28, 23, 2],
    [51, 34, 0.328, -26, 3],
    [55, 10, 0.26, -52, 2],
    [50, 20, 0.33, -29, 3],
    [-15, -29, 0.296, 31, 1],
    [23, -40, 0.325, -51, 2],
    [-104, 44, 0.32, 19, 3],
    [-139, 9, 0.36, 18, 3],
    [76, -7, 0.327, 19, 3],
    [94, 19, 0.29, -20, 4],
    [150, -10, 0.31, -23, 3],
    [-81, 18, 0.27, 12, 3],
  ];
  for (const [i, [x, y, s, a, n]] of city.entries())
    model(x, y, a, s, (b) => {
      terrace(b);
      office(b, n, ["#5783aa", "#9f5635", "#397875"][i % 3]!, 1 + (i % 3));
    });
  const shops: [number, number, number, number][] = [
    [-34, -27, 0.34, 42],
    [-38, 24, 0.23, 19],
    [9, -41, 0.242, 24],
    [39, -41, 0.229, -42],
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
    [-2, -31, 0.238, 9],
  ];
  for (const [i, [x, y, s, a]] of shops.entries())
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
  // Original running silhouette on a cobalt shop sign, not the photographed advertisement.
  model(-25, -26, 22, 0.31, (b) => {
    b.box(0, 0.49, 0, 0.622, 1.01, 0.11, "#fb5032");
    b.pane(0, 0.498, 0.06, 0.549, 0.946, "#135999");
    const circle = (x: number, y: number, z: number, r: number, ink: string) => {
      b.face(
        ink,
        1,
        Array.from({ length: 12 }, (_, i): Point => [
          x + r * Math.cos((i * Math.PI) / 6),
          y + r * Math.sin((i * Math.PI) / 6),
          z,
        ]),
      );
    };
    circle(0, 0.544, 0.064, 0.214, "#ff8c24");
    circle(0.022, 0.797, 0.069, 0.072, "#fff4da");
    b.pane(0, 0.094, 0.068, 0.422, 0.017, "!#72ecfa");
    const line = (a: Site, d: Site) => b.beam([...a, 0.082], [...d, 0.082], 0.054, "#ffffff");
    line([0.003, 0.693], [-0.075, 0.426]);
    line([-0.205, 0.625], [-0.02, 0.676]);
    line([-0.021, 0.676], [0.178, 0.525]);
    line([0.178, 0.525], [0.245, 0.663]);
    line([-0.075, 0.426], [0.138, 0.426]);
    line([0.138, 0.426], [0.188, 0.219]);
    line([-0.075, 0.426], [-0.201, 0.147]);
  });
  const books = new Craft(night, low);
  books.at(librarySite, LIBRARY.yaw, libraryLift, LIBRARY.tilt, LIBRARY.size);
  terrace(books);
  library(books);
  shadows.push([librarySite, 7, 5, 1.6]);
  waterfront(c);
  // One boat on either side of the globe. The bow and wheelhouse follow the river tangent.
  for (const x of [-15, 109]) {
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
    [-32, -19],
    [-24, -17],
    [-8, -16],
    [1, -21],
    [10, -22],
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
  for (const site of lamps) {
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
  // A small, warm station canopy supports the observation platform.
  model(33, 25, -36, 0.55, (base) => {
    terrace(base, 0.74, 0.55);
    base.box(0, 0.066, 0, 0.287, 0.134, 0.178, "#b76439");
    base.pane(0, 0.077, 0.091, 0.16, 0.123, "!#ffd361");
  });
  const foliage = orchard(c, season, shadows);
  const surface = terrain(low, night, season, shadows);
  const town = c.build();
  return { buildings, town, surface, foliage, books: books.build() };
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
}: {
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
  const { buildings, surface, town, foliage, books } = useMemo(
    () => scenery(night, low, season),
    [night, low, season],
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
    },
    [buildings, surface, town, foliage, books],
  );
  return (
    <>
      <mesh onClick={(e) => e.stopPropagation()} onPointerOver={(e) => e.stopPropagation()}>
        <sphereGeometry args={[PLANET_RADIUS, low ? 56 : 100, low ? 36 : 64]} />
        <meshBasicMaterial map={surface} toneMapped={false} />
      </mesh>
      <mesh geometry={town} raycast={() => null}>
        <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh geometry={foliage.geometry} raycast={() => null}>
        <meshBasicMaterial
          map={foliage.map}
          vertexColors
          side={T.DoubleSide}
          color={night ? "#909adb" : "#ffffff"}
          alphaTest={0.33}
          alphaToCoverage={!low}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={ring} raycast={() => null}>
        <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh
        geometry={books}
        onClick={(e) => {
          e.stopPropagation();
          onLibrary();
        }}
      >
        <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
      </mesh>
      {buildings.map(({ id, shape }) =>
        !active.includes(id) ? (
          <mesh key={id} geometry={shape} raycast={() => null}>
            <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
          </mesh>
        ) : (
          <mesh
            key={id}
            geometry={shape}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHover(id);
            }}
            onPointerOut={() => onHover(null)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(id);
            }}
          >
            <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
          </mesh>
        ),
      )}
    </>
  );
}
