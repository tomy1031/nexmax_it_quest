import type { AvatarLook } from "@/three/face-parts";
import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR, type AvatarConfig } from "../src/lib/store";
import { NOT_FOR, START, idsOf, lookOf } from "../src/three/avatar/catalog";
import { buildAvatar } from "../src/three/avatar/build";
import { FREE_PRESETS, SUIT_PRESETS, buildRandomAvatar } from "../src/three/avatar-presets";
import { TOPS } from "../src/three/avatar/tops";
import {
  NOBODY,
  OPEN_TOPS,
  choicesOf,
  pickOutfit,
  pickPart,
  pickWho,
  slotsOf,
  type Owned,
} from "../src/ui/avatar/choose";
import { VIEWS, cameraFor } from "../src/ui/avatar/stage-view";
import { TABS, homeOf, tabsOf, wornId } from "../src/ui/avatar/tabs";
import { OWN_BODY, dressIn } from "../src/ui/avatar/wardrobe";

const base: AvatarConfig = { ...DEFAULT_AVATAR, outfit: "casual", figure: "f" };
const wearing = (l: Partial<AvatarLook>): AvatarLook => ({ ...base, ...l });
const ids = (l: AvatarConfig, cat: "outfit" | "items") => tabsOf(cat, l).map((x) => x.id);

describe("着がえ: 服に 合う 物だけ 出す", () => {
  it("スーツの 間は スーツの 形と 首もと、ふだんの 服の 間は 上着・もよう・下の 服", () => {
    expect(ids(wearing({ outfit: "suit" }), "outfit")).toEqual([
      "outfit",
      "suitStyle",
      "suitNeck",
      "shoes",
      "figure",
    ]);
    const casual = ids(wearing({ casualStyle: "hoodie", bottomStyle: "slim" }), "outfit");
    expect(casual).toContain("casualStyle");
    expect(casual).toContain("bottomStyle");
    expect(casual).not.toContain("socks");
    expect(ids(wearing({ bottom: "skirt", bottomStyle: "pleat" }), "outfit")).toContain("socks");
    expect(ids(wearing({ casualStyle: "onepiece" }), "outfit")).not.toContain("bottomStyle");
    expect(ids(wearing({ casualStyle: "trench" }), "outfit")).not.toContain("topMark");
  });

  it("着ぐるみと 寝巻きでは、出ない くつと 小物を 出さない", () => {
    expect(ids(wearing({ outfit: "kigurumi" }), "outfit")).toEqual([
      "outfit",
      "kigurumi",
      "figure",
    ]);
    expect(ids(wearing({ outfit: "kigurumi" }), "items")).toEqual(["hat", "glasses"]);
    expect(ids(wearing({ outfit: "pajama" }), "outfit")).not.toContain("shoes");
    expect(ids(wearing({ outfit: "suit" }), "items")).not.toContain("bag");
    expect(ids(base, "items")).toEqual(["hat", "glasses", "accessory", "neckwear", "bag"]);
  });

  it("男の 人の 体では、女の 人だけの 服を 出さない", () => {
    const m = wearing({ figure: "m" });
    for (const id of ["onepiece", "pinafore"] as const)
      expect(choicesOf("casualStyle", m)).not.toContain(id);
    expect(choicesOf("bottomStyle", m)).not.toContain("flare");
    expect(choicesOf("shoeType", m)).not.toContain("pumps");
  });

  it("どの 種類も、着て いる 物が カードに ある", () => {
    for (const outfit of ["casual", "suit", "kigurumi", "pajama", "aloha", "santa"] as const)
      for (const figure of ["m", "f"] as const) {
        const l = wearing({ outfit, figure });
        for (const x of TABS) {
          if (!x.kind || !(x.when?.(l) ?? true)) continue;
          expect(choicesOf(x.kind, l), `${outfit} ${figure} ${x.id}`).toContain(wornId(x.kind, l));
        }
      }
  });
});

