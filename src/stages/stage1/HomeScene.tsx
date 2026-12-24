import { useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/audio";
import { placePlayer, player } from "@/three/player";
import { onFx } from "@/stages/events";
import { probes, usePlay } from "@/stages/play-store";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { addWorldBoxUv, texturedFlatMaterial } from "@/factory/surface-textures";
import { JpProp } from "@/factory/jp-props";
import { Prop } from "@/factory/props";
import { HomeOutside } from "@/factory/town-backdrop";
import { LaptopScreen } from "@/factory/small-parts";
import { drawWindowTrees } from "@/factory/season-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { ContactShadow, SunbeamPatch, WallAoStrip, WoodFloor } from "@/factory/wood-texture";
import { dateOfDay, gameDate, HIRE_DAY, sceneSeason } from "@/lib/season";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { Poster } from "@/factory/subway-parts";
import { HomeUmbrellaStand } from "@/factory/rain-parts";
import { EmsHomeExtras } from "@/stages/life/EmsHome";
import { SONAE_ANCHORS, SONAE_SHOTS, SonaeHome } from "@/stages/life/SonaeHome";
import { KurashiKami } from "@/stages/stage2/kurashi-office";
import { TaifuHomeExtras } from "@/stages/life/TaifuHome";
import { YubinHomeExtras } from "@/stages/life/YubinHome";
import { EMS_BOX, EMS_HOME_ANCHORS, EMS_HOME_SHOTS } from "@/stages/life/yubinkyoku-parts";
import { YUBIN_HOME_ANCHORS, YUBIN_HOME_SHOTS } from "@/stages/life/yubin-parts";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect } from "@/three/layout";
import { homeFinishes, quilt, quiltMaterial } from "./home-finishes";

/**
 * 自宅（朝）。1K の部屋（tomy さん 2026-11-23「ソファ、テレビ、簡易キッチン、風呂やトイレ、玄関があったり、生活感のあるように」）。
 *
 *   x: -3.2 ………………………… 0.6 | 0.6 …… 1.9 | 1.9 …… 3.2
 *   z=-2.8 ┌──── 窓 ─────────────┬─────────────┬───────────┐
 *          │ ベッド  台  つくえ    │ 冷蔵庫 せんたく機│ おふろ     │
 *          │                      ドア   ろうか   ドア          │
 *          │ クローゼット・かがみ  │ キッチン     ├── トイレ ──┤
 *          │ ソファ  テーブル  テレビ│            │ 玄関 → ドア（東のかべ）
 *   z= 2.2 └──（手前のかべは ひくい。カメラから中が見えるように）───────┘
 *
 * カメラは 手前（+z）の上から ななめに見下ろす（向きは かえない。ドラッグで少し回せる）。
 * 手前の かべと、へやの あいだの かべは ひくくして、中が見えるようにする（ゲームの 間取りの見せ方）。
 * 家具には 入れない四角（blocks）を付け、体が めりこまないようにする。
 */
/** ベッドで寝ているときの足の位置（ベッドの上。頭はまくらの方＝-z）。 */
const BED: [number, number] = [-2.45, -1.65];
const SLEEP_POS: [number, number, number] = [BED[0] - 0.02, 0.6, BED[1] + 0.95];

const WALL = 2.5;
const LOW = 1.15;

/** 歩ける所（かべから 体の太さ分 はなす）。部屋・ろうか・おふろ・トイレ・玄関と、それをつなぐ ドアの所。 */
const WALK: Rect[] = [
  { minX: -2.95, maxX: 0.35, minZ: -2.55, maxZ: 1.95 },
  { minX: 0.85, maxX: 1.65, minZ: -2.55, maxZ: 1.95 },
  { minX: 0.3, maxX: 0.9, minZ: -1.35, maxZ: -0.65 },
  { minX: 2.15, maxX: 2.95, minZ: -2.55, maxZ: -1.15 },
  { minX: 1.6, maxX: 2.2, minZ: -2.0, maxZ: -1.6 },
  { minX: 2.15, maxX: 2.95, minZ: -0.65, maxZ: 0.25 },
  { minX: 1.6, maxX: 2.2, minZ: -0.4, maxZ: 0.0 },
  { minX: 2.15, maxX: 2.95, minZ: 0.75, maxZ: 1.95 },
  { minX: 1.6, maxX: 2.2, minZ: 0.85, maxZ: 1.9 },
];

/** 家具（入れない四角）。 */
const BLOCKS: Rect[] = [
  { minX: -3.2, maxX: -1.7, minZ: -2.8, maxZ: -0.53 }, // ベッド
  { minX: -1.67, maxX: -1.23, minZ: -2.8, maxZ: -2.33 }, // ベッドの横の台
  { minX: -1.1, maxX: 0.5, minZ: -2.8, maxZ: -2.0 }, // つくえ
  { minX: -0.6, maxX: 0.0, minZ: -2.05, maxZ: -1.45 }, // いす
  { minX: -3.2, maxX: -2.6, minZ: -0.5, maxZ: 0.5 }, // クローゼット
  { minX: -1.68, maxX: -0.92, minZ: 0.15, maxZ: 1.65 }, // ソファ
  { minX: -0.58, maxX: -0.12, minZ: 0.5, maxZ: 1.3 }, // テーブル
  { minX: 0.2, maxX: 0.6, minZ: 0.4, maxZ: 1.4 }, // テレビ台
  { minX: 0.6, maxX: 1.3, minZ: -2.8, maxZ: -2.0 }, // 冷蔵庫
  { minX: 1.25, maxX: 1.9, minZ: -2.8, maxZ: -2.15 }, // せんたく機
  { minX: 0.6, maxX: 1.15, minZ: 0.3, maxZ: 1.7 }, // キッチン
  { minX: 1.95, maxX: 3.2, minZ: -2.8, maxZ: -2.05 }, // おふろ（湯ぶね）
  { minX: 2.6, maxX: 3.2, minZ: -0.5, maxZ: 0.1 }, // トイレ
  { minX: 2.1, maxX: 3.0, minZ: 0.5, maxZ: 0.85 }, // くつばこ
];

