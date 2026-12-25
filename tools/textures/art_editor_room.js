/* global Image, ImageData, document */
/**
 * 着がえの 画面の 部屋（会社の 更衣室。public/img/ui/changing-room.webp）の 形と あかり。
 * art_editor.mjs が ブラウザーで 開いて、あかりの 位置を 少しずつ 変えて 何回も 描き、平均する（やわらかい かげに なる）。
 * カメラは 着がえの 画面の 3D（src/ui/avatar/stage-view.ts の ROOM）と 同じ。鏡の 中は すきとおる。
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const VIEW = { w: 1920, h: 800, cx: 0.2375, fov: 24, y: 0.9, look: 0.555, d: 4.35 };

const scene = new THREE.Scene();
const WALL = -0.86;

// ── 材質（灰色の 模様の 絵 public/img/tex/surf を 色に かける） ──
const maps = {};
async function grain(name, strength) {
  const img = new Image();
  img.src = `/public/img/tex/surf/${name}.webp`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0, 512, 512);
  const d = g.getImageData(0, 0, 512, 512);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 226 + (d.data[i] - 128) * strength;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
  }
  g.putImageData(d, 0, 0);
  return c;
}
function mat(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.78, metalness: 0 });
  if (o.map) {
    const t = new THREE.CanvasTexture(maps[o.map]);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...(o.rep ?? [1, 1]));
    if (o.rot) t.rotation = o.rot;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    m.map = t;
    m.color.multiplyScalar(1.28);
  }
  return m;
}
const add = (geo, m, p = [0, 0, 0], r = [0, 0, 0], parent = scene) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.rotation.set(...r);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
};
const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2, h / 2, d / 2));
const ball = (r) => new THREE.SphereGeometry(r, 40, 28);
const pill = (r, l) => new THREE.CapsuleGeometry(r, l, 12, 28);
const roundRect = (w, h, r, S = THREE.Shape) => {
  const s = new S();
  const [x, y] = [-w / 2, -h / 2];
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
};
const puff = (shape, depth, bevel) =>
  new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 8,
    curveSegments: 40,
  });
/** なめらかな 線で かこんだ 形（点は 左半分だけ。右は 鏡うつし）。 */
const cloth = (half) => {
  const pts = [...half, ...[...half].reverse().map(([x, y]) => [-x, y])];
  const c = new THREE.CatmullRomCurve3(
    pts.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "catmullrom",
    0.28,
  );
  return new THREE.Shape(c.getPoints(140).map((p) => new THREE.Vector2(p.x, p.y)));
};

function room() {
  // ゆか（板を 1まいずつ。色を 少しずつ 変える）
  const tones = ["#ecc08a", "#f0c894", "#e7b87f", "#f3ce9d", "#eabd88"];
  add(new THREE.PlaneGeometry(14, 8), mat("#c98f58"), [2, -0.02, 1], [-Math.PI / 2, 0, 0]);
  let n = 0;
  for (let x = -2.2; x < 7; x += 0.2)
    for (let z = WALL - 1.2 + ((n * 0.37) % 0.9); z < 2.6; z += 1.1) {
      const t = tones[(n * 7 + Math.floor(z * 5) + 20) % 5];
      const m = mat(t, { map: "wood", rep: [0.12, 0.9], rough: 0.55 });
      m.map.offset.set(((n * 31) % 17) / 17, ((n * 13) % 11) / 11);
      add(rbox(0.196, 0.03, 1.096, 0.006), m, [x, -0.015, z + 0.55]);
      n += 1;
    }
  // かべ紙（うすい 水玉）と、下の 板ばり
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#fdeccf";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#fff8e8";
  for (const [x, y] of [
    [64, 64],
    [192, 192],
  ]) {
    for (let k = 0; k < 4; k += 1) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 12, 8, a, 0, 7);
      g.fill();
    }
  }
  g.fillStyle = "#f8dfb8";
  for (const [x, y] of [
    [192, 64],
    [64, 192],
  ]) {
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fill();
  }
  const paper = new THREE.CanvasTexture(c);
  paper.wrapS = paper.wrapT = THREE.RepeatWrapping;
  paper.repeat.set(62, 16);
  paper.colorSpace = THREE.SRGBColorSpace;
  paper.anisotropy = 8;
  add(
    new THREE.PlaneGeometry(12, 3.1),
    new THREE.MeshStandardMaterial({ map: paper, roughness: 0.95 }),
    [3, 1.5, WALL],
  );
  const board = mat("#fff3dc", { rough: 0.7 });
  for (let x = -2.4; x < 7; x += 0.17)
    add(rbox(0.164, 0.62, 0.03, 0.014), board, [x, 0.36, WALL + 0.012]);
  add(rbox(10, 0.05, 0.075, 0.02), mat("#d49a60", { map: "wood", rep: [6, 0.1], rot: 0 }), [
    2.6,
    0.69,
    WALL + 0.03,
  ]);
  add(rbox(10, 0.1, 0.05, 0.02), mat("#fffaf0"), [2.6, 0.05, WALL + 0.035]);
}