describe("着がえ: はじめに 選ぶ 男性・女性・どちらも", () => {
  const m = wearing({ figure: "m" });
  const f = wearing({ figure: "f", hairStyle: "bob" });

  it("性別ごとに ならべる 髪・服・ひげが ちがい、どちらも では 全部 ならぶ", () => {
    expect(choicesOf("hairStyle", m, undefined, "m")).toContain("buzz");
    expect(choicesOf("hairStyle", m, undefined, "m")).not.toContain("twin");
    expect(choicesOf("hairStyle", f, undefined, "f")).toContain("twin");
    expect(choicesOf("hairStyle", f, undefined, "f")).not.toContain("buzz");
    expect(tabsOf("face", m, "m").map((x) => x.id)).toContain("beard");
    expect(tabsOf("face", f, "f").map((x) => x.id)).not.toContain("beard");
    for (const k of ["hairStyle", "casualStyle", "bottomStyle", "shoeType", "beard"] as const)
      for (const l of [m, f])
        expect(choicesOf(k, l, undefined, "any").sort(), k).toEqual([...idsOf(k)].sort());
  });

  it("男性の 体で「どちらも」から スカートを 選ぶと、体の 形も 合わせる", () => {
    const l = { ...m, ...pickPart("bottomStyle", "flare", m) };
    expect(l).toMatchObject({ figure: "f", bottom: "skirt" });
    expect(wornId("bottomStyle", l)).toBe("flare");
  });

  it("ならべない 部品でも、着て いる 物は カードに 出す", () => {
    const long = wearing({ figure: "m", hairStyle: "long" });
    expect(choicesOf("hairStyle", long, undefined, "m")).toContain("long");
  });

  it("性別を えらび直しても、顔・色・服は そのまま。どちらも は 何も 変えない", () => {
    const mine = wearing({ figure: "m", hairStyle: "buzz", beard: "goatee", eyes: "cat" });
    expect(pickWho("f", mine)).toEqual({ figure: "f", hairStyle: "bob", beard: "none" });
    expect(pickWho("m", f)).toEqual({ figure: "m", hairStyle: "model", bottom: "pants" });
    expect(pickWho("f", f)).toEqual({});
    expect(pickWho("any", mine)).toEqual({});
  });

  it("おまかせも、選んだ 性別の 体と 髪に なる", () => {
    for (const who of ["m", "f"] as const)
      for (let i = 0; i < 60; i += 1) {
        const r = buildRandomAvatar("free", undefined, who);
        expect(r.figure).toBe(who);
        expect(NOT_FOR[who].hairStyle).not.toContain(r.hairStyle);
      }
  });
});

describe("着がえ: 前に 保存した 設定", () => {
  it("新しい 項目が 無い 設定・知らない id でも、着て いる 物が カードの どれかに なる", () => {
    const old = { ...DEFAULT_AVATAR } as Partial<AvatarConfig>;
    for (const k of [
      "casualStyle",
      "bagStyle",
      "glassesStyle",
      "cheek",
      "hat",
      "shoeType",
    ] as const)
      delete old[k];
    const strange = Object.fromEntries(
      TABS.flatMap((x) => (x.kind ? [[x.kind, "from-the-future"]] : [])),
    );
    for (const outfit of ["casual", "suit", "kigurumi", "pajama"] as const)
      for (const look of [old, { ...old, ...strange }]) {
        const l = { ...look, outfit } as AvatarConfig;
        for (const cat of ["face", "hair", "outfit", "items"] as const)
          for (const x of tabsOf(cat, l)) {
            if (!x.kind) continue;
            expect(choicesOf(x.kind, l), `${outfit} ${x.id}`).toContain(wornId(x.kind, l));
            expect(() => slotsOf(x.kind!, l)).not.toThrow();
          }
      }
  });
});