/** 炊飯器（キッチンの 台の 上。手前の はし）。 */
const RICE_COOKER: [number, number, number] = [0.86, 0.78, 0.55];
/**
 * 玄関の 土間（home/genkan）の まん中の x。素材は 上がりかまちが 奥（-x）・土間が 手前（+x）に なるように 回す。
 * 上がりかまちの 奥の はしを ろうかとの さかい（x = 1.9）に 合わせる（素材の 奥行き 1.02m の 半分 × 1.25 倍）。
 * 高さは 0.3 倍に して、かまちの 上を 床の 高さ・土間を 今と 同じ 4cm 下に する（歩く 高さは 変えない）。
 */
const GENKAN_X = 1.9 + 0.51 * 1.25;

/** 玄関の 傘立て（雨の 朝。ドアの 手前の すみ）。 */
const UMBRELLA_STAND: [number, number, number] = [2.35, 0, 2.0];

/** その ステージの 日から shift 日 ずらした 日（カレンダーに 出す）。 */
function homeDate(stageDay: string, shift: number): Date {
  const d = dateOfDay(stageDay);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift);
}

/**
 * rain: 雨の 朝（ステージ「雨の 朝：電車が おくれる」）。目覚ましは 鳴らず、窓の 外は 雨。
 * yubin: 次の 日の 夜（ステージ「不在票と 再配達」。インターホン・配達の 人。src/stages/life/YubinHome.tsx）。
 * 玄関に 傘立てを 置き、押すと 傘を 持つ（fx take-umbrella）。カレンダーは どの ステージでも その 日（台本の day）に なる。
 * night: 入社式の 前の 日の 夜（ステージ1の s00-yoru。地図の 画面で 行き方を 調べる。docs/design/21_行き方を調べる.md）。
 * ステージ1では、夜に 決めた 家を 出る 時間を 玄関の ドアの メモ（3D）に 出す（朝も 見える。必ず守るルール10）。
 * 夜は カレンダーが 3月31日（入社式の 前の 日）、目覚ましは 台本の 時刻（21:00）。fx go-to-bed で 明かりを 消して ベッドで 寝る
 * （日付と 時間が 進んだ ことが 分かる ように。tomy さん 2026-12-16。docs/design/21_行き方を調べる.md §1-1）。
 */