function mirror() {
  const [w, h, y] = [0.84, 1.25, 0.765];
  const z = WALL + 0.2;
  const g = new THREE.Group();
  g.position.set(0, y, z);
  scene.add(g);
  const frame = roundRect(w + 0.13, h + 0.13, 0.29);
  frame.holes.push(roundRect(w, h, 0.225, THREE.Path));
  const wood = mat("#edb272", { map: "wood", rep: [1.6, 1.6], rough: 0.45 });
  add(puff(frame, 0.05, 0.026), wood, [0, 0, 0], [0, 0, 0], g);
  // 内がわの 細い ふち（クリーム）
  const inner = roundRect(w + 0.02, h + 0.02, 0.235);
  inner.holes.push(roundRect(w - 0.034, h - 0.034, 0.21, THREE.Path));
  add(puff(inner, 0.02, 0.008), mat("#fff1d2", { rough: 0.5 }), [0, 0, 0.035], [0, 0, 0], g);
  add(
    puff(roundRect(w + 0.1, h + 0.1, 0.27), 0.02, 0.01),
    mat("#b97c45"),
    [0, 0, -0.045],
    [0, 0, 0],
    g,
  );
  // 鏡の 中（すきとおらせる）
  const hole = new THREE.Mesh(
    new THREE.ShapeGeometry(roundRect(w, h, 0.225), 40),
    new THREE.MeshBasicMaterial({
      color: 0,
      transparent: true,
      opacity: 0,
      blending: THREE.NoBlending,
    }),
  );
  hole.position.z = 0.03;
  g.add(hole);
  // 足（たての 棒と 台）
  const leg = mat("#c98a4e", { map: "wood", rep: [0.2, 1] });
  for (const s of [-1, 1]) {
    add(pill(0.026, 0.82), leg, [s * 0.55, 0.45, z - 0.01]);
    add(ball(0.042), leg, [s * 0.55, 0.9, z - 0.01]);
    add(rbox(0.075, 0.06, 0.42, 0.028), leg, [s * 0.55, 0.034, z + 0.02]);
  }
  // 電きゅう
  const lamp = new THREE.MeshStandardMaterial({
    color: "#fff6da",
    emissive: "#ffe9b0",
    emissiveIntensity: 0.62,
  });
  const cap = mat("#fff1d2", { rough: 0.4 });
  for (const s of [-1, 1])
    for (const dy of [-0.27, 0.02, 0.31]) {
      add(
        new THREE.CylinderGeometry(0.03, 0.036, 0.022, 32),
        cap,
        [s * 0.452, dy, 0.083],
        [Math.PI / 2, 0, 0],
        g,
      );
      add(ball(0.031), lamp, [s * 0.452, dy, 0.112], [0, 0, 0], g).castShadow = false;
    }
}

