import { useEffect } from "react";
import type { ShotDef } from "@/app/shots";
import { JpDish, ServedFood, type DishId } from "@/factory/jp-food";
import { block, FLAT, merge } from "@/factory/kit";
import { useSettings } from "@/lib/store";
import { questEvents } from "@/stages/events";
import { IzakayaScene } from "@/stages/life/IzakayaScene";
import { RestaurantScene } from "@/stages/life/RestaurantScene";
import { usePlay } from "@/stages/play-store";

/**
 * 見本（開発用）: 日本の 3D 素材の 料理と 店（docs/design/12_日本の3D素材.md §10）。学生は 使わない。
 * /factory?shot=food-view                       料理を 木の 台に ならべる
 * /factory?shot=shop-view&scene=izakaya&stage=nomikai&fx=food-come,drinks-come&food=karaage&cam=x,y,z&look=x,y,z&low=1
 *   店の 場面を 好きな 所から 見る（fx は 台本の 演出を 送る。low=1 は 画質「軽い」）。
 */

type V3 = [number, number, number];
const q = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search);
const vec = (v: string | null, d: V3): V3 => {
  const a = (v ?? "").split(",").map(Number);
  return a.length === 3 && a.every((n) => Number.isFinite(n)) ? (a as V3) : d;
};

const DISHES: DishId[] = [
  "karaage",
  "tonkatsu",
  "yakizakana",
  "yakitori",
  "tempura-udon",
  "tsukimi-udon",
  "zarusoba",
  "onigiri",
  "sushi",
];

const TABLE = merge([block(2.4, 0.05, 1.3, "#c98d52", { pos: [0, -0.05, 0.1] })]);

function ShopStage() {
  const p = q();
  const scene = p.get("scene") ?? "izakaya";
  const fx = (p.get("fx") ?? "").split(",").filter(Boolean);
  // 場面の 前に 台本の 状態を 作る（料理の id・ステージ）
  usePlay.setState({
    stageId: p.get("stage") ?? (scene === "izakaya" ? "nomikai" : "lunch"),
    sectionId: p.get("section") ?? "",
    vars: { foodid: p.get("food") ?? "karaage" },
  });
  useSettings.setState({ quality: p.get("low") ? "low" : "normal" });
  useEffect(() => {
    const t = window.setTimeout(() => fx.forEach((f) => questEvents.emit(`fx:${f}`)), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return scene === "izakaya" ? <IzakayaScene /> : <RestaurantScene />;
}

export const FOOD_SHOTS: Record<string, ShotDef> = {
  "food-view": {
    get camera() {
      return {
        pos: vec(q().get("cam"), [0, 0.75, 0.95]),
        look: vec(q().get("look"), [0, 0, 0.05]),
        fov: 45,
      };
    },
    light: "room",
    bg: "#fff2da",
    scene: () => (
      <>
        <mesh geometry={TABLE} material={FLAT} />
        {DISHES.map((d, i) => (
          <JpDish
            key={d}
            dish={d}
            position={[-0.75 + (i % 5) * 0.37, 0, -0.2 + Math.floor(i / 5) * 0.42]}
            scale={1.2}
          />
        ))}
        <ServedFood foodId="tonkatsu" position={[0.75, 0, 0.25]} scale={1.2} />
      </>
    ),
  },
  "shop-view": {
    get camera() {
      return {
        pos: vec(q().get("cam"), [3.5, 2.2, 3.2]),
        look: vec(q().get("look"), [-1, 0.8, -1]),
        fov: Number(q().get("fov") ?? 55),
      };
    },
    light: "room",
    scene: () => <ShopStage />,
  },
};
