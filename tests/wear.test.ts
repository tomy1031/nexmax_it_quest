import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { stageFile, type StageFile } from "../src/content/schema";
import { plazaLook, wornLook } from "../src/lib/outfit";
import { DEFAULT_AVATAR, useGame, type AvatarConfig } from "../src/lib/store";
import { initialPlay, usePlay } from "../src/stages/play-store";
import { changeClothes, entryWear, wearAt, wornNow } from "../src/stages/wear";

/** ステージの 服は その 間だけ 着る（保存した アバターは 変えない。tomy さん 2026-12-22）。 */
const look = (p: Partial<AvatarConfig>): AvatarConfig => ({ ...DEFAULT_AVATAR, ...p });
const dir = path.resolve(__dirname, "../content/stages");
const stage = (id: string): StageFile =>
  stageFile.parse(JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")));
const indexOf = (s: StageFile, id: string) => s.sections.findIndex((x) => x.id === id);

describe("ステージの 間だけ 着る 服", () => {
  beforeEach(() => {
    usePlay.setState(initialPlay);
    useGame.setState({ avatar: look({ outfit: "casual", casualStyle: "cardigan" }) });
  });

  it("スーツの 日も 保存した 服は 変わらず、終わると 自分の 服に もどる", () => {
    const mine = useGame.getState().avatar;
    usePlay.setState({ wear: { outfit: "suit" } });
    expect(wornNow().outfit).toBe("suit");
    expect(useGame.getState().avatar).toBe(mine);
    usePlay.setState(initialPlay);
    expect(wornNow()).toBe(mine);
  });

  it("ふだんの 仕事の 日: 会社に 合う 服は そのまま、合わない 服は オフィスカジュアル", () => {
    const office = { outfit: "office" } as const;
    expect(wornLook(look({ outfit: "casual", casualStyle: "hoodie" }), office)).toMatchObject({
      outfit: "casual",
      casualStyle: "hoodie",
    });
    for (const outfit of ["pajama", "kigurumi", "aloha", "santa"] as const)
      expect(wornLook(look({ outfit, casualStyle: "tshirt" }), office)).toMatchObject({
        outfit: "casual",
        casualStyle: "tshirt",
      });
    // サンダルは 会社で はかない
    expect(wornLook(look({ outfit: "casual", shoeType: "sandal" }), office).shoeType).toBe(
      "sneaker",
    );
    // 入社式の ために 着た スーツは、次の 日から ふだんの 服。自分で 選んだ スーツは そのまま
    expect(wornLook(look({ outfit: "suit" }), office).outfit).toBe("casual");
    expect(wornLook(look({ outfit: "suit", outfitBy: "self" }), office).outfit).toBe("suit");
  });

  it("休みの 日は 自分の 服。着ぐるみや アロハも そのまま、寝巻きと 式の スーツは ふだんの 服", () => {
    const own = { outfit: "own" } as const;
    expect(wornLook(look({ outfit: "kigurumi" }), own).outfit).toBe("kigurumi");
    expect(wornLook(look({ outfit: "aloha" }), own).outfit).toBe("aloha");
    expect(wornLook(look({ outfit: "casual", shoeType: "sandal" }), own).shoeType).toBe("sandal");
    expect(wornLook(look({ outfit: "pajama" }), own).outfit).toBe("casual");
    expect(wornLook(look({ outfit: "suit" }), own).outfit).toBe("casual");
  });

  it("SES の 現場は ジャケット。形も 保存した 設定を 変えない", () => {
    const saved = look({ outfit: "suit", casualStyle: "hoodie" });
    expect(wornLook(saved, { outfit: "casual", style: "jacket" })).toMatchObject({
      outfit: "casual",
      casualStyle: "jacket",
    });
    expect(saved.casualStyle).toBe("hoodie");
  });

  it("広場: まだ 服を 選んで いない 人は ふだんの 服。自分で 選んだ 寝巻きは そのまま", () => {
    expect(plazaLook(DEFAULT_AVATAR).outfit).toBe("casual");
    const chosen = look({ outfit: "pajama", outfitBy: "self" });
    expect(plazaLook(chosen)).toBe(chosen);
    const suit = look({ outfit: "suit" });
    expect(plazaLook(suit)).toBe(suit);
  });

  it("ステージの 途中で 自分で 着がえると、次の wear までは 選んだ 服", () => {
    usePlay.setState({ wear: { outfit: "suit" } });
    changeClothes();
    expect(wornNow().outfit).toBe("casual");
  });
});

describe("途中の 場面から 始めた ときの 服", () => {
  const s1 = stage("stage1");

  it("ステージ1: 朝と 着がえの 前は 寝巻き、着がえの あとは 自分で 選んだ 服", () => {
    expect(entryWear(s1.sections[0]!)?.outfit).toBe("pajama");
    const casual = look({ outfit: "casual" });
    expect(wearAt(s1, indexOf(s1, "s03-dress"), casual)?.outfit).toBe("pajama");
    expect(wearAt(s1, indexOf(s1, "s04-crossing"), casual)).toBeNull();
    // 着がえた あとの 場面から 始めて まだ 寝巻きなら、スーツで 歩く（保存した 服は そのまま）
    expect(wearAt(s1, indexOf(s1, "s15-hall"), look({ outfit: "pajama" }))?.outfit).toBe("suit");
    expect(wearAt(s1, indexOf(s1, "s15-hall"), look({ outfit: "santa" }))).toBeNull();
  });

  it("wear を 書いて いない 場面は、前の 場面の 服の まま", () => {
    const k = stage("kyoto");
    expect(entryWear(k.sections[indexOf(k, "s04-omairi")]!)).toBeNull();
    expect(wearAt(k, indexOf(k, "s04-omairi"), DEFAULT_AVATAR)?.outfit).toBe("own");
    const t = stage("stage3");
    expect(wearAt(t, indexOf(t, "s03-listen"), DEFAULT_AVATAR)?.outfit).toBe("suit");
  });
});

describe("ステージごとの 服の 決まり", () => {
  const wearsOf = (id: string) => {
    const out: string[] = [];
    for (const s of stage(id).sections)
      for (const b of s.beats) if (b.t === "wear") out.push(b.outfit);
    return out;
  };

  it("4月1日（入社の 日）の ステージ・お客さまに 会う 日は スーツ", () => {
    // stage1 と junbi は 前の 日の 夜から 始まる
    const day1 = fs
      .readdirSync(dir)
      .map((f) => f.replace(".json", ""))
      .filter((id) => stage(id).day === "04-01" && id !== "stage1" && id !== "junbi");
    expect(day1.length).toBeGreaterThan(2);
    for (const id of [...day1, "stage3"])
      expect(new Set(wearsOf(id)), id).toEqual(new Set(["suit"]));
    const ss = stage("skillsheet");
    for (const id of ["s05-honsha", "s06-mensetsu"])
      expect(wearAt(ss, indexOf(ss, id) + 1, DEFAULT_AVATAR)?.outfit, id).toBe("suit");
  });

  it("ふだんの 仕事の 日は スーツを 着せない", () => {
    for (const id of [
      "nippo",
      "ticket",
      "review",
      "yukyu",
      "shitsumon",
      "sekkei",
      "denwa",
      "security",
      "irai",
      "nomikai",
      "kaerimichi",
    ])
      expect(new Set(wearsOf(id)), id).toEqual(new Set(["office"]));
    expect(new Set(wearsOf("supermarket"))).toEqual(new Set(["own"]));
  });
});