function pot(x, y, z, k, color) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(k);
  scene.add(g);
  add(
    new THREE.CylinderGeometry(0.075, 0.056, 0.11, 40),
    mat(color, { rough: 0.6 }),
    [0, 0.055, 0],
    [0, 0, 0],
    g,
  );
  add(
    new THREE.TorusGeometry(0.074, 0.014, 14, 40),
    mat(color, { rough: 0.6 }),
    [0, 0.108, 0],
    [Math.PI / 2, 0, 0],
    g,
  );
  const greens = ["#6fb765", "#86c878", "#5ca35e"];
  for (let i = 0; i < 11; i += 1) {
    const a = i * 2.4;
    const up = 0.62 - (i / 11) * 0.95;
    const s = 0.13 + (i % 3) * 0.018;
    const leaf = add(
      ball(1),
      mat(greens[i % 3], { rough: 0.6 }),
      [Math.cos(a) * 0.06, 0.17 + (11 - i) * 0.008, Math.sin(a) * 0.06],
      [0, 0, 0],
      g,
    );
    leaf.scale.set(s * 0.36, s, s * 0.12);
    leaf.rotation.set(0, -a + Math.PI / 2, 0);
    leaf.rotateX(1.25 - up);
    leaf.translateY(s * 0.7);
  }
}

function lockers() {
  const z = WALL + 0.2;
  const body = mat("#6cc3b6", { rough: 0.5 });
  const door = mat("#96dccf", { rough: 0.45 });
  const plate = mat("#fff6e0");
  const slit = mat("#4c9f95");
  add(rbox(1.44, 1.2, 0.36, 0.04), body, [-1.42, 0.62, z]);
  for (let i = 0; i < 4; i += 1) {
    const x = -0.88 - i * 0.355;
    add(rbox(0.32, 1.1, 0.03, 0.03), door, [x, 0.62, z + 0.185]);
    for (let k = 0; k < 3; k += 1)
      add(pill(0.0065, 0.12), slit, [x, 1.07 - k * 0.036, z + 0.2], [0, 0, Math.PI / 2]);
    add(rbox(0.13, 0.06, 0.012, 0.012), plate, [x, 0.9, z + 0.203]);
    add(pill(0.012, 0.09), plate, [x + 0.105, 0.6, z + 0.214]);
  }
  add(rbox(1.42, 0.05, 0.3, 0.02), mat("#4c9f95"), [-1.42, 0.03, z + 0.01]);
  // 上の 小物: はこ・はち植え・おり たたんだ タオル
  pot(-0.83, 1.22, z + 0.04, 1.05, "#f08a6c");
  add(rbox(0.34, 0.19, 0.24, 0.03), mat("#e9c08a", { map: "wood", rep: [0.6, 0.3], rough: 0.7 }), [
    -1.16,
    1.315,
    z,
  ]);
  add(rbox(0.36, 0.05, 0.26, 0.024), mat("#f6d7a6"), [-1.16, 1.42, z]);
  add(rbox(0.08, 0.05, 0.012, 0.01), plate, [-1.16, 1.33, z + 0.122]);
  ["#ffffff", "#ffd0c2", "#fff0b8"].forEach((c, i) =>
    add(rbox(0.3 - i * 0.012, 0.062, 0.22, 0.03), mat(c, { rough: 0.95 }), [
      -1.53,
      1.252 + i * 0.06,
      z,
    ]),
  );
}

const JACKET = [
  [-0.045, 0.02],
  [-0.12, -0.012],
  [-0.178, -0.05],
  [-0.2, -0.13],
  [-0.222, -0.36],
  [-0.172, -0.372],
  [-0.148, -0.21],
  [-0.146, -0.5],
  [-0.06, -0.512],
];
const SHORT = [
  [-0.05, 0.02],
  [-0.12, -0.01],
  [-0.186, -0.056],
  [-0.226, -0.16],
  [-0.166, -0.186],
  [-0.146, -0.14],
  [-0.146, -0.42],
  [-0.06, -0.428],
];
const DRESS = [
  [-0.04, 0.01],
  [-0.09, -0.006],
  [-0.1, -0.1],
  [-0.1, -0.2],
  [-0.19, -0.52],
  [-0.08, -0.54],
];

