import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * シューティングの 3D（docs/design/36_パソコンの準備.md §7）。three.js を そのまま 使う
 * （打った 字が すぐ 光る ことを いちばんに するので、React を 通さずに 動かす）。
 *
 * 決まりは src/lib/junbi/game.ts。ここは「見た目」だけ: 岩・船・光線・くだける かけら・星。
 * low（かるい 画質・遅い PC）は 星と かけらを へらし、細かさを 1 に する。calm（動きを へらす 設定）は
 * 画面の ゆれ・流れる 星・光の 輪を 出さない。強い 点滅は どちらでも 使わない。
 */

export interface SceneRock {
  uid: number;
  at: number;
  lane: number;
  height: number;
  boss: boolean;
}

interface RockView {
  group: THREE.Group;
  body: THREE.Object3D;
  glow: THREE.Sprite;
  spin: THREE.Vector3;
  size: number;
  hue: THREE.Color;
  kick: number;
  grow: number;
}

/** 連続の 数で 光線が 太く、色が 変わる（3つの 段）。 */
const TIERS = [
  { core: 0xffffff, glow: 0x52e0ff, width: 0.1 },
  { core: 0xfff6d8, glow: 0xffc247, width: 0.17 },
  { core: 0xffffff, glow: 0xff7fc4, width: 0.26 },
] as const;
export const tierOf = (combo: number): 0 | 1 | 2 => (combo >= 8 ? 2 : combo >= 4 ? 1 : 0);

const HUES = [0x6fe3d2, 0xffb36b, 0xb79bff, 0xff94b8, 0x8fd0ff];
const FAR = -62;
const NEAR = -4.5;
const NOSE = new THREE.Vector3(0, -1.2, -1.7);