export function HomeScene({
  rain = false,
  yubin = false,
  night = false,
}: { rain?: boolean; yubin?: boolean; night?: boolean } = {}) {
  const dark = yubin || night;
  useSceneLayout({
    anchors: {
      bed: { pos: [-1.35, 0, -1.3], yaw: Math.PI / 2 },
      desk: { pos: [-0.3, 0, -1.1], yaw: Math.PI },
      ...EMS_HOME_ANCHORS,
      ...SONAE_ANCHORS,
      ...(yubin ? YUBIN_HOME_ANCHORS : {}),
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      // 目覚まし時計のアップ（はじめに見せて、ここで押して止める）
      alarm: { pos: [-1.38, 0.86, -1.95], look: [-1.45, 0.57, -2.6], fov: 34 },
      pc: { pos: [-0.3, 1.25, -1.35], look: [-0.3, 0.88, -2.45], fov: 45 },
      mirror: { pos: [-1.6, 1.5, 0.2], look: [-3.1, 1.15, 0.0], fov: 50 },
      // 窓の 外（雨の 朝）
      window: { pos: [-0.3, 1.45, -1.0], look: [-0.3, 1.55, -2.8], fov: 50 },
      // 玄関の 傘立て（雨の 朝。傘を 取った あと）
      genkan: { pos: [1.85, 1.3, 3.4], look: [2.4, 0.5, 1.95], fov: 40 },
      // 玄関の ドアの メモ（家を 出る 時間。docs/design/21_行き方を調べる.md）
      "door-note": { pos: [2.0, 1.55, 1.4], look: [3.1, 1.45, 1.4], fov: 38 },
      // 冷蔵庫の 横の メモ（健康診断の 前の 日の 夜。docs/design/25_生活のステージ2.md）
      fridge: { pos: [1.45, 1.6, -0.75], look: [0.9, 1.0, -2.2], fov: 44 },
      // 体温計の アップ（病院の ステージ。docs/design/08_ランチと飲み会.md §5-5）
      thermo: { pos: [-1.18, 0.92, -2.12], look: [-1.42, 0.5, -2.42], fov: 34 },
      // 国際郵便の 箱（テーブルの 上。docs/design/25_生活のステージ2.md §4）
      ...EMS_HOME_SHOTS,
      // 家での そなえ（地震の ステージ。docs/design/08_ランチと飲み会.md §5-6）
      ...SONAE_SHOTS,
      // テレビの 天気の 図（台風の ステージ）
      "taifu-tv": { pos: [-0.62, 0.98, 0.98], look: [0.4, 0.8, 0.9], fov: 44 },
      ...(yubin ? YUBIN_HOME_SHOTS : {}),
    },
    // 手前の上から ななめに見下ろす（向きは かえない）
    camera: { mode: "follow", distance: 3.4, height: 4.4, yaw: 0 },
    showPlayer: true,
    triggers: [],
  });
  // ステージの途中から始めたとき（NMChat・着がえ）は、もう鳴っていない
  const [ringing, setRinging] = useState(() => usePlay.getState().sectionId === "s01-wake");
  const [blink, setBlink] = useState(true);
  useEffect(
    () =>
      onFx((id) => {
        if (id !== "alarm-off") return;
        setRinging(false);
        // 台本の sfx alarm-stop と同じ。音が鳴りつづけないよう、場面の側でも止める
        playSfx("alarm-stop");
      }),
    [],
  );
  const focus = usePlay((s) => s.focus);
  const low = useSettings((v) => v.quality) === "low";
  const stageId = usePlay((s) => s.stageId);
  const stageDay = usePlay((s) => s.stageDay) ?? HIRE_DAY;
  // 地震の ステージの 家での そなえ: たんす・テレビ・電子レンジは SonaeHome が 出す（ゆれると 倒れる）
  const sonae = stageId === "bosai";
  // カレンダーの 日: 前の 日の 夜は 入社式の 前の 日、再配達を 受け取る 夜は 次の 日、台風の 朝と 家での そなえは 2日 あと、健康診断の 前の日の 夜は お知らせの 3日 あと、ほかは その ステージの 日
  const today = homeDate(
    stageDay,
    stageId === "kenshin"
      ? 3
      : night
        ? -1
        : yubin || stageId === "nenmatsu"
          ? 1
          : sonae || (rain && stageId === "taifu")
            ? 2
            : 0,
  );
  const winter = sceneSeason(stageDay) === "winter";
  const leaveAt = useGame((s) => s.leaveAt);
  const [umbrellaTaken, setUmbrellaTaken] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id !== "take-umbrella") return;
        setUmbrellaTaken(true);
        playSfx("ok");
      }),
    [],
  );

  // 3D の 目覚ましの 時刻（台本の time-card・sleep が 決める。決めて いなければ 夜は 21:00、朝は 7:00）
  const stageClock = usePlay((s) => s.clock) ?? (night ? "21:00" : "7:00");
  const [lightsOff, setLightsOff] = useState(false);
  // 家での そなえの 夜は 停電なので、時計も 消える
  const clock = sonae && lightsOff ? "" : stageClock;
  // はじめ（目覚まし）は、ベッドで寝ている。fx wake-up で起きて、ベッドの横に立つ
  const [sleeping, setSleeping] = useState(() => usePlay.getState().sectionId === "s01-wake");
  useEffect(() => {
    // 自分を立つ所に置く処理（Player）のあとで寝かせる
    const timer = window.setTimeout(() => {
      if (sleeping) player.pose = { kind: "sleep", pos: SLEEP_POS, yaw: 0 };
    }, 0);
    const off = onFx((id) => {
      if (id === "go-to-bed") {
        // 前の 日の 夜: 明かりを 消して、ベッドで 寝る
        setSleeping(true);
        setLightsOff(true);
        player.target = null;
        player.path = [];
        player.pose = { kind: "sleep", pos: SLEEP_POS, yaw: 0 };
        return;
      }
      if (id === "asa") {
        // 夜の あと、朝に なる（家での そなえ）
        setLightsOff(false);
        return;
      }
      if (id !== "wake-up") return;
      setSleeping(false);
      placePlayer(-1.35, -1.3, Math.PI / 2);
    });
    return () => {
      window.clearTimeout(timer);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!ringing) return;
    const timer = window.setInterval(() => setBlink((b) => !b), 450);
    return () => window.clearInterval(timer);
  }, [ringing]);

  // 目覚まし時計（画面は +x＝部屋の中の方を向く。横はば 0.26・おく行き 0.12）
  const clockGeo = useMemo(
    () =>
      merge([
        block(0.12, 0.13, 0.27, "#2a2d33"),
        box(0.06, 0.02, 0.08, "#e9eef3", { pos: [-0.01, 0.14, 0] }),
      ]),
    [],
  );
  const linen = useMemo(() => quilt(sleeping), [sleeping]);
  useEffect(() => () => linen.dispose(), [linen]);
  const room = useMemo(() => {
    const p = [
      // 床の下地（部屋と廊下は WoodFloor に木目フローリングを貼る。おふろ・トイレ・玄関はそのまま）
      box(5.1, 0.1, 5.0, "#e2b270", { pos: [-0.65, -0.052, -0.3] }),
      box(1.3, 0.1, 1.9, "#e6f2f7", { pos: [2.55, -0.05, -1.85] }),
      box(1.3, 0.1, 1.4, "#f4f6f0", { pos: [2.55, -0.05, -0.2] }),
      // 玄関の 土間は 日本の 3D 素材（home/genkan。下の JpProp）。ここは その 下の 下地（すきまから 外が 見えないように）
      box(1.45, 0.1, 1.75, "#bdb8ae", { pos: [2.6, -0.11, 1.35] }),
      box(1.3, 0.04, 0.06, "#9f998e", { pos: [2.55, 0.0, 0.52] }),
      // 外の かべ（おく・左・右は 高く、手前は ひくい）
      box(3.875, WALL, 0.15, "#94ad99", { pos: [-1.3375, WALL / 2, -2.875] }),
      box(2.675, WALL, 0.15, "#f6e0c8", { pos: [1.9375, WALL / 2, -2.875] }),
      box(0.15, WALL, 5.15, "#f6e4cf", { pos: [-3.275, WALL / 2, -0.3] }),
      box(0.15, WALL, 5.15, "#f6e4cf", { pos: [3.275, WALL / 2, -0.3] }),
      box(6.55, 0.32, 0.15, "#faefdb", { pos: [0, 0.16, 2.275] }),
      // 白い幅木（かべの下のふちどり。立体感を出す）
      box(5.1, 0.07, 0.025, "#f4ead8", { pos: [-0.65, 0.035, -2.79] }),
      box(0.025, 0.07, 5.0, "#f4ead8", { pos: [-3.19, 0.035, -0.3] }),
      // 部屋と ろうかの あいだ（x=0.6。ドアの所は あける）
      box(0.12, LOW, 1.3, "#fcf4e6", { pos: [0.6, LOW / 2, -2.15] }),
      box(0.12, LOW, 3.55, "#fcf4e6", { pos: [0.6, LOW / 2, 0.475] }),
      // おふろ・トイレの かべ（x=1.9。ドアの所は あける）
      box(0.12, LOW, 0.75, "#f3f7f9", { pos: [1.9, LOW / 2, -2.42] }),
      box(0.12, LOW, 1.15, "#f3f7f9", { pos: [1.9, LOW / 2, -1.02] }),
      box(0.12, LOW, 0.4, "#f3f7f9", { pos: [1.9, LOW / 2, 0.3] }),
      box(1.3, LOW, 0.12, "#f3f7f9", { pos: [2.55, LOW / 2, -0.9] }),
      box(1.3, LOW, 0.12, "#f3f7f9", { pos: [2.55, LOW / 2, 0.5] }),
      // 窓（おくの かべ。つくえの上）と さわやかな セージ色の カーテン
      box(1.7, 0.08, 0.1, "#ffffff", { pos: [-0.3, 2.12, -2.78] }),
      box(1.7, 0.08, 0.1, "#ffffff", { pos: [-0.3, 0.98, -2.78] }),
      box(0.06, 1.1, 0.08, "#ffffff", { pos: [-0.3, 1.55, -2.76] }),
      cyl(0.025, 1.98, "#c79552", { pos: [-0.3, 2.22, -2.7], rot: [0, 0, Math.PI / 2] }),
      // 朝の光に、布のひだと机の手帳が浮かぶ。窓ぎわのクリック領域は変えない。
      // 日付を隠さない幅のドレープ。すそにゆるい波を付ける。
      ...[-1.05, 0.45].flatMap((x) =>
        Array.from({ length: 5 }, (_, i) =>
          cyl(
            0.038,
            1.226 - (i % 2) * 0.018,
            i % 2 ? "#658651" : "#88a669",
            {
              pos: [x + (i - 2) * 0.063, 1.566, -2.702 - (i % 2) * 0.017],
            },
            7,
          ),
        ),
      ),
      ...homeFinishes(low),
      block(0.18, 0.017, 0.22, "#1a5365", { pos: [-0.69, 0.72, -2.29] }),
      block(0.166, 0.012, 0.207, "#fff4d9", { pos: [-0.685, 0.737, -2.29] }),
      block(0.015, 0.012, 0.173, "#c68636", { pos: [-0.64, 0.749, -2.29], rot: [0, -0.15, 0] }),
      // ベッドの横の台（目覚ましを置く）
      block(0.44, 0.5, 0.42, "#d8a468", { pos: [-1.45, 0, -2.56] }),
      // かがみ（クローゼットの横）
      box(0.04, 1.4, 0.55, "#d8eef8", { pos: [-3.17, 1.2, 0.85] }),
      box(0.05, 1.5, 0.65, "#e6c38d", { pos: [-3.19, 1.2, 0.85] }),
      // テレビ台
      block(0.38, 0.4, 1.0, "#d8a26c", { pos: [0.4, 0, 0.9] }),
      // せんたく機は 日本の 3D 素材（home/washer。下の JpProp）
      // おふろ: 湯ぶね・お湯・せんめん台
      block(1.2, 0.55, 0.72, "#ffffff", { pos: [2.57, 0, -2.42] }),
      block(0.4, 0.75, 0.3, "#ffffff", { pos: [3.0, 0, -1.25] }),
      box(0.03, 0.5, 0.36, "#d8eef8", { pos: [3.18, 1.3, -1.25] }),
      // トイレの紙
      cyl(0.06, 0.1, "#ffffff", { pos: [3.15, 0.7, 0.15], rot: [Math.PI / 2, 0, 0] }),
      // 玄関: くつばこ・くつ・ドア（東の かべ）
      block(0.9, 0.85, 0.32, "#e4bc8a", { pos: [2.55, -0.05, 0.68] }),
      // 靴底・つま先・甲。玄関の段差に合わせ、左右の靴を一組ずつ揃える。
      ...(
        [
          [2.45, 1.7, "#fbf5e9"],
          [2.6, 1.7, "#fbf5e9"],
          [2.9, 1.05, "#4a3025"],
          [3.03, 1.05, "#4a3025"],
        ] as const
      ).flatMap(([x, z, color]) => [
        block(0.115, 0.027, 0.265, "#2c3142", { pos: [x, -0.05, z] }),
        block(0.11, 0.044, 0.255, color, { pos: [x, -0.023, z] }),
        block(0.108, 0.04, 0.146, color, { pos: [x, 0.021, z - 0.045] }),
        block(0.07, 0.003, 0.069, "#765440", { pos: [x, 0.061, z - 0.072] }),
        ...[0.002, 0.025].map((d) =>
          box(0.084, 0.005, 0.01, "#bca779", { pos: [x, 0.063, z + d] }),
        ),
      ]),
      // 出勤かばんの革のフラップと真鍮の留め具、社員証。
      block(0.42, 0.282, 0.125, "#20324b", { pos: [2.66, 0.8, 0.69] }),
      block(0.4, 0.121, 0.018, "#374d69", { pos: [2.66, 0.946, 0.76] }),
      block(0.047, 0.042, 0.02, "#d6994b", { pos: [2.66, 0.933, 0.776] }),
      ...[2.59, 2.73].map((x) => block(0.018, 0.057, 0.025, "#513936", { pos: [x, 1.082, 0.69] })),
      box(0.158, 0.021, 0.026, "#513936", { pos: [2.66, 1.139, 0.69] }),
      block(0.125, 0.008, 0.087, "#fff8e8", { pos: [2.28, 0.8, 0.716] }),
      block(0.125, 0.003, 0.022, "#167784", { pos: [2.28, 0.808, 0.684] }),
      box(0.07, 2.05, 0.95, "#b58b62", { pos: [3.17, 1.0, 1.4] }),
      box(0.05, 0.05, 0.14, "#e6c45c", { pos: [3.12, 1.0, 1.08] }),
    ];
    return addWorldBoxUv(merge(p), 1.5);
  }, [low]);
  const roomMat = useMemo(() => texturedFlatMaterial("wallpaper.webp", { roughness: 0.85 }), []);
  const linenMat = useMemo(() => quiltMaterial(), []);
  useEffect(() => () => room.dispose(), [room]);

  return (
    <>
      {lightsOff ? (
        <Lights preset="room-off" />
      ) : dark ? (
        <>
          <hemisphereLight args={["#e4e4ff", "#a699af", 1.43]} />
          <directionalLight position={[2, 8, 4]} intensity={0.95} color="#dfe5ff" />
          <pointLight
            position={[-1.45, 1.36, -2.16]}
            intensity={3.45}
            distance={5.8}
            color="#ffbf78"
          />
          <ambientLight intensity={0.36} color="#ffdfc2" />
        </>
      ) : (
        <Lights preset={rain ? "rain" : "room"} />
      )}
      <HomeOutside night={dark || lightsOff} rain={rain} />
      <mesh geometry={room} material={roomMat} />
      {/* 軽量な木目フローリング（部屋＋ろうか） */}
      <WoodFloor
        variant="maple"
        size={[3.8, 5.0]}
        position={[-1.3, 0.001, -0.3]}
        repeat={[2.2, 2.6]}
      />
      <WoodFloor
        variant="maple"
        size={[1.3, 5.0]}
        position={[1.25, 0.001, -0.3]}
        repeat={[0.8, 2.6]}
      />
      {/* かべの根元のやわらかな陰影（AO） */}
      <WallAoStrip
        position={[-0.65, -2.79]}
        length={5.1}
        depth={0.34}
        rotationY={0}
        opacity={0.42}
      />
      <WallAoStrip
        position={[-3.19, -0.3]}
        length={5.0}
        depth={0.34}
        rotationY={Math.PI / 2}
        opacity={0.38}
      />
      <WallAoStrip
        position={[0.53, 0.45]}
        length={3.55}
        depth={0.28}
        rotationY={-Math.PI / 2}
        opacity={0.34}
      />
      <WallAoStrip
        position={[0.67, 0.45]}
        length={3.55}
        depth={0.28}
        rotationY={Math.PI / 2}
        opacity={0.3}
      />
      {/* 朝の窓からの明るい日だまり（雨の朝は消す） */}
      {!rain && !dark && !lightsOff && (
        <SunbeamPatch
          position={[-0.45, -1.15]}
          size={[2.65, 3.1]}
          rotationY={-0.18}
          color="#ffedb7"
          opacity={0.31}
        />
      )}
      {/* 家具の下のやわらかい接地影（コンタクトシャドウ） */}
      <ContactShadow position={[BED[0], BED[1] + 0.05]} size={[1.8, 2.4]} opacity={0.44} />
      <ContactShadow position={[-1.45, -2.56]} size={[0.64, 0.6]} opacity={0.38} />
      <ContactShadow position={[-0.3, -2.4]} size={[1.68, 0.96]} opacity={0.38} />
      <ContactShadow position={[-0.3, -1.75]} size={[0.78, 0.78]} opacity={0.34} />
      <ContactShadow position={[-2.9, 0.02]} size={[0.88, 1.38]} opacity={0.46} />
      <ContactShadow position={[-1.3, 0.9]} size={[1.1, 1.7]} opacity={0.42} />
      <ContactShadow position={[-0.35, 0.9]} size={[0.65, 0.98]} opacity={0.34} />
      <ContactShadow position={[0.4, 0.9]} size={[0.58, 1.22]} opacity={0.42} />
      <ContactShadow position={[0.92, -2.4]} size={[0.88, 0.88]} opacity={0.42} />
      <ContactShadow position={[1.57, -2.47]} size={[0.8, 0.8]} opacity={0.38} />
      <ContactShadow position={[0.86, 1.0]} size={[0.75, 1.54]} opacity={0.38} />
      <ContactShadow position={[0.35, -1.75]} size={[0.55, 0.55]} opacity={0.34} />
      <WalkSurface size={[6.4, 5.0]} center={[0, -0.3]} />
      <Prop url="home/bed" position={[BED[0], 0, BED[1]]} />
      <Prop url="home/desk" position={[-0.3, 0, -2.4]} />
      <Prop url="home/chair" position={[-0.3, 0, -1.75]} rotationY={Math.PI} />
      <Prop url="home/mug" position={[-0.95, 0.72, -2.45]} />
      <Prop url="home/plant" position={[0.35, 0, -1.75]} scale={0.7} />
      <Prop url="home/table-lamp" position={[-1.55, 0.5, -2.62]} scale={0.8} />
      <Prop url="home/cushion" position={[-2.95, 0.55, -2.25]} rotationY={0.3} />
      <Prop url="home/wall-art" position={[-3.18, 0.05, -1.6]} rotationY={Math.PI / 2} />
      {!sonae && <Prop url="home/wardrobe" position={[-2.9, 0, 0]} rotationY={Math.PI / 2} />}
      <Prop url="home/basket" position={[-2.95, 0, 1.75]} />
      <Prop url="home/laundry" position={[-2.3, 0, 1.85]} />
      {/* ソファ・テーブル・テレビ（テレビは 部屋の 右の かべの前） */}
      <Prop url="home/rug" position={[-0.55, 0, 0.9]} rotationY={Math.PI / 2} scale={0.95} />
      <Prop url="home/sofa" position={[-1.3, 0, 0.9]} rotationY={Math.PI / 2} scale={0.75} />
      {/* テーブル（冬は こたつ。日本の 3D 素材 home/kotatsu。当たりの 四角は テーブルと 同じ） */}
      {winter ? (
        <JpProp url="home/kotatsu" position={[-0.35, 0, 0.9]} scale={0.5} />
      ) : (
        <Prop
          url="home/coffee-table"
          position={[-0.35, 0, 0.9]}
          rotationY={Math.PI / 2}
          scale={0.68}
        />
      )}
      {!sonae && (
        <Prop url="home/tv" position={[0.42, 0.4, 0.9]} rotationY={-Math.PI / 2} scale={0.85} />
      )}
      {/* ろうか: 冷蔵庫と電子レンジ・キッチン */}
      <Prop url="home/fridge" position={[0.92, 0, -2.4]} rotationY={Math.PI / 2} scale={0.8} />
      {stageId === "kenshin" && <KenshinFridge />}
      {!sonae && (
        <Prop
          url="home/microwave"
          position={[0.92, 1.52, -2.4]}
          rotationY={Math.PI / 2}
          scale={0.8}
        />
      )}
      <Prop url="home/kitchen" position={[0.86, 0, 1.0]} rotationY={Math.PI / 2} scale={0.85} />
      {/* 日本の 3D 素材（docs/design/12_日本の3D素材.md §6 の 順 6）: 炊飯器・せんたく機・玄関の 土間 */}
      {!low && (
        <JpProp
          url="home/rice-cooker"
          position={[RICE_COOKER[0], RICE_COOKER[1], RICE_COOKER[2]]}
          rotationY={Math.PI / 2}
          scale={0.9}
        />
      )}
      <JpProp url="home/washer" position={[1.57, 0, -2.47]} scale={[1.05, 0.92, 1.0]} />
      <JpProp
        url="home/genkan"
        position={[GENKAN_X, -0.045, 1.35]}
        rotationY={Math.PI / 2}
        scale={[1.42, 0.3, 1.25]}
      />
      <Prop url="home/toilet" position={[2.95, 0, -0.2]} rotationY={-Math.PI / 2} />
      <Poster kind="osaka" position={[-2.45, 1.75, -2.79]} />
      {/* 同じ部屋が使い回されても、窓の絵は新しい時刻・天気で描き直す。 */}
      <WindowView
        key={`${dark || lightsOff ? "night" : "day"}-${rain ? "rain" : "dry"}`}
        rain={rain}
        night={dark || lightsOff}
      />
      <Calendar date={today} />
      {yubin && <YubinHomeExtras />}
      {sonae && <SonaeHome />}
      {stageId === "ems" && <EmsHomeExtras />}
      {stageId === "nenmatsu" && (
        <>
          <KurashiKami doc="nenmatsu-okasan" pos={EMS_BOX} approach={[-0.4, 0.1]} yaw={Math.PI} />
          <WhySpot
            why="nenmatsu-yaku"
            position={[EMS_BOX[0] + 0.02, EMS_BOX[1] + 0.03, EMS_BOX[2] + 0.24]}
            size={[0.3, 0.06, 0.12]}
          />
        </>
      )}
      {stageId === "taifu" && !rain && <TaifuHomeExtras />}
      {stageId === "stage1" && leaveAt && !rain && !yubin && <LeaveNote time={leaveAt} />}
      {rain && (
        <Interactable
          id="umbrella"
          approach={[2.45, 1.55]}
          marker={[UMBRELLA_STAND[0], 1.25, UMBRELLA_STAND[2]]}
          disabled={umbrellaTaken}
        >
          <HomeUmbrellaStand position={UMBRELLA_STAND} taken={umbrellaTaken} />
        </Interactable>
      )}
      {/* 起床後も同じ掛け布団。就寝時だけ足元を持ち上げる。 */}
      <mesh geometry={linen} position={[BED[0], 0, 0]} material={linenMat} raycast={() => null} />

      {/* 目覚まし時計（画面は 手前 +z を向く）。アップの間は歩けないので、その場で合図を出す */}
      <Interactable
        id="alarm"
        approach={focus === "alarm" ? undefined : [-1.45, -1.95]}
        marker={[-1.45, 0.9, -2.6]}
      >
        <group position={[-1.38, 0.5, -2.6]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh geometry={clockGeo} material={FLAT} />
          <CanvasPanel
            width={0.22}
            height={0.08}
            ppm={1200}
            position={[0.063, 0.065, 0]}
            rotation={[0, Math.PI / 2, 0]}
            emissive
            deps={[ringing, blink, clock]}
            draw={(ctx, w, h) => {
              probes.clock = clock;
              ctx.fillStyle = "#0b0b0e";
              ctx.fillRect(0, 0, w, h);
              ctx.fillStyle = ringing && !blink ? "#4a1414" : "#ff3b2f";
              ctx.font = `800 ${h * (clock.length > 4 ? 0.7 : 0.8)}px monospace`;
              ctx.textAlign = "center";
              ctx.fillText(clock, w / 2, h * 0.82);
            }}
          />
        </group>
      </Interactable>

      {/* 体温計（病院の ステージだけ。ベッドの 横の 台の 目覚ましの 手前） */}
      {stageId === "byoin" && <Thermometer focus={focus} />}

      <Interactable id="pc" approach={[-0.3, -1.1]} marker={[-0.3, 1.15, -2.45]}>
        <Prop url="home/laptop" position={[-0.3, 0.72, -2.45]} />
        <LaptopScreen
          position={[-0.3, 0.72, -2.45]}
          ppm={900}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#1b2a5c";
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(w * 0.32, h * 0.1, w * 0.62, h * 0.8);
            ctx.fillStyle = "#38e1ff";
            ctx.font = `800 ${h * 0.1}px sans-serif`;
            ctx.fillText("NMChat", w * 0.035, h * 0.2);
            ctx.fillStyle = "#ffd23f";
            ctx.fillRect(w * 0.04, h * 0.42, w * 0.24, h * 0.1);
          }}
        />
      </Interactable>

      <Interactable id="closet" approach={[-2.25, 0]} marker={[-2.9, 2.45, 0]}>
        <mesh position={[-2.9, 1.05, 0]}>
          <boxGeometry args={[0.62, 2.1, 1.0]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 日本の なぜ？（玄関の ぬいだ くつ） */}
      <WhySpot
        why="genkan"
        position={[2.95, 0.08, 1.05]}
        size={[0.28, 0.16, 0.34]}
        markerUp={0.25}
      />

      {/* 玄関の ドア（東の かべ。カメラから見える向き） */}
      <Interactable id="door" approach={[2.7, 1.4]} marker={[3.0, 2.35, 1.4]}>
        <mesh position={[3.15, 1.02, 1.4]}>
          <boxGeometry args={[0.12, 2.05, 0.95]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Ready />
    </>
  );
}

