import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute } from "three";
import { describe, expect, it, vi } from "vitest";
import ui from "../content/ui.json";
import { DEFAULT_AVATAR, type AvatarConfig } from "../src/lib/store";
import { buildAvatar } from "../src/three/avatar/build";
import {
  PARTS,
  idsOf,
  known,
  labelOf,
  lookOf,
  groupsOf,
  type PartKind,
} from "../src/three/avatar/catalog";
import type { HairPress } from "../src/three/avatar/types";
import { atDetail, type Detail } from "../src/three/avatar/form";
import { avatarHeadGeometry } from "../src/three/avatar/head";
import { pressHair, rimAt } from "../src/three/avatar/hair/fit";
import { HAIRS } from "../src/three/avatar/hair/index";
import { ACCESSORIES } from "../src/three/avatar/accessories";
import { BAGS } from "../src/three/avatar/bags";
import { BOTTOMS } from "../src/three/avatar/bottoms";
import { GLASSES } from "../src/three/avatar/glasses";
import { HATS } from "../src/three/avatar/hats";
import { KIGURUMI } from "../src/three/avatar/kigurumi";
import { MARKS } from "../src/three/avatar/marks";
import { NECKWEAR } from "../src/three/avatar/neckwear";
import { PATTERNS } from "../src/three/avatar/patterns";
import { SHOES, SOCKS } from "../src/three/avatar/shoes";
import { SUITS } from "../src/three/avatar/suits";
import { TOPS } from "../src/three/avatar/tops";

// もようの 絵（Canvas）は、テストでは 白紙の まま
vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });

/** 部品の 一覧（catalog.ts）と 形の 決まり。部品を 足したら、自動で ここに 入る。 */
const kinds = Object.keys(PARTS) as PartKind[];
const me = (look: object): AvatarConfig => ({ ...DEFAULT_AVATAR, outfit: "casual", ...look });
const LIMIT: Record<Detail, number> = { far: 3500, normal: 7000, close: 12000 };
const EXTRA = 1500; // ぼうし・かばん・めがね

const tris = (cfg: AvatarConfig, d: Detail) =>
  buildAvatar(cfg, d).tris + avatarHeadGeometry(cfg.faceShape ?? "classic", d).index!.count / 3;

describe("部品の 一覧", () => {
  it("どの 部品にも 名前の 文が ある", () => {
    const text = ui.text as Record<string, string>;
    for (const k of kinds) {
      expect(text[PARTS[k].label], k).toBeTruthy();
      for (const id of idsOf(k)) expect(text[labelOf(k, id)], labelOf(k, id)).toBeTruthy();
      for (const g of groupsOf(k)) expect(text[g.label], g.label).toBeTruthy();
    }
  });
  it("知らない id でも 落ちない", () => {
    const odd = Object.fromEntries(kinds.map((k) => [k, "from-the-future"]));
    expect(known("hat", "from-the-future")).toBeNull();
    for (const outfit of ["casual", "suit", "kigurumi", "from-the-future"])
      expect(buildAvatar(me({ ...odd, outfit }), "normal").tris).toBeGreaterThan(500);
  });
});

/** 形の 表（組の ファイル）。無い id が あると、その 部品は 何も 出ない。 */
const SHAPES: Partial<Record<PartKind, object>> = {
  hairStyle: HAIRS,
  casualStyle: TOPS,
  topPattern: PATTERNS,
  topMark: MARKS,
  suitStyle: SUITS,
  bottomStyle: BOTTOMS,
  shoeType: SHOES,
  socks: SOCKS,
  hat: HATS,
  glassesStyle: GLASSES,
  accessory: ACCESSORIES,
  neckwear: NECKWEAR,
  bagStyle: BAGS,
  kigurumi: KIGURUMI,
};