function rail() {
  const wood = mat("#cf9156", { map: "wood", rep: [0.3, 1.2], rough: 0.55 });
  const z = WALL + 0.36;
  const [x0, x1, top] = [0.8, 2.62, 1.36];
  for (const x of [x0, x1]) {
    add(pill(0.026, top - 0.06), wood, [x, top / 2, z]);
    add(rbox(0.07, 0.055, 0.46, 0.026), wood, [x, 0.06, z]);
    for (const s of [-1, 1]) add(ball(0.032), mat("#fff1d2"), [x, 0.03, z + s * 0.19]);
    add(ball(0.038), wood, [x, top + 0.01, z]);
  }
  add(pill(0.021, x1 - x0), wood, [(x0 + x1) / 2, top - 0.03, z], [0, 0, Math.PI / 2]);
  add(rbox(x1 - x0, 0.035, 0.34, 0.016), wood, [(x0 + x1) / 2, 0.2, z]);
  const hook = mat("#b9a48f", { rough: 0.4 });
  const hang = (x, color, half, o = {}) => {
    const g = new THREE.Group();
    g.position.set(x, top - 0.13, z);
    g.rotation.y = o.yaw ?? 0.5;
    scene.add(g);
    add(
      new THREE.TorusGeometry(0.026, 0.0055, 10, 28, Math.PI * 1.35),
      hook,
      [0, 0.088, 0],
      [0, 0, -0.35],
      g,
    );
    add(pill(0.0055, 0.045), hook, [0, 0.045, 0], [0, 0, 0], g);
    const m = mat(color, { map: "fabric", rep: [5, 5], rough: 0.95 });
    add(puff(cloth(half), 0.03, 0.022), m, [0, 0, -0.015], [0, 0, 0], g);
    o.more?.(g, m);
    return g;
  };
  // はしの 紺の スーツ（白い シャツと 朱色の ネクタイ）
  hang(1.0, "#3f5b92", JACKET, {
    yaw: 0.22,
    more: (g) => {
      const tri = (pts, c, dz) => {
        const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        add(puff(s, 0.002, 0.004), mat(c, { rough: 0.9 }), [0, 0, dz], [0, 0, 0], g);
      };
      tri(
        [
          [-0.05, 0.022],
          [0.05, 0.022],
          [0.0, -0.2],
        ],
        "#fffdf6",
        0.038,
      );
      tri(
        [
          [-0.013, 0.004],
          [0.013, 0.004],
          [0.02, -0.11],
          [0, -0.135],
          [-0.02, -0.11],
        ],
        "#e2604f",
        0.045,
      );
      tri(
        [
          [-0.06, 0.02],
          [-0.03, 0.03],
          [0.002, -0.2],
          [-0.05, -0.1],
          [-0.078, -0.07],
        ],
        "#4c6aa6",
        0.046,
      );
      tri(
        [
          [0.06, 0.02],
          [0.03, 0.03],
          [-0.002, -0.2],
          [0.05, -0.1],
          [0.078, -0.07],
        ],
        "#4c6aa6",
        0.046,
      );
      for (const y of [-0.25, -0.33])
        add(ball(0.0095), mat("#27396a"), [0.012, y, 0.046], [0, 0, 0], g);
      add(rbox(0.06, 0.012, 0.008, 0.004), mat("#fffdf6"), [0.082, -0.15, 0.044], [0, 0, -0.06], g);
    },
  });
  hang(1.2, "#f3c152", JACKET, {
    more: (g) => {
      for (const y of [-0.1, -0.2, -0.3, -0.4])
        add(ball(0.011), mat("#fff6e0"), [0.004, y, 0.044], [0, 0, 0], g);
    },
  });
  hang(1.38, "#fffaf0", JACKET);
  hang(1.56, "#ee8a74", DRESS);
  hang(1.74, "#8fcf9f", SHORT);
  hang(1.92, "#7eb6e4", JACKET);
  hang(2.1, "#f7d9e2", DRESS);
  hang(2.28, "#b79ad6", SHORT);
  hang(2.44, "#e6a45c", JACKET);
  // くつ
  const shoe = (x, zz, c, sole, yaw = 0) => {
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(x + s * 0.05, 0.217, zz);
      g.rotation.y = yaw;
      scene.add(g);
      add(ball(1), mat(c, { rough: 0.45 }), [0, 0.036, 0.03], [0, 0, 0], g).scale.set(
        0.043,
        0.038,
        0.075,
      );
      add(ball(1), mat(c, { rough: 0.45 }), [0, 0.05, -0.028], [0, 0, 0], g).scale.set(
        0.038,
        0.05,
        0.045,
      );
      add(ball(1), mat("#5a4132"), [0, 0.085, -0.03], [0, 0, 0], g).scale.set(0.024, 0.02, 0.03);
      add(rbox(0.088, 0.02, 0.155, 0.01), mat(sole), [0, 0.01, 0.01], [0, 0, 0], g);
    }
  };
  shoe(0.97, z + 0.02, "#8a5534", "#5f3b26", 0.1);
  shoe(1.24, z + 0.02, "#fffdf6", "#7fc8b8", 0.1);
  shoe(1.52, z + 0.02, "#e2604f", "#fffdf6", 0.1);
  shoe(1.8, z + 0.02, "#4f79b8", "#fffdf6", 0.1);
  shoe(2.1, z + 0.02, "#f3c152", "#fffdf6", 0.1);
}