describe("着がえ: 部品の はじめの 色と、学生が 選んだ 色", () => {
  it("まだ 色を 選んで いない ときは、部品を かえるたびに その 部品の はじめの 色", () => {
    let l = base;
    for (const id of ["puffer", "varsity", "onepiece"] as const) {
      l = { ...l, ...pickPart("casualStyle", id, l) };
      expect([l.coat, l.coat2]).toEqual(START.casualStyle![id]);
    }
  });

  it("学生が 選んだ 色は、部品を かえても 残る（選んで いない ほうは 新しい 部品の 色）", () => {
    const own: Owned = { mine: new Set(["coat"]), given: {} };
    const l = wearing({ casualStyle: "puffer", coat: "#c83e4d", coat2: "#4a4f63" });
    const p = pickPart("casualStyle", "varsity", l, own);
    expect("coat" in p).toBe(false);
    expect(p.coat2).toBe(START.casualStyle!.varsity![1]);
  });

  it("前に 保存した 自分の 色も 残し、おすすめが 付けた 色は 部品に 合わせて 変える", () => {
    const l = wearing({ hat: "cap", hatColor: "#123456" });
    expect("hatColor" in pickPart("hat", "beret", l, NOBODY)).toBe(false);
    const given: Owned = { mine: new Set(), given: { hatColor: "#123456" } };
    expect(pickPart("hat", "beret", l, given).hatColor).toBe(START.hat!.beret![0]);
  });

  it("着て いる 物を もう一度 選んでも、色は 変わらない", () => {
    const l = wearing({ casualStyle: "puffer", coat: START.casualStyle!.knit![0] });
    expect("coat" in pickPart("casualStyle", "puffer", l)).toBe(false);
  });

  it("はじめに 着て いた 服・おすすめの 服に もどると、その 時の 色に もどる", () => {
    const grey = wearing({ casualStyle: "hoodie", coat: DEFAULT_AVATAR.coat });
    const engineer = FREE_PRESETS.find((p) => p.id === "engineer")!.patch;
    for (const [start, own] of [
      [grey, { ...NOBODY, home: homeOf(grey) }],
      [wearing(engineer), { mine: new Set<string>(), given: engineer, home: engineer }],
    ] as const) {
      const away = { ...start, ...pickPart("casualStyle", "puffer", start, own) };
      expect(away.coat).toBe(START.casualStyle!.puffer![0]);
      const back = { ...away, ...pickPart("casualStyle", "hoodie", away, own) };
      expect(back.coat).toBe(start.coat);
      // とちゅうで 自分の 色を 選んだら、その 色を 守る
      const mine = { ...own, mine: new Set(["coat"]) };
      expect("coat" in pickPart("casualStyle", "hoodie", away, mine)).toBe(false);
    }
    const aloha = wearing({ outfit: "aloha", coat: "#d9483b", casualStyle: "puffer" });
    const casual = pickOutfit("casual", aloha, { ...NOBODY, home: homeOf(aloha) });
    expect(casual.coat).toBe(START.casualStyle!.puffer![0]);
  });

  it("髪の 色あそびは、はじめから 髪と ちがう 色で 見える・選んだ 色は 残る", () => {
    expect(pickPart("hairTip", "tips", base).hair2).toBeTruthy();
    expect("hair2" in pickPart("hairTip", "mesh", wearing({ hair2: "#6cc7f0" }))).toBe(false);
  });

  it("アロハから もどると、上着は その 上着の 色に もどる", () => {
    const l = wearing({ casualStyle: "puffer", coat: START.casualStyle!.puffer![0] });
    const aloha = { ...l, ...pickOutfit("aloha", l) };
    expect(aloha.coat).not.toBe(l.coat);
    expect({ ...aloha, ...pickOutfit("casual", aloha) }.coat).toBe(l.coat);
  });

  it("もようを 選ぶと もようの 色が 先頭に 出る・「なし」では 出ない", () => {
    expect(slotsOf("topPattern", wearing({ topPattern: "dot" })).map((s) => s.key)).toEqual([
      "coat2",
      "coat",
    ]);
    expect(slotsOf("topPattern", wearing({ topPattern: "none" }))).toEqual([]);
    expect(slotsOf("hairTip", wearing({ hairTip: "mesh" })).map((s) => s.key)).toEqual(["hair2"]);
    expect(slotsOf("hat", wearing({ hat: "none" }))).toEqual([]);
  });

  it("「なし」は いつも 先頭", () => {
    expect(choicesOf("suitNeck", wearing({ outfit: "suit" }))[0]).toBe("open");
    // えりなしの 上着では「まるい 首」は「なし」と 同じ 形なので、カードを 出さない
    const inner = { outfit: "suit", figure: "f", suitNeck: "inner" } as const;
    expect(choicesOf("suitNeck", wearing(inner))).toContain("inner");
    expect(choicesOf("suitNeck", wearing({ ...inner, suitStyle: "noCollar" }))).not.toContain(
      "inner",
    );
    for (const k of ["hat", "neckwear", "topMark", "beard"] as const)
      expect(choicesOf(k, base)[0]).toBe("none");
  });
});

describe("着がえ: おすすめは カードの 絵の 通りに なる", () => {
  const all = [...SUIT_PRESETS, ...FREE_PRESETS];

  it("前に 何を 着て いても、はだ・髪の 色・目の もようまで カードと 同じ", () => {
    let l = wearing({ eyes: "round", eyeMotif: "bolt", skin: "#6d4631", hair: "#7fc8e8" });
    for (const p of all) {
      expect(p.patch.skin && p.patch.hair, p.id).toBeTruthy();
      l = { ...l, ...dressIn(p.patch) };
      for (const [k, v] of Object.entries(p.patch))
        expect(l[k as keyof AvatarConfig], `${p.id} ${k}`).toEqual(v);
    }
  });

  it("目の もようを 決めない 物（おまかせ）は、前の もようを 残さない", () => {
    expect(dressIn({ eyes: "round" })).toHaveProperty("eyeMotif", undefined);
    expect("eyeMotif" in dressIn({ coat: "#ffffff" })).toBe(false);
  });

  it("「服だけ 替える」は 顔・髪・体を 残し、入社式の 朝は 自分の はだと 髪の 色を 残す", () => {
    const self = { skin: "#c28c62", hair: "#1f1a19" };
    for (const p of all) {
      const clothes = dressIn(p.patch, { clothesOnly: true });
      for (const k of OWN_BODY) expect(k in clothes, `${p.id} ${k}`).toBe(false);
      expect(dressIn(p.patch, { self })).toMatchObject(self);
    }
  });

  it("着ぐるみは、中の 顔が 1ぴきずつ ちがう", () => {
    const kig = all.filter((p) => p.patch.outfit === "kigurumi").map((p) => p.patch);
    for (const k of ["skin", "eyes", "mouth"] as const)
      expect(new Set(kig.map((p) => p[k])).size, k).toBe(kig.length);
  });
});