/** まるい 光の 絵（小さい canvas 1まい）。 */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,.55)");
  r.addColorStop(0.6, "rgba(255,255,255,.12)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** 光線の 絵（横 = 光線の はば。まん中が 明るく、両はしと 根元が やわらかく 消える）。 */
function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createLinearGradient(0, 0, 64, 0);
  r.addColorStop(0, "rgba(255,255,255,0)");
  r.addColorStop(0.3, "rgba(255,255,255,.35)");
  r.addColorStop(0.5, "rgba(255,255,255,1)");
  r.addColorStop(0.7, "rgba(255,255,255,.35)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = "destination-in";
  const e = g.createLinearGradient(0, 0, 0, 256);
  e.addColorStop(0, "rgba(0,0,0,0)");
  e.addColorStop(0.05, "rgba(0,0,0,1)");
  e.addColorStop(0.9, "rgba(0,0,0,1)");
  e.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = e;
  g.fillRect(0, 0, 64, 256);
  return new THREE.CanvasTexture(c);
}

/** 光の 輪の 絵。 */
function ringTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 70, 128, 128, 126);
  r.addColorStop(0, "rgba(255,255,255,0)");
  r.addColorStop(0.72, "rgba(255,255,255,.9)");
  r.addColorStop(0.82, "rgba(255,255,255,.35)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** 遠くの 空（IT QUEST の やわらかい 色。青むらさきに 青緑と 桃色の 雲）。 */
function skyTexture(detail: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = detail ? 1536 : 512;
  c.height = c.width / 2;
  const g = c.getContext("2d")!;
  const base = g.createLinearGradient(0, 0, 0, c.height);
  base.addColorStop(0, "#0b0d30");
  base.addColorStop(0.45, "#171a52");
  base.addColorStop(0.72, "#33286f");
  base.addColorStop(1, "#10113a");
  g.fillStyle = base;
  g.fillRect(0, 0, c.width, c.height);
  // 決まった 並びの 乱数（開く たびに 同じ 空）
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clouds = ["88,214,208", "255,150,190", "140,130,255", "255,206,140"];
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < (detail ? 90 : 26); i += 1) {
    const x = rnd() * c.width;
    const y = c.height * (0.5 + Math.sin((x / c.width) * 6.28 * 1.5) * 0.12 + (rnd() - 0.5) * 0.3);
    const r = (0.05 + rnd() * 0.13) * c.width;
    const col = clouds[Math.floor(rnd() * clouds.length)]!;
    for (const dx of [-c.width, 0, c.width]) {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      gr.addColorStop(0, `rgba(${col},${0.022 + rnd() * 0.04})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  const stars = detail ? 900 : 260;
  for (let i = 0; i < stars; i += 1) {
    const s = rnd() * 1.5 + 0.3;
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`;
    g.beginPath();
    g.arc(rnd() * c.width, rnd() * c.height, s * (c.width / 1536), 0, 6.3);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 遠くの 星の もよう（やわらかい しま）。 */
function planetTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  const bands = ["#3b4bb0", "#5f6ad0", "#4b9fc0", "#6f5fc8", "#8d7be0", "#4a58b8", "#3a3f98"];
  const gr = g.createLinearGradient(0, 0, 0, 256);
  bands.forEach((b, i) => gr.addColorStop(i / (bands.length - 1), b));
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const clock = () => performance.now() / 1000;

export class SpaceScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
  private rocks = new Map<number, RockView>();
  private ship = new THREE.Group();
  private flame: THREE.Sprite;
  private charge: THREE.Sprite;
  private aimLine: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Group;
  private beamT = 0;
  private beamFrom = new THREE.Vector3();
  private beamTo = new THREE.Vector3();
  private shield: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private sky: THREE.Mesh;
  private stars: THREE.Points;
  private streaks: THREE.LineSegments;
  private bits: THREE.InstancedMesh;
  private bitState: {
    p: THREE.Vector3;
    v: THREE.Vector3;
    r: THREE.Vector3;
    s: number;
    life: number;
  }[] = [];
  private bitAt = 0;
  private sparks: THREE.Points;
  private sparkState: { v: THREE.Vector3; life: number }[] = [];
  private sparkAt = 0;
  private rings: { s: THREE.Sprite; t: number; size: number }[] = [];
  private glowTex = glowTexture();
  private ringTex = ringTexture();
  private models: { s: THREE.Object3D; m: THREE.Object3D; l: THREE.Object3D } | null = null;
  private chargeTo = 0;
  private shake = 0;
  private speed = 1;
  private speedTo = 1;
  private later: { at: number; run: () => void }[] = [];
  private tmp = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private mat = new THREE.Matrix4();
  private low: boolean;
  private calm: boolean;
  /** 速さの 記録（遅ければ 自分で かるく する）。 */
  private slowFor = 0;
  private bottom = 0;
  private aimed: number | null = null;
  private dead = false;
  private title = false;
  /** 出発して からの 秒（はじめの 画面だけ。0 = まだ）。 */
  private gone = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    opts: {
      low: boolean;
      calm: boolean;
      base: string;
      onReady?: () => void;
      /** はじめの 画面（船を ななめから 大きく 見せる）。 */
      title?: boolean;
    },
  ) {
    this.title = opts.title === true;
    this.low = opts.low;
    this.calm = opts.calm;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !opts.low,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(opts.low ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.camera.position.set(0, 1.5, 8.2);
    this.camera.lookAt(0, 0.9, -20);

    this.scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x6a4fa8, 2.1));
    const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
    sun.position.set(6, 9, 8);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x6ff0e6, 1.6);
    rim.position.set(-8, 2, -12);
    this.scene.add(rim);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(180, 32, 20),
      new THREE.MeshBasicMaterial({
        map: skyTexture(!opts.low),
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.scene.add(this.sky);

    // 遠くの 星（輪の ある 大きい 星）。明るい ふちで、空の 深さを 出す
    const far = new THREE.Group();
    far.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(17, opts.low ? 24 : 48, opts.low ? 16 : 32),
        new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: 1 }),
      ),
    );
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0x6d7dff,
        opacity: 0.5,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.scale.setScalar(62);
    halo.position.z = -12;
    const band = new THREE.Mesh(
      new THREE.RingGeometry(22, 30, opts.low ? 48 : 96),
      new THREE.MeshBasicMaterial({
        color: 0xc9b8ff,
        opacity: 0.28,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    band.rotation.set(1.25, 0.25, 0);
    far.add(halo, band);
    far.position.set(44, 26, -125);
    this.scene.add(far);

    // 近くを 流れる 星
    const n = opts.low ? 130 : 420;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 2] = -Math.random() * 90 + 8;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      sg,
      new THREE.PointsMaterial({
        size: 0.13,
        map: this.glowTex,
        color: 0xe6f4ff,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
    // 連続が のびると 出る 光の すじ
    const m = opts.low ? 24 : 70;
    const lp = new Float32Array(m * 6);
    for (let i = 0; i < m; i += 1) {
      const a = Math.random() * 6.28;
      const r = 6 + Math.random() * 16;
      const z = -Math.random() * 80;
      lp.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z - 5], i * 6);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
    this.streaks = new THREE.LineSegments(
      lg,
      new THREE.LineBasicMaterial({
        color: 0xbfefff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);

    const sprite = (color: number, opacity: number) =>
      new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color,
          opacity,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
    this.flame = sprite(0x62dcff, 0.9);
    this.flame.position.set(0, -1.15, 1.5);
    this.flame.scale.setScalar(1.3);
    this.charge = sprite(0x9ff4ff, 0);
    this.charge.position.copy(NOSE);
    this.scene.add(this.ship, this.flame, this.charge);

    const tube = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    tube.translate(0, 0.5, 0);
    tube.rotateX(Math.PI / 2);
    const light = (color: number, opacity: number) =>
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
    this.aimLine = new THREE.Mesh(tube, light(0x9ff4ff, 0));
    this.scene.add(this.aimLine);
    this.beam = new THREE.Group();
    // 光線は カメラを 向く 板 3まい（はしが やわらかく 消える）
    const strip = new THREE.PlaneGeometry(1, 1);
    strip.translate(0, 0.5, 0);
    const beamTex = beamTexture();
    for (const w of [1, 2.2, 4.4]) {
      const mesh = new THREE.Mesh(strip, light(0xffffff, 0));
      mesh.material.map = beamTex;
      mesh.matrixAutoUpdate = false;
      mesh.userData.w = w;
      this.beam.add(mesh);
    }
    this.beam.visible = false;
    this.scene.add(this.beam);

    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 24, 16),
      light(0x7fe9ff, 0) as THREE.MeshBasicMaterial,
    );
    this.shield.position.set(0, -1.2, 0);
    this.scene.add(this.shield);

    const bits = opts.low ? 36 : 190;
    this.bits = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.2, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }),
      bits,
    );
    this.bits.frustumCulled = false;
    for (let i = 0; i < bits; i += 1) {
      this.bitState.push({
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        r: new THREE.Vector3(),
        s: 0,
        life: 0,
      });
      this.bits.setColorAt(i, new THREE.Color(0xffffff));
      this.bits.setMatrixAt(i, this.mat.makeScale(0, 0, 0));
    }
    this.scene.add(this.bits);

    const sp = opts.low ? 60 : 240;
    const spg = new THREE.BufferGeometry();
    spg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(sp * 3).fill(999), 3));
    spg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(sp * 3), 3));
    for (let i = 0; i < sp; i += 1) this.sparkState.push({ v: new THREE.Vector3(), life: 0 });
    this.sparks = new THREE.Points(
      spg,
      new THREE.PointsMaterial({
        size: 0.34,
        map: this.glowTex,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);

    void this.load(opts.base).then(opts.onReady, opts.onReady);
  }

  private async load(base: string): Promise<void> {
    const loader = new GLTFLoader();
    const get = async (name: string) =>
      (await loader.loadAsync(`${base}models/junbi/${name}.glb`)).scene;
    const [ship, s, m, l] = await Promise.all(["ship", "rock-s", "rock-m", "rock-l"].map(get));
    if (this.dead) return;
    /** まん中を 原点に して、大きさを 1 に そろえる。 */
    const unit = (o: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(o);
      const size = box.getSize(new THREE.Vector3());
      const mid = box.getCenter(new THREE.Vector3());
      const k = 1 / Math.max(size.x, size.y, size.z);
      o.scale.multiplyScalar(k);
      o.position.sub(mid.multiplyScalar(k));
      const g = new THREE.Group();
      g.add(o);
      return g;
    };
    const body = unit(ship!);
    body.scale.setScalar(3.6);
    body.rotation.y = Math.PI;
    this.ship.add(body);
    this.ship.position.set(0, -1.35, 0);
    this.models = { s: unit(s!), m: unit(m!), l: unit(l!) };
    // 先に 出て いた 岩に 中身を 入れる
    for (const v of this.rocks.values()) this.fillRock(v, v.size > 7);
  }

  private fillRock(v: RockView, boss: boolean): void {
    if (!this.models || v.body.children.length) return;
    const src = boss ? this.models.l : v.size > 4.2 ? this.models.m : this.models.s;
    const o = src.clone(true);
    o.traverse((x) => {
      if (!(x instanceof THREE.Mesh)) return;
      const tint = (m: THREE.Material) => {
        const c = m.clone();
        if (c instanceof THREE.MeshStandardMaterial) {
          c.color.lerp(new THREE.Color(0xd9cdf5), 0.55).lerp(v.hue, 0.22);
          c.emissive = v.hue.clone().multiplyScalar(0.1);
        }
        return c;
      };
      x.material = Array.isArray(x.material) ? x.material.map(tint) : tint(x.material);
    });
    v.body.add(o);
  }

  /** bottom = 下の キーボードで かくれる 高さ（px）。船と 岩は その 上に 入れる。 */
  resize(w: number, h: number, bottom = this.bottom): void {
    if (!w || !h) return;
    this.bottom = bottom;
    const full = Math.max(h * 0.45, h - bottom);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / full;
    // たてに 長い スマホでも、左右の 岩が 切れない
    this.camera.fov = w / full < 0.8 ? 70 : w / full < 1.3 ? 60 : 52;
    this.camera.setViewOffset(w, full, 0, 0, w, h);
    this.camera.updateProjectionMatrix();
  }

  spawn(r: SceneRock): void {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const hue = new THREE.Color(r.boss ? 0xff9a6b : HUES[r.uid % HUES.length]!);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: hue,
        opacity: 0.55,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const size = r.boss ? 9.5 : 3.9 + (r.uid % 3) * 0.55;
    glow.scale.setScalar(size * 2.1);
    glow.position.z = -size * 0.4;
    group.add(glow, body);
    body.scale.setScalar(size);
    body.rotation.set(r.uid, r.uid * 2.1, 0);
    this.scene.add(group);
    const v: RockView = {
      group,
      body,
      glow,
      spin: new THREE.Vector3(0.12 + (r.uid % 3) * 0.08, 0.2, 0.06),
      size,
      hue,
      kick: 0,
      grow: 0,
    };
    this.rocks.set(r.uid, v);
    this.fillRock(v, r.boss);
  }

  get launched(): boolean {
    return this.gone > 0;
  }

  /** 出発（船が 奥へ 飛んで いき、星が 線に なる）。 */
  launch(): void {
    if (this.gone) return;
    this.gone = 0.001;
    this.aim(null);
    this.speedTo = 2.4;
  }

  aim(uid: number | null): void {
    this.aimed = uid;
    this.chargeTo = 0;
  }

  /** 1字 打てた。ratio = 語の どこまで 打ったか（0〜1）。 */
  type(uid: number, ratio: number): void {
    const v = this.rocks.get(uid);
    this.chargeTo = ratio;
    if (!v) return;
    v.kick = 1;
    this.burst(NOSE, 3, 0x9ff4ff, 2.2);
  }

  /** 光線を うつ。とどいたら くだける。 */
  fire(uid: number, combo: number, last: boolean): void {
    const v = this.rocks.get(uid);
    if (!v) return;
    const tier = tierOf(combo);
    const look = TIERS[tier];
    this.beamFrom.copy(NOSE);
    this.beamTo.copy(v.group.position);
    this.beamT = 1;
    this.beam.visible = true;
    this.beam.children.forEach((c, i) => {
      const mesh = c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      mesh.material.color.set(i === 0 ? look.core : look.glow);
      mesh.userData.s = look.width * (mesh.userData.w as number) * (last ? 2 : 1);
    });
    this.chargeTo = 0;
    this.aimed = null;
    if (!this.calm) this.shake = Math.max(this.shake, 0.1 + tier * 0.08);
    if (last) this.speedTo = 0.22;
    this.after(last ? 0.25 : 0.09, () => this.crush(uid, tier, last));
  }

  private crush(uid: number, tier: number, last: boolean): void {
    const v = this.rocks.get(uid);
    if (!v) return;
    const p = v.group.position.clone();
    const many = last ? 3 : 1;
    this.shatter(p, v, (this.low ? 10 : 26 + tier * 10) * many);
    this.burst(p, (this.low ? 12 : 26 + tier * 14) * many, TIERS[tier]!.glow, 9 + tier * 3);
    this.burst(p, this.low ? 6 : 14, 0xffffff, 5);
    // 当たった 所の やわらかい 光（点滅は しない。1回だけ ひろがって 消える）
    this.ring(p, v.size * (last ? 3.4 : 2.1 + tier * 0.3), 0xffffff, this.glowTex);
    if (!this.calm) this.ring(p, v.size * (last ? 4 : 1.7 + tier * 0.5), TIERS[tier]!.glow);
    if (last && !this.calm) {
      this.after(0.25, () => this.ring(p, v.size * 7, 0xffd27a));
      this.shake = 0.5;
    }
    if (last) this.after(0.9, () => (this.speedTo = 1));
    this.remove(uid);
  }

  /** 船に 当たった（シールドが 光る。赤く しない）。 */
  crash(uid: number): void {
    const v = this.rocks.get(uid);
    if (v) {
      this.shatter(v.group.position, v, this.low ? 6 : 12);
      this.remove(uid);
    }
    this.shield.material.opacity = 0.5;
    if (!this.calm) this.shake = 0.25;
  }

  /** 意味が ちがった（岩は こわれず、わきを 通りすぎる）。 */
  pass(uid: number): void {
    const v = this.rocks.get(uid);
    if (!v) return;
    this.rocks.delete(uid);
    const dir = v.group.position.x >= 0 ? 1 : -1;
    const from = clock();
    const go = () => {
      const k = Math.min(1, (clock() - from) / 1.1);
      v.group.position.x += dir * 0.22;
      v.group.position.z += 0.5;
      v.body.rotation.z += 0.05;
      if (k < 1 && !this.dead) this.after(0.016, go);
      else this.drop(v);
    };
    go();
    this.chargeTo = 0;
    this.aimed = null;
    this.shield.material.opacity = 0.35;
  }

  private remove(uid: number): void {
    const v = this.rocks.get(uid);
    if (!v) return;
    this.rocks.delete(uid);
    this.drop(v);
  }

  private drop(v: RockView): void {
    this.scene.remove(v.group);
    v.glow.material.dispose();
    v.body.traverse((x) => {
      if (x instanceof THREE.Mesh)
        for (const m of Array.isArray(x.material) ? x.material : [x.material])
          (m as THREE.Material).dispose();
    });
  }

  /** 岩の 画面の 場所（px）と、その 近さ。 */
  place(uid: number, w: number, h: number): { x: number; y: number; r: number } | null {
    const v = this.rocks.get(uid);
    if (!v) return null;
    this.tmp.copy(v.group.position).project(this.camera);
    const d = this.camera.position.distanceTo(v.group.position);
    const r =
      ((v.size / 2 / d) * Math.max(h * 0.45, h - this.bottom)) /
      (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    return { x: ((this.tmp.x + 1) / 2) * w, y: ((1 - this.tmp.y) / 2) * h, r };
  }

  /** 1こま。rocks は 決まり（game.ts）の 岩。 */
  frame(dt: number, rocks: readonly SceneRock[], combo: number): void {
    if (this.dead) return;
    const now = clock();
    if (this.later.length) {
      const due = this.later.filter((x) => x.at <= now);
      this.later = this.later.filter((x) => x.at > now);
      for (const d of due) d.run();
    }
    this.speed += (this.speedTo - this.speed) * Math.min(1, dt * 8);
    const t = dt * this.speed;
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;

    for (const r of rocks) {
      const v = this.rocks.get(r.uid);
      if (!v) continue;
      const z = r.boss
        ? THREE.MathUtils.lerp(FAR, -13, Math.min(1, r.at * 1.5 + 0.35))
        : THREE.MathUtils.lerp(FAR + 32, NEAR, r.at);
      const depth = this.camera.position.z - z;
      const side = r.lane * half * depth * (this.camera.aspect < 0.8 ? 0.82 : 0.9);
      v.group.position.set(side, (r.boss ? 2.4 : 1.7) + r.height * depth * 0.14, z);
      v.grow = Math.min(1, v.grow + dt * 2.5);
      v.kick = Math.max(0, v.kick - dt * 6);
      v.group.scale.setScalar(v.grow * (1 - v.kick * 0.05));
      v.body.rotation.x += v.spin.x * t;
      v.body.rotation.y += v.spin.y * t * (r.boss ? 0.4 : 1);
      v.glow.material.opacity = this.aimed === r.uid ? 0.85 : 0.45;
    }

    // ねらいの 細い 光
    const aimed = this.aimed === null ? undefined : this.rocks.get(this.aimed);
    const am = this.aimLine.material;
    am.opacity += ((aimed ? 0.18 + this.chargeTo * 0.4 : 0) - am.opacity) * Math.min(1, dt * 14);
    if (aimed) this.stretch(this.aimLine, NOSE, aimed.group.position, 0.018 + this.chargeTo * 0.03);
    // 船に たまる 光
    const cm = this.charge.material;
    const want = this.chargeTo;
    cm.opacity += ((want > 0 ? 0.35 + want * 0.6 : 0) - cm.opacity) * Math.min(1, dt * 16);
    this.charge.scale.setScalar(0.5 + want * 2.1 + Math.sin(now * 22) * 0.06 * want);
    cm.color.set(TIERS[tierOf(combo)].glow);

    if (this.beam.visible) {
      this.beamT -= dt * (this.speedTo < 1 ? 1.1 : 3.4);
      if (this.beamT <= 0) this.beam.visible = false;
      for (const c of this.beam.children) {
        const mesh = c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        const k = Math.max(0, this.beamT);
        mesh.material.opacity =
          (mesh.userData.w === 1 ? 1 : mesh.userData.w === 2.2 ? 0.55 : 0.22) * k;
        this.face(mesh, this.beamFrom, this.beamTo, (mesh.userData.s as number) * (0.4 + k * 0.6));
      }
    }

    // 船（ねらいの 方へ 少し かたむく）
    const lean = aimed ? THREE.MathUtils.clamp(aimed.group.position.x * 0.02, -0.3, 0.3) : 0;
    this.ship.rotation.z += (-lean - this.ship.rotation.z) * Math.min(1, dt * 5);
    this.ship.rotation.y += (-lean * 0.7 - this.ship.rotation.y) * Math.min(1, dt * 5);
    if (!this.calm) this.ship.position.y = -1.35 + Math.sin(now * 1.7) * 0.06;
    this.flame.scale.setScalar(1.15 + Math.sin(now * 31) * 0.1 + Math.min(combo, 10) * 0.05);
    this.shield.material.opacity *= Math.exp(-dt * 2.6);

    // 星
    const pos = this.stars.geometry.attributes.position as THREE.BufferAttribute;
    const flow = this.calm ? 1 : 7 + Math.min(combo, 12) * 2.4;
    for (let i = 0; i < pos.count; i += 1) {
      let z = pos.getZ(i) + flow * t;
      if (z > 8) z -= 95;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    const sm = this.streaks.material as THREE.LineBasicMaterial;
    const fast = this.gone > 0 ? 0.9 : this.title ? 0.22 : 0;
    const goal = this.calm ? 0 : Math.max(fast, combo < 4 ? 0 : Math.min(0.5, (combo - 3) * 0.07));
    sm.opacity += (goal - sm.opacity) * Math.min(1, dt * 3);
    this.streaks.visible = sm.opacity > 0.01;
    if (this.streaks.visible) this.streaks.position.z = (this.streaks.position.z + 60 * t) % 40;
    if (!this.calm) this.sky.rotation.y += t * 0.006;

    this.moveBits(t);
    this.moveSparks(t);
    this.rings = this.rings.filter((r) => {
      r.t += t * 1.9;
      const k = Math.min(1, r.t);
      r.s.scale.setScalar(r.size * (0.2 + k * 0.8));
      r.s.material.opacity = (1 - k) * 0.7;
      if (k < 1) return true;
      this.scene.remove(r.s);
      r.s.material.dispose();
      return false;
    });

    this.shake = Math.max(0, this.shake - dt * 0.9);
    const s = this.shake * 0.28;
    if (this.title) this.pose(now, dt);
    else this.camera.position.set(Math.sin(now * 61) * s, 1.5 + Math.cos(now * 53) * s, 8.2);

    this.watch(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** はじめの 画面の カメラと 船。横長では 右に、たて長では まん中に 船を 大きく 見せる。 */
  private pose(now: number, dt: number): void {
    const tall = this.camera.aspect < 1;
    const sway = this.calm ? 0 : Math.sin(now * 0.4);
    this.camera.position.set(-3.4 + sway * 0.5, tall ? 0.9 : 0.1 + sway * 0.15, tall ? 7.4 : 5.5);
    this.camera.lookAt(tall ? 0.1 : -2.45, tall ? -2.3 : -1.75, -4);
    if (this.gone) this.gone += dt;
    const away = this.gone ** 3 * 90;
    this.ship.position.z = -away;
    this.flame.position.z = 1.5 - away;
    this.flame.scale.multiplyScalar(1 + this.gone * 2.5);
    if (this.gone) this.charge.material.opacity = this.aimLine.material.opacity = 0;
    if (!this.calm) this.ship.rotation.z += Math.sin(now * 0.8) * 0.004;
  }

  /** 遅い 状態が 2秒 続いたら、細かさを 下げる。 */
  private watch(dt: number): void {
    if (this.low) return;
    this.slowFor = dt > 1 / 32 ? this.slowFor + dt : Math.max(0, this.slowFor - dt);
    if (this.slowFor < 2) return;
    this.low = true;
    this.renderer.setPixelRatio(1);
    this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
  }

  private stretch(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, w: number): void {
    mesh.position.copy(a);
    mesh.lookAt(b);
    mesh.scale.set(w, w, a.distanceTo(b));
  }

  /** 板を a から b へ のばして、はばの 向きを カメラに 合わせる。 */
  private face(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, w: number): void {
    const dir = new THREE.Vector3().subVectors(b, a);
    const side = new THREE.Vector3()
      .subVectors(this.camera.position, a)
      .cross(dir)
      .normalize()
      .multiplyScalar(-w * 5);
    const normal = new THREE.Vector3().crossVectors(side, dir).normalize();
    mesh.matrix.makeBasis(side, dir, normal).setPosition(a);
  }

  private after(sec: number, run: () => void): void {
    this.later.push({ at: clock() + sec, run });
  }

  private ring(p: THREE.Vector3, size: number, color: number, map = this.ringTex): void {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        color,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.position.copy(p);
    this.scene.add(s);
    this.rings.push({ s, t: 0, size });
  }

  private shatter(p: THREE.Vector3, v: RockView, n: number): void {
    const col = new THREE.Color(0xcfc3ee).lerp(v.hue, 0.35);
    for (let i = 0; i < n; i += 1) {
      const at = this.bitAt++ % this.bitState.length;
      const b = this.bitState[at]!;
      b.v.randomDirection();
      b.p.copy(p).addScaledVector(b.v, v.size * 0.25);
      b.v.multiplyScalar(3 + Math.random() * 7);
      b.v.z += 3;
      b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.s = (0.5 + Math.random() * 1.5) * Math.min(2.6, v.size * 0.34);
      b.life = 1;
      this.bits.setColorAt(at, col);
    }
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  private moveBits(t: number): void {
    this.bitState.forEach((b, i) => {
      if (b.life <= 0) return;
      b.life -= t * 0.75;
      b.p.addScaledVector(b.v, t);
      const k = Math.max(0, b.life) * b.s;
      this.quat.setFromEuler(new THREE.Euler(b.r.x * b.life * 2, b.r.y * b.life * 2, b.r.z));
      this.mat.compose(b.p, this.quat, this.tmp.setScalar(k));
      this.bits.setMatrixAt(i, this.mat);
      this.bits.instanceMatrix.needsUpdate = true;
    });
  }

  private burst(p: THREE.Vector3, n: number, color: number, power: number): void {
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i += 1) {
      const at = this.sparkAt++ % this.sparkState.length;
      const s = this.sparkState[at]!;
      s.v.randomDirection().multiplyScalar(power * (0.3 + Math.random() * 0.9));
      s.life = 1;
      pos.setXYZ(at, p.x, p.y, p.z);
      col.setXYZ(at, c.r, c.g, c.b);
    }
  }

  private moveSparks(t: number): void {
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    this.sparkState.forEach((s, i) => {
      if (s.life <= 0) return;
      s.life -= t * 1.5;
      if (s.life <= 0) {
        pos.setXYZ(i, 999, 999, 999);
        return;
      }
      s.v.multiplyScalar(Math.exp(-t * 1.8));
      pos.setXYZ(i, pos.getX(i) + s.v.x * t, pos.getY(i) + s.v.y * t, pos.getZ(i) + s.v.z * t);
      const f = Math.exp(-t * 1.6);
      col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f);
    });
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  dispose(): void {
    this.dead = true;
    this.scene.traverse((x) => {
      const o = x as THREE.Mesh;
      o.geometry?.dispose?.();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        (m as THREE.MeshBasicMaterial).map?.dispose?.();
        m.dispose();
      }
    });
    this.renderer.dispose();
  }
}