function wall2() {
  // 窓（右の おく。大きい 画面で 見える）
  const x = 3.55;
  const pane = new THREE.MeshBasicMaterial({ color: "#d9f1fb" });
  add(new THREE.PlaneGeometry(1.0, 1.1), pane, [x, 1.25, WALL + 0.01]).castShadow = false;
  const f = roundRect(1.16, 1.26, 0.09);
  f.holes.push(roundRect(1.0, 1.1, 0.05, THREE.Path));
  const white = mat("#fffaf0", { rough: 0.6 });
  add(puff(f, 0.04, 0.014), white, [x, 1.25, WALL + 0.01]);
  add(rbox(0.05, 1.1, 0.03, 0.01), white, [x, 1.25, WALL + 0.03]);
  add(rbox(1.3, 0.05, 0.16, 0.02), white, [x, 0.62, WALL + 0.07]);
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k += 1)
      add(pill(0.05, 1.2), mat("#f8c9b4", { rough: 0.95 }), [
        x + s * (0.72 - k * 0.075),
        1.22,
        WALL + 0.1,
      ]);
  add(pill(0.018, 1.7), mat("#cf9156"), [x, 1.93, WALL + 0.12], [0, 0, Math.PI / 2]);
  pot(3.3, 0.645, WALL + 0.09, 0.9, "#fff1d2");
  // 長い いす
  add(
    rbox(1.1, 0.09, 0.36, 0.04),
    mat("#f0a18c", { map: "fabric", rep: [4, 2], rough: 0.95 }),
    [3.5, 0.34, -0.3],
  );
  for (const s of [-1, 1]) add(pill(0.03, 0.24), mat("#cf9156"), [3.5 + s * 0.46, 0.15, -0.3]);
}

/** ゆかの しき物（人の 立つ 台の 下）。 */
function rug() {
  const y = 0.004;
  const disc = (r, h, c, o = {}) =>
    add(new THREE.CylinderGeometry(r, r + 0.004, h, 96), mat(c, { rough: 0.98, ...o }), [
      0,
      y + h / 2,
      0.02,
    ]);
  disc(0.86, 0.012, "#8fd0c0", { map: "carpet", rep: [3, 3] });
  disc(0.8, 0.016, "#fff3da", { map: "carpet", rep: [3, 3] });
  disc(0.73, 0.018, "#a9dccc", { map: "carpet", rep: [3, 3] });
}