describe("着がえ: カメラ", () => {
  const phone = { width: 390, height: 304 };
  const pc = { width: 600, height: 720 };
  /** 画面の 上と 下の はしに 写る 高さ。 */
  const span = (c: { y: number; dist: number }) => {
    const half = c.dist * Math.tan((24 * Math.PI) / 360);
    return [c.y - half, c.y + half] as const;
  };

  it("低い ぼうしでは 顔と 同じくらい 寄り、高い ぼうしの 時だけ 引いて、上が 切れない", () => {
    for (const screen of [phone, pc]) {
      const low = cameraFor("hat", 168, screen, 1.2);
      const high = cameraFor("hat", 168, screen, 1.42);
      expect(low.dist).toBeLessThan(cameraFor("face", 168, screen).dist * 1.08);
      expect(high.dist).toBeGreaterThan(low.dist);
      expect(span(high)[1]).toBeGreaterThan(1.42 + 0.075);
    }
  });

  it("スマホの 顔は、足もとの ボタンに かくれない", () => {
    const [bottom, top] = span(cameraFor("face", 168, phone));
    const chin = VIEWS.face.y - 0.23 + 0.075;
    expect(((chin - bottom) / (top - bottom)) * phone.height).toBeGreaterThan(80);
  });
});

/** 形の 全部の 色を 1つの 数に まとめる。 */
const colorsOf = (l: AvatarConfig): string =>
  buildAvatar(l, "far")
    .layers.map(({ geo }) => {
      const a = geo.getAttribute("color")?.array ?? [];
      let sum = 0;
      for (let i = 0; i < a.length; i += 1) sum = (sum * 31 + Math.round(a[i]! * 1e4)) | 0;
      return sum;
    })
    .join();
describe("おまかせ: ちぐはぐに しない", () => {
  it("もようと しるし・めがねと かざりは いっしょに 出さない。小物は 3つまで。おもしろい まゆは 出さない", () => {
    const funny = idsOf("eyebrow", undefined, "fun") as string[];
    const seen = { pattern: 0, mark: 0, tip: 0, beard: 0, tops: new Set<string>() };
    for (let i = 0; i < 1500; i += 1) {
      const r = buildRandomAvatar("free");
      const on = (k: keyof typeof r) => (r[k] ?? "none") !== "none";
      expect(on("topPattern") && on("topMark")).toBe(false);
      expect(on("glassesStyle") && on("accessory")).toBe(false);
      const items = (["hat", "glassesStyle", "accessory", "neckwear", "bagStyle"] as const).filter(
        on,
      );
      expect(items.length).toBeLessThanOrEqual(3);
      expect(funny).not.toContain(r.eyebrow);
      if (r.figure === "m") {
        for (const k of ["casualStyle", "bottomStyle", "shoeType"] as const)
          if (r[k]) expect(idsOf(k, "m") as string[], `${k} ${r[k]}`).toContain(r[k]);
      }
      seen.pattern += Number(on("topPattern"));
      seen.mark += Number(on("topMark"));
      seen.tip += Number(on("hairTip"));
      seen.beard += Number(on("beard"));
      if (r.casualStyle && r.outfit === "casual") seen.tops.add(r.casualStyle);
    }
    for (const n of [seen.pattern, seen.mark, seen.tip, seen.beard]) expect(n).toBeGreaterThan(0);
    // 上着は 全部 いつか 出る
    expect([...seen.tops].sort()).toEqual([...idsOf("casualStyle")].sort());
  });
});

describe("着がえ: 出して いる 色が、ほんとうに 変わる", () => {
  it("中の シャツの 色を 出す 上着は、シャツの 色で 変わる 上着と 同じ", () => {
    const tops = idsOf("casualStyle").filter((id) => TOPS[id]);
    const change = tops.filter((id) => {
      const l = { ...base, ...lookOf("casualStyle", id) } as AvatarConfig;
      return colorsOf({ ...l, shirt: "#ff0000" }) !== colorsOf({ ...l, shirt: "#0000ff" });
    });
    expect([...change].sort()).toEqual([...OPEN_TOPS].sort());
  });
});