/**
 * 玄関の ドアに はった メモ（夜に 地図で 決めた 家を 出る 時間。docs/design/21_行き方を調べる.md）。
 * 黄色い 紙に こい 字（明るい 地なので こい 字で よい）。字は 時刻と「家を 出る」だけ（ふりがなは text-canvas が 付ける）。
 */
function LeaveNote({ time }: { time: string }) {
  const label = t("route.leaveHome");
  return (
    <CanvasPanel
      width={0.26}
      height={0.24}
      ppm={900}
      position={[3.08, 1.42, 1.4]}
      rotation={[0, -Math.PI / 2, 0]}
      fontText={label + time}
      deps={[time]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffe680";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#f2c94c";
        ctx.fillRect(0, 0, w, h * 0.1);
        ctx.fillStyle = "#3b2c23";
        ctx.font = `900 ${h * 0.38}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText(time, w / 2, h * 0.56);
        drawRuby(ctx, label, w / 2, h * 0.88, {
          size: h * 0.16,
          color: "#3b2c23",
          align: "center",
        });
      }}
    />
  );
}

/**
 * 体温計（病院の ステージ。docs/design/08_ランチと飲み会.md §5-5）。台の 上に ねかせて 置き、画面は 上を 向く。
 * 押すと（fx thermo）ピッと 鳴って 37.8℃ が 出る（読める ように 本物より 少し 大きい）。字は 数字と ℃ だけ。
 */
const THERMO_POS: [number, number, number] = [-1.45, 0.5, -2.4];
function Thermometer({ focus }: { focus: string | null }) {
  const [shown, setShown] = useState(false);
  useEffect(() => onFx((id) => id === "thermo" && setShown(true)), []);
  const body = useMemo(
    () =>
      merge([
        box(0.22, 0.03, 0.05, "#f7f9fb", { pos: [0, 0.015, 0] }),
        cyl(0.008, 0.05, "#c7cfd8", { pos: [-0.125, 0.015, 0], rot: [0, 0, Math.PI / 2] }),
        box(0.03, 0.032, 0.052, "#6fb7e6", { pos: [0.09, 0.016, 0] }),
      ]),
    [],
  );
  useEffect(() => () => body.dispose(), [body]);
  return (
    <Interactable
      id="thermometer"
      approach={focus === "thermo" ? undefined : [-1.45, -1.95]}
      marker={[THERMO_POS[0], 0.75, THERMO_POS[2]]}
    >
      <group position={THERMO_POS} rotation={[0, 0.25, 0]}>
        <mesh geometry={body} material={FLAT} />
        <CanvasPanel
          width={0.12}
          height={0.04}
          ppm={2400}
          position={[0, 0.032, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          emissive
          deps={[shown]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = shown ? "#cfe8d2" : "#b9c3bb";
            ctx.fillRect(0, 0, w, h);
            if (!shown) return;
            ctx.fillStyle = "#1b2a22";
            ctx.font = `800 ${h * 0.78}px monospace`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("37.8℃", w / 2, h * 0.54);
          }}
        />
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.3, 0.1, 0.14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </Interactable>
  );
}

/** 窓の外（朝の空とふわふわ雲、遠くの街並み、手前の季節の木）。窓のガラスの所に貼る（かべより前）。 */
export function WindowView({ rain, night = false }: { rain: boolean; night?: boolean }) {
  return (
    <CanvasPanel
      width={1.6}
      height={1.1}
      ppm={240}
      position={[-0.3, 1.55, -2.797]}
      emissive
      draw={(ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        // 雨の 朝は くもり空（はい色の 水色。黒く しない）。晴れは 澄んだ 春の 青空
        // 夜（再配達の 日）は こい 紺から むらさき（黒く しない）
        g.addColorStop(0, night ? "#2f3d6b" : rain ? "#96a8ba" : "#56c7ff");
        g.addColorStop(0.65, night ? "#56508a" : rain ? "#bcc8d4" : "#9fe3ff");
        g.addColorStop(1, night ? "#8a76a8" : rain ? "#dce3ea" : "#e6f8ff");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // 晴れの日はふわふわの白い雲とやさしい朝日の光
        if (night) drawNightSky(ctx, w, h);
        if (!rain && !night) {
          const sun = ctx.createRadialGradient(w * 0.16, h * 0.24, 4, w * 0.16, h * 0.24, w * 0.28);
          sun.addColorStop(0, "rgba(255, 252, 224, 0.92)");
          sun.addColorStop(0.35, "rgba(255, 245, 200, 0.35)");
          sun.addColorStop(1, "rgba(255, 245, 200, 0)");
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, w, h);

          ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
          for (const [cx, cy, r] of [
            [w * 0.26, h * 0.28, w * 0.085],
            [w * 0.35, h * 0.24, w * 0.105],
            [w * 0.45, h * 0.29, w * 0.08],
            [w * 0.72, h * 0.25, w * 0.08],
            [w * 0.81, h * 0.22, w * 0.095],
            [w * 0.89, h * 0.27, w * 0.07],
          ] as const) {
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 遠くの明るいパステル調の街並み
        const cols = night
          ? ["#6f7aa3", "#626d96", "#7a7fa8", "#5d6890"]
          : ["#dce4ee", "#cfd8e4", "#e8e3da", "#c5d1df"];
        for (let i = 0; i < 9; i += 1) {
          const bw = w * (0.085 + ((i * 7) % 5) * 0.018);
          const bh = h * (0.2 + ((i * 13) % 7) * 0.055);
          const x = (i / 9) * w + ((i * 17) % 11);
          ctx.fillStyle = cols[i % cols.length]!;
          ctx.fillRect(x, h * 0.8 - bh, bw, bh + h * 0.25);
          // 夜は 窓に あかり（黄色）
          ctx.fillStyle = night ? "rgba(255, 226, 140, 0.8)" : "rgba(110, 140, 175, 0.24)";
          for (let y = h * 0.8 - bh + 8; y < h * 0.78; y += 13) ctx.fillRect(x + 4, y, bw - 8, 4);
        }

        // 手前の木（季節で色が変わる。春はパステル桜）
        drawWindowTrees(ctx, w, h, sceneSeason());

        // うっすら斜めのガラス光沢
        ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
        ctx.beginPath();
        ctx.moveTo(w * 0.08, 0);
        ctx.lineTo(w * 0.22, 0);
        ctx.lineTo(0, h * 0.55);
        ctx.lineTo(0, h * 0.34);
        ctx.closePath();
        ctx.fill();

        if (rain) drawRainOnGlass(ctx, w, h);
      }}
    />
  );
}

/** 夜の 空（月と 小さい 星）。 */
function drawNightSky(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "rgba(255, 246, 214, 0.95)";
  ctx.beginPath();
  ctx.arc(w * 0.8, h * 0.2, w * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  for (let i = 0; i < 18; i += 1) {
    const x = (((i * 37) % 100) / 100) * w;
    const y = (((i * 23) % 45) / 100) * h;
    ctx.fillRect(x, y, 2, 2);
  }
}

/** 窓の 雨（ななめの 雨の 線と、ガラスに ついた しずく）。 */
function drawRainOnGlass(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "rgba(120,140,160,0.18)";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 70; i += 1) {
    const x = (((i * 37) % 100) / 100) * w;
    const y = (((i * 53) % 100) / 100) * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 16);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  for (let i = 0; i < 26; i += 1) {
    const x = (((i * 61) % 100) / 100) * w;
    const y = (((i * 29) % 100) / 100) * h;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * カレンダー（date＝ゲームの中の その 日。src/lib/season.ts の sceneDate）。
 * 入社式の 日（4月1日）は「入社式」、前の 日の 夜（3月31日）は 赤い 丸が 無く「あしたは 入社式」。ほかの 日は 日に 赤い 丸だけ。
 */
function Calendar({ date: d }: { date: Date }) {
  const hire = gameDate();
  const key = d.toDateString();
  const hireDay = key === hire.toDateString();
  const eve =
    key === new Date(hire.getFullYear(), hire.getMonth(), hire.getDate() - 1).toDateString();
  return (
    <CanvasPanel
      width={0.5}
      height={0.6}
      ppm={600}
      position={[-1.45, 1.75, -2.797]}
      fontText={
        t("home.calMonth", { m: d.getMonth() + 1 }) + t(eve ? "home.calNoteEve" : "home.calNote")
      }
      deps={[key]}
      draw={(ctx, w, h) => {
        probes.calendar = `${d.getMonth() + 1}-${d.getDate()}`;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        // 上の帯（月）。濃い地なので字とふりがなは白
        ctx.fillStyle = "#c8323c";
        ctx.fillRect(0, 0, w, h * 0.24);
        drawRuby(ctx, t("home.calMonth", { m: d.getMonth() + 1 }), w / 2, h * 0.19, {
          size: h * 0.11,
          color: "#ffffff",
          rubyColor: "#ffffff",
          align: "center",
        });
        // 日（大きく）と赤い丸
        ctx.fillStyle = "#2a2d35";
        ctx.font = `800 ${h * 0.34}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText(String(d.getDate()), w / 2, h * 0.66);
        if (eve) {
          drawRuby(ctx, t("home.calNoteEve"), w / 2, h * 0.92, {
            size: h * 0.075,
            color: "#c8323c",
            rubyColor: "#c8323c",
            align: "center",
          });
          return;
        }
        ctx.strokeStyle = "#e0323c";
        ctx.lineWidth = h * 0.02;
        ctx.beginPath();
        ctx.ellipse(w / 2, h * 0.545, w * 0.27, h * 0.19, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 予定（入社式の 日だけ）
        if (hireDay)
          drawRuby(ctx, t("home.calNote"), w / 2, h * 0.92, {
            size: h * 0.085,
            color: "#c8323c",
            rubyColor: "#c8323c",
            align: "center",
          });
      }}
    />
  );
}

/** 健康診断の 前の 日の 夜: 冷蔵庫（押すと 食べる 物を 決める）と、横に はった 決まりの メモ。 */
function KenshinFridge() {
  const waiting = usePlay((s) => s.waitingFor);
  const text = t("kenshin.fridge");
  return (
    <>
      <Interactable
        id="fridge"
        approach={[1.15, -1.6]}
        marker={[0.92, 1.75, -2.2]}
        disabled={waiting !== "click:fridge"}
      >
        <mesh position={[0.92, 0.8, -2.4]}>
          <boxGeometry args={[0.6, 1.6, 0.62]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.4}
        height={0.3}
        ppm={900}
        position={[0.89, 1.12, -2.15]}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fff6c9";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#c0392b";
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.08, h * 0.05, 0, Math.PI * 2);
          ctx.fill();
          const [a, b] = [
            text.slice(0, text.indexOf(" ", 3)),
            text.slice(text.indexOf(" ", 3) + 1),
          ];
          drawRuby(ctx, a, w / 2, h * 0.48, { size: h * 0.15, color: "#24343a", align: "center" });
          drawRuby(ctx, b, w / 2, h * 0.86, { size: h * 0.15, color: "#24343a", align: "center" });
        }}
      />
    </>
  );
}