describe("部品の 形", () => {
  it.each(Object.keys(SHAPES) as PartKind[])("%s: 全部の id に 形が ある", (k) => {
    const all = idsOf(k).filter((id) => id !== "none");
    expect(all.filter((id) => !(id in SHAPES[k]!))).toEqual([]);
  });
  it.each(kinds)("%s: 全部の id が 3つの くわしさで 作れ、三角形が 上限より 少ない", (k) => {
    const extra = k === "hat" || k === "bagStyle" || k === "glassesStyle" ? EXTRA : 0;
    const heavy: string[] = [];
    for (const id of idsOf(k))
      for (const d of ["far", "normal", "close"] as const) {
        const cfg = me({ bagStyle: "none", bag: false, ...lookOf(k, id) });
        const n = Math.round(tris(cfg, d));
        if (n > LIMIT[d] + (d === "far" ? extra * 0.5 : extra)) heavy.push(`${id} ${d} ${n}`);
        for (const l of buildAvatar(cfg, d).layers)
          expect(l.geo.boundingSphere!.radius, `${k} ${id}`).toBeLessThan(1.2);
      }
    expect(heavy).toEqual([]);
  });
  it("描く 回数は 1人 12回まで（顔・足もとの かげも 入れて）", () => {
    const full = me({
      hat: "cap",
      glassesStyle: "sunglasses",
      neckwear: "scarf",
      topPattern: "dot",
    });
    for (const outfit of [
      "casual",
      "suit",
      "kigurumi",
      "santa",
      "aloha",
      "yukata",
      "pajama",
    ] as const)
      expect(
        buildAvatar({ ...full, outfit }, "normal").layers.length + 2,
        outfit,
      ).toBeLessThanOrEqual(12);
  });
  it("ぼうしの ふちより 上で、髪が ぼうしの 内がわより 外へ 出ない", () => {
    // 髪は 1つに 1回だけ 作り、ぼうしの おさえ方（press）ごとに 平らに して 見る
    const presses = Object.entries(HATS).flatMap(([hat, def]) =>
      def.press ? [{ hat, press: def.press }] : [],
    );
    expect(presses.length).toBeGreaterThan(10);
    const out = (pos: BufferAttribute | InterleavedBufferAttribute, press: HairPress) => {
      let most = 0;
      for (let i = 0; i < pos.count; i += 1) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        if (y > rimAt(press, Math.atan2(x, z)) + 0.01)
          most = Math.max(most, Math.hypot(x / 0.226, y / 0.218, z / 0.226) - 1);
      }
      return most;
    };
    for (const [id, def] of Object.entries(HAIRS)) {
      // かぶると 形が 変わる 髪は、かぶった ときの 形で 見る
      const { hair } = atDetail("normal", () => HAIRS[def!.hat ?? (id as "model")]!.make("none"));
      for (const { hat, press } of presses) {
        const g = pressHair(hair.clone(), press);
        expect(out(g.getAttribute("position"), press), `${hat} ${id}`).toBeLessThan(0.16);
      }
    }
    // 着せた ときも 同じ おさえ方に なる
    for (const hairStyle of ["mohawk", "afro", "ponytail"]) {
      const { geo } = buildAvatar(me({ hat: "cap", hairStyle }), "normal").layers[0]!;
      expect(out(geo.getAttribute("position"), HATS.cap!.press!), hairStyle).toBeLessThan(0.16);
    }
  });
  it("長い コートの 下では、スカートが すそから 突きぬけない", () => {
    /** 腰から すその 間で、いちばん 外へ 出る 所。 */
    const reachOf = (l: { geo: BufferGeometry }, low: number, high: number) => {
      const pos = l.geo.getAttribute("position");
      let r = 0;
      for (let i = 0; i < pos.count; i += 1)
        if (pos.getY(i) > low && pos.getY(i) < high)
          r = Math.max(r, Math.hypot(pos.getX(i), pos.getZ(i)));
      return r;
    };
    const f = { figure: "f", bottom: "skirt" };
    for (const casualStyle of ["trench", "duffle", "raincoat"])
      for (const bottomStyle of ["flare", "pleat", "long"]) {
        const body = (look: object) =>
          Math.max(
            ...buildAvatar(me({ ...f, casualStyle, ...look }), "normal")
              .layers.filter((l) => l.on === "body")
              .map((l) => reachOf(l, 0.19, 0.3)),
          );
        // スカートを はいても、コートの すそより 上の 太さが 変わらない
        expect(body({ bottomStyle }), `${casualStyle} ${bottomStyle}`).toBeCloseTo(
          body({ bottomStyle: "tight" }),
          3,
        );
      }
  });
  it("作った 形は 使い回す", () => {
    expect(buildAvatar(me({}), "normal")).toBe(buildAvatar(me({}), "normal"));
  });
});