export async function render(samples) {
  const list = [
    ["wood", 0.62],
    ["fabric", 0.5],
    ["carpet", 0.5],
  ];
  for (const [n, k] of list) maps[n] = await grain(n, k);
  room();
  mirror();
  lockers();
  rail();
  wall2();
  rug();
  const { w, h, cx, fov, y, look, d } = VIEW;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
  r.setSize(w, h, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.setClearColor(0, 0);
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 40);
  cam.position.set(0, y, d);
  cam.lookAt(0, look, 0);
  // 鏡の まん中が 絵の 左から cx の 所に 来る ように ずらす
  const full = 4 * h;
  const type = {
    type: THREE.FloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  };
  const one = new THREE.WebGLRenderTarget(w, h, { ...type, type: THREE.HalfFloatType });
  const sum = new THREE.WebGLRenderTarget(w, h, type);
  const copy = new THREE.ShaderMaterial({
    uniforms: { t: { value: one.texture }, k: { value: 1 / samples } },
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader:
      "varying vec2 u; uniform sampler2D t; uniform float k; void main(){ gl_FragColor=texture2D(t,u)*k; }",
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy);
  quad.frustumCulled = false;
  const flat = new THREE.Scene().add(quad);
  const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.HemisphereLight("#fff8ee", "#f7d6ae", 1.25));
  const sun = new THREE.DirectionalLight("#ffffff", 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {
    left: -2.6,
    right: 4.6,
    top: 3,
    bottom: -2.4,
    near: 0.5,
    far: 14,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.012;
  sun.target.position.set(0.9, 0.5, -0.4);
  scene.add(sun, sun.target);
  const hal = (i, b) => {
    let f = 1,
      v = 0;
    for (let k = i + 1; k > 0; k = Math.floor(k / b)) v += (f /= b) * (k % b);
    return v;
  };
  r.autoClear = false;
  r.setRenderTarget(sum);
  r.clear();
  for (let i = 0; i < samples; i += 1) {
    const [a, b, c1, c2] = [hal(i, 2), hal(i, 3), hal(i, 5), hal(i, 7)];
    const jx = hal(i, 11) - 0.5;
    const jy = hal(i, 13) - 0.5;
    cam.aspect = 4;
    cam.setViewOffset(full * 4, full, full * 2 - cx * w + jx, full / 2 - h / 2 + jy, w, h);
    cam.fov = (2 * Math.atan(4 * Math.tan((fov * Math.PI) / 360)) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    if (i % 2) {
      // 大きい 窓からの あかり（左の 手前の 上）
      sun.position.set(-1.9 + (a - 0.5) * 1.5, 3.7 + (b - 0.5) * 1.1, 4 + (c1 - 0.5));
      sun.color.set("#fff3dc");
      sun.intensity = 4.3;
    } else {
      // 部屋 全体の やわらかい あかり（すみが 少し 暗く なる）
      const t = a * Math.PI * 2;
      const e = Math.acos(1 - b * 0.86);
      sun.position.set(
        0.9 + Math.cos(t) * Math.sin(e) * 6,
        0.5 + Math.cos(e) * 6,
        -0.4 + Math.abs(Math.sin(t) * Math.sin(e)) * 6 + 0.2,
      );
      sun.color.set("#fffaf2");
      sun.intensity = 2.5 + c2 * 0.01;
    }
    r.setRenderTarget(one);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(sum);
    r.render(flat, lens);
    if (i % 8 === 7) await new Promise((ok) => setTimeout(ok, 0));
  }
  const px = new Float32Array(w * h * 4);
  r.readRenderTargetPixels(sum, 0, 0, w, h, px);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j += 1)
    for (let i = 0; i < w; i += 1) {
      const p = ((h - 1 - j) * w + i) * 4;
      const q = (j * w + i) * 4;
      const al = Math.min(1, px[p + 3]);
      for (let k = 0; k < 3; k += 1) {
        const v = al > 0.002 ? px[p + k] / al : 1;
        // 明るい 所を つぶさない
        const s = Math.pow(v, 1 / 2.2);
        const e = s > 0.82 ? 0.82 + (1 - Math.exp(-(s - 0.82) / 0.2)) * 0.18 : s;
        out[q + k] = e * 255;
      }
      out[q + 3] = al * 255;
    }
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  cv.getContext("2d").putImageData(new ImageData(out, w, h), 0, 0);
  return cv.toDataURL("image/png");
}
